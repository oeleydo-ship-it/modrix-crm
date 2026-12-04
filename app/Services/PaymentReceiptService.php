<?php

namespace App\Services;

use App\Mail\ContactTemplateMail;
use App\Models\Activity;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\Payment;
use Illuminate\Support\Facades\Mail;

class PaymentReceiptService
{
    public function __construct(
        private readonly AuditService $audit,
    ) {}

    /**
     * Issue a receipt number and send a confirmation receipt email to the invoice contact (idempotent unless $force = true).
     */
    public function issueAndSendReceipt(Payment $payment, bool $force = false, ?int $actorId = null): bool
    {
        if ($payment->status !== 'completed') {
            return false;
        }

        $receiptNumber = $payment->ensureReceiptNumber();

        if (! $force && $payment->receipt_sent_at !== null) {
            return false;
        }

        $payment->loadMissing([
            'invoice.company',
            'invoice.contact',
            'gateway',
        ]);

        $invoice = $payment->invoice;
        if (! $invoice instanceof Invoice) {
            return false;
        }

        $token = $invoice->ensurePaymentToken();
        $org = Organization::query()->find($invoice->org_id);
        $orgName = $org?->name ?? 'ModrixCRM';
        $currency = strtoupper((string) ($invoice->currency ?: 'USD'));
        $balance = $invoice->remainingBalance();
        $methodLabel = $payment->gateway?->display_name
            ?: ($payment->provider ? ucfirst($payment->provider) : ucwords(str_replace('_', ' ', (string) $payment->method)));

        $receiptUrl = url("/pay/invoice/{$token}/receipt/{$payment->id}");
        $pdfUrl = url("/pay/invoice/{$token}/receipt/{$payment->id}/pdf");

        $subject = "Payment Receipt {$receiptNumber} for Invoice {$invoice->number} ({$orgName})";
        $lines = [
            "Thank you for your payment to {$orgName}.",
            '',
            "Receipt Number: {$receiptNumber}",
            "Invoice Number: {$invoice->number}",
            "Amount Paid: {$currency} ".number_format((float) $payment->amount, 2),
            "Payment Method: {$methodLabel}",
            'Paid At: '.($payment->paid_at?->format('M j, Y H:i') ?? now()->format('M j, Y H:i')),
        ];
        if (! empty($payment->reference)) {
            $lines[] = "Transaction / Reference: {$payment->reference}";
        }
        $lines[] = "Remaining Balance: {$currency} ".number_format($balance, 2);
        $lines[] = '';
        $lines[] = "View Receipt Online: {$receiptUrl}";
        $lines[] = "Download PDF Receipt: {$pdfUrl}";

        $body = implode("\n", $lines);
        $emailed = false;

        if ($invoice->contact?->email) {
            try {
                Mail::to($invoice->contact->email, $invoice->contact->name)->send(
                    new ContactTemplateMail(
                        emailSubject: $subject,
                        emailBody: $body,
                    )
                );
                $emailed = true;
            } catch (\Throwable $e) {
                report($e);
            }
        }

        $payment->forceFill([
            'receipt_sent_at' => now(),
        ])->save();

        if ($invoice->contact_id) {
            Activity::withoutGlobalScopes()->create([
                'org_id' => $invoice->org_id,
                'actor_id' => $actorId,
                'contact_id' => $invoice->contact_id,
                'project_id' => $invoice->project_id,
                'type' => 'email',
                'subject' => $subject,
                'body' => $body,
            ]);
        }

        $this->audit->record('invoice.receipt_issued', 'invoice', $invoice->id, [
            'org_id' => $invoice->org_id,
            'number' => $invoice->number,
            'payment_id' => $payment->id,
            'receipt_number' => $receiptNumber,
            'amount' => $payment->amount,
            'emailed' => $emailed,
        ]);

        return true;
    }
}
