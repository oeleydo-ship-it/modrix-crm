<?php

namespace App\Services;

use App\Models\Contract;

class ContractPdfService extends PdfDocumentBuilder
{
    /**
     * Generate a valid multi-page %PDF-1.4 binary document for a Contract.
     */
    public function renderPdf(Contract $contract, string $orgName): string
    {
        $contract->loadMissing(['company', 'contact', 'deal', 'owner']);

        $pageStreams = [];
        $currentCommands = [];
        $cursorY = 750.0;
        $bottomMargin = 65.0;

        $startNewPage = function () use (&$pageStreams, &$currentCommands, &$cursorY): void {
            if (! empty($currentCommands)) {
                $pageStreams[] = implode("\n", $currentCommands);
            }
            $currentCommands = [];
            $cursorY = 755.0;
        };

        $ensureSpace = function (float $neededHeight) use (&$cursorY, $bottomMargin, $startNewPage): void {
            if ($cursorY - $neededHeight < $bottomMargin) {
                $startNewPage();
            }
        };

        // 1. Top Branded Banner on Page 1
        $currentCommands[] = '0.0 0.502 0.376 rg'; // #008060 emerald header bar
        $currentCommands[] = '50 768 512 4 re f';
        $currentCommands[] = '0.09 0.11 0.15 rg'; // Slate-900 text
        $currentCommands[] = $this->pdfText(50, 745, 'F2', 16, $orgName);
        $currentCommands[] = '0.38 0.40 0.43 rg';
        $currentCommands[] = $this->pdfText(50, 730, 'F1', 9, 'COMMERCIAL AGREEMENT & ELECTRONIC SIGNATURE RECORD');

        $statusUpper = strtoupper((string) $contract->status);
        $currentCommands[] = '0.0 0.502 0.376 rg';
        $currentCommands[] = $this->pdfTextRight(562, 745, 'F2', 13, (string) $contract->number);
        $currentCommands[] = '0.30 0.33 0.38 rg';
        $currentCommands[] = $this->pdfTextRight(562, 730, 'F2', 9, "STATUS: {$statusUpper}");

        // Title
        $cursorY = 702.0;
        $titleLines = $this->wrapText((string) $contract->title, 68);
        foreach ($titleLines as $tLine) {
            $currentCommands[] = '0.09 0.11 0.15 rg';
            $currentCommands[] = $this->pdfText(50, $cursorY, 'F2', 14, $tLine);
            $cursorY -= 18.0;
        }

        $cursorY -= 4.0;

        // 2. Summary Metadata Box
        $boxHeight = 86.0;
        $boxTop = $cursorY;
        $boxBottom = $boxTop - $boxHeight;
        $currentCommands[] = '0.965 0.97 0.975 rg';
        $currentCommands[] = sprintf('50 %.2f 512 %.2f re f', $boxBottom, $boxHeight);
        $currentCommands[] = '0.86 0.88 0.90 RG 0.75 w';
        $currentCommands[] = sprintf('50 %.2f 512 %.2f re S', $boxBottom, $boxHeight);

        $companyName = $contract->company?->name ?? 'Authorized Customer';
        $companyAddress = collect([
            $contract->company?->address ?? null,
            $contract->company?->city ?? null,
            $contract->company?->country ?? $contract->company?->location ?? null,
        ])->filter()->implode(', ');
        $contactLabel = $contract->contact
            ? $contract->contact->name.($contract->contact->email ? " ({$contract->contact->email})" : '')
            : 'Authorized Signatory';
        $valueFormatted = '$'.number_format((float) $contract->value, 2).' USD';
        $startStr = $contract->start_date?->format('M j, Y') ?? '—';
        $endStr = $contract->end_date?->format('M j, Y') ?? '—';
        $renewStr = $contract->auto_renew ? 'Auto-Renews Annually' : 'Fixed Term';
        $ownerLabel = $contract->owner?->name ?? $orgName;

        $row1Y = $boxTop - 18.0;
        $row2Y = $boxTop - 36.0;
        $row3Y = $boxTop - 54.0;
        $row4Y = $boxTop - 72.0;

        $currentCommands[] = '0.38 0.40 0.43 rg';
        $currentCommands[] = $this->pdfText(62, $row1Y, 'F2', 8.5, 'CUSTOMER:');
        $currentCommands[] = $this->pdfText(62, $row2Y, 'F2', 8.5, 'SIGNATORY:');
        $currentCommands[] = $this->pdfText(62, $row3Y, 'F2', 8.5, 'OFFICE / LOC:');
        $currentCommands[] = $this->pdfText(62, $row4Y, 'F2', 8.5, 'PROVIDER REP:');

        $currentCommands[] = '0.09 0.11 0.15 rg';
        $currentCommands[] = $this->pdfText(135, $row1Y, 'F2', 9.5, $this->truncate($companyName, 36));
        $currentCommands[] = $this->pdfText(135, $row2Y, 'F1', 9, $this->truncate($contactLabel, 38));
        $currentCommands[] = $this->pdfText(135, $row3Y, 'F1', 9, $this->truncate($companyAddress ?: '—', 38));
        $currentCommands[] = $this->pdfText(135, $row4Y, 'F1', 9, $this->truncate($ownerLabel, 38));

        $currentCommands[] = '0.38 0.40 0.43 rg';
        $currentCommands[] = $this->pdfText(340, $row1Y, 'F2', 8.5, 'CONTRACT VALUE:');
        $currentCommands[] = $this->pdfText(340, $row2Y, 'F2', 8.5, 'EFFECTIVE TERM:');
        $currentCommands[] = $this->pdfText(340, $row3Y, 'F2', 8.5, 'RENEWAL POLICY:');
        $currentCommands[] = $this->pdfText(340, $row4Y, 'F2', 8.5, 'LINKED DEAL:');

        $currentCommands[] = '0.09 0.11 0.15 rg';
        $currentCommands[] = $this->pdfText(430, $row1Y, 'F2', 9.5, $valueFormatted);
        $currentCommands[] = $this->pdfText(430, $row2Y, 'F1', 9, "{$startStr} - {$endStr}");
        $currentCommands[] = $this->pdfText(430, $row3Y, 'F1', 9, $renewStr);
        $currentCommands[] = $this->pdfText(430, $row4Y, 'F1', 9, $this->truncate($contract->deal?->title ?? '—', 24));

        $cursorY = $boxBottom - 24.0;

        // 3. Parse and render Agreement Terms (supports both Rich HTML and plain text)
        $blocks = $this->parseTermsBlocks((string) $contract->terms);

        foreach ($blocks as $block) {
            if ($block['type'] === 'hr') {
                $ensureSpace(16.0);
                $cursorY -= 4.0;
                $currentCommands[] = '0.85 0.87 0.90 RG 0.6 w';
                $currentCommands[] = sprintf('50 %.2f m 562 %.2f l S', $cursorY, $cursorY);
                $cursorY -= 12.0;

                continue;
            }

            if ($block['type'] === 'h1' || $block['type'] === 'h2') {
                $ensureSpace(28.0);
                $cursorY -= 6.0;
                $lines = $this->wrapText($block['text'], 72);
                foreach ($lines as $line) {
                    $ensureSpace(16.0);
                    $currentCommands[] = '0.07 0.10 0.15 rg';
                    $currentCommands[] = $this->pdfText(50, $cursorY, 'F2', 11.5, $line);
                    $cursorY -= 15.0;
                }
                $cursorY -= 3.0;

                continue;
            }

            if ($block['type'] === 'h3') {
                $ensureSpace(24.0);
                $cursorY -= 4.0;
                $lines = $this->wrapText($block['text'], 78);
                foreach ($lines as $line) {
                    $ensureSpace(15.0);
                    $currentCommands[] = '0.0 0.38 0.28 rg';
                    $currentCommands[] = $this->pdfText(50, $cursorY, 'F2', 10.5, $line);
                    $cursorY -= 14.0;
                }
                $cursorY -= 2.0;

                continue;
            }

            if ($block['type'] === 'li') {
                $lines = $this->wrapText($block['text'], 84);
                foreach ($lines as $idx => $line) {
                    $ensureSpace(14.0);
                    $prefix = $idx === 0 ? ($block['prefix'] ?? '• ') : '   ';
                    $currentCommands[] = '0.15 0.18 0.22 rg';
                    $currentCommands[] = $this->pdfText(60, $cursorY, 'F1', 9.5, $prefix.$line);
                    $cursorY -= 13.5;
                }
                $cursorY -= 2.0;

                continue;
            }

            // Paragraph
            $lines = $this->wrapText($block['text'], 90);
            foreach ($lines as $line) {
                $ensureSpace(14.0);
                $currentCommands[] = '0.15 0.18 0.22 rg';
                $currentCommands[] = $this->pdfText(50, $cursorY, 'F1', 9.5, $line);
                $cursorY -= 13.5;
            }
            $cursorY -= 6.0;
        }

        // 4. Signature & Execution Block
        $ensureSpace(115.0);
        $cursorY -= 12.0;
        $sigTop = $cursorY;
        $sigHeight = 92.0;
        $sigBottom = $sigTop - $sigHeight;

        if ($contract->status === 'signed') {
            $currentCommands[] = '0.92 0.99 0.95 rg';
            $currentCommands[] = sprintf('50 %.2f 512 %.2f re f', $sigBottom, $sigHeight);
            $currentCommands[] = '0.45 0.85 0.65 RG 0.8 w';
            $currentCommands[] = sprintf('50 %.2f 512 %.2f re S', $sigBottom, $sigHeight);

            $currentCommands[] = '0.05 0.32 0.20 rg';
            $currentCommands[] = $this->pdfText(64, $sigTop - 20.0, 'F2', 10.5, 'ELECTRONICALLY EXECUTED & VERIFIED');
            $currentCommands[] = '0.15 0.20 0.18 rg';
            $currentCommands[] = $this->pdfText(64, $sigTop - 38.0, 'F2', 9.5, 'Signed By: '.($contract->signed_by_name ?: 'Authorized Signatory'));
            $currentCommands[] = $this->pdfText(64, $sigTop - 54.0, 'F1', 9, 'Signed Timestamp: '.($contract->signed_at?->toDayDateTimeString() ?? 'Recorded'));
            $currentCommands[] = $this->pdfText(64, $sigTop - 70.0, 'F1', 9, 'Verified Signer IP: '.($contract->signed_ip ?: 'Recorded').'   |   Document Ref: '.$contract->number);
        } else {
            $currentCommands[] = '0.97 0.975 0.98 rg';
            $currentCommands[] = sprintf('50 %.2f 512 %.2f re f', $sigBottom, $sigHeight);
            $currentCommands[] = '0.85 0.87 0.90 RG 0.75 w';
            $currentCommands[] = sprintf('50 %.2f 512 %.2f re S', $sigBottom, $sigHeight);

            $currentCommands[] = '0.09 0.11 0.15 rg';
            $currentCommands[] = $this->pdfText(64, $sigTop - 18.0, 'F2', 9.5, 'PROVIDER: '.$this->truncate($orgName, 34));
            $currentCommands[] = $this->pdfText(320, $sigTop - 18.0, 'F2', 9.5, 'CUSTOMER: '.$this->truncate($companyName, 34));

            $currentCommands[] = '0.55 0.58 0.62 RG 0.6 w';
            $currentCommands[] = sprintf('64 %.2f m 275 %.2f l S', $sigTop - 54.0, $sigTop - 54.0);
            $currentCommands[] = sprintf('320 %.2f m 540 %.2f l S', $sigTop - 54.0, $sigTop - 54.0);

            $currentCommands[] = '0.38 0.40 0.43 rg';
            $currentCommands[] = $this->pdfText(64, $sigTop - 68.0, 'F1', 8.5, 'Authorized Signature & Date ('.$ownerLabel.')');
            $currentCommands[] = $this->pdfText(320, $sigTop - 68.0, 'F1', 8.5, 'Authorized Signature & Date ('.($contract->contact?->name ?? 'Customer').')');
        }

        $pageStreams[] = implode("\n", $currentCommands);

        return $this->compilePdfPages($pageStreams, "{$orgName}  |  Contract {$contract->number}");
    }

    /**
     * Convert HTML or plain-text contract terms into structured blocks for PDF layout.
     *
     * @return array<int, array{type: string, text: string, prefix?: string}>
     */
    private function parseTermsBlocks(string $rawTerms): array
    {
        $trimmed = trim($rawTerms);
        if ($trimmed === '') {
            return [['type' => 'p', 'text' => 'No terms specified.']];
        }

        // Normalize HTML tags into line-delimited markers if HTML is present
        $normalized = $trimmed;
        $normalized = preg_replace('/<hr\s*\/?>/i', "\n[[HR]]\n", $normalized) ?? $normalized;
        $normalized = preg_replace('/<br\s*\/?>/i', "\n", $normalized) ?? $normalized;
        $normalized = preg_replace_callback('/<h1[^>]*>(.*?)<\/h1>/is', fn ($m) => "\n[[H1]] ".trim(strip_tags($m[1]))."\n", $normalized) ?? $normalized;
        $normalized = preg_replace_callback('/<h2[^>]*>(.*?)<\/h2>/is', fn ($m) => "\n[[H2]] ".trim(strip_tags($m[1]))."\n", $normalized) ?? $normalized;
        $normalized = preg_replace_callback('/<h3[^>]*>(.*?)<\/h3>/is', fn ($m) => "\n[[H3]] ".trim(strip_tags($m[1]))."\n", $normalized) ?? $normalized;
        $normalized = preg_replace_callback('/<li[^>]*>(.*?)<\/li>/is', fn ($m) => "\n[[LI]] ".trim(strip_tags($m[1]))."\n", $normalized) ?? $normalized;
        $normalized = preg_replace('/<\/(p|div|ul|ol|blockquote|section)>/i', "\n\n", $normalized) ?? $normalized;

        $plain = html_entity_decode(strip_tags($normalized), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $lines = preg_split('/\r\n|\r|\n/', $plain) ?: [];

        $blocks = [];
        foreach ($lines as $rawLine) {
            $line = trim($rawLine);
            if ($line === '') {
                continue;
            }
            if ($line === '[[HR]]') {
                $blocks[] = ['type' => 'hr', 'text' => ''];

                continue;
            }
            if (str_starts_with($line, '[[H1]] ')) {
                $blocks[] = ['type' => 'h1', 'text' => trim(substr($line, 7))];

                continue;
            }
            if (str_starts_with($line, '[[H2]] ')) {
                $blocks[] = ['type' => 'h2', 'text' => trim(substr($line, 7))];

                continue;
            }
            if (str_starts_with($line, '[[H3]] ')) {
                $blocks[] = ['type' => 'h3', 'text' => trim(substr($line, 7))];

                continue;
            }
            if (str_starts_with($line, '[[LI]] ')) {
                $blocks[] = ['type' => 'li', 'text' => trim(substr($line, 7)), 'prefix' => '- '];

                continue;
            }
            // Detect numbered section headings in plain text (e.g. "1. SCOPE OF SERVICES")
            if (preg_match('/^(\d+\.|[A-Z\s]{5,}:?)\s*[A-Z0-9\s&\/\-—]{3,}$/', $line)) {
                $blocks[] = ['type' => 'h3', 'text' => $line];

                continue;
            }
            $blocks[] = ['type' => 'p', 'text' => $line];
        }

        return $blocks ?: [['type' => 'p', 'text' => $plain]];
    }
}
