<?php

namespace App\Services;

use App\Models\ChatKbArticle;
use App\Models\ChatKbScan;
use App\Models\ChatWebsite;
use App\Models\Organization;
use App\Models\User;
use DOMDocument;
use DOMElement;
use DOMNode;
use DOMXPath;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use InvalidArgumentException;
use Throwable;

class KnowledgeBaseScannerService
{
    private const MAX_BODY_BYTES = 1_800_000;

    private const MAX_REDIRECTS = 3;

    private const SKIP_EXTENSIONS = [
        'pdf', 'zip', 'rar', '7z', 'tar', 'gz', 'jpg', 'jpeg', 'png', 'gif', 'webp',
        'svg', 'ico', 'mp4', 'webm', 'mp3', 'wav', 'css', 'js', 'mjs', 'woff', 'woff2',
        'ttf', 'eot', 'json', 'rss', 'atom', 'csv', 'xls', 'xlsx', 'doc', 'docx', 'ppt', 'pptx',
    ];

    private const SKIP_PATH_PATTERNS = [
        '#^/(wp-admin|wp-login|wp-json|cdn-cgi|cart|checkout|my-account|admin|logout|signin|login|register)(/|$)#i',
    ];

    private const PRIORITY_KEYWORDS = [
        'faq', 'help', 'support', 'pricing', 'plans', 'features', 'product', 'products',
        'service', 'services', 'docs', 'documentation', 'guide', 'about', 'contact',
        'shipping', 'returns', 'refund', 'billing', 'security', 'terms', 'privacy',
    ];

    public function __construct(
        private readonly AiService $ai,
    ) {}

    /**
     * Scan a target website (crawl, sitemap, or single_page) and index clean pages into ChatKbArticle.
     *
     * @param  array<string, mixed>  $options
     */
    public function scanWebsite(Organization $org, ?User $actor, array $options): ChatKbScan
    {
        $rawUrl = trim((string) ($options['target_url'] ?? ''));
        if ($rawUrl !== '' && ! preg_match('#^https?://#i', $rawUrl)) {
            $rawUrl = 'https://'.$rawUrl;
        }

        $validatedStartUrl = $this->assertSafeTargetUrl($rawUrl);
        $scanMode = in_array($options['scan_mode'] ?? 'crawl', ['crawl', 'sitemap', 'single_page'], true)
            ? (string) $options['scan_mode']
            : 'crawl';
        $maxPages = $scanMode === 'single_page'
            ? 1
            : max(1, min(25, (int) ($options['max_pages'] ?? 10)));
        $defaultCategory = trim((string) ($options['default_category'] ?? 'Auto')) ?: 'Auto';
        $autoPublish = (bool) ($options['auto_publish'] ?? true);
        $isPublic = (bool) ($options['is_public'] ?? true);
        $aiSummarize = (bool) ($options['ai_summarize'] ?? false);
        $websiteId = ! empty($options['website_id']) ? (int) $options['website_id'] : null;

        if ($websiteId) {
            $belongs = ChatWebsite::withoutGlobalScopes()
                ->where('org_id', $org->id)
                ->where('id', $websiteId)
                ->exists();
            if (! $belongs) {
                $websiteId = null;
            }
        }

        $scan = ChatKbScan::withoutGlobalScopes()->create([
            'org_id' => $org->id,
            'website_id' => $websiteId,
            'created_by' => $actor?->id,
            'target_url' => $validatedStartUrl,
            'scan_mode' => $scanMode,
            'max_pages' => $maxPages,
            'default_category' => $defaultCategory,
            'auto_publish' => $autoPublish,
            'is_public' => $isPublic,
            'ai_summarize' => $aiSummarize,
            'status' => 'running',
            'started_at' => now(),
        ]);

        $baseHost = $this->registrableHost((string) parse_url($validatedStartUrl, PHP_URL_HOST));
        $originRoot = $this->originRoot($validatedStartUrl);

        $queue = [];
        $discovered = [];
        $visited = [];
        $scanLog = [];
        $createdCount = 0;
        $updatedCount = 0;
        $unchangedCount = 0;
        $skippedCount = 0;
        $scannedCount = 0;

        $enqueue = function (string $candidateUrl) use (&$queue, &$discovered, $baseHost): void {
            $normalized = $this->normalizeUrl($candidateUrl);
            if ($normalized === null || isset($discovered[$normalized])) {
                return;
            }
            $candHost = $this->registrableHost((string) parse_url($normalized, PHP_URL_HOST));
            if ($candHost === '' || $candHost !== $baseHost) {
                return;
            }
            if ($this->shouldSkipUrl($normalized)) {
                return;
            }
            $discovered[$normalized] = true;
            $queue[] = $normalized;
        };

        try {
            if ($scanMode === 'single_page') {
                $normalizedSingle = $this->normalizeUrl($validatedStartUrl) ?? $validatedStartUrl;
                $discovered[$normalizedSingle] = true;
                $queue[] = $normalizedSingle;
            } elseif ($scanMode === 'sitemap') {
                $sitemapUrl = str_ends_with(strtolower((string) parse_url($validatedStartUrl, PHP_URL_PATH)), '.xml')
                    ? $validatedStartUrl
                    : $originRoot.'/sitemap.xml';
                foreach ($this->discoverSitemapUrls($sitemapUrl, $baseHost, $maxPages * 3) as $sUrl) {
                    $enqueue($sUrl);
                }
                if ($queue === []) {
                    $enqueue($validatedStartUrl);
                }
            } else {
                $enqueue($validatedStartUrl);
                foreach ($this->discoverSitemapUrls($originRoot.'/sitemap.xml', $baseHost, $maxPages * 2) as $sUrl) {
                    $enqueue($sUrl);
                }
            }

            while ($queue !== [] && $scannedCount < $maxPages) {
                $this->prioritizeQueue($queue, $validatedStartUrl);
                $currentUrl = array_shift($queue);
                if (! $currentUrl || isset($visited[$currentUrl])) {
                    continue;
                }
                $visited[$currentUrl] = true;

                try {
                    $fetched = $this->fetchSafeUrl($currentUrl);
                } catch (Throwable $e) {
                    $skippedCount++;
                    $scanLog[] = [
                        'url' => $currentUrl,
                        'title' => null,
                        'status' => 'error',
                        'word_count' => 0,
                        'article_id' => null,
                        'error' => Str::limit($e->getMessage(), 180),
                    ];
                    continue;
                }

                $finalUrl = $this->normalizeUrl($fetched['final_url']) ?? $currentUrl;
                $visited[$finalUrl] = true;

                $finalHost = $this->registrableHost((string) parse_url($finalUrl, PHP_URL_HOST));
                if ($finalHost !== $baseHost) {
                    $skippedCount++;
                    $scanLog[] = [
                        'url' => $currentUrl,
                        'title' => null,
                        'status' => 'skipped',
                        'word_count' => 0,
                        'article_id' => null,
                        'error' => 'Redirected outside target domain.',
                    ];
                    continue;
                }

                if ($fetched['status'] >= 400 || $fetched['body'] === '') {
                    $skippedCount++;
                    $scanLog[] = [
                        'url' => $finalUrl,
                        'title' => null,
                        'status' => 'skipped',
                        'word_count' => 0,
                        'article_id' => null,
                        'error' => "HTTP {$fetched['status']}",
                    ];
                    continue;
                }

                $contentType = strtolower($fetched['content_type']);
                if ($contentType !== '' && ! str_contains($contentType, 'html') && ! str_contains($contentType, 'xhtml')) {
                    $skippedCount++;
                    $scanLog[] = [
                        'url' => $finalUrl,
                        'title' => null,
                        'status' => 'skipped',
                        'word_count' => 0,
                        'article_id' => null,
                        'error' => 'Non-HTML content skipped.',
                    ];
                    continue;
                }

                $parsed = $this->extractReadableDocument($fetched['body'], $finalUrl);

                if ($scanMode === 'crawl') {
                    foreach ($parsed['links'] as $link) {
                        if (count($discovered) >= ($maxPages * 5)) {
                            break;
                        }
                        $enqueue($link);
                    }
                }

                $scannedCount++;

                if ($parsed['word_count'] < 12 || $parsed['content'] === '') {
                    $skippedCount++;
                    $scanLog[] = [
                        'url' => $finalUrl,
                        'title' => $parsed['title'],
                        'status' => 'skipped',
                        'word_count' => $parsed['word_count'],
                        'article_id' => null,
                        'error' => 'Insufficient readable text on page.',
                    ];
                    continue;
                }

                $upsert = $this->upsertScannedArticle(
                    org: $org,
                    actor: $actor,
                    scan: $scan,
                    websiteId: $websiteId,
                    url: $finalUrl,
                    parsed: $parsed,
                    defaultCategory: $defaultCategory,
                    autoPublish: $autoPublish,
                    isPublic: $isPublic,
                    aiSummarize: $aiSummarize,
                );

                if ($upsert['action'] === 'created') {
                    $createdCount++;
                } elseif ($upsert['action'] === 'updated') {
                    $updatedCount++;
                } else {
                    $unchangedCount++;
                }

                $scanLog[] = [
                    'url' => $finalUrl,
                    'title' => $upsert['article']->title,
                    'status' => $upsert['action'],
                    'word_count' => $upsert['article']->word_count,
                    'article_id' => $upsert['article']->id,
                    'error' => null,
                ];
            }

            $scan->update([
                'status' => 'completed',
                'pages_discovered' => count($discovered),
                'pages_scanned' => $scannedCount,
                'articles_created' => $createdCount,
                'articles_updated' => $updatedCount,
                'articles_unchanged' => $unchangedCount,
                'pages_skipped' => $skippedCount,
                'scan_log' => $scanLog,
                'completed_at' => now(),
            ]);
        } catch (Throwable $e) {
            $scan->update([
                'status' => 'failed',
                'pages_discovered' => count($discovered),
                'pages_scanned' => $scannedCount,
                'articles_created' => $createdCount,
                'articles_updated' => $updatedCount,
                'articles_unchanged' => $unchangedCount,
                'pages_skipped' => $skippedCount,
                'scan_log' => $scanLog,
                'error_message' => Str::limit($e->getMessage(), 480),
                'completed_at' => now(),
            ]);
        }

        return $scan->fresh(['website:id,name,domain', 'creator:id,name']);
    }

    /**
     * Re-fetch and update an individual scanned Knowledge Base article from its source_url.
     *
     * @return array{ok: bool, status: string, message: string, article?: ChatKbArticle}
     */
    public function resyncArticle(ChatKbArticle $article, ?User $actor = null): array
    {
        if (! $article->source_url) {
            return [
                'ok' => false,
                'status' => 'error',
                'message' => 'This article does not have a scanned source URL.',
            ];
        }

        $org = Organization::find($article->org_id);
        if (! $org) {
            return [
                'ok' => false,
                'status' => 'error',
                'message' => 'Workspace not found.',
            ];
        }

        try {
            $safeUrl = $this->assertSafeTargetUrl($article->source_url);
            $fetched = $this->fetchSafeUrl($safeUrl);
            if ($fetched['status'] >= 400 || $fetched['body'] === '') {
                return [
                    'ok' => false,
                    'status' => 'error',
                    'message' => "Source page returned HTTP {$fetched['status']}.",
                ];
            }

            $parsed = $this->extractReadableDocument($fetched['body'], $safeUrl);
            if ($parsed['word_count'] < 8 || $parsed['content'] === '') {
                return [
                    'ok' => false,
                    'status' => 'error',
                    'message' => 'Source page did not contain enough readable content.',
                ];
            }

            if ($article->content_hash === $parsed['content_hash']) {
                $article->update(['last_scanned_at' => now()]);

                return [
                    'ok' => true,
                    'status' => 'unchanged',
                    'message' => 'Page checked — content is already up to date.',
                    'article' => $article->fresh(['website:id,name']),
                ];
            }

            $summary = $parsed['summary'] ?: Str::limit(preg_replace('/\s+/', ' ', $parsed['content']) ?? '', 260);
            $article->update([
                'title' => Str::limit($parsed['title'], 195, ''),
                'summary' => Str::limit($summary, 490, ''),
                'content' => $parsed['content'],
                'content_hash' => $parsed['content_hash'],
                'word_count' => $parsed['word_count'],
                'last_scanned_at' => now(),
            ]);

            return [
                'ok' => true,
                'status' => 'updated',
                'message' => "Re-synced \"{$article->title}\" ({$parsed['word_count']} words).",
                'article' => $article->fresh(['website:id,name']),
            ];
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'status' => 'error',
                'message' => 'Failed to re-sync URL: '.Str::limit($e->getMessage(), 180),
            ];
        }
    }

    /**
     * Validate a target URL and reject private, loopback, link-local, or cloud-metadata hosts (SSRF protection).
     */
    public function assertSafeTargetUrl(string $url): string
    {
        $trimmed = trim($url);
        if ($trimmed === '' || ! filter_var($trimmed, FILTER_VALIDATE_URL)) {
            throw new InvalidArgumentException('Please enter a valid http:// or https:// website URL.');
        }

        $parts = parse_url($trimmed);
        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        if (! in_array($scheme, ['http', 'https'], true)) {
            throw new InvalidArgumentException('Only http:// and https:// URLs are supported.');
        }

        if (! empty($parts['user']) || ! empty($parts['pass'])) {
            throw new InvalidArgumentException('URLs containing embedded credentials are not allowed.');
        }

        $host = strtolower(trim((string) ($parts['host'] ?? ''), '[]'));
        if ($host === '') {
            throw new InvalidArgumentException('URL is missing a valid hostname.');
        }

        $port = isset($parts['port']) ? (int) $parts['port'] : null;
        if ($port !== null && ! in_array($port, [80, 443, 8000, 8080], true)) {
            throw new InvalidArgumentException("Port {$port} is not permitted for website scanning.");
        }

        $blockedHostnames = ['localhost', 'ip6-localhost', 'ip6-loopback', 'metadata.google.internal', 'metadata'];
        if (
            in_array($host, $blockedHostnames, true)
            || str_ends_with($host, '.local')
            || str_ends_with($host, '.internal')
            || str_ends_with($host, '.localhost')
        ) {
            throw new InvalidArgumentException("Scanning local or internal host '{$host}' is not allowed.");
        }

        if (filter_var($host, FILTER_VALIDATE_IP)) {
            if (! $this->isPublicIp($host)) {
                throw new InvalidArgumentException('Scanning private, loopback, or reserved IP addresses is blocked.');
            }

            return $trimmed;
        }

        // In live runtime (non-testing), resolve DNS records and ensure every IP is public
        if (! app()->runningUnitTests()) {
            $ips = @gethostbynamel($host);
            if (! is_array($ips) || $ips === []) {
                throw new InvalidArgumentException("Could not resolve domain '{$host}'.");
            }
            foreach ($ips as $ip) {
                if (! $this->isPublicIp($ip)) {
                    throw new InvalidArgumentException("Domain '{$host}' resolves to a private or reserved network address.");
                }
            }
        }

        return $trimmed;
    }

    private function isPublicIp(string $ip): bool
    {
        return filter_var(
            $ip,
            FILTER_VALIDATE_IP,
            FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE
        ) !== false;
    }

    /**
     * Fetch a URL while manually validating every redirect target for SSRF safety.
     *
     * @return array{final_url: string, status: int, content_type: string, body: string}
     */
    private function fetchSafeUrl(string $url): array
    {
        $currentUrl = $this->assertSafeTargetUrl($url);

        for ($hop = 0; $hop <= self::MAX_REDIRECTS; $hop++) {
            /** @var Response $resp */
            $resp = Http::withoutRedirecting()
                ->timeout(8)
                ->connectTimeout(5)
                ->withUserAgent('ModrixCRM-KnowledgeScanner/1.0 (+LiveChatKB)')
                ->accept('text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5')
                ->get($currentUrl);

            $status = $resp->status();
            if (in_array($status, [301, 302, 303, 307, 308], true)) {
                $location = trim((string) $resp->header('Location'));
                if ($location === '') {
                    break;
                }
                $resolved = $this->resolveRelativeUrl($location, $currentUrl);
                if (! $resolved) {
                    throw new InvalidArgumentException('Invalid redirect target.');
                }
                $currentUrl = $this->assertSafeTargetUrl($resolved);
                continue;
            }

            $body = substr($resp->body(), 0, self::MAX_BODY_BYTES);

            return [
                'final_url' => $currentUrl,
                'status' => $status,
                'content_type' => (string) $resp->header('Content-Type'),
                'body' => $body,
            ];
        }

        throw new InvalidArgumentException('Too many redirects while scanning URL.');
    }

    /**
     * Parse /sitemap.xml (and up to 2 child sitemaps) for same-domain page URLs.
     *
     * @return list<string>
     */
    private function discoverSitemapUrls(string $sitemapUrl, string $baseHost, int $limit): array
    {
        $urls = [];
        try {
            $fetched = $this->fetchSafeUrl($sitemapUrl);
            if ($fetched['status'] >= 400 || $fetched['body'] === '') {
                return [];
            }

            $xmlBody = trim($fetched['body']);
            if (! str_starts_with($xmlBody, '<?xml') && ! str_contains($xmlBody, '<urlset') && ! str_contains($xmlBody, '<sitemapindex')) {
                return [];
            }

            $prev = libxml_use_internal_errors(true);
            $xml = @simplexml_load_string($xmlBody);
            libxml_clear_errors();
            libxml_use_internal_errors($prev);

            if (! $xml) {
                return [];
            }

            // Nested sitemap index
            if (isset($xml->sitemap)) {
                $childCount = 0;
                foreach ($xml->sitemap as $sm) {
                    if ($childCount >= 2 || count($urls) >= $limit) {
                        break;
                    }
                    $loc = trim((string) ($sm->loc ?? ''));
                    if ($loc !== '') {
                        $childCount++;
                        foreach ($this->discoverSitemapUrls($loc, $baseHost, $limit - count($urls)) as $u) {
                            $urls[] = $u;
                        }
                    }
                }
            }

            if (isset($xml->url)) {
                foreach ($xml->url as $uNode) {
                    if (count($urls) >= $limit) {
                        break;
                    }
                    $loc = trim((string) ($uNode->loc ?? ''));
                    if ($loc === '') {
                        continue;
                    }
                    $host = $this->registrableHost((string) parse_url($loc, PHP_URL_HOST));
                    if ($host === $baseHost) {
                        $urls[] = $loc;
                    }
                }
            }
        } catch (Throwable) {
            return [];
        }

        return array_values(array_unique($urls));
    }

    /**
     * Extract clean title, summary, structured text, word count, hash, and internal links from HTML.
     *
     * @return array{
     *     title: string,
     *     summary: string,
     *     content: string,
     *     word_count: int,
     *     content_hash: string,
     *     links: list<string>
     * }
     */
    public function extractReadableDocument(string $html, string $baseUrl): array
    {
        $prev = libxml_use_internal_errors(true);
        $dom = new DOMDocument('1.0', 'UTF-8');
        $utf8Html = mb_convert_encoding($html, 'HTML-ENTITIES', 'UTF-8');
        @$dom->loadHTML($utf8Html ?: $html, LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET);
        libxml_clear_errors();
        libxml_use_internal_errors($prev);

        $xpath = new DOMXPath($dom);

        // 1. Discover internal links BEFORE removing header/nav/footer
        $links = [];
        foreach ($xpath->query('//a[@href]') ?: [] as $aNode) {
            if (! $aNode instanceof DOMElement) {
                continue;
            }
            $href = trim($aNode->getAttribute('href'));
            if ($href === '' || str_starts_with($href, '#') || preg_match('#^(mailto:|tel:|javascript:)#i', $href)) {
                continue;
            }
            $resolved = $this->resolveRelativeUrl($href, $baseUrl);
            if ($resolved) {
                $links[] = $resolved;
            }
        }

        // 2. Extract title & meta description
        $docTitle = '';
        $titleNodes = $xpath->query('//title');
        if ($titleNodes && $titleNodes->length > 0) {
            $docTitle = $this->cleanInlineText($titleNodes->item(0)?->textContent ?? '');
        }

        $h1Text = '';
        $h1Nodes = $xpath->query('//h1');
        if ($h1Nodes && $h1Nodes->length > 0) {
            $h1Text = $this->cleanInlineText($h1Nodes->item(0)?->textContent ?? '');
        }

        $metaDesc = '';
        foreach ($xpath->query('//meta[@name or @property]') ?: [] as $meta) {
            if (! $meta instanceof DOMElement) {
                continue;
            }
            $name = strtolower(trim($meta->getAttribute('name') ?: $meta->getAttribute('property')));
            if (in_array($name, ['description', 'og:description'], true) && $metaDesc === '') {
                $metaDesc = $this->cleanInlineText($meta->getAttribute('content'));
            }
            if ($name === 'og:title' && $docTitle === '') {
                $docTitle = $this->cleanInlineText($meta->getAttribute('content'));
            }
        }

        // 3. Strip non-content / boilerplate elements
        $noiseSelectors = [
            '//script', '//style', '//noscript', '//svg', '//iframe', '//canvas', '//template',
            '//nav', '//footer', '//aside', '//form',
            '//*[@aria-hidden="true"]',
            '//*[contains(@class, "cookie")]',
            '//*[contains(@id, "cookie")]',
        ];
        foreach ($noiseSelectors as $sel) {
            $nodes = $xpath->query($sel);
            if (! $nodes) {
                continue;
            }
            $toRemove = [];
            foreach ($nodes as $n) {
                $toRemove[] = $n;
            }
            foreach ($toRemove as $n) {
                $n->parentNode?->removeChild($n);
            }
        }

        // Remove <header> only if it's a site-wide banner outside <article>/<main>, keeping <h1> if needed
        foreach ($xpath->query('//body/header') ?: [] as $hdr) {
            $hdr->parentNode?->removeChild($hdr);
        }

        // 4. Prefer <main> or <article>, falling back to <body>
        $root = $xpath->query('//main')->item(0)
            ?? $xpath->query('//article')->item(0)
            ?? $xpath->query('//body')->item(0)
            ?? $dom->documentElement;

        $blocks = [];
        if ($h1Text !== '') {
            $blocks[] = '# '.$h1Text;
        }
        if ($root) {
            $this->collectBlocks($root, $blocks);
        }

        // Deduplicate consecutive or repeated boilerplate lines
        $seen = [];
        $cleanBlocks = [];
        foreach ($blocks as $b) {
            $trimmed = trim($b);
            if ($trimmed === '' || mb_strlen($trimmed) < 3) {
                continue;
            }
            $fingerprint = mb_strtolower(preg_replace('/\s+/', ' ', $trimmed) ?? $trimmed);
            if (isset($seen[$fingerprint])) {
                continue;
            }
            $seen[$fingerprint] = true;
            $cleanBlocks[] = $trimmed;
        }

        if ($cleanBlocks === [] && $root) {
            $fallbackRaw = $this->cleanInlineText($root->textContent ?? '');
            if ($fallbackRaw !== '') {
                $cleanBlocks[] = $fallbackRaw;
            }
        }

        $content = Str::limit(implode("\n\n", $cleanBlocks), 12000, '');
        $plainWords = trim(preg_replace('/[#*\-\s]+/u', ' ', strip_tags($content)) ?? '');
        $wordCount = $plainWords === '' ? 0 : count(preg_split('/\s+/u', $plainWords) ?: []);

        $resolvedTitle = $docTitle ?: ($h1Text ?: $this->fallbackTitleFromUrl($baseUrl));
        $summary = $metaDesc;
        if ($summary === '') {
            foreach ($cleanBlocks as $blk) {
                if (! str_starts_with($blk, '#')) {
                    $summary = Str::limit(ltrim($blk, '- '), 280);
                    break;
                }
            }
        }

        return [
            'title' => $resolvedTitle,
            'summary' => $summary,
            'content' => $content,
            'word_count' => $wordCount,
            'content_hash' => hash('sha256', $resolvedTitle."\n".$content),
            'links' => array_values(array_unique($links)),
        ];
    }

    /**
     * @param  list<string>  $blocks
     */
    private function collectBlocks(DOMNode $node, array &$blocks): void
    {
        foreach ($node->childNodes as $child) {
            if (! $child instanceof DOMElement) {
                continue;
            }

            $tag = strtolower($child->tagName);
            if (in_array($tag, ['h1', 'h2', 'h3', 'h4'], true)) {
                $txt = $this->cleanInlineText($child->textContent);
                if ($txt !== '') {
                    $prefix = $tag === 'h1' ? '# ' : ($tag === 'h2' ? '## ' : '### ');
                    $blocks[] = $prefix.$txt;
                }
                continue;
            }

            if (in_array($tag, ['p', 'blockquote', 'pre'], true)) {
                $txt = $this->cleanInlineText($child->textContent);
                if (mb_strlen($txt) >= 8) {
                    $blocks[] = $txt;
                }
                continue;
            }

            if ($tag === 'li') {
                $txt = $this->cleanInlineText($child->textContent);
                if (mb_strlen($txt) >= 4) {
                    $blocks[] = '- '.$txt;
                }
                continue;
            }

            if ($tag === 'dt') {
                $txt = $this->cleanInlineText($child->textContent);
                if ($txt !== '') {
                    $blocks[] = '**'.$txt.'**';
                }
                continue;
            }

            if ($tag === 'dd') {
                $txt = $this->cleanInlineText($child->textContent);
                if ($txt !== '') {
                    $blocks[] = $txt;
                }
                continue;
            }

            if ($tag === 'tr') {
                $cells = [];
                foreach ($child->childNodes as $cell) {
                    if ($cell instanceof DOMElement && in_array(strtolower($cell->tagName), ['th', 'td'], true)) {
                        $cTxt = $this->cleanInlineText($cell->textContent);
                        if ($cTxt !== '') {
                            $cells[] = $cTxt;
                        }
                    }
                }
                if ($cells !== []) {
                    $blocks[] = implode(' — ', $cells);
                }
                continue;
            }

            // Leaf container with direct text and no block children
            if ($child->childNodes->length > 0 && ! $this->hasBlockChildren($child)) {
                $txt = $this->cleanInlineText($child->textContent);
                if (mb_strlen($txt) >= 20) {
                    $blocks[] = $txt;
                }
                continue;
            }

            $this->collectBlocks($child, $blocks);
        }
    }

    private function hasBlockChildren(DOMElement $el): bool
    {
        $blockTags = ['div', 'section', 'article', 'main', 'p', 'ul', 'ol', 'li', 'dl', 'table', 'tr', 'h1', 'h2', 'h3', 'h4', 'blockquote'];
        foreach ($el->childNodes as $c) {
            if ($c instanceof DOMElement && in_array(strtolower($c->tagName), $blockTags, true)) {
                return true;
            }
        }

        return false;
    }

    /**
     * @param  array{title: string, summary: string, content: string, word_count: int, content_hash: string}  $parsed
     * @return array{action: 'created'|'updated'|'unchanged', article: ChatKbArticle}
     */
    private function upsertScannedArticle(
        Organization $org,
        ?User $actor,
        ChatKbScan $scan,
        ?int $websiteId,
        string $url,
        array $parsed,
        string $defaultCategory,
        bool $autoPublish,
        bool $isPublic,
        bool $aiSummarize
    ): array {
        $existingQuery = ChatKbArticle::withoutGlobalScopes()
            ->where('org_id', $org->id)
            ->where('source_url', $url);

        if ($websiteId !== null) {
            $existingQuery->where(function ($q) use ($websiteId) {
                $q->where('website_id', $websiteId)->orWhereNull('website_id');
            });
        }

        /** @var ChatKbArticle|null $existing */
        $existing = $existingQuery->first();

        if ($existing && $existing->content_hash === $parsed['content_hash']) {
            $existing->update([
                'website_id' => $websiteId ?? $existing->website_id,
                'scan_id' => $scan->id,
                'last_scanned_at' => now(),
            ]);

            return ['action' => 'unchanged', 'article' => $existing];
        }

        $category = strtolower($defaultCategory) === 'auto'
            ? $this->inferCategory($url, $parsed['title'])
            : $defaultCategory;

        $summary = $parsed['summary'];
        if ($aiSummarize) {
            $aiRes = $this->ai->promptForWorkspace(
                $org,
                'Summarize this webpage in 1-2 crisp sentences for a customer support knowledge base. Plain text only.',
                "Title: {$parsed['title']}\nURL: {$url}\n\n".Str::limit($parsed['content'], 3000)
            );
            if ($aiRes['ok'] && ! empty($aiRes['content'])) {
                $summary = trim((string) $aiRes['content']);
            }
        }

        $contentWithSource = $parsed['content']."\n\n---\nSource URL: {$url}";

        if ($existing) {
            $existing->update([
                'website_id' => $websiteId ?? $existing->website_id,
                'source_type' => 'website_scan',
                'title' => Str::limit($parsed['title'], 195, ''),
                'category' => Str::limit($category, 75, ''),
                'summary' => Str::limit($summary, 490, '') ?: null,
                'content' => $contentWithSource,
                'content_hash' => $parsed['content_hash'],
                'word_count' => $parsed['word_count'],
                'scan_id' => $scan->id,
                'last_scanned_at' => now(),
            ]);

            return ['action' => 'updated', 'article' => $existing];
        }

        $article = ChatKbArticle::withoutGlobalScopes()->create([
            'org_id' => $org->id,
            'website_id' => $websiteId,
            'created_by' => $actor?->id,
            'source_type' => 'website_scan',
            'source_url' => $url,
            'title' => Str::limit($parsed['title'], 195, ''),
            'slug' => (Str::slug($parsed['title']) ?: 'page').'-'.Str::lower(Str::random(5)),
            'category' => Str::limit($category, 75, ''),
            'summary' => Str::limit($summary, 490, '') ?: null,
            'content' => $contentWithSource,
            'content_hash' => $parsed['content_hash'],
            'word_count' => $parsed['word_count'],
            'status' => $autoPublish ? 'published' : 'draft',
            'is_public' => $isPublic,
            'scan_id' => $scan->id,
            'last_scanned_at' => now(),
        ]);

        return ['action' => 'created', 'article' => $article];
    }

    private function inferCategory(string $url, string $title): string
    {
        $hay = strtolower($url.' '.$title);
        if (preg_match('/\b(price|pricing|plan|plans|billing|subscription|quote)\b/', $hay)) {
            return 'Pricing & Plans';
        }
        if (preg_match('/\b(faq|help|support|troubleshoot|question|how-to)\b/', $hay)) {
            return 'FAQ & Help';
        }
        if (preg_match('/\b(doc|docs|documentation|api|developer|guide|setup|install)\b/', $hay)) {
            return 'Documentation';
        }
        if (preg_match('/\b(feature|features|product|products|solution|service|services|platform)\b/', $hay)) {
            return 'Products & Services';
        }
        if (preg_match('/\b(refund|return|shipping|privacy|terms|legal|policy|security|gdpr)\b/', $hay)) {
            return 'Policies & Legal';
        }
        if (preg_match('/\b(about|contact|company|team|career|location)\b/', $hay)) {
            return 'Company & Contact';
        }

        return 'Website Pages';
    }

    /**
     * @param  list<string>  $queue
     */
    private function prioritizeQueue(array &$queue, string $startUrl): void
    {
        $normStart = $this->normalizeUrl($startUrl);
        usort($queue, function (string $a, string $b) use ($normStart): int {
            if ($a === $normStart) {
                return -1;
            }
            if ($b === $normStart) {
                return 1;
            }

            return $this->urlPriorityScore($b) <=> $this->urlPriorityScore($a);
        });
    }

    private function urlPriorityScore(string $url): int
    {
        $path = strtolower((string) parse_url($url, PHP_URL_PATH));
        if ($path === '' || $path === '/') {
            return 100;
        }
        $score = max(0, 30 - substr_count(trim($path, '/'), '/') * 5);
        foreach (self::PRIORITY_KEYWORDS as $kw) {
            if (str_contains($path, $kw)) {
                $score += 25;
            }
        }

        return $score;
    }

    private function shouldSkipUrl(string $url): bool
    {
        $path = (string) parse_url($url, PHP_URL_PATH);
        foreach (self::SKIP_PATH_PATTERNS as $pattern) {
            if (preg_match($pattern, $path)) {
                return true;
            }
        }

        $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
        if ($ext !== '' && in_array($ext, self::SKIP_EXTENSIONS, true)) {
            return true;
        }

        return false;
    }

    private function normalizeUrl(string $url): ?string
    {
        $parts = parse_url(trim($url));
        if (! is_array($parts) || empty($parts['scheme']) || empty($parts['host'])) {
            return null;
        }

        $scheme = strtolower($parts['scheme']);
        if (! in_array($scheme, ['http', 'https'], true)) {
            return null;
        }

        $host = strtolower($parts['host']);
        $port = isset($parts['port']) && ! in_array((int) $parts['port'], [80, 443], true)
            ? ':'.$parts['port']
            : '';
        $path = $parts['path'] ?? '/';
        $path = preg_replace('#/+#', '/', $path) ?: '/';
        if ($path !== '/' && str_ends_with($path, '/')) {
            $path = rtrim($path, '/');
        }

        // Strip common tracking query params while preserving meaningful query keys
        $queryStr = '';
        if (! empty($parts['query'])) {
            parse_str($parts['query'], $qParams);
            foreach (array_keys($qParams) as $k) {
                if (preg_match('/^(utm_|fbclid|gclid|msclkid|mc_|_ga)/i', (string) $k)) {
                    unset($qParams[$k]);
                }
            }
            if ($qParams !== []) {
                ksort($qParams);
                $queryStr = '?'.http_build_query($qParams);
            }
        }

        return "{$scheme}://{$host}{$port}{$path}{$queryStr}";
    }

    private function resolveRelativeUrl(string $href, string $baseUrl): ?string
    {
        if (preg_match('#^https?://#i', $href)) {
            return $href;
        }
        $base = parse_url($baseUrl);
        if (! is_array($base) || empty($base['scheme']) || empty($base['host'])) {
            return null;
        }
        $origin = strtolower($base['scheme']).'://'.strtolower($base['host']).(isset($base['port']) ? ':'.$base['port'] : '');
        if (str_starts_with($href, '//')) {
            return strtolower($base['scheme']).':'.$href;
        }
        if (str_starts_with($href, '/')) {
            return $origin.$href;
        }

        $basePath = $base['path'] ?? '/';
        $dir = preg_replace('#/[^/]*$#', '/', $basePath) ?: '/';

        return $origin.$dir.$href;
    }

    private function registrableHost(string $host): string
    {
        return preg_replace('/^www\./i', '', strtolower(trim($host))) ?: '';
    }

    private function originRoot(string $url): string
    {
        $parts = parse_url($url);
        $scheme = strtolower((string) ($parts['scheme'] ?? 'https'));
        $host = strtolower((string) ($parts['host'] ?? ''));
        $port = isset($parts['port']) ? ':'.$parts['port'] : '';

        return "{$scheme}://{$host}{$port}";
    }

    private function cleanInlineText(string $text): string
    {
        $decoded = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');

        return trim(preg_replace('/\s+/u', ' ', $decoded) ?? '');
    }

    private function fallbackTitleFromUrl(string $url): string
    {
        $path = trim((string) parse_url($url, PHP_URL_PATH), '/');
        if ($path === '') {
            return ucfirst($this->registrableHost((string) parse_url($url, PHP_URL_HOST))).' — Home';
        }
        $last = basename($path);

        return Str::headline(preg_replace('/\.[a-z0-9]+$/i', '', $last) ?: $last);
    }
}
