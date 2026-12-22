<?php

namespace App\Http\Controllers;

use App\Models\Contact;
use App\Models\Deal;
use App\Models\FileAttachment;
use App\Models\LeadForm;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\WebsitePage;
use App\Models\WorkspaceDomain;
use App\Services\AiService;
use App\Services\AuditService;
use App\Services\CloudflareService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class WebsitePageController extends Controller
{
    public function landingPagesIndex(): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);

        $pages = WebsitePage::query()
            ->where('org_id', $org->id)
            ->where('is_platform_page', false)
            ->with(['leadForm:id,name,slug', 'assignee:id,name,email,avatar_color'])
            ->latest('updated_at')
            ->get();

        $totalViews = (int) $pages->sum('views_count');
        $totalConversions = (int) $pages->sum('conversions_count');

        $leadForms = LeadForm::query()
            ->select(['id', 'name', 'slug', 'active'])
            ->orderBy('name')
            ->get();

        $members = $org->users()
            ->select(['users.id', 'users.name', 'users.email', 'users.avatar_color'])
            ->orderBy('users.name')
            ->get();

        $modules = $org->resolvedModuleSetup()['modules'] ?? [];
        $builderEnabled = ! in_array('page_builder', PlatformSetting::hiddenModules(), true)
            && ($modules['page_builder'] ?? true);

        return Inertia::render('WebsitePages/LandingPagesIndex', [
            'pages' => $pages,
            'summary' => [
                'total' => $pages->count(),
                'published' => $pages->where('status', WebsitePage::STATUS_PUBLISHED)->count(),
                'views' => $totalViews,
                'conversions' => $totalConversions,
                'conversion_rate' => $totalViews > 0 ? round(($totalConversions / $totalViews) * 100, 1) : 0.0,
            ],
            'leadForms' => $leadForms,
            'members' => $members,
            'builderEnabled' => $builderEnabled,
        ]);
    }

    public function pageBuilderIndex(): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);

        $pages = WebsitePage::query()
            ->where('org_id', $org->id)
            ->where('is_platform_page', false)
            ->with(['leadForm:id,name,slug', 'assignee:id,name,email,avatar_color'])
            ->latest('updated_at')
            ->get();

        $leadForms = LeadForm::query()
            ->select(['id', 'name', 'slug', 'active'])
            ->orderBy('name')
            ->get();

        return Inertia::render('WebsitePages/PageBuilderIndex', [
            'pages' => $pages,
            'leadForms' => $leadForms,
        ]);
    }

    public function editor(WebsitePage $websitePage): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org || $websitePage->org_id !== $org->id || $websitePage->is_platform_page, 404);

        $leadForms = LeadForm::query()
            ->select(['id', 'name', 'slug', 'active', 'fields'])
            ->orderBy('name')
            ->get();

        $members = $org->users()
            ->select(['users.id', 'users.name', 'users.email', 'users.avatar_color'])
            ->orderBy('users.name')
            ->get();

        return Inertia::render('WebsitePages/Builder', [
            'page' => $websitePage,
            'leadForms' => $leadForms,
            'members' => $members,
            'backHref' => $websitePage->page_type === WebsitePage::TYPE_WEBSITE
                ? '/page-builder'
                : '/landing-pages',
        ]);
    }

    public function store(Request $request, AuditService $audit): RedirectResponse|JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'slug' => ['nullable', 'string', 'max:160'],
            'page_type' => ['nullable', Rule::in([WebsitePage::TYPE_LANDING, WebsitePage::TYPE_WEBSITE])],
            'template_key' => ['nullable', 'string', 'max:60'],
            'blocks' => ['nullable', 'array'],
            'theme' => ['nullable', 'array'],
            'seo' => ['nullable', 'array'],
            'status' => ['nullable', Rule::in([WebsitePage::STATUS_DRAFT, WebsitePage::STATUS_PUBLISHED])],
            'lead_form_id' => ['nullable', 'integer', Rule::exists('lead_forms', 'id')->where('org_id', $org->id)],
            'assign_to_id' => ['nullable', 'integer', Rule::exists('organization_user', 'user_id')->where('org_id', $org->id)],
            'create_deal_on_submit' => ['sometimes', 'boolean'],
            'open_builder' => ['sometimes', 'boolean'],
        ]);

        $slug = $this->generateUniqueSlug($validated['slug'] ?? $validated['title']);
        $status = $validated['status'] ?? WebsitePage::STATUS_DRAFT;
        $blocks = ! empty($validated['blocks']) && is_array($validated['blocks'])
            ? array_values($validated['blocks'])
            : WebsitePage::defaultSaaSBlocks($org->name);

        $page = WebsitePage::query()->create([
            'org_id' => $org->id,
            'is_platform_page' => false,
            'page_type' => $validated['page_type'] ?? WebsitePage::TYPE_LANDING,
            'title' => trim($validated['title']),
            'slug' => $slug,
            'status' => $status,
            'template_key' => $validated['template_key'] ?? 'saas_launch',
            'blocks' => $blocks,
            'theme' => array_merge(WebsitePage::defaultTheme(), $validated['theme'] ?? []),
            'seo' => $validated['seo'] ?? [
                'meta_title' => trim($validated['title']),
                'meta_description' => '',
            ],
            'lead_form_id' => $validated['lead_form_id'] ?? null,
            'assign_to_id' => $validated['assign_to_id'] ?? $request->user()?->id,
            'create_deal_on_submit' => (bool) ($validated['create_deal_on_submit'] ?? false),
            'published_at' => $status === WebsitePage::STATUS_PUBLISHED ? now() : null,
            'created_by' => $request->user()?->id,
        ]);

        $audit->record('website_page.created', 'website_page', $page->id, [
            'title' => $page->title,
            'slug' => $page->slug,
            'page_type' => $page->page_type,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'page' => $page,
                'message' => "Page \"{$page->title}\" created.",
            ], 201);
        }

        $modules = $org->resolvedModuleSetup()['modules'] ?? [];
        $builderAvailable = ! in_array('page_builder', PlatformSetting::hiddenModules(), true)
            && ($modules['page_builder'] ?? true);

        if ($request->boolean('open_builder', true) && $builderAvailable) {
            return redirect()->route('page-builder.editor', $page->id)
                ->with('success', "Page \"{$page->title}\" created. Customize your blocks below!");
        }

        return redirect()->back()->with('success', "Page \"{$page->title}\" created.");
    }

    public function update(Request $request, WebsitePage $websitePage, AuditService $audit): RedirectResponse|JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org || $websitePage->org_id !== $org->id || $websitePage->is_platform_page, 404);

        if ($request->filled('slug')) {
            $request->merge([
                'slug' => Str::slug((string) $request->input('slug')) ?: $websitePage->slug,
            ]);
        }

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'slug' => [
                'sometimes',
                'required',
                'string',
                'max:160',
                Rule::unique('website_pages', 'slug')->ignore($websitePage->id),
            ],
            'page_type' => ['sometimes', Rule::in([WebsitePage::TYPE_LANDING, WebsitePage::TYPE_WEBSITE])],
            'status' => ['sometimes', Rule::in([WebsitePage::STATUS_DRAFT, WebsitePage::STATUS_PUBLISHED])],
            'blocks' => ['present', 'array'],
            'theme' => ['nullable', 'array'],
            'seo' => ['nullable', 'array'],
            'lead_form_id' => ['nullable', 'integer', Rule::exists('lead_forms', 'id')->where('org_id', $org->id)],
            'assign_to_id' => ['nullable', 'integer', Rule::exists('organization_user', 'user_id')->where('org_id', $org->id)],
            'create_deal_on_submit' => ['sometimes', 'boolean'],
        ]);

        $nextStatus = $validated['status'] ?? $websitePage->status;
        $publishedAt = $websitePage->published_at;
        if ($nextStatus === WebsitePage::STATUS_PUBLISHED && ! $publishedAt) {
            $publishedAt = now();
        }

        $websitePage->update([
            'title' => trim($validated['title']),
            'slug' => $validated['slug'] ?? $websitePage->slug,
            'page_type' => $validated['page_type'] ?? $websitePage->page_type,
            'status' => $nextStatus,
            'blocks' => array_values($validated['blocks']),
            'theme' => array_merge(WebsitePage::defaultTheme(), $websitePage->theme ?? [], $validated['theme'] ?? []),
            'seo' => array_merge($websitePage->seo ?? [], $validated['seo'] ?? []),
            'lead_form_id' => array_key_exists('lead_form_id', $validated) ? $validated['lead_form_id'] : $websitePage->lead_form_id,
            'assign_to_id' => array_key_exists('assign_to_id', $validated) ? $validated['assign_to_id'] : $websitePage->assign_to_id,
            'create_deal_on_submit' => array_key_exists('create_deal_on_submit', $validated)
                ? (bool) $validated['create_deal_on_submit']
                : $websitePage->create_deal_on_submit,
            'published_at' => $publishedAt,
        ]);

        $audit->record('website_page.updated', 'website_page', $websitePage->id, [
            'title' => $websitePage->title,
            'status' => $websitePage->status,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'page' => $websitePage->fresh(),
                'message' => 'Page saved successfully.',
            ]);
        }

        return redirect()->back()->with('success', 'Page saved successfully.');
    }

    public function togglePublish(Request $request, WebsitePage $websitePage, AuditService $audit): RedirectResponse|JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org || $websitePage->org_id !== $org->id || $websitePage->is_platform_page, 404);

        $publishing = $websitePage->status !== WebsitePage::STATUS_PUBLISHED;
        $websitePage->update([
            'status' => $publishing ? WebsitePage::STATUS_PUBLISHED : WebsitePage::STATUS_DRAFT,
            'published_at' => $publishing ? ($websitePage->published_at ?? now()) : $websitePage->published_at,
        ]);

        $audit->record('website_page.status_changed', 'website_page', $websitePage->id, [
            'status' => $websitePage->status,
        ]);

        $msg = $publishing ? "Page \"{$websitePage->title}\" is now live!" : "Page \"{$websitePage->title}\" unpublished to draft.";

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'page' => $websitePage->fresh(),
                'message' => $msg,
            ]);
        }

        return redirect()->back()->with('success', $msg);
    }

    public function duplicate(Request $request, WebsitePage $websitePage, AuditService $audit): RedirectResponse|JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org || $websitePage->org_id !== $org->id || $websitePage->is_platform_page, 404);

        $copyTitle = $websitePage->title.' (Copy)';
        $copy = WebsitePage::query()->create([
            'org_id' => $org->id,
            'is_platform_page' => false,
            'page_type' => $websitePage->page_type,
            'title' => $copyTitle,
            'slug' => $this->generateUniqueSlug($copyTitle),
            'status' => WebsitePage::STATUS_DRAFT,
            'template_key' => $websitePage->template_key,
            'blocks' => $websitePage->blocks ?? [],
            'theme' => $websitePage->theme ?? WebsitePage::defaultTheme(),
            'seo' => $websitePage->seo ?? [],
            'lead_form_id' => $websitePage->lead_form_id,
            'assign_to_id' => $websitePage->assign_to_id,
            'create_deal_on_submit' => $websitePage->create_deal_on_submit,
            'created_by' => $request->user()?->id,
        ]);

        $audit->record('website_page.duplicated', 'website_page', $copy->id, [
            'source_id' => $websitePage->id,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'page' => $copy,
                'message' => "Duplicated \"{$websitePage->title}\".",
            ], 201);
        }

        return redirect()->back()->with('success', "Duplicated \"{$websitePage->title}\".");
    }

    public function connectCustomDomain(
        Request $request,
        WebsitePage $websitePage,
        CloudflareService $cloudflare,
        AuditService $audit,
    ): JsonResponse|RedirectResponse {
        $org = TenantContext::organization();
        abort_if(! $org || $websitePage->org_id !== $org->id || $websitePage->is_platform_page, 404);

        $raw = strtolower(trim((string) $request->input('custom_domain', '')));
        $raw = preg_replace('#^https?://#', '', $raw) ?? $raw;
        $raw = rtrim(explode('/', $raw)[0], '.');
        $request->merge(['custom_domain' => $raw]);

        $validated = $request->validate([
            'custom_domain' => [
                'required',
                'string',
                'max:253',
                'regex:/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/',
                Rule::unique('website_pages', 'custom_domain')->ignore($websitePage->id),
            ],
        ], [
            'custom_domain.regex' => 'Enter a valid domain or subdomain (e.g. offer.yourdomain.com or www.yourbrand.com).',
        ]);

        $hostname = $validated['custom_domain'];

        if (
            WorkspaceDomain::query()->where('domain', $hostname)->exists()
            || Organization::query()->where('custom_domain', $hostname)->exists()
        ) {
            return response()->json([
                'message' => "The domain \"{$hostname}\" is already assigned to a workspace.",
                'errors' => ['custom_domain' => ["The domain \"{$hostname}\" is already assigned to a workspace."]],
            ], 422);
        }

        $cfConfig = $cloudflare->config();
        $appHost = (string) parse_url((string) config('app.url'), PHP_URL_HOST);
        $cnameTarget = trim((string) ($cfConfig['cname_target'] ?? '')) ?: ($appHost !== '' && $appHost !== 'localhost' ? $appHost : 'cname.modrixcrm.io');
        $txtToken = 'modrix-page-'.Str::lower(Str::random(20));

        $websitePage->update([
            'custom_domain' => $hostname,
            'domain_status' => 'pending_dns',
            'domain_cname_target' => $cnameTarget,
            'domain_txt_token' => $txtToken,
            'domain_verified_at' => null,
            'domain_last_checked_at' => now(),
        ]);

        $audit->record('website_page.domain_connected', 'website_page', $websitePage->id, [
            'custom_domain' => $hostname,
        ]);

        $fresh = $websitePage->fresh();

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'page' => $fresh,
                'message' => "Custom domain {$hostname} attached. Add the CNAME / TXT records below and click Verify DNS.",
            ]);
        }

        return redirect()->back()->with('success', "Custom domain {$hostname} attached. Configure DNS to activate.");
    }

    public function verifyCustomDomain(
        Request $request,
        WebsitePage $websitePage,
        AuditService $audit,
    ): JsonResponse|RedirectResponse {
        $org = TenantContext::organization();
        abort_if(! $org || $websitePage->org_id !== $org->id || $websitePage->is_platform_page, 404);

        if (! $websitePage->custom_domain) {
            return response()->json(['message' => 'No custom domain is configured on this page.'], 422);
        }

        $hostname = $websitePage->custom_domain;
        $expectedCname = strtolower((string) $websitePage->domain_cname_target);
        $expectedTxt = (string) $websitePage->domain_txt_token;

        $verified = false;

        // Live DNS CNAME / TXT lookup when running in production or real network
        if (function_exists('dns_get_record')) {
            $cnameRecords = @dns_get_record($hostname, DNS_CNAME) ?: [];
            foreach ($cnameRecords as $rec) {
                $target = strtolower(rtrim((string) ($rec['target'] ?? ''), '.'));
                if ($target !== '' && $target === $expectedCname) {
                    $verified = true;
                    break;
                }
            }

            if (! $verified && $expectedTxt !== '') {
                $txtHost = "_modrix-verify.{$hostname}";
                $txtRecords = array_merge(
                    @dns_get_record($txtHost, DNS_TXT) ?: [],
                    @dns_get_record($hostname, DNS_TXT) ?: [],
                );
                foreach ($txtRecords as $rec) {
                    $txt = (string) ($rec['txt'] ?? '');
                    if ($txt !== '' && str_contains($txt, $expectedTxt)) {
                        $verified = true;
                        break;
                    }
                }
            }
        }

        // Allow sandbox / local confirmation when confirm_dns=true (mirrors WorkspaceDomainController)
        if (! $verified && $request->boolean('confirm_dns')) {
            $verified = true;
        }

        $websitePage->update([
            'domain_status' => $verified ? 'active' : 'pending_dns',
            'domain_last_checked_at' => now(),
            'domain_verified_at' => $verified ? ($websitePage->domain_verified_at ?? now()) : null,
        ]);

        if ($verified) {
            $audit->record('website_page.domain_verified', 'website_page', $websitePage->id, [
                'custom_domain' => $hostname,
            ]);
        }

        $fresh = $websitePage->fresh();
        $msg = $verified
            ? "Custom domain {$hostname} is verified and active!"
            : "DNS records for {$hostname} were not detected yet. Ensure your CNAME points to {$websitePage->domain_cname_target} (or check 'Confirm DNS configured' in sandbox/local mode).";

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'verified' => $verified,
                'page' => $fresh,
                'message' => $msg,
            ], $verified ? 200 : 422);
        }

        return redirect()->back()->with($verified ? 'success' : 'error', $msg);
    }

    public function disconnectCustomDomain(
        Request $request,
        WebsitePage $websitePage,
        AuditService $audit,
    ): JsonResponse|RedirectResponse {
        $org = TenantContext::organization();
        abort_if(! $org || $websitePage->org_id !== $org->id || $websitePage->is_platform_page, 404);

        $old = $websitePage->custom_domain;

        $websitePage->update([
            'custom_domain' => null,
            'domain_status' => null,
            'domain_cname_target' => null,
            'domain_txt_token' => null,
            'domain_verified_at' => null,
            'domain_last_checked_at' => null,
        ]);

        $audit->record('website_page.domain_disconnected', 'website_page', $websitePage->id, [
            'custom_domain' => $old,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'page' => $websitePage->fresh(),
                'message' => "Custom domain {$old} disconnected.",
            ]);
        }

        return redirect()->back()->with('success', "Custom domain {$old} disconnected.");
    }

    public function destroy(Request $request, WebsitePage $websitePage, AuditService $audit): RedirectResponse|JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org || $websitePage->org_id !== $org->id || $websitePage->is_platform_page, 404);

        $title = $websitePage->title;
        $id = $websitePage->id;
        $websitePage->delete();

        $audit->record('website_page.deleted', 'website_page', $id, ['title' => $title]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'deleted_id' => $id,
                'message' => "Deleted \"{$title}\".",
            ]);
        }

        return redirect()->back()->with('success', "Deleted \"{$title}\".");
    }

    /**
     * Viewers may look at the media library but not change anything.
     */
    private function denyViewers(): void
    {
        abort_if(TenantContext::role() === 'viewer', 403, 'Viewers cannot edit pages.');
    }

    /**
     * Image files the page builder may offer. A workspace gets its own folder.
     * Older uploads all went into the shared platform folder, so from there it
     * only gets images its own pages use; the rest may be another customer's.
     *
     * @return list<string>
     */
    private function builderImagePaths(?Organization $org): array
    {
        $disk = Storage::disk('public');
        $shared = $disk->files('page-builder');

        if (! $org) {
            return $shared;
        }

        $usedByOrg = WebsitePage::query()
            ->where('org_id', $org->id)
            ->get(['id', 'blocks', 'theme', 'seo'])
            ->map(fn (WebsitePage $page): string => (string) json_encode([$page->blocks, $page->theme, $page->seo]))
            ->implode(' ');

        return array_merge(
            $disk->files("page-builder/org_{$org->id}"),
            array_values(array_filter($shared, fn (string $path): bool => str_contains($usedByOrg, basename($path)))),
        );
    }

    public function uploadMedia(Request $request): JsonResponse
    {
        $this->denyViewers();

        $request->validate([
            'file' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,gif,ico', 'max:8192'],
        ]);

        $file = $request->file('file');
        $ext = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: 'png');
        $org = TenantContext::organization();
        $dir = $org ? "page-builder/org_{$org->id}" : 'page-builder';
        $filename = 'pb-'.Str::lower(Str::random(12)).".{$ext}";
        $stored = Storage::disk('public')->putFileAs($dir, $file, $filename);

        return response()->json([
            'url' => '/storage/'.ltrim((string) $stored, '/'),
            'name' => $file->getClientOriginalName() ?: $filename,
        ]);
    }

    public function mediaLibrary(Request $request): JsonResponse
    {
        $org = TenantContext::organization();
        $publicItems = [];

        foreach ($this->builderImagePaths($org) as $path) {
            $ext = strtolower((string) pathinfo($path, PATHINFO_EXTENSION));
            if (! in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'], true)) {
                continue;
            }
            $publicItems[] = [
                'id' => 'pub_'.md5($path),
                'name' => basename($path),
                'url' => '/storage/'.ltrim($path, '/'),
                'source' => 'uploaded',
            ];
        }

        $workspaceItems = [];
        if ($org) {
            $attachments = FileAttachment::query()
                ->where('org_id', $org->id)
                ->where('category', 'photo')
                ->latest('id')
                ->limit(48)
                ->get(['id', 'original_name', 'folder', 'size_bytes']);

            foreach ($attachments as $att) {
                $workspaceItems[] = [
                    'id' => $att->id,
                    'name' => $att->original_name,
                    'folder' => $att->folder ?: 'General',
                    'readable_size' => $att->readable_size,
                    'source' => 'workspace_library',
                ];
            }
        }

        return response()->json([
            'uploaded' => array_slice($publicItems, 0, 48),
            'workspace' => $workspaceItems,
        ]);
    }

    public function importWorkspaceMedia(Request $request, int $fileAttachment): JsonResponse
    {
        $this->denyViewers();

        $org = TenantContext::organization();
        abort_if(! $org, 403);

        $att = FileAttachment::query()
            ->where('org_id', $org->id)
            ->findOrFail($fileAttachment);

        if (! Storage::disk('local')->exists($att->stored_path)) {
            return response()->json(['message' => 'Source media file not found on disk.'], 404);
        }

        $ext = strtolower((string) pathinfo($att->original_name, PATHINFO_EXTENSION)) ?: 'png';
        if (! in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'], true)) {
            return response()->json(['message' => 'Only image files can be embedded on public pages.'], 422);
        }

        $targetPath = "page-builder/org_{$org->id}/lib-{$att->id}-".Str::slug(pathinfo($att->original_name, PATHINFO_FILENAME)).".{$ext}";
        if (! Storage::disk('public')->exists($targetPath)) {
            $contents = Storage::disk('local')->get($att->stored_path);
            Storage::disk('public')->put($targetPath, $contents);
        }

        return response()->json([
            'url' => '/storage/'.$targetPath,
            'name' => $att->original_name,
        ]);
    }

    public function aiGenerate(Request $request, AiService $ai): JsonResponse
    {
        $this->denyViewers();

        $validated = $request->validate([
            'mode' => ['required', 'in:full_page,rewrite_block'],
            'prompt' => ['nullable', 'string', 'max:2000'],
            'industry' => ['nullable', 'string', 'max:60'],
            'goal' => ['nullable', 'string', 'max:60'],
            'tone' => ['nullable', 'string', 'max:80'],
            'brand_name' => ['nullable', 'string', 'max:120'],
            'block_type' => ['nullable', 'string', 'max:60'],
            'current_props' => ['nullable', 'array'],
            'instruction' => ['nullable', 'string', 'max:800'],
        ]);

        $org = TenantContext::organization();
        $result = $ai->generateWebsitePageContent($org, $validated);

        return response()->json($result);
    }

    public function publicShow(Request $request, string $slug): Response
    {
        if (in_array('landing_pages', PlatformSetting::hiddenModules(), true)) {
            abort(404);
        }

        $page = WebsitePage::query()
            ->where('slug', $slug)
            ->where('is_platform_page', false)
            ->firstOrFail();

        $canPreviewDraft = $request->user()
            && $page->org_id
            && $request->user()->organizations()->where('organizations.id', $page->org_id)->exists();

        if ($page->status !== WebsitePage::STATUS_PUBLISHED && ! $canPreviewDraft) {
            abort(404);
        }

        if ($page->status === WebsitePage::STATUS_PUBLISHED && ! $request->boolean('preview')) {
            $page->increment('views_count');
        }

        $org = $page->org_id ? Organization::query()->find($page->org_id) : null;
        if ($org) {
            $modules = $org->resolvedModuleSetup()['modules'] ?? [];
            if (array_key_exists('landing_pages', $modules) && ! $modules['landing_pages']) {
                abort(404);
            }
        }

        $leadForms = $page->org_id
            ? LeadForm::withoutGlobalScopes()
                ->where('org_id', $page->org_id)
                ->where('active', true)
                ->get(['id', 'name', 'slug', 'active', 'fields'])
            : [];

        return Inertia::render('WebsitePages/PublicShow', [
            'page' => $page,
            'leadForms' => $leadForms,
            'isPlatformLanding' => false,
            'isPreview' => $page->status !== WebsitePage::STATUS_PUBLISHED || $request->boolean('preview'),
            'plans' => [],
        ]);
    }

    public function publicSubmit(Request $request, string $slug): JsonResponse
    {
        $page = WebsitePage::query()->where('slug', $slug)->firstOrFail();

        if ($page->status !== WebsitePage::STATUS_PUBLISHED) {
            abort(404);
        }

        $isNewsletter = $request->input('source_block') === 'newsletter';

        $validated = $request->validate([
            'name' => [$isNewsletter ? 'nullable' : 'required', 'string', 'max:160'],
            'email' => ['required', 'email', 'max:190'],
            'phone' => ['nullable', 'string', 'max:60'],
            'company' => ['nullable', 'string', 'max:160'],
            'message' => ['nullable', 'string', 'max:2000'],
            'source_block' => ['nullable', 'string', 'max:60'],
            'lead_form_id' => ['nullable', 'integer'],
            'custom_fields' => ['nullable', 'array'],
            'deal_value' => ['nullable', 'numeric', 'min:0'],
            'lead_tag' => ['nullable', 'string', 'max:60'],
        ]);

        $emailClean = strtolower(trim($validated['email']));
        $resolvedName = trim((string) ($validated['name'] ?? ''));
        if ($resolvedName === '') {
            $localPart = explode('@', $emailClean)[0] ?? 'Subscriber';
            $resolvedName = ucwords(str_replace(['.', '_', '-'], ' ', $localPart)) ?: 'Subscriber';
        }

        $orgId = $page->org_id ?: Organization::query()->orderBy('id')->value('id');

        if ($orgId) {
            $org = Organization::query()->find($orgId);
            if ($org) {
                TenantContext::set($org, 'owner');

                $linkedForm = null;
                $formId = $validated['lead_form_id'] ?? $page->lead_form_id;
                if ($formId) {
                    $linkedForm = LeadForm::withoutGlobalScopes()
                        ->where('org_id', $org->id)
                        ->find((int) $formId);
                }

                $contact = Contact::withoutGlobalScopes()
                    ->where('org_id', $org->id)
                    ->where('email', $emailClean)
                    ->first();

                $customSummary = '';
                if (! empty($validated['custom_fields']) && is_array($validated['custom_fields'])) {
                    $pairs = [];
                    foreach ($validated['custom_fields'] as $k => $v) {
                        if (is_scalar($v) && trim((string) $v) !== '') {
                            $pairs[] = ucfirst(str_replace('_', ' ', (string) $k)).': '.trim((string) $v);
                        }
                    }
                    if (! empty($pairs)) {
                        $customSummary = ' ['.implode(' | ', $pairs).']';
                    }
                }

                $sourceLabel = $isNewsletter
                    ? "Subscribed via Newsletter Block on \"{$page->title}\""
                    : ($linkedForm
                        ? "Submitted Form \"{$linkedForm->name}\" on Page \"{$page->title}\""
                        : "Submitted via Landing Page \"{$page->title}\"");

                $notesLine = trim(
                    $sourceLabel
                    .(! empty($validated['company']) ? " (Company: {$validated['company']})" : '')
                    .(! empty($validated['message']) ? ": {$validated['message']}" : '')
                    .$customSummary
                );

                $ownerId = $linkedForm?->assign_to_id ?: $page->assign_to_id;

                $companyName = trim((string) ($validated['company'] ?? '')) ?: null;
                $estimatedValue = isset($validated['deal_value']) ? (float) $validated['deal_value'] : null;

                if ($contact) {
                    $existingNotes = trim((string) $contact->notes);
                    $contact->update([
                        'phone' => $contact->phone ?: ($validated['phone'] ?? null),
                        'company_name' => $contact->company_name ?: $companyName,
                        'notes' => $existingNotes !== '' ? $existingNotes."\n".$notesLine : $notesLine,
                        'last_contacted_at' => now(),
                    ]);
                } else {
                    $tags = array_filter([
                        $isNewsletter ? 'newsletter' : 'landing-page',
                        Str::slug($page->title),
                        ! empty($validated['lead_tag']) ? Str::slug($validated['lead_tag']) : null,
                    ]);
                    $contact = Contact::query()->create([
                        'org_id' => $org->id,
                        'is_lead' => true,
                        'source' => 'web_form',
                        'owner_id' => $ownerId,
                        'name' => $resolvedName,
                        'email' => $emailClean,
                        'phone' => $validated['phone'] ?? null,
                        'company_name' => $companyName,
                        'estimated_value' => $estimatedValue,
                        'lead_status' => $linkedForm?->default_lead_status ?: 'new',
                        'lead_score' => $isNewsletter ? 45 : 65,
                        'tags' => array_values(array_unique($tags)),
                        'notes' => $notesLine,
                        'last_contacted_at' => now(),
                    ]);
                }

                if ($linkedForm) {
                    $linkedForm->increment('submissions_count');
                    $linkedForm->update(['last_submitted_at' => now()]);
                }

                $shouldCreateDeal = ! $isNewsletter && ($page->create_deal_on_submit || ($linkedForm && $linkedForm->create_deal));
                if ($shouldCreateDeal) {
                    Deal::query()->create([
                        'org_id' => $org->id,
                        'contact_id' => $contact->id,
                        'owner_id' => $ownerId,
                        'title' => "{$contact->name} — {$page->title}",
                        'value' => isset($validated['deal_value']) ? (float) $validated['deal_value'] : 0,
                        'stage' => $linkedForm?->default_deal_stage ?: 'lead',
                        'probability' => 20,
                        'expected_close_date' => now()->addDays(30)->toDateString(),
                        'notes' => $notesLine,
                    ]);
                }

                TenantContext::clear();
            }
        }

        $page->increment('conversions_count');

        return response()->json([
            'ok' => true,
            'message' => $isNewsletter
                ? 'You are subscribed! Thank you for joining.'
                : 'Thank you! Your submission has been received.',
        ]);
    }

    private function generateUniqueSlug(string $base): string
    {
        $baseSlug = Str::slug($base) ?: 'page';
        $slug = $baseSlug;
        $attempt = 0;

        while (WebsitePage::query()->where('slug', $slug)->exists()) {
            $attempt++;
            $slug = "{$baseSlug}-".Str::lower(Str::random(4));
            if ($attempt > 10) {
                $slug = "{$baseSlug}-".time();
                break;
            }
        }

        return $slug;
    }
}
