<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Invoice;
use App\Models\Product;
use App\Models\Subscription;
use App\Models\Ticket;
use App\Services\AuditService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class SubscriptionController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $status = trim((string) $request->query('status', ''));
        $billingCycle = trim((string) $request->query('billing_cycle', ''));

        $subscriptions = Subscription::query()
            ->with([
                'company:id,name,domain,industry',
                'product:id,name,sku,unit_price,billing_type,currency',
            ])
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(plan_name) LIKE ?', [$like])
                        ->orWhereHas('company', fn ($cq) => $cq->whereRaw('LOWER(name) LIKE ?', [$like]))
                        ->orWhereHas('product', fn ($pq) => $pq->whereRaw('LOWER(name) LIKE ?', [$like])
                            ->orWhereRaw('LOWER(sku) LIKE ?', [$like]));
                });
            })
            ->when($status !== '', fn ($q) => $q->where('status', $status))
            ->when($billingCycle !== '', fn ($q) => $q->where('billing_cycle', $billingCycle))
            ->orderByRaw("CASE status WHEN 'past_due' THEN 1 WHEN 'active' THEN 2 WHEN 'trialing' THEN 3 ELSE 4 END")
            ->orderBy('current_period_end')
            ->orderByDesc('id')
            ->get();

        $allSubscriptions = Subscription::query()->get([
            'id',
            'company_id',
            'billing_cycle',
            'amount',
            'status',
            'current_period_end',
        ]);

        $today = now()->toDateString();
        $soonCutoff = now()->addDays(30)->toDateString();

        $totalMrr = 0.0;
        $activeCount = 0;
        $pastDueCount = 0;
        $renewingSoonCount = 0;

        foreach ($allSubscriptions as $sub) {
            if ($sub->status === 'active') {
                $totalMrr += $sub->mrr();
                $activeCount++;
            } elseif ($sub->status === 'past_due') {
                $pastDueCount++;
            }

            if (in_array($sub->status, ['active', 'trialing'], true) && $sub->current_period_end) {
                $periodEndStr = $sub->current_period_end->toDateString();
                if ($periodEndStr >= $today && $periodEndStr <= $soonCutoff) {
                    $renewingSoonCount++;
                }
            }
        }

        $totalMrr = round($totalMrr, 2);
        $totalArr = round($totalMrr * 12, 2);

        $healthByCompany = $this->computeCompanyHealthMap($allSubscriptions);

        $enrichedSubscriptions = $subscriptions->map(function (Subscription $sub) use ($healthByCompany) {
            $data = $sub->toArray();
            $data['mrr'] = $sub->mrr();
            $data['company_health'] = $healthByCompany[$sub->company_id] ?? 100;

            return $data;
        })->values();

        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $products = Product::query()
            ->where('status', 'active')
            ->orderBy('name')
            ->get(['id', 'name', 'sku', 'unit_price', 'billing_type', 'currency']);

        return Inertia::render('Subscriptions/Index', [
            'subscriptions' => $enrichedSubscriptions,
            'kpis' => [
                'mrr' => $totalMrr,
                'arr' => $totalArr,
                'activeCount' => $activeCount,
                'pastDueCount' => $pastDueCount,
                'renewingSoonCount' => $renewingSoonCount,
            ],
            'companies' => $companies,
            'products' => $products,
            'filters' => [
                'search' => $search,
                'status' => $status,
                'billing_cycle' => $billingCycle,
            ],
        ]);
    }

    public function store(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $this->validateSubscription($request);
        $status = $validated['status'] ?? 'active';

        $subscription = Subscription::create([
            'company_id' => $validated['company_id'],
            'product_id' => $validated['product_id'] ?? null,
            'plan_name' => trim($validated['plan_name']),
            'billing_cycle' => $validated['billing_cycle'],
            'amount' => round((float) $validated['amount'], 2),
            'seats' => (int) ($validated['seats'] ?? 1),
            'status' => $status,
            'started_at' => $validated['started_at'],
            'current_period_end' => $validated['current_period_end'],
            'canceled_at' => $status === 'canceled' ? now() : null,
            'auto_renew' => array_key_exists('auto_renew', $validated) ? (bool) $validated['auto_renew'] : true,
        ]);

        $audit->record('subscription.created', 'subscription', $subscription->id, [
            'company_id' => $subscription->company_id,
            'plan_name' => $subscription->plan_name,
            'billing_cycle' => $subscription->billing_cycle,
            'amount' => (float) $subscription->amount,
            'mrr' => $subscription->mrr(),
        ]);

        return redirect()->route('subscriptions.index')
            ->with('success', "Subscription {$subscription->plan_name} created.");
    }

    public function update(Request $request, Subscription $subscription, AuditService $audit): RedirectResponse
    {
        $validated = $this->validateSubscription($request);
        $nextStatus = $validated['status'] ?? $subscription->status;

        $canceledAt = $subscription->canceled_at;
        if ($nextStatus === 'canceled' && $canceledAt === null) {
            $canceledAt = now();
        } elseif ($nextStatus !== 'canceled') {
            $canceledAt = null;
        }

        $subscription->update([
            'company_id' => $validated['company_id'],
            'product_id' => $validated['product_id'] ?? null,
            'plan_name' => trim($validated['plan_name']),
            'billing_cycle' => $validated['billing_cycle'],
            'amount' => round((float) $validated['amount'], 2),
            'seats' => (int) ($validated['seats'] ?? $subscription->seats ?? 1),
            'status' => $nextStatus,
            'started_at' => $validated['started_at'],
            'current_period_end' => $validated['current_period_end'],
            'canceled_at' => $canceledAt,
            'auto_renew' => array_key_exists('auto_renew', $validated) ? (bool) $validated['auto_renew'] : $subscription->auto_renew,
        ]);

        $audit->record('subscription.updated', 'subscription', $subscription->id, [
            'plan_name' => $subscription->plan_name,
            'status' => $subscription->status,
            'amount' => (float) $subscription->amount,
            'mrr' => $subscription->mrr(),
        ]);

        return redirect()->back()
            ->with('success', "Subscription {$subscription->plan_name} updated.");
    }

    public function updateStatus(Request $request, Subscription $subscription, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', Rule::in(Subscription::STATUSES)],
        ]);

        $nextStatus = $validated['status'];

        $subscription->update([
            'status' => $nextStatus,
            'canceled_at' => $nextStatus === 'canceled' ? ($subscription->canceled_at ?? now()) : null,
        ]);

        $audit->record('subscription.status_updated', 'subscription', $subscription->id, [
            'plan_name' => $subscription->plan_name,
            'status' => $nextStatus,
        ]);

        return redirect()->back()
            ->with('success', "Subscription status set to {$nextStatus}.");
    }

    public function destroy(Subscription $subscription, AuditService $audit): RedirectResponse
    {
        $planName = $subscription->plan_name;
        $subId = $subscription->id;
        $subscription->delete();

        $audit->record('subscription.deleted', 'subscription', $subId, [
            'plan_name' => $planName,
        ]);

        return redirect()->route('subscriptions.index')
            ->with('success', "Subscription {$planName} deleted.");
    }

    public function generateInvoice(Subscription $subscription, AuditService $audit): RedirectResponse
    {
        $subscription->loadMissing(['company:id,name', 'product:id,name,currency']);

        $contactId = Contact::query()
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
                'status' => 'draft',
                'issue_date' => now()->toDateString(),
                'due_date' => now()->addDays(30)->toDateString(),
                'currency' => $currency,
                'tax_rate' => 0,
                'discount' => 0,
                'notes' => "Subscription renewal for {$subscription->plan_name} ({$subscription->billing_cycle}, {$seatLabel}).",
            ]);

            $invoice->syncLineItems([
                [
                    'description' => mb_substr("{$subscription->plan_name} ({$subscription->billing_cycle} - {$seatLabel})", 0, 255),
                    'quantity' => 1,
                    'unit_price' => $amount,
                    'position' => 1,
                ],
            ]);

            if ($subscription->status === 'active' && $subscription->current_period_end !== null) {
                $periodEnd = Carbon::parse($subscription->current_period_end);
                $nextPeriodEnd = $subscription->billing_cycle === 'annual'
                    ? $periodEnd->copy()->addYear()
                    : $periodEnd->copy()->addMonth();

                $subscription->update([
                    'current_period_end' => $nextPeriodEnd->toDateString(),
                ]);
            }

            return $invoice->fresh(['lineItems']);
        });

        $subscription->refresh();

        $audit->record('subscription.invoice_generated', 'subscription', $subscription->id, [
            'invoice_id' => $invoice->id,
            'invoice_number' => $invoice->number,
            'amount' => (float) $invoice->total,
            'current_period_end' => $subscription->current_period_end?->toDateString(),
        ]);

        return redirect()->back()
            ->with('success', "Generated invoice {$invoice->number} for {$subscription->plan_name}.");
    }

    /**
     * Compute company health scores (0..100) using active subscription status,
     * open urgent tickets (-15 each), and overdue invoices (-20 each).
     *
     * @param  Collection<int, Subscription>  $subscriptions
     * @return array<int, int>
     */
    private function computeCompanyHealthMap($subscriptions): array
    {
        $companyIds = $subscriptions->pluck('company_id')->filter()->unique()->values();
        if ($companyIds->isEmpty()) {
            return [];
        }

        $statusesByCompany = [];
        foreach ($subscriptions as $sub) {
            $statusesByCompany[$sub->company_id][] = $sub->status;
        }

        $urgentTicketsByCompany = Ticket::query()
            ->whereIn('company_id', $companyIds)
            ->whereNotIn('status', ['resolved', 'closed'])
            ->where('priority', 'urgent')
            ->selectRaw('company_id, COUNT(*) as cnt')
            ->groupBy('company_id')
            ->pluck('cnt', 'company_id');

        $today = now()->toDateString();
        $overdueInvoicesByCompany = Invoice::query()
            ->whereIn('company_id', $companyIds)
            ->where(function ($q) use ($today) {
                $q->where('status', 'overdue')
                    ->orWhere(function ($sub) use ($today) {
                        $sub->where('status', 'sent')
                            ->whereDate('due_date', '<', $today)
                            ->whereColumn('total', '>', 'amount_paid');
                    });
            })
            ->selectRaw('company_id, COUNT(*) as cnt')
            ->groupBy('company_id')
            ->pluck('cnt', 'company_id');

        $healthMap = [];
        foreach ($companyIds as $companyId) {
            $statuses = $statusesByCompany[$companyId] ?? [];

            if (in_array('active', $statuses, true)) {
                $score = 100;
            } elseif (in_array('trialing', $statuses, true)) {
                $score = 85;
            } elseif (in_array('past_due', $statuses, true)) {
                $score = 65;
            } else {
                $score = 40;
            }

            $urgentTickets = (int) ($urgentTicketsByCompany[$companyId] ?? 0);
            $overdueInvoices = (int) ($overdueInvoicesByCompany[$companyId] ?? 0);

            $score -= ($urgentTickets * 15);
            $score -= ($overdueInvoices * 20);

            $healthMap[(int) $companyId] = max(0, min(100, $score));
        }

        return $healthMap;
    }

    private function validateSubscription(Request $request): array
    {
        $orgId = TenantContext::id();

        return $request->validate([
            'company_id' => [
                'required',
                'integer',
                Rule::exists('companies', 'id')->where('org_id', $orgId),
            ],
            'product_id' => [
                'nullable',
                'integer',
                Rule::exists('products', 'id')->where('org_id', $orgId),
            ],
            'plan_name' => ['required', 'string', 'max:255'],
            'billing_cycle' => ['required', Rule::in(Subscription::BILLING_CYCLES)],
            'amount' => ['required', 'numeric', 'min:0'],
            'seats' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'status' => ['nullable', Rule::in(Subscription::STATUSES)],
            'started_at' => ['required', 'date'],
            'current_period_end' => ['required', 'date', 'after_or_equal:started_at'],
            'auto_renew' => ['nullable', 'boolean'],
        ]);
    }
}
