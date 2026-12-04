<?php

namespace App\Console\Commands;

use App\Models\Contact;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\Subscription;
use App\Services\AuditService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

class ProcessRecurringSubscriptions extends Command
{
    protected $signature = 'modrix:process-subscriptions';

    protected $description = 'Generate renewal invoices for due auto-renewing subscriptions and mark past-due invoices overdue.';

    public function handle(AuditService $audit, WebhookService $webhooks): int
    {
        $today = now()->toDateString();
        $renewedCount = 0;
        $overdueCount = 0;

        // 1. Mark past-due sent invoices as overdue
        $pastDueInvoices = Invoice::withoutGlobalScopes()
            ->where('status', 'sent')
            ->whereNotNull('due_date')
            ->whereDate('due_date', '<', $today)
            ->get();

        foreach ($pastDueInvoices as $inv) {
            $inv->update(['status' => 'overdue']);
            $overdueCount++;
        }

        // 2. Process due auto-renewing subscriptions
        $dueSubscriptions = Subscription::withoutGlobalScopes()
            ->with(['company:id,name', 'product:id,name,currency'])
            ->where('status', 'active')
            ->where('auto_renew', true)
            ->whereNotNull('current_period_end')
            ->whereDate('current_period_end', '<=', $today)
            ->get();

        foreach ($dueSubscriptions as $subscription) {
            try {
                $org = Organization::query()->find($subscription->org_id);
                if (! $org) {
                    continue;
                }
                TenantContext::set($org);

                $contactId = Contact::withoutGlobalScopes()
                    ->where('org_id', $subscription->org_id)
                    ->where('company_id', $subscription->company_id)
                    ->orderBy('id')
                    ->value('id');

                $invoice = DB::transaction(function () use ($subscription, $contactId) {
                    $currency = strtoupper($subscription->product?->currency ?? 'USD');
                    $amount = round((float) $subscription->amount, 2);
                    $seatLabel = $subscription->seats === 1 ? '1 seat' : "{$subscription->seats} seats";

                    $invoice = Invoice::create([
                        'org_id' => $subscription->org_id,
                        'company_id' => $subscription->company_id,
                        'contact_id' => $contactId,
                        'status' => 'sent',
                        'issue_date' => now()->toDateString(),
                        'due_date' => now()->addDays(30)->toDateString(),
                        'currency' => $currency,
                        'tax_rate' => 0,
                        'discount' => 0,
                        'notes' => "Automated renewal for {$subscription->plan_name} ({$subscription->billing_cycle}, {$seatLabel}).",
                    ]);

                    $invoice->syncLineItems([
                        [
                            'description' => mb_substr("{$subscription->plan_name} ({$subscription->billing_cycle} - {$seatLabel})", 0, 255),
                            'quantity' => 1,
                            'unit_price' => $amount,
                            'position' => 1,
                        ],
                    ]);

                    $periodEnd = Carbon::parse($subscription->current_period_end);
                    $nextPeriodEnd = $subscription->billing_cycle === 'annual'
                        ? $periodEnd->copy()->addYear()
                        : $periodEnd->copy()->addMonth();

                    $subscription->update([
                        'current_period_end' => $nextPeriodEnd->toDateString(),
                    ]);

                    return $invoice->fresh(['lineItems']);
                });

                $audit->record('subscription.auto_renewed', 'subscription', $subscription->id, [
                    'invoice_id' => $invoice->id,
                    'invoice_number' => $invoice->number,
                    'amount' => (float) $invoice->total,
                ]);

                $webhooks->dispatch('invoice.created', $invoice->toArray());
                $renewedCount++;
            } catch (Throwable $e) {
                Log::warning('Recurring subscription billing failed', [
                    'subscription_id' => $subscription->id,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        $this->info("Processed subscriptions: {$renewedCount} renewed, {$overdueCount} invoices marked overdue.");

        return self::SUCCESS;
    }
}
