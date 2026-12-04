<?php

namespace App\Services;

use App\Models\Invoice;
use App\Models\Payment;
use App\Models\Quote;

class BillingPdfService extends PdfDocumentBuilder
{
    public function renderQuotePdf(Quote $quote, string $orgName): string
    {
        $quote->loadMissing(['company', 'contact', 'deal', 'lineItems']);

        $metaRight = [
            ['label' => 'ISSUE DATE:', 'value' => $quote->issue_date?->format('M j, Y') ?? '—'],
            ['label' => 'VALID UNTIL:', 'value' => $quote->valid_until?->format('M j, Y') ?? '—'],
            ['label' => 'CURRENCY:', 'value' => strtoupper((string) ($quote->currency ?: 'USD'))],
            ['label' => 'LINKED DEAL:', 'value' => $this->truncate($quote->deal?->title ?? '—', 24)],
        ];

        return $this->renderBillablePdf([
            'orgName' => $orgName,
            'docTitle' => 'COMMERCIAL QUOTE',
            'number' => (string) $quote->number,
            'statusLabel' => strtoupper((string) $quote->status),
            'currency' => (string) ($quote->currency ?: 'USD'),
            'company' => $quote->company,
            'contact' => $quote->contact,
            'metaRight' => $metaRight,
            'lineItems' => $quote->lineItems,
            'subtotal' => (float) $quote->subtotal,
            'discount' => (float) $quote->discount,
            'taxRate' => (float) $quote->tax_rate,
            'taxTotal' => (float) $quote->tax_total,
            'total' => (float) $quote->total,
            'amountPaid' => null,
            'notes' => (string) ($quote->notes ?? ''),
            'footerTag' => "Quote {$quote->number}",
            'approvalStamp' => null,
        ]);
    }

    public function renderInvoicePdf(Invoice $invoice, string $orgName): string
    {
        $invoice->loadMissing(['company', 'contact', 'project', 'quote', 'lineItems']);

        $clientStatus = $invoice->client_status ?: 'pending';
        $statusLabel = strtoupper((string) $invoice->status);
        if (in_array($clientStatus, ['approved', 'rejected'], true)) {
            $statusLabel .= ' / CLIENT '.strtoupper($clientStatus);
        }

        $metaRight = [
            ['label' => 'ISSUE DATE:', 'value' => $invoice->issue_date?->format('M j, Y') ?? '—'],
            ['label' => 'DUE DATE:', 'value' => $invoice->due_date?->format('M j, Y') ?? '—'],
            ['label' => 'CURRENCY:', 'value' => strtoupper((string) ($invoice->currency ?: 'USD'))],
            ['label' => 'REFERENCE:', 'value' => $this->truncate($invoice->project?->name ?? $invoice->quote?->number ?? '—', 24)],
        ];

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
            'orgName' => $orgName,
            'docTitle' => 'INVOICE STATEMENT',
            'number' => (string) $invoice->number,
            'statusLabel' => $statusLabel,
            'currency' => (string) ($invoice->currency ?: 'USD'),
            'company' => $invoice->company,
            'contact' => $invoice->contact,
            'metaRight' => $metaRight,
            'lineItems' => $invoice->lineItems,
            'subtotal' => (float) $invoice->subtotal,
            'discount' => (float) $invoice->discount,
            'taxRate' => (float) $invoice->tax_rate,
            'taxTotal' => (float) $invoice->tax_total,
            'total' => (float) $invoice->total,
            'amountPaid' => (float) $invoice->amount_paid,
            'notes' => (string) ($invoice->notes ?? ''),
            'footerTag' => "Invoice {$invoice->number}",
            'approvalStamp' => $approvalStamp,
        ]);
    }

    public function renderPaymentReceiptPdf(Payment $payment, string $orgName): string
    {
        $payment->loadMissing([
            'invoice.company',
            'invoice.contact',
            'invoice.lineItems',
            'gateway',
        ]);

        $invoice = $payment->invoice;
        $receiptNumber = $payment->ensureReceiptNumber();
        $currency = strtoupper((string) ($invoice?->currency ?: 'USD'));
        $methodLabel = $payment->gateway?->display_name
            ?: ($payment->provider ? ucfirst($payment->provider) : ucwords(str_replace('_', ' ', (string) $payment->method)));

        $metaRight = [
            ['label' => 'PAID AT:', 'value' => $payment->paid_at?->format('M j, Y H:i') ?? now()->format('M j, Y H:i')],
            ['label' => 'METHOD:', 'value' => $this->truncate($methodLabel, 24)],
            ['label' => 'REFERENCE:', 'value' => $this->truncate((string) ($payment->reference ?: '—'), 24)],
            ['label' => 'INVOICE #:', 'value' => (string) ($invoice?->number ?? '—')],
        ];

        $paidThisReceipt = $this->money((float) $payment->amount, $currency);
        $balanceDue = $invoice ? $this->money($invoice->remainingBalance(), $currency) : $this->money(0, $currency);
        $stamp = "PAYMENT RECEIVED: {$paidThisReceipt}   |   REMAINING BALANCE: {$balanceDue}";

        return $this->renderBillablePdf([
            'orgName' => $orgName,
            'docTitle' => 'OFFICIAL PAYMENT RECEIPT',
            'number' => $receiptNumber,
            'statusLabel' => strtoupper((string) ($payment->status ?: 'completed')),
            'currency' => $currency,
            'company' => $invoice?->company,
            'contact' => $invoice?->contact,
            'metaRight' => $metaRight,
            'lineItems' => $invoice?->lineItems ?? collect(),
            'subtotal' => (float) ($invoice?->subtotal ?? $payment->amount),
            'discount' => (float) ($invoice?->discount ?? 0),
            'taxRate' => (float) ($invoice?->tax_rate ?? 0),
            'taxTotal' => (float) ($invoice?->tax_total ?? 0),
            'total' => (float) ($invoice?->total ?? $payment->amount),
            'amountPaid' => (float) ($invoice?->amount_paid ?? $payment->amount),
            'notes' => (string) ($invoice?->notes ?? ''),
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

        $orgName = (string) $doc['orgName'];
        $currency = (string) $doc['currency'];

        // 1. Top Branded Banner on Page 1
        $currentCommands[] = '0.0 0.502 0.376 rg';
        $currentCommands[] = '50 768 512 4 re f';
        $currentCommands[] = '0.09 0.11 0.15 rg';
        $currentCommands[] = $this->pdfText(50, 745, 'F2', 16, $orgName);
        $currentCommands[] = '0.38 0.40 0.43 rg';
        $currentCommands[] = $this->pdfText(50, 730, 'F1', 9, (string) $doc['docTitle']);

        $currentCommands[] = '0.0 0.502 0.376 rg';
        $currentCommands[] = $this->pdfTextRight(562, 745, 'F2', 14, (string) $doc['number']);
        $currentCommands[] = '0.30 0.33 0.38 rg';
        $currentCommands[] = $this->pdfTextRight(562, 730, 'F2', 8.5, 'STATUS: '.$doc['statusLabel']);

        $cursorY = 706.0;

        // 2. Customer & Metadata Box
        $boxHeight = 86.0;
        $boxTop = $cursorY;
        $boxBottom = $boxTop - $boxHeight;
        $currentCommands[] = '0.965 0.97 0.975 rg';
        $currentCommands[] = sprintf('50 %.2f 512 %.2f re f', $boxBottom, $boxHeight);
        $currentCommands[] = '0.86 0.88 0.90 RG 0.75 w';
        $currentCommands[] = sprintf('50 %.2f 512 %.2f re S', $boxBottom, $boxHeight);

        $company = $doc['company'];
        $contact = $doc['contact'];
        $companyName = $company?->name ?? 'Customer';
        $addressLine = collect([
            $company?->address ?? null,
            $company?->city ?? null,
            $company?->country ?? $company?->location ?? null,
        ])->filter()->implode(', ');
        $contactLabel = $contact
            ? $contact->name.($contact->email ? " ({$contact->email})" : '')
            : '—';

        $rowsLeft = [
            ['label' => 'BILL TO:', 'value' => $this->truncate($companyName, 36), 'font' => 'F2'],
            ['label' => 'ATTENTION:', 'value' => $this->truncate($contactLabel, 38), 'font' => 'F1'],
            ['label' => 'ADDRESS:', 'value' => $this->truncate($addressLine ?: '—', 38), 'font' => 'F1'],
            ['label' => 'TAX / REG:', 'value' => $this->truncate((string) ($company?->tax_id ?? '—'), 38), 'font' => 'F1'],
        ];

        for ($i = 0; $i < 4; $i++) {
            $ry = $boxTop - 18.0 - ($i * 18.0);
            $currentCommands[] = '0.38 0.40 0.43 rg';
            $currentCommands[] = $this->pdfText(62, $ry, 'F2', 8.5, $rowsLeft[$i]['label']);
            $currentCommands[] = '0.09 0.11 0.15 rg';
            $currentCommands[] = $this->pdfText(128, $ry, $rowsLeft[$i]['font'], 9, $rowsLeft[$i]['value']);

            if (isset($doc['metaRight'][$i])) {
                $currentCommands[] = '0.38 0.40 0.43 rg';
                $currentCommands[] = $this->pdfText(340, $ry, 'F2', 8.5, $doc['metaRight'][$i]['label']);
                $currentCommands[] = '0.09 0.11 0.15 rg';
                $currentCommands[] = $this->pdfText(425, $ry, $i === 0 ? 'F2' : 'F1', 9, (string) $doc['metaRight'][$i]['value']);
            }
        }

        $cursorY = $boxBottom - 22.0;

        // 3. Line Items Table Header
        $drawTableHeader = function () use (&$currentCommands, &$cursorY): void {
            $currentCommands[] = '0.93 0.94 0.96 rg';
            $currentCommands[] = sprintf('50 %.2f 512 20 re f', $cursorY - 5);
            $currentCommands[] = '0.25 0.28 0.33 rg';
            $currentCommands[] = $this->pdfText(58, $cursorY + 1, 'F2', 8.5, 'DESCRIPTION');
            $currentCommands[] = $this->pdfTextRight(380, $cursorY + 1, 'F2', 8.5, 'QTY');
            $currentCommands[] = $this->pdfTextRight(468, $cursorY + 1, 'F2', 8.5, 'UNIT PRICE');
            $currentCommands[] = $this->pdfTextRight(554, $cursorY + 1, 'F2', 8.5, 'AMOUNT');
            $cursorY -= 22.0;
        };

        $drawTableHeader();

        foreach ($doc['lineItems'] as $item) {
            $descLines = $this->wrapText((string) $item->description, 52);
            if ($descLines === []) {
                $descLines = ['Item'];
            }
            $rowHeight = max(18.0, (count($descLines) * 13.0) + 6.0);

            if ($cursorY - $rowHeight < $bottomMargin + 60.0) {
                $startNewPage();
                $drawTableHeader();
            }

            $qty = rtrim(rtrim(number_format((float) $item->quantity, 2, '.', ''), '0'), '.') ?: '0';
            $unitPrice = $this->money((float) $item->unit_price, $currency);
            $lineAmount = $this->money((float) ($item->amount ?? ((float) $item->quantity * (float) $item->unit_price)), $currency);

            $currentCommands[] = '0.09 0.11 0.15 rg';
            foreach ($descLines as $lineIdx => $line) {
                $currentCommands[] = $this->pdfText(58, $cursorY - ($lineIdx * 13.0), 'F1', 9.5, $line);
            }
            $currentCommands[] = $this->pdfTextRight(380, $cursorY, 'F1', 9.5, $qty);
            $currentCommands[] = $this->pdfTextRight(468, $cursorY, 'F1', 9.5, $unitPrice);
            $currentCommands[] = $this->pdfTextRight(554, $cursorY, 'F2', 9.5, $lineAmount);

            $cursorY -= $rowHeight;
            $currentCommands[] = '0.90 0.91 0.93 RG 0.4 w';
            $currentCommands[] = sprintf('50 %.2f m 562 %.2f l S', $cursorY + 4, $cursorY + 4);
        }

        // 4. Totals Summary Block
        $ensureSpace(115.0);
        $cursorY -= 12.0;

        $summaryRows = [
            ['label' => 'Subtotal', 'value' => $this->money((float) $doc['subtotal'], $currency), 'bold' => false],
        ];
        if ((float) $doc['discount'] > 0) {
            $summaryRows[] = ['label' => 'Discount', 'value' => '-'.$this->money((float) $doc['discount'], $currency), 'bold' => false];
        }
        $summaryRows[] = [
            'label' => sprintf('Tax (%s%%)', rtrim(rtrim(number_format((float) $doc['taxRate'], 3, '.', ''), '0'), '.') ?: '0'),
            'value' => $this->money((float) $doc['taxTotal'], $currency),
            'bold' => false,
        ];
        $summaryRows[] = ['label' => 'TOTAL', 'value' => $this->money((float) $doc['total'], $currency), 'bold' => true];

        if ($doc['amountPaid'] !== null) {
            $paid = (float) $doc['amountPaid'];
            $balance = max(0.0, (float) $doc['total'] - $paid);
            $summaryRows[] = ['label' => 'Amount Paid', 'value' => $this->money($paid, $currency), 'bold' => false];
            $summaryRows[] = ['label' => 'BALANCE DUE', 'value' => $this->money($balance, $currency), 'bold' => true];
        }

        foreach ($summaryRows as $row) {
            $currentCommands[] = $row['bold'] ? '0.0 0.502 0.376 rg' : '0.35 0.38 0.42 rg';
            $currentCommands[] = $this->pdfText(360, $cursorY, $row['bold'] ? 'F2' : 'F1', $row['bold'] ? 10.5 : 9.5, $row['label']);
            $currentCommands[] = $row['bold'] ? '0.09 0.11 0.15 rg' : '0.20 0.22 0.26 rg';
            $currentCommands[] = $this->pdfTextRight(554, $cursorY, $row['bold'] ? 'F2' : 'F1', $row['bold'] ? 10.5 : 9.5, $row['value']);
            $cursorY -= $row['bold'] ? 18.0 : 15.0;
        }

        // 5. Notes & Approval Stamp
        if (trim((string) $doc['notes']) !== '') {
            $ensureSpace(50.0);
            $cursorY -= 10.0;
            $currentCommands[] = '0.0 0.502 0.376 rg';
            $currentCommands[] = $this->pdfText(50, $cursorY, 'F2', 9.5, 'NOTES & TERMS');
            $cursorY -= 15.0;
            foreach ($this->wrapText((string) $doc['notes'], 92) as $line) {
                $ensureSpace(14.0);
                $currentCommands[] = '0.25 0.27 0.30 rg';
                $currentCommands[] = $this->pdfText(50, $cursorY, 'F1', 9.5, $line);
                $cursorY -= 13.0;
            }
        }

        if (! empty($doc['approvalStamp'])) {
            $ensureSpace(36.0);
            $cursorY -= 12.0;
            $currentCommands[] = '0.94 0.98 0.96 rg';
            $currentCommands[] = sprintf('50 %.2f 512 24 re f', $cursorY - 8);
            $currentCommands[] = '0.0 0.502 0.376 rg';
            $currentCommands[] = $this->pdfText(60, $cursorY, 'F2', 9.5, (string) $doc['approvalStamp']);
        }

        if (! empty($currentCommands)) {
            $pageStreams[] = implode("\n", $currentCommands);
        }

        return $this->compilePdfPages($pageStreams, "{$orgName}  |  {$doc['footerTag']}");
    }

    private function money(float $amount, string $currency): string
    {
        return strtoupper($currency).' '.number_format($amount, 2);
    }
}
