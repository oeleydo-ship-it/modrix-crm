<?php

namespace App\Services;

use App\Models\Invoice;
use App\Models\Payment;
use App\Models\Quote;

class BillingPdfService extends PdfDocumentBuilder
{
    public function renderQuotePdf(Quote $quote, string $orgName): string
    {
        $quote->loadMissing(['organization', 'company', 'contact', 'deal', 'lineItems', 'paymentGateway']);
        $theme = $quote->organization?->documentTemplateConfig() ?? [];
        $resolvedOrgName = (string) ($theme['org_name'] ?? $orgName ?: 'Modrix Technologies LLC');

        $metaRight = [
            ['label' => 'Issue Date:', 'value' => $quote->issue_date?->format('M j, Y') ?? '—'],
            ['label' => 'Valid Until:', 'value' => $quote->valid_until?->format('M j, Y') ?? '—'],
            ['label' => 'Terms:', 'value' => 'Net 30'],
            ['label' => 'Currency:', 'value' => strtoupper((string) ($quote->currency ?: 'USD'))],
        ];
        if (! empty($quote->po_number)) {
            $metaRight[] = ['label' => 'PO Number:', 'value' => $this->truncate((string) $quote->po_number, 20)];
        }
        if (! empty($quote->reference)) {
            $metaRight[] = ['label' => 'Reference:', 'value' => $this->truncate((string) $quote->reference, 20)];
        }

        $relatedBar = null;
        if ($quote->deal) {
            $relatedBar = [
                'title' => 'RELATED DEAL & OPPORTUNITY',
                'items' => [
                    ['label' => 'Deal:', 'value' => $this->truncate((string) $quote->deal->title, 28)],
                    ['label' => 'Stage:', 'value' => ucfirst((string) ($quote->deal->stage ?? '—'))],
                    ['label' => 'Close:', 'value' => $quote->deal->expected_close_date?->format('M j, Y') ?? '—'],
                ],
            ];
        }

        return $this->renderBillablePdf([
            'orgName' => $resolvedOrgName,
            'theme' => $theme,
            'templateStyle' => (string) ($theme['quote_template_style'] ?? 'modern_a4'),
            'docTitle' => 'QUOTATION',
            'subject' => (string) ($quote->title ?? ''),
            'number' => (string) $quote->number,
            'statusLabel' => strtoupper((string) $quote->status),
            'currency' => (string) ($quote->currency ?: 'USD'),
            'company' => $quote->company,
            'contact' => $quote->contact,
            'metaTitle' => 'QUOTATION DETAILS',
            'metaRight' => $metaRight,
            'relatedBar' => $relatedBar,
            'lineItems' => $quote->lineItems,
            'subtotal' => (float) $quote->subtotal,
            'discount' => (float) $quote->discount,
            'taxRate' => (float) $quote->tax_rate,
            'taxTotal' => (float) $quote->tax_total,
            'total' => (float) $quote->total,
            'amountPaid' => null,
            'paymentGatewayName' => $quote->paymentGateway?->display_name,
            'preferredPaymentMethod' => $quote->preferred_payment_method,
            'requestedPaymentMethods' => $quote->requested_payment_methods,
            'paymentInstructions' => (string) ($quote->payment_instructions ?? ''),
            'notes' => (string) ($quote->notes ?? ''),
            'termsConditions' => (string) ($quote->terms_conditions ?? ''),
            'footerTag' => "Quote {$quote->number}",
            'approvalStamp' => null,
        ]);
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    public function renderInvoicePdf(Invoice $invoice, string $orgName, array $overrides = []): string
    {
        $invoice->loadMissing(['organization', 'company', 'contact', 'project', 'quote', 'lineItems', 'paymentGateway']);
        $theme = $invoice->organization?->documentTemplateConfig() ?? [];
        $resolvedOrgName = (string) ($theme['org_name'] ?? $orgName ?: 'Modrix Technologies LLC');

        $clientStatus = $invoice->client_status ?: 'pending';
        $statusLabel = strtoupper((string) $invoice->status);
        if (in_array($clientStatus, ['approved', 'rejected'], true)) {
            $statusLabel .= ' / CLIENT '.strtoupper($clientStatus);
        }

        $metaRight = [
            ['label' => 'Issue Date:', 'value' => $invoice->issue_date?->format('M j, Y') ?? '—'],
            ['label' => 'Due Date:', 'value' => $invoice->due_date?->format('M j, Y') ?? '—'],
            ['label' => 'Terms:', 'value' => 'Net 30'],
            ['label' => 'Currency:', 'value' => strtoupper((string) ($invoice->currency ?: 'USD'))],
        ];
        if (! empty($invoice->po_number)) {
            $metaRight[] = ['label' => 'PO Number:', 'value' => $this->truncate((string) $invoice->po_number, 20)];
        }
        $ref = $invoice->reference ?: ($invoice->quote?->number ?? null);
        if (! empty($ref)) {
            $metaRight[] = ['label' => 'Reference:', 'value' => $this->truncate((string) $ref, 20)];
        }

        $relatedBar = null;
        if ($invoice->project || $invoice->quote) {
            $relatedBar = [
                'title' => 'RELATED ENGAGEMENT',
                'items' => [
                    ['label' => 'Project:', 'value' => $this->truncate((string) ($invoice->project?->name ?? '—'), 28)],
                    ['label' => 'Quote:', 'value' => (string) ($invoice->quote?->number ?? '—')],
                    ['label' => 'Status:', 'value' => ucfirst((string) $invoice->status)],
                ],
            ];
        }

        $approvalStamp = null;
        if (in_array($clientStatus, ['approved', 'rejected'], true) && $invoice->client_responded_at) {
            $by = $invoice->client_responded_by ?: 'Client Portal User';
            $approvalStamp = sprintf(
                'Client %s by %s on %s',
                strtoupper($clientStatus),
                $by,
                $invoice->client_responded_at->format('M j, Y H:i')
            );
        }

        return $this->renderBillablePdf([
            'orgName' => $resolvedOrgName,
            'theme' => $theme,
            'templateStyle' => ! empty($overrides['template'])
                ? (string) $overrides['template']
                : (string) ($theme['invoice_template_style'] ?? 'modern_a4'),
            'accentOverride' => ! empty($overrides['accent']) ? (string) $overrides['accent'] : null,
            'fontOverride' => ! empty($overrides['font']) ? (string) $overrides['font'] : null,
            'docTitle' => 'INVOICE',
            'subject' => (string) ($invoice->title ?? ''),
            'number' => (string) $invoice->number,
            'statusLabel' => $statusLabel,
            'currency' => (string) ($invoice->currency ?: 'USD'),
            'company' => $invoice->company,
            'contact' => $invoice->contact,
            'metaTitle' => 'INVOICE DETAILS',
            'metaRight' => $metaRight,
            'relatedBar' => $relatedBar,
            'lineItems' => $invoice->lineItems,
            'subtotal' => (float) $invoice->subtotal,
            'discount' => (float) $invoice->discount,
            'taxRate' => (float) $invoice->tax_rate,
            'taxTotal' => (float) $invoice->tax_total,
            'total' => (float) $invoice->total,
            'amountPaid' => (float) $invoice->amount_paid,
            'paymentGatewayName' => $invoice->paymentGateway?->display_name,
            'preferredPaymentMethod' => $invoice->preferred_payment_method,
            'requestedPaymentMethods' => $invoice->requested_payment_methods,
            'paymentInstructions' => (string) ($invoice->payment_instructions ?? ''),
            'notes' => (string) ($invoice->notes ?? ''),
            'termsConditions' => (string) ($invoice->terms_conditions ?? ''),
            'footerTag' => "Invoice {$invoice->number}",
            'approvalStamp' => $approvalStamp,
        ]);
    }

    public function renderPaymentReceiptPdf(Payment $payment, string $orgName): string
    {
        $payment->loadMissing([
            'invoice.organization',
            'invoice.company',
            'invoice.contact',
            'invoice.lineItems',
            'gateway',
        ]);

        $invoice = $payment->invoice;
        $theme = $invoice?->organization?->documentTemplateConfig() ?? [];
        $resolvedOrgName = (string) ($theme['org_name'] ?? $orgName ?: 'Modrix Technologies LLC');
        $receiptNumber = $payment->ensureReceiptNumber();
        $currency = strtoupper((string) ($invoice?->currency ?: 'USD'));
        $methodLabel = $payment->gateway?->display_name
            ?: ($payment->provider ? ucfirst($payment->provider) : ucwords(str_replace('_', ' ', (string) $payment->method)));

        $metaRight = [
            ['label' => 'Paid At:', 'value' => $payment->paid_at?->format('M j, Y H:i') ?? now()->format('M j, Y H:i')],
            ['label' => 'Method:', 'value' => $this->truncate($methodLabel, 22)],
            ['label' => 'Reference:', 'value' => $this->truncate((string) ($payment->reference ?: '—'), 22)],
            ['label' => 'Invoice #:', 'value' => (string) ($invoice?->number ?? '—')],
        ];

        $paidThisReceipt = $this->money((float) $payment->amount, $currency);
        $balanceDue = $invoice ? $this->money($invoice->remainingBalance(), $currency) : $this->money(0, $currency);
        $stamp = "PAYMENT RECEIVED: {$paidThisReceipt}   |   REMAINING BALANCE: {$balanceDue}";

        return $this->renderBillablePdf([
            'orgName' => $resolvedOrgName,
            'theme' => $theme,
            'templateStyle' => (string) ($theme['quote_template_style'] ?? 'modern_a4'),
            'docTitle' => 'PAYMENT RECEIPT',
            'subject' => (string) ($invoice?->title ?? ''),
            'number' => $receiptNumber,
            'statusLabel' => strtoupper((string) ($payment->status ?: 'completed')),
            'currency' => $currency,
            'company' => $invoice?->company,
            'contact' => $invoice?->contact,
            'metaTitle' => 'RECEIPT DETAILS',
            'metaRight' => $metaRight,
            'relatedBar' => null,
            'lineItems' => $invoice?->lineItems ?? collect(),
            'subtotal' => (float) ($invoice?->subtotal ?? $payment->amount),
            'discount' => (float) ($invoice?->discount ?? 0),
            'taxRate' => (float) ($invoice?->tax_rate ?? 0),
            'taxTotal' => (float) ($invoice?->tax_total ?? 0),
            'total' => (float) ($invoice?->total ?? $payment->amount),
            'amountPaid' => (float) ($invoice?->amount_paid ?? $payment->amount),
            'paymentGatewayName' => $payment->gateway?->display_name,
            'preferredPaymentMethod' => null,
            'requestedPaymentMethods' => null,
            'paymentInstructions' => '',
            'notes' => (string) ($invoice?->notes ?? ''),
            'termsConditions' => (string) ($invoice?->terms_conditions ?? ''),
            'footerTag' => "Receipt {$receiptNumber}".($invoice ? " ({$invoice->number})" : ''),
            'approvalStamp' => $stamp,
        ]);
    }

    /**
     * @param  array<string, mixed>  $doc
     */
    private function renderBillablePdf(array $doc): string
    {
        $pageStreams = [];
        $currentCommands = [];
        $cursorY = 760.0;
        $bottomMargin = 62.0;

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

        $theme = is_array($doc['theme'] ?? null) ? $doc['theme'] : [];
        $templateStyle = (string) ($doc['templateStyle'] ?? $theme['invoice_template_style'] ?? 'modern_a4');
        $tplMeta = $this->resolveTemplateMeta(
            $templateStyle,
            $theme,
            is_string($doc['accentOverride'] ?? null) ? $doc['accentOverride'] : null,
            is_string($doc['fontOverride'] ?? null) ? $doc['fontOverride'] : null
        );
        $headerStyle = $tplMeta['headerStyle'];
        $fontRegular = $tplMeta['fontRegular'];
        $fontBold = $tplMeta['fontBold'];

        [$accR, $accG, $accB] = $this->hexToRgb($tplMeta['accent']);
        $accentFill = sprintf('%.3F %.3F %.3F rg', $accR, $accG, $accB);
        $accentStroke = sprintf('%.3F %.3F %.3F RG', $accR, $accG, $accB);

        $orgName = (string) $doc['orgName'];
        $orgEmail = (string) ($theme['billing_email'] ?? '');
        $orgAddress = (string) ($theme['legal_address'] ?? '');
        $orgWebsite = (string) ($theme['website'] ?? '');
        $orgPhone = (string) ($theme['phone'] ?? '');
        $orgTrn = (string) ($theme['tax_id'] ?? '');
        $orgBank = (string) ($theme['bank_name'] ?? '');
        $orgIban = (string) ($theme['iban'] ?? '');
        $orgSwift = (string) ($theme['swift_code'] ?? '');

        $showCompanyAddress = (bool) ($theme['show_company_address'] ?? true);
        $showCompanyPhone = (bool) ($theme['show_company_phone'] ?? true);
        $showCompanyEmail = (bool) ($theme['show_company_email'] ?? true);
        $showCompanyWebsite = (bool) ($theme['show_company_website'] ?? true);
        $showCompanyVat = (bool) ($theme['show_company_vat'] ?? true);
        $showCustomerAddress = (bool) ($theme['show_customer_address'] ?? true);
        $showCustomerContact = (bool) ($theme['show_customer_contact'] ?? true);
        $showCustomerEmail = (bool) ($theme['show_customer_email'] ?? true);
        $showCustomerPhone = (bool) ($theme['show_customer_phone'] ?? true);
        $showCustomerVat = (bool) ($theme['show_customer_vat'] ?? true);
        $showRelatedDeal = (bool) ($theme['show_related_deal'] ?? true);
        $showErpCols = (bool) ($theme['show_erp_columns'] ?? true);
        $showBankDetails = (bool) ($theme['show_bank_details'] ?? true);
        $showSignatures = (bool) ($theme['show_signatures'] ?? true);
        $currency = (string) $doc['currency'];

        // 1. Header matching DocumentA4Sheet template style (banner | dark | bordered | split | minimal)
        $isDarkHeader = in_array($headerStyle, ['banner', 'dark'], true);
        $headerMetaParts = array_filter([
            $showCompanyEmail && $orgEmail !== '' ? $orgEmail : null,
            $showCompanyWebsite && $orgWebsite !== '' ? $orgWebsite : null,
            $showCompanyVat && $orgTrn !== '' ? "TRN: {$orgTrn}" : null,
        ]);

        if ($isDarkHeader) {
            $bannerBottom = 716.0;
            $bannerHeight = 68.0;
            $currentCommands[] = $headerStyle === 'dark' ? '0.059 0.090 0.165 rg' : $accentFill;
            $currentCommands[] = sprintf('40 %.2f 532 %.2f re f', $bannerBottom, $bannerHeight);

            $currentCommands[] = '1.0 1.0 1.0 rg';
            $currentCommands[] = $this->pdfText(54, 758, $fontBold, 15, $this->truncate($orgName, 36));
            if ($headerMetaParts !== []) {
                $currentCommands[] = '0.90 0.95 0.93 rg';
                $currentCommands[] = $this->pdfText(
                    54,
                    740,
                    $fontRegular,
                    8.5,
                    $this->truncate(implode('   |   ', $headerMetaParts), 70)
                );
            }

            $currentCommands[] = '1.0 1.0 1.0 rg';
            $currentCommands[] = $this->pdfTextRight(558, 758, $fontBold, 17, (string) $doc['docTitle']);
            $currentCommands[] = '0.94 0.98 0.96 rg';
            $currentCommands[] = $this->pdfTextRight(558, 742, $fontBold, 10.5, (string) $doc['number']);
            $currentCommands[] = $this->pdfTextRight(558, 728, $fontBold, 8, 'STATUS: '.$doc['statusLabel']);
        } else {
            // Top Accent Strip for split/bordered styles (not minimal)
            if ($headerStyle !== 'minimal') {
                $currentCommands[] = $accentFill;
                $currentCommands[] = '40 778.00 532 6.00 re f';
            }

            $currentCommands[] = '0.067 0.094 0.153 rg';
            $currentCommands[] = $this->pdfText(54, 756, $fontBold, 15, $this->truncate($orgName, 36));
            if ($headerMetaParts !== []) {
                $currentCommands[] = '0.42 0.45 0.50 rg';
                $currentCommands[] = $this->pdfText(
                    54,
                    739,
                    $fontRegular,
                    8.5,
                    $this->truncate(implode('   |   ', $headerMetaParts), 70)
                );
            }

            if ($headerStyle === 'minimal') {
                $currentCommands[] = '0.067 0.094 0.153 rg';
            } else {
                $currentCommands[] = $accentFill;
            }
            $currentCommands[] = $this->pdfTextRight(558, 756, $fontBold, 17, (string) $doc['docTitle']);
            $currentCommands[] = '0.067 0.094 0.153 rg';
            $currentCommands[] = $this->pdfTextRight(558, 740, $fontBold, 10.5, (string) $doc['number']);
            $currentCommands[] = '0.35 0.39 0.45 rg';
            $currentCommands[] = $this->pdfTextRight(558, 726, $fontBold, 8, 'STATUS: '.$doc['statusLabel']);

            if ($headerStyle === 'bordered') {
                $currentCommands[] = '0.10 0.10 0.10 RG 1.5 w';
            } else {
                $currentCommands[] = '0.89 0.91 0.93 RG 0.8 w';
            }
            $currentCommands[] = '40 716 m 572 716 l S';
        }

        $cursorY = 696.0;

        // Optional Subject / Engagement Bar
        if (trim((string) ($doc['subject'] ?? '')) !== '') {
            $currentCommands[] = $accentFill;
            $currentCommands[] = sprintf('46 %.2f 3 24 re f', $cursorY - 14);
            $currentCommands[] = '0.42 0.45 0.50 rg';
            $currentCommands[] = $this->pdfText(56, $cursorY + 1, 'F2', 7.5, 'SUBJECT / ENGAGEMENT');
            $currentCommands[] = '0.07 0.09 0.15 rg';
            $currentCommands[] = $this->pdfText(56, $cursorY - 11, 'F2', 10.5, $this->truncate((string) $doc['subject'], 78));
            $cursorY -= 32.0;
        }

        // 2. Three-Column Enterprise Block: ISSUED BY | BILL TO | DOCUMENT DETAILS
        $company = $doc['company'];
        $contact = $doc['contact'];
        $companyName = $company?->name ?? 'Customer';
        $clientAddress = collect([
            $company?->address ?? null,
            $company?->city ?? null,
            $company?->country ?? $company?->location ?? null,
        ])->filter()->implode(', ');

        // Left Column: ISSUED BY
        $currentCommands[] = '0.42 0.45 0.50 rg';
        $currentCommands[] = $this->pdfText(46, $cursorY, 'F2', 8, 'ISSUED BY');
        $currentCommands[] = '0.07 0.09 0.15 rg';
        $currentCommands[] = $this->pdfText(46, $cursorY - 14, 'F2', 10, $this->truncate($orgName, 26));
        $issuedLines = array_filter([
            $showCompanyAddress && $orgAddress !== '' ? $this->truncate(str_replace("\n", ', ', $orgAddress), 30) : null,
            $showCompanyPhone && $orgPhone !== '' ? $orgPhone : null,
            $showCompanyEmail && $orgEmail !== '' ? $orgEmail : null,
            $showCompanyWebsite && $orgWebsite !== '' ? $orgWebsite : null,
            $showCompanyVat && $orgTrn !== '' ? "TRN / VAT: {$orgTrn}" : null,
        ]);
        $ly = $cursorY - 27.0;
        foreach ($issuedLines as $line) {
            $currentCommands[] = '0.32 0.35 0.40 rg';
            $currentCommands[] = $this->pdfText(46, $ly, 'F1', 8.5, $this->truncate($line, 32));
            $ly -= 12.0;
        }

        // Middle Column: BILL TO / PREPARED FOR
        $currentCommands[] = '0.42 0.45 0.50 rg';
        $currentCommands[] = $this->pdfText(224, $cursorY, 'F2', 8, 'BILL TO');
        $currentCommands[] = '0.07 0.09 0.15 rg';
        $currentCommands[] = $this->pdfText(224, $cursorY - 14, 'F2', 10, $this->truncate($companyName, 28));
        $billLines = array_filter([
            $showCustomerAddress && $clientAddress ? $this->truncate($clientAddress, 32) : null,
            $showCustomerContact && $contact ? 'Attn: '.$this->truncate((string) $contact->name, 26) : null,
            $showCustomerEmail && $contact?->email ? $this->truncate((string) $contact->email, 32) : null,
            $showCustomerPhone && $contact?->phone ? $this->truncate((string) $contact->phone, 26) : null,
            $showCustomerVat && ! empty($company?->tax_id) ? 'VAT / TRN: '.$company->tax_id : null,
            ! empty($company?->industry) ? (string) $company->industry : null,
        ]);
        $my = $cursorY - 27.0;
        foreach (array_slice($billLines, 0, 5) as $line) {
            $currentCommands[] = '0.32 0.35 0.40 rg';
            $currentCommands[] = $this->pdfText(224, $my, 'F1', 8.5, $line);
            $my -= 12.0;
        }

        // Right Column: DOCUMENT DETAILS
        $currentCommands[] = '0.42 0.45 0.50 rg';
        $currentCommands[] = $this->pdfTextRight(562, $cursorY, 'F2', 8, (string) ($doc['metaTitle'] ?? 'DOCUMENT DETAILS'));
        $ry = $cursorY - 14.0;
        foreach ($doc['metaRight'] as $meta) {
            $currentCommands[] = '0.42 0.45 0.50 rg';
            $currentCommands[] = $this->pdfText(412, $ry, 'F1', 8.5, (string) $meta['label']);
            $currentCommands[] = '0.07 0.09 0.15 rg';
            $currentCommands[] = $this->pdfTextRight(562, $ry, 'F2', 8.5, (string) $meta['value']);
            $ry -= 13.0;
        }

        $cursorY = min($ly, $my, $ry) - 10.0;

        // Optional Related Deal / Engagement Strip
        if ($showRelatedDeal && ! empty($doc['relatedBar'])) {
            $bar = $doc['relatedBar'];
            $currentCommands[] = '0.97 0.98 0.99 rg';
            $currentCommands[] = sprintf('46 %.2f 516 28 re f', $cursorY - 18);
            $currentCommands[] = '0.88 0.90 0.92 RG 0.6 w';
            $currentCommands[] = sprintf('46 %.2f 516 28 re S', $cursorY - 18);
            $currentCommands[] = '0.42 0.45 0.50 rg';
            $currentCommands[] = $this->pdfText(56, $cursorY - 1, 'F2', 7.5, (string) $bar['title']);
            $ix = 56.0;
            foreach ($bar['items'] as $item) {
                $currentCommands[] = '0.42 0.45 0.50 rg';
                $currentCommands[] = $this->pdfText($ix, $cursorY - 13, 'F1', 8.5, (string) $item['label']);
                $currentCommands[] = '0.07 0.09 0.15 rg';
                $currentCommands[] = $this->pdfText($ix + 40, $cursorY - 13, 'F2', 8.5, (string) $item['value']);
                $ix += 172.0;
            }
            $cursorY -= 32.0;
        }

        $cursorY -= 6.0;

        // 3. Enterprise Line Items Table Header (Colored Header)
        $drawTableHeader = function () use (&$currentCommands, &$cursorY, $accentFill): void {
            $currentCommands[] = $accentFill;
            $currentCommands[] = sprintf('46 %.2f 516 22 re f', $cursorY - 6);
            $currentCommands[] = '1.0 1.0 1.0 rg';
            $currentCommands[] = $this->pdfText(54, $cursorY + 1, 'F2', 8, 'SKU');
            $currentCommands[] = $this->pdfText(114, $cursorY + 1, 'F2', 8, 'ITEM / DESCRIPTION');
            $currentCommands[] = $this->pdfTextRight(348, $cursorY + 1, 'F2', 8, 'QTY');
            $currentCommands[] = $this->pdfText(360, $cursorY + 1, 'F2', 8, 'UNIT');
            $currentCommands[] = $this->pdfTextRight(448, $cursorY + 1, 'F2', 8, 'UNIT PRICE');
            $currentCommands[] = $this->pdfTextRight(488, $cursorY + 1, 'F2', 8, 'TAX');
            $currentCommands[] = $this->pdfTextRight(556, $cursorY + 1, 'F2', 8, 'AMOUNT');
            $cursorY -= 24.0;
        };

        $drawTableHeader();

        $taxPctLabel = (rtrim(rtrim(number_format((float) $doc['taxRate'], 2, '.', ''), '0'), '.') ?: '0').'%';

        $rowIndex = 0;
        foreach ($doc['lineItems'] as $item) {
            $rowIndex++;
            $descLines = $this->wrapText((string) $item->description, 38);
            if ($descLines === []) {
                $descLines = ['Item'];
            }
            $rowHeight = max(20.0, (count($descLines) * 13.0) + 7.0);

            if ($cursorY - $rowHeight < $bottomMargin + 70.0) {
                $startNewPage();
                $drawTableHeader();
            }

            $sku = (string) ($item->sku ?? sprintf('MOD-%03d', $rowIndex));
            $unit = (string) ($item->unit ?? 'Unit');
            $qty = rtrim(rtrim(number_format((float) $item->quantity, 2, '.', ''), '0'), '.') ?: '0';
            $unitPrice = $this->money((float) $item->unit_price, $currency);
            $lineAmount = $this->money((float) ($item->amount ?? ((float) $item->quantity * (float) $item->unit_price)), $currency);

            $currentCommands[] = '0.42 0.45 0.50 rg';
            $currentCommands[] = $this->pdfText(54, $cursorY, 'F1', 8.5, $this->truncate($sku, 10));
            $currentCommands[] = '0.07 0.09 0.15 rg';
            foreach ($descLines as $lineIdx => $line) {
                $currentCommands[] = $this->pdfText(114, $cursorY - ($lineIdx * 13.0), 'F2', 9, $line);
            }
            $currentCommands[] = '0.30 0.33 0.38 rg';
            $currentCommands[] = $this->pdfTextRight(348, $cursorY, 'F1', 9, $qty);
            $currentCommands[] = $this->pdfText(360, $cursorY, 'F1', 8.5, $this->truncate($unit, 6));
            $currentCommands[] = $this->pdfTextRight(448, $cursorY, 'F1', 9, $unitPrice);
            $currentCommands[] = $this->pdfTextRight(488, $cursorY, 'F1', 8.5, $taxPctLabel);
            $currentCommands[] = '0.07 0.09 0.15 rg';
            $currentCommands[] = $this->pdfTextRight(556, $cursorY, 'F2', 9, $lineAmount);

            $cursorY -= $rowHeight;
            $currentCommands[] = '0.90 0.91 0.93 RG 0.4 w';
            $currentCommands[] = sprintf('46 %.2f m 562 %.2f l S', $cursorY + 4, $cursorY + 4);
        }

        // 4. Financial Summary Box (Right-Aligned)
        $summaryRows = [
            ['label' => 'Subtotal', 'value' => $this->money((float) $doc['subtotal'], $currency), 'bold' => false, 'accent' => false],
        ];
        if ((float) $doc['discount'] > 0) {
            $summaryRows[] = ['label' => 'Discount', 'value' => '-'.$this->money((float) $doc['discount'], $currency), 'bold' => false, 'accent' => false];
        }
        $summaryRows[] = [
            'label' => "VAT / Tax ({$taxPctLabel})",
            'value' => $this->money((float) $doc['taxTotal'], $currency),
            'bold' => false,
            'accent' => false,
        ];
        $summaryRows[] = ['label' => 'Grand Total', 'value' => $this->money((float) $doc['total'], $currency), 'bold' => true, 'accent' => false];

        if ($doc['amountPaid'] !== null) {
            $paid = (float) $doc['amountPaid'];
            $balance = max(0.0, (float) $doc['total'] - $paid);
            $summaryRows[] = ['label' => 'Amount Paid', 'value' => $this->money($paid, $currency), 'bold' => false, 'accent' => false];
            $summaryRows[] = ['label' => 'Outstanding Balance', 'value' => $this->money($balance, $currency), 'bold' => true, 'accent' => true];
        }

        $summaryHeight = (count($summaryRows) * 16.0) + 18.0;
        $ensureSpace($summaryHeight + 16.0);
        $cursorY -= 12.0;

        $boxTop = $cursorY;
        $boxBottom = $boxTop - $summaryHeight;
        $currentCommands[] = '0.975 0.98 0.985 rg';
        $currentCommands[] = sprintf('340 %.2f 222 %.2f re f', $boxBottom, $summaryHeight);
        $currentCommands[] = '0.88 0.90 0.92 RG 0.6 w';
        $currentCommands[] = sprintf('340 %.2f 222 %.2f re S', $boxBottom, $summaryHeight);

        $sy = $boxTop - 16.0;
        foreach ($summaryRows as $row) {
            if ($row['accent']) {
                $currentCommands[] = $accentFill;
            } elseif ($row['bold']) {
                $currentCommands[] = '0.07 0.09 0.15 rg';
            } else {
                $currentCommands[] = '0.35 0.38 0.42 rg';
            }
            $currentCommands[] = $this->pdfText(352, $sy, $row['bold'] ? 'F2' : 'F1', $row['bold'] ? 10 : 9, $row['label']);
            $currentCommands[] = $this->pdfTextRight(552, $sy, $row['bold'] ? 'F2' : 'F1', $row['bold'] ? 10 : 9, $row['value']);
            $sy -= 16.0;
        }

        $cursorY = $boxBottom - 16.0;

        // 5. Payment Details & Banking Box
        if ($showBankDetails && ($orgBank !== '' || $orgIban !== '' || $orgSwift !== '')) {
            $ensureSpace(68.0);
            $payBoxTop = $cursorY;
            $payBoxHeight = 52.0;
            $payBoxBottom = $payBoxTop - $payBoxHeight;
            $currentCommands[] = '0.975 0.98 0.985 rg';
            $currentCommands[] = sprintf('46 %.2f 516 %.2f re f', $payBoxBottom, $payBoxHeight);
            $currentCommands[] = '0.88 0.90 0.92 RG 0.6 w';
            $currentCommands[] = sprintf('46 %.2f 516 %.2f re S', $payBoxBottom, $payBoxHeight);

            $currentCommands[] = '0.42 0.45 0.50 rg';
            $currentCommands[] = $this->pdfText(56, $payBoxTop - 14, 'F2', 8, 'PAYMENT DETAILS & BANKING');
            $currentCommands[] = '0.20 0.22 0.26 rg';
            $currentCommands[] = $this->pdfText(56, $payBoxTop - 28, 'F1', 8.5, "Bank: ".($orgBank ?: '—')."   |   Account: ".$this->truncate($orgName, 26)."   |   SWIFT: ".($orgSwift ?: '—'));
            $currentCommands[] = $this->pdfText(56, $payBoxTop - 41, 'F1', 8.5, "IBAN: ".($orgIban ?: '—')."   |   Accepted: Visa, Mastercard, Stripe, Bank Transfer, PayPal");

            $cursorY = $payBoxBottom - 14.0;
        }

        // 6. Notes & Terms
        $combinedNotes = trim(implode("\n", array_filter([
            trim((string) ($doc['notes'] ?? '')),
            trim((string) ($doc['termsConditions'] ?? '')),
        ])));
        if ($combinedNotes !== '') {
            $ensureSpace(44.0);
            $currentCommands[] = $accentFill;
            $currentCommands[] = $this->pdfText(46, $cursorY, 'F2', 9, 'NOTES & TERMS CONDITIONS');
            $cursorY -= 14.0;
            foreach ($this->wrapText($combinedNotes, 94) as $line) {
                $ensureSpace(14.0);
                $currentCommands[] = '0.28 0.30 0.35 rg';
                $currentCommands[] = $this->pdfText(46, $cursorY, 'F1', 8.5, $line);
                $cursorY -= 12.0;
            }
            $cursorY -= 6.0;
        }

        // 7. Signatures Block
        if ($showSignatures) {
            $ensureSpace(52.0);
            $cursorY -= 14.0;
            $sigCols = [
                ['x' => 46.0, 'title' => 'Prepared By', 'sub' => $this->truncate($orgName, 24)],
                ['x' => 224.0, 'title' => 'Approved By', 'sub' => 'Finance & Operations'],
                ['x' => 402.0, 'title' => 'Customer Acceptance', 'sub' => 'Authorized Signatory & Date'],
            ];
            foreach ($sigCols as $col) {
                $currentCommands[] = '0.80 0.82 0.85 RG 0.6 w';
                $currentCommands[] = sprintf('%.2f %.2f m %.2f %.2f l S', $col['x'], $cursorY, $col['x'] + 152, $cursorY);
                $currentCommands[] = '0.07 0.09 0.15 rg';
                $currentCommands[] = $this->pdfText($col['x'], $cursorY - 12, 'F2', 8.5, $col['title']);
                $currentCommands[] = '0.42 0.45 0.50 rg';
                $currentCommands[] = $this->pdfText($col['x'], $cursorY - 23, 'F1', 8, $col['sub']);
            }
            $cursorY -= 32.0;
        }

        if (! empty($doc['approvalStamp'])) {
            $ensureSpace(34.0);
            $cursorY -= 8.0;
            $currentCommands[] = '0.94 0.98 0.96 rg';
            $currentCommands[] = sprintf('46 %.2f 516 24 re f', $cursorY - 8);
            $currentCommands[] = $accentStroke;
            $currentCommands[] = $accentFill;
            $currentCommands[] = $this->pdfText(56, $cursorY, 'F2', 9, (string) $doc['approvalStamp']);
        }

        if (! empty($currentCommands)) {
            $pageStreams[] = implode("\n", $currentCommands);
        }

        $footerNote = (string) ($theme['footer_note'] ?? "{$orgName}  |  {$doc['footerTag']}");

        return $this->compilePdfPages($pageStreams, $footerNote);
    }

    /**
     * @return array{0: float, 1: float, 2: float}
     */
    private function hexToRgb(string $hex): array
    {
        $clean = ltrim(trim($hex), '#');
        if (strlen($clean) !== 6 || ! ctype_xdigit($clean)) {
            return [0.0, 0.502, 0.376];
        }

        return [
            hexdec(substr($clean, 0, 2)) / 255.0,
            hexdec(substr($clean, 2, 2)) / 255.0,
            hexdec(substr($clean, 4, 2)) / 255.0,
        ];
    }

    private function money(float $amount, string $currency): string
    {
        return strtoupper($currency).' '.number_format($amount, 2);
    }

    /**
     * Resolve template style metadata matching DocumentTemplateStudio / DocumentA4Sheet.
     *
     * @param  array<string, mixed>  $theme
     * @return array{headerStyle: string, accent: string, fontRegular: string, fontBold: string}
     */
    private function resolveTemplateMeta(
        string $styleId,
        array $theme,
        ?string $accentOverride = null,
        ?string $fontOverride = null
    ): array {
        $presets = [
            'corporate_classic' => ['headerStyle' => 'bordered', 'accent' => '#1E293B', 'font' => 'serif'],
            'executive_green' => ['headerStyle' => 'banner', 'accent' => '#008060', 'font' => 'sans'],
            'modern_minimal' => ['headerStyle' => 'minimal', 'accent' => '#111827', 'font' => 'sans'],
            'startup_saas' => ['headerStyle' => 'split', 'accent' => '#4F46E5', 'font' => 'sans'],
            'professional_blue' => ['headerStyle' => 'banner', 'accent' => '#102D84', 'font' => 'sans'],
            'accounting_standard' => ['headerStyle' => 'bordered', 'accent' => '#334155', 'font' => 'mono'],
            'dark_premium' => ['headerStyle' => 'dark', 'accent' => '#0F172A', 'font' => 'sans'],
            'luxury_gold' => ['headerStyle' => 'bordered', 'accent' => '#92400E', 'font' => 'serif'],
            'technology_enterprise' => ['headerStyle' => 'split', 'accent' => '#0284C7', 'font' => 'sans'],
            'uae_vat_professional' => ['headerStyle' => 'banner', 'accent' => '#065F46', 'font' => 'sans'],
            'executive_a4' => ['headerStyle' => 'banner', 'accent' => (string) ($theme['accent_color'] ?? '#008060'), 'font' => 'sans'],
            'classic_a4' => ['headerStyle' => 'bordered', 'accent' => (string) ($theme['accent_color'] ?? '#1E293B'), 'font' => 'serif'],
            'minimal_a4' => ['headerStyle' => 'minimal', 'accent' => (string) ($theme['accent_color'] ?? '#111827'), 'font' => 'sans'],
            'modern_a4' => ['headerStyle' => 'split', 'accent' => (string) ($theme['accent_color'] ?? '#008060'), 'font' => 'sans'],
        ];

        $meta = $presets[$styleId] ?? $presets['modern_a4'];
        $accent = $accentOverride && preg_match('/^#[0-9A-Fa-f]{6}$/', $accentOverride)
            ? $accentOverride
            : ($meta['accent'] ?: (string) ($theme['accent_color'] ?? '#008060'));

        $font = in_array($fontOverride, ['sans', 'serif', 'mono'], true)
            ? $fontOverride
            : $meta['font'];

        [$fontRegular, $fontBold] = match ($font) {
            'serif' => ['F3', 'F4'],
            'mono' => ['F5', 'F6'],
            default => ['F1', 'F2'],
        };

        return [
            'headerStyle' => $meta['headerStyle'],
            'accent' => $accent,
            'fontRegular' => $fontRegular,
            'fontBold' => $fontBold,
        ];
    }
}
