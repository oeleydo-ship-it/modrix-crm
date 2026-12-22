<?php

namespace App\Http\Controllers;

use App\Mail\ContactTemplateMail;
use App\Models\Activity;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\PortalComment;
use App\Models\Product;
use App\Models\Project;
use App\Models\Quote;
use App\Models\RecentView;
use App\Models\TimeEntry;
use App\Models\WorkspacePaymentGateway;
use App\Services\AuditService;
use App\Services\BillingPdfService;
use App\Services\PaymentReceiptService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class InvoiceController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $status = trim((string) $request->query('status', ''));

        $invoices = Invoice::query()
            ->with([
                'company:id,name',
                'contact:id,name,email',
                'project:id,name',
                'quote:id,number',
                'paymentGateway:id,provider,display_name,mode',
                'lineItems',
                'payments',
            ])
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(number) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(title, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(po_number, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(reference, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(notes, \'\')) LIKE ?', [$like])
                        ->orWhereHas('company', fn ($cq) => $cq->whereRaw('LOWER(name) LIKE ?', [$like]))
                        ->orWhereHas('contact', fn ($cq) => $cq->whereRaw('LOWER(name) LIKE ?', [$like]))
                        ->orWhereHas('project', fn ($pq) => $pq->whereRaw('LOWER(name) LIKE ?', [$like]));
                });
            })
            ->when($status !== '', fn ($q) => $q->where('status', $status))
            ->latest('id')
            ->get();

        $allInvoices = Invoice::query()->get(['id', 'status', 'due_date', 'total', 'amount_paid']);
        $today = now()->toDateString();

        $outstanding = 0.0;
        $overdue = 0.0;
        $overdueCount = 0;

        foreach ($allInvoices as $inv) {
            $balance = max(0.0, round((float) $inv->total - (float) $inv->amount_paid, 2));
            if (in_array($inv->status, ['sent', 'overdue'], true)) {
                $outstanding += $balance;
            }
            $isOverdue = $inv->status === 'overdue'
                || ($inv->status === 'sent' && $inv->due_date && $inv->due_date->toDateString() < $today);
            if ($isOverdue && $balance > 0) {
                $overdue += $balance;
                $overdueCount++;
            }
        }

        $paidThisMonth = (float) Payment::query()
            ->whereBetween('paid_at', [now()->startOfMonth(), now()->endOfMonth()])
            ->sum('amount');

        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $contacts = Contact::query()->orderBy('name')->get(['id', 'company_id', 'name', 'email']);
        $projects = Project::query()->orderBy('name')->get(['id', 'company_id', 'name']);
        $quotes = Quote::query()->orderByDesc('id')->get(['id', 'number', 'company_id', 'contact_id']);
        [$products, $paymentGateways] = $this->activeBillingCatalog();

        return Inertia::render('Invoices/Index', [
            'invoices' => $invoices,
            'kpis' => [
                'outstanding' => round($outstanding, 2),
                'overdue' => round($overdue, 2),
                'overdue_count' => $overdueCount,
                'paid_this_month' => round($paidThisMonth, 2),
            ],
            'companies' => $companies,
            'contacts' => $contacts,
            'projects' => $projects,
            'quotes' => $quotes,
            'products' => $products,
            'paymentGateways' => $paymentGateways,
            'filters' => [
                'search' => $search,
                'status' => $status,
            ],
        ]);
    }

    public function show(Invoice $invoice): Response
    {
        RecentView::record($invoice);

        $invoice->ensurePaymentToken();

        $invoice->load([
            'company',
            'contact',
            'project',
            'quote',
            'paymentGateway:id,provider,display_name,mode',
            'lineItems',
            'payments.gateway:id,display_name,provider',
            'timeEntries' => fn ($q) => $q->with(['task:id,title', 'user:id,name']),
            'portalComments',
        ]);

        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $contacts = Contact::query()->orderBy('name')->get(['id', 'company_id', 'name', 'email']);
        $projects = Project::query()->orderBy('name')->get(['id', 'company_id', 'name']);
        [$products, $paymentGateways] = $this->activeBillingCatalog();
        $workspaceGateways = WorkspacePaymentGateway::query()
            ->where('org_id', $invoice->org_id)
            ->where('is_enabled', true)
            ->orderByDesc('is_default')
            ->orderBy('id')
            ->get()
            ->map(fn (WorkspacePaymentGateway $gw) => $gw->toPublicCheckoutArray())
            ->values();

        return Inertia::render('Invoices/Show', [
            'invoice' => $invoice,
            'companies' => $companies,
            'contacts' => $contacts,
            'projects' => $projects,
            'products' => $products,
            'paymentGateways' => $paymentGateways,
            'workspaceGateways' => $workspaceGateways,
            'paymentUrl' => url("/pay/invoice/{$invoice->payment_token}"),
            'documentTheme' => TenantContext::organization()?->documentTemplateConfig(),
        ]);
    }

    public function print(Invoice $invoice): Response
    {
        $invoice->load([
            'organization:id,name,slug,plan',
            'company',
            'contact',
            'project:id,name',
            'quote:id,number',
            'paymentGateway:id,provider,display_name,mode',
            'lineItems',
            'payments',
        ]);

        return Inertia::render('Invoices/Print', [
            'invoice' => $invoice,
            'documentTheme' => TenantContext::organization()?->documentTemplateConfig(),
        ]);
    }

    public function downloadPdf(Request $request, Invoice $invoice, BillingPdfService $pdf): HttpResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);

        $binary = $pdf->renderInvoicePdf($invoice, $org->name, [
            'template' => $request->query('template'),
            'accent' => $request->query('accent'),
            'font' => $request->query('font'),
        ]);
        $filename = preg_replace('/[^A-Za-z0-9\-_]/', '-', (string) $invoice->number).'.pdf';

        return response($binary, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function addComment(Request $request, Invoice $invoice, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'body' => ['required', 'string', 'min:1', 'max:2000'],
        ]);

        $user = $request->user();
        $comment = PortalComment::create([
            'org_id' => $invoice->org_id,
            'user_id' => $user?->id,
            'commentable_type' => 'invoice',
            'commentable_id' => $invoice->id,
            'author_name' => $user?->name ?? 'Team Member',
            'author_type' => 'team',
            'body' => trim($validated['body']),
        ]);

        $audit->record('invoice.commented', 'invoice', $invoice->id, [
            'comment_id' => $comment->id,
            'source' => 'workspace',
        ]);

        return redirect()->back()->with('success', 'Comment added.');
    }

    public function store(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $this->validateInvoice($request, true);

        $invoice = DB::transaction(function () use ($validated) {
            $invoice = Invoice::create([
                'quote_id' => $validated['quote_id'] ?? null,
                'project_id' => $validated['project_id'] ?? null,
                'company_id' => $validated['company_id'] ?? null,
                'contact_id' => $validated['contact_id'] ?? null,
                'title' => $validated['title'] ?? null,
                'status' => $validated['status'] ?? 'draft',
                'issue_date' => $validated['issue_date'] ?? now()->toDateString(),
                'due_date' => $validated['due_date'] ?? now()->addDays(30)->toDateString(),
                'currency' => strtoupper($validated['currency'] ?? 'USD'),
                'tax_rate' => $validated['tax_rate'] ?? 0,
                'discount' => $validated['discount'] ?? 0,
                'notes' => $validated['notes'] ?? null,
                'requested_payment_methods' => $validated['requested_payment_methods'] ?? null,
                'preferred_payment_method' => $validated['preferred_payment_method'] ?? null,
                'payment_gateway_id' => $validated['payment_gateway_id'] ?? null,
                'payment_instructions' => $validated['payment_instructions'] ?? null,
                'terms_conditions' => $validated['terms_conditions'] ?? null,
                'po_number' => $validated['po_number'] ?? null,
                'reference' => $validated['reference'] ?? null,
            ]);

            $invoice->syncLineItems($validated['line_items']);

            return $invoice->fresh(['lineItems']);
        });

        $audit->record('invoice.created', 'invoice', $invoice->id, [
            'number' => $invoice->number,
            'total' => $invoice->total,
        ]);

        return redirect("/invoices/{$invoice->id}")
            ->with('success', "Invoice {$invoice->number} created.");
    }

    public function update(Request $request, Invoice $invoice, AuditService $audit): RedirectResponse
    {
        $validated = $this->validateInvoice($request, false);

        DB::transaction(function () use ($invoice, $validated) {
            $invoice->update([
                'quote_id' => array_key_exists('quote_id', $validated) ? $validated['quote_id'] : $invoice->quote_id,
                'project_id' => array_key_exists('project_id', $validated) ? $validated['project_id'] : $invoice->project_id,
                'company_id' => array_key_exists('company_id', $validated) ? $validated['company_id'] : $invoice->company_id,
                'contact_id' => array_key_exists('contact_id', $validated) ? $validated['contact_id'] : $invoice->contact_id,
                'title' => array_key_exists('title', $validated) ? $validated['title'] : $invoice->title,
                'status' => $validated['status'] ?? $invoice->status,
                'issue_date' => $validated['issue_date'] ?? $invoice->issue_date,
                'due_date' => array_key_exists('due_date', $validated) ? $validated['due_date'] : $invoice->due_date,
                'currency' => isset($validated['currency']) ? strtoupper($validated['currency']) : $invoice->currency,
                'tax_rate' => $validated['tax_rate'] ?? $invoice->tax_rate,
                'discount' => $validated['discount'] ?? $invoice->discount,
                'notes' => array_key_exists('notes', $validated) ? $validated['notes'] : $invoice->notes,
                'requested_payment_methods' => array_key_exists('requested_payment_methods', $validated)
                    ? $validated['requested_payment_methods']
                    : $invoice->requested_payment_methods,
                'preferred_payment_method' => array_key_exists('preferred_payment_method', $validated)
                    ? $validated['preferred_payment_method']
                    : $invoice->preferred_payment_method,
                'payment_gateway_id' => array_key_exists('payment_gateway_id', $validated)
                    ? $validated['payment_gateway_id']
                    : $invoice->payment_gateway_id,
                'payment_instructions' => array_key_exists('payment_instructions', $validated)
                    ? $validated['payment_instructions']
                    : $invoice->payment_instructions,
                'terms_conditions' => array_key_exists('terms_conditions', $validated)
                    ? $validated['terms_conditions']
                    : $invoice->terms_conditions,
                'po_number' => array_key_exists('po_number', $validated) ? $validated['po_number'] : $invoice->po_number,
                'reference' => array_key_exists('reference', $validated) ? $validated['reference'] : $invoice->reference,
            ]);

            if (array_key_exists('line_items', $validated)) {
                $invoice->syncLineItems($validated['line_items']);
            } else {
                $invoice->recalculateTotals();
            }
        });

        $audit->record('invoice.updated', 'invoice', $invoice->id, [
            'number' => $invoice->number,
            'total' => $invoice->total,
        ]);

        return redirect()->back()->with('success', "Invoice {$invoice->number} updated.");
    }

    public function destroy(Invoice $invoice, AuditService $audit): RedirectResponse
    {
        $id = $invoice->id;
        $number = $invoice->number;

        $invoice->delete();

        $audit->record('invoice.deleted', 'invoice', $id, [
            'number' => $number,
        ]);

        return redirect()->route('invoices.index')
            ->with('success', "Invoice {$number} deleted.");
    }

    public function markSent(Invoice $invoice, AuditService $audit): RedirectResponse
    {
        $invoice->update(['status' => 'sent']);

        $audit->record('invoice.sent', 'invoice', $invoice->id, [
            'number' => $invoice->number,
        ]);

        return redirect()->back()->with('success', "Invoice {$invoice->number} marked as sent.");
    }

    public function markVoid(Invoice $invoice, AuditService $audit): RedirectResponse
    {
        DB::transaction(function () use ($invoice) {
            $invoice->update(['status' => 'void']);
            TimeEntry::withoutGlobalScopes()
                ->where('invoice_id', $invoice->id)
                ->update(['invoice_id' => null]);
        });

        $audit->record('invoice.voided', 'invoice', $invoice->id, [
            'number' => $invoice->number,
        ]);

        return redirect()->back()->with('success', "Invoice {$invoice->number} voided.");
    }

    public function duplicate(Invoice $invoice, AuditService $audit): RedirectResponse
    {
        $invoice->load('lineItems');

        $copy = DB::transaction(function () use ($invoice) {
            $copy = Invoice::create([
                'quote_id' => $invoice->quote_id,
                'project_id' => $invoice->project_id,
                'company_id' => $invoice->company_id,
                'contact_id' => $invoice->contact_id,
                'title' => $invoice->title,
                'status' => 'draft',
                'issue_date' => now()->toDateString(),
                'due_date' => now()->addDays(30)->toDateString(),
                'currency' => $invoice->currency ?: 'USD',
                'tax_rate' => $invoice->tax_rate,
                'discount' => $invoice->discount,
                'notes' => $invoice->notes,
                'requested_payment_methods' => $invoice->requested_payment_methods,
                'preferred_payment_method' => $invoice->preferred_payment_method,
                'payment_gateway_id' => $invoice->payment_gateway_id,
                'payment_instructions' => $invoice->payment_instructions,
                'terms_conditions' => $invoice->terms_conditions,
                'po_number' => $invoice->po_number,
                'reference' => $invoice->reference,
            ]);

            $items = $invoice->lineItems->map(fn ($item) => [
                'description' => $item->description,
                'quantity' => $item->quantity,
                'unit_price' => $item->unit_price,
                'position' => $item->position,
            ])->all();

            $copy->syncLineItems($items);

            return $copy->fresh(['lineItems']);
        });

        $audit->record('invoice.duplicated', 'invoice', $copy->id, [
            'source_invoice_id' => $invoice->id,
            'number' => $copy->number,
            'total' => $copy->total,
        ]);

        return redirect("/invoices/{$copy->id}")
            ->with('success', "Invoice {$invoice->number} duplicated as {$copy->number}.");
    }

    public function sendReminder(Request $request, Invoice $invoice, AuditService $audit): RedirectResponse
    {
        if (in_array($invoice->status, ['paid', 'void'], true)) {
            return redirect()->back()->with('error', 'Cannot send a payment reminder for a paid or void invoice.');
        }

        $invoice->loadMissing(['contact', 'company']);
        $token = $invoice->ensurePaymentToken();
        $paymentUrl = url("/pay/invoice/{$token}");
        $balance = number_format($invoice->remainingBalance(), 2);

        $requestedMethod = $invoice->preferred_payment_method
            ?: (is_array($invoice->requested_payment_methods) && count($invoice->requested_payment_methods) > 0
                ? implode(', ', $invoice->requested_payment_methods)
                : null);

        $subject = "Payment Reminder: Invoice {$invoice->number}";
        if ($invoice->title) {
            $subject .= " - {$invoice->title}";
        }

        $lines = [
            "Hello" . ($invoice->contact?->name ? " {$invoice->contact->name}" : '') . ',',
            '',
            "This is a friendly reminder regarding Invoice {$invoice->number}.",
            "Balance Due: {$invoice->currency} {$balance}",
        ];
        if ($invoice->due_date) {
            $lines[] = "Due Date: {$invoice->due_date->toDateString()}";
        }
        if ($requestedMethod) {
            $lines[] = "Requested Payment Method: {$requestedMethod}";
        }
        if ($invoice->payment_instructions) {
            $lines[] = "Payment Instructions: {$invoice->payment_instructions}";
        }
        $lines[] = "Pay Online: {$paymentUrl}";

        $body = implode("\n", $lines);

        if ($invoice->contact?->email) {
            try {
                Mail::to($invoice->contact->email, $invoice->contact->name)->send(
                    new ContactTemplateMail(
                        emailSubject: $subject,
                        emailBody: $body,
                        replyToEmail: $request->user()?->email,
                        replyToName: $request->user()?->name,
                    )
                );
            } catch (\Throwable $e) {
                report($e);
            }
        }

        Activity::create([
            'actor_id' => $request->user()?->id,
            'contact_id' => $invoice->contact_id,
            'project_id' => $invoice->project_id,
            'type' => 'email',
            'subject' => $subject,
            'body' => $body,
        ]);

        $invoice->forceFill([
            'reminder_sent_at' => now(),
            'reminder_count' => (int) $invoice->reminder_count + 1,
        ])->save();

        $audit->record('invoice.reminder_sent', 'invoice', $invoice->id, [
            'number' => $invoice->number,
            'reminder_count' => $invoice->reminder_count,
            'preferred_payment_method' => $invoice->preferred_payment_method,
            'requested_payment_methods' => $invoice->requested_payment_methods,
            'payment_url' => $paymentUrl,
        ]);

        return redirect()->back()->with('success', "Payment reminder sent for Invoice {$invoice->number}.");
    }

    public function recordPayment(
        Request $request,
        Invoice $invoice,
        AuditService $audit,
        WebhookService $webhooks
    ): RedirectResponse {
        if ($invoice->status === 'void') {
            return redirect()->back()->withErrors([
                'amount' => 'Cannot record payment on a void invoice.',
            ]);
        }

        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'method' => ['nullable', 'in:bank_transfer,card,cash,check,other'],
            'workspace_payment_gateway_id' => ['nullable', 'integer'],
            'paid_at' => ['nullable', 'date'],
            'reference' => ['nullable', 'string', 'max:255'],
        ]);

        $gateway = null;
        if (! empty($validated['workspace_payment_gateway_id'])) {
            $gateway = WorkspacePaymentGateway::query()
                ->where('org_id', $invoice->org_id)
                ->find((int) $validated['workspace_payment_gateway_id']);
        }

        $wasPaid = $invoice->status === 'paid';

        [$payment, $becamePaid] = DB::transaction(function () use ($invoice, $validated, $wasPaid, $gateway) {
            $paidAt = isset($validated['paid_at']) ? $validated['paid_at'] : now();

            $payment = Payment::create([
                'org_id' => $invoice->org_id,
                'invoice_id' => $invoice->id,
                'workspace_payment_gateway_id' => $gateway?->id,
                'amount' => round((float) $validated['amount'], 2),
                'method' => $validated['method'] ?? ($gateway?->provider === 'manual' ? 'bank_transfer' : ($gateway ? 'card' : 'bank_transfer')),
                'provider' => $gateway?->provider,
                'paid_at' => $paidAt,
                'reference' => $validated['reference'] ?? null,
                'status' => 'completed',
            ]);

            $invoice->recalculatePayments();
            $invoice->refresh();

            $becamePaid = false;
            $total = round((float) $invoice->total, 2);
            $paid = round((float) $invoice->amount_paid, 2);

            if ($paid >= $total && $total > 0) {
                $invoice->update([
                    'status' => 'paid',
                    'paid_at' => $payment->paid_at ?? now(),
                ]);
                $becamePaid = ! $wasPaid;
            }

            return [$payment, $becamePaid];
        });

        $audit->record('invoice.payment_recorded', 'invoice', $invoice->id, [
            'number' => $invoice->number,
            'payment_id' => $payment->id,
            'amount' => $payment->amount,
            'method' => $payment->method,
            'status' => $invoice->status,
        ]);

        if ($becamePaid) {
            $webhooks->dispatch('invoice.paid', $invoice->fresh(['company', 'contact', 'payments'])->toArray());
        }

        if ($payment->status === 'completed') {
            app(PaymentReceiptService::class)->issueAndSendReceipt($payment, false, $request->user()?->id);
        }

        return redirect()->back()->with('success', "Recorded payment of \${$payment->amount} for {$invoice->number} (Receipt {$payment->receipt_number}).");
    }

    public function downloadReceiptPdf(Invoice $invoice, BillingPdfService $pdf, ?Payment $payment = null): HttpResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403);

        $paymentModel = $payment
            ? $invoice->payments()->where('id', $payment->id)->firstOrFail()
            : $invoice->payments()->where('status', 'completed')->firstOrFail();

        $binary = $pdf->renderPaymentReceiptPdf($paymentModel, $org->name);
        $filename = preg_replace('/[^A-Za-z0-9\-_]/', '-', $paymentModel->ensureReceiptNumber()).'.pdf';

        return response($binary, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function sendReceipt(Request $request, Invoice $invoice, Payment $payment, PaymentReceiptService $receipts): RedirectResponse
    {
        $paymentModel = $invoice->payments()->where('id', $payment->id)->firstOrFail();
        $receipts->issueAndSendReceipt($paymentModel, true, $request->user()?->id);

        return redirect()->back()->with('success', "Payment receipt {$paymentModel->receipt_number} sent for {$invoice->number}.");
    }

    public function invoiceProjectTime(
        Request $request,
        Project $project,
        AuditService $audit
    ): RedirectResponse {
        $validated = $request->validate([
            'hourly_rate' => ['nullable', 'numeric', 'min:0'],
            'time_entry_ids' => ['nullable', 'array'],
            'time_entry_ids.*' => ['integer'],
            'milestone_ids' => ['nullable', 'array'],
            'milestone_ids.*' => ['integer'],
            'task_ids' => ['nullable', 'array'],
            'task_ids.*' => ['integer'],
            'expense_ids' => ['nullable', 'array'],
            'expense_ids.*' => ['integer'],
            'due_date' => ['nullable', 'date'],
            'tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string'],
        ]);

        $hasExplicitSelection = $request->hasAny([
            'time_entry_ids',
            'milestone_ids',
            'task_ids',
            'expense_ids',
        ]);

        $timeEntryQuery = TimeEntry::query()
            ->where('project_id', $project->id)
            ->whereNull('invoice_id')
            ->where('is_billable', true)
            ->where(function ($q) {
                $q->whereNull('task_id')
                    ->orWhereHas('task', fn ($tq) => $tq->where('is_billable', true));
            })
            ->with(['task:id,title,is_billable,hourly_rate', 'user:id,name'])
            ->orderBy('logged_at')
            ->orderBy('id');

        if ($hasExplicitSelection) {
            $selectedTimeIds = array_map('intval', $validated['time_entry_ids'] ?? []);
            $entries = count($selectedTimeIds) > 0
                ? $timeEntryQuery->whereIn('id', $selectedTimeIds)->get()
                : collect();
        } else {
            $entries = $timeEntryQuery->get();
        }

        $selectedMilestoneIds = array_map('intval', $validated['milestone_ids'] ?? []);
        $milestones = count($selectedMilestoneIds) > 0
            ? $project->milestones()
                ->whereIn('id', $selectedMilestoneIds)
                ->where('completed', true)
                ->whereNull('invoice_id')
                ->orderBy('due_date')
                ->orderBy('id')
                ->get()
            : collect();

        $selectedTaskIds = array_map('intval', $validated['task_ids'] ?? []);
        $tasks = count($selectedTaskIds) > 0
            ? $project->tasks()
                ->whereIn('id', $selectedTaskIds)
                ->where('is_billable', true)
                ->whereNull('invoice_id')
                ->where('fixed_amount', '>', 0)
                ->orderBy('position')
                ->orderBy('id')
                ->get()
            : collect();

        $selectedExpenseIds = array_map('intval', $validated['expense_ids'] ?? []);
        $expenses = count($selectedExpenseIds) > 0
            ? $project->expenses()
                ->whereIn('id', $selectedExpenseIds)
                ->where('billable', true)
                ->whereNull('invoice_id')
                ->orderBy('expense_date')
                ->orderBy('id')
                ->get()
            : collect();

        if ($entries->isEmpty() && $milestones->isEmpty() && $tasks->isEmpty() && $expenses->isEmpty()) {
            return redirect()->back()->withErrors([
                'time_entries' => 'No unbilled billable items selected for this project.',
            ]);
        }

        $hourlyRate = round((float) ($validated['hourly_rate'] ?? 0), 2);
        if ($entries->isNotEmpty() && $hourlyRate <= 0) {
            $missingRate = $entries->contains(fn ($e) => ((float) ($e->hourly_rate ?? $e->task?->hourly_rate ?? 0)) <= 0);
            if ($missingRate) {
                return redirect()->back()->withErrors([
                    'hourly_rate' => 'Please enter an hourly rate greater than 0 for billable time entries.',
                ]);
            }
        }

        $project->loadMissing('deal:id,contact_id');
        $totalMilestonesCount = max(1, $project->milestones()->count());
        $defaultMilestoneAmount = round((float) ($project->budget ?? 0) / $totalMilestonesCount, 2);

        $invoice = DB::transaction(function () use (
            $project,
            $entries,
            $milestones,
            $tasks,
            $expenses,
            $validated,
            $hourlyRate,
            $defaultMilestoneAmount
        ) {
            $invoice = Invoice::create([
                'project_id' => $project->id,
                'company_id' => $project->company_id,
                'contact_id' => $project->deal?->contact_id,
                'status' => 'draft',
                'issue_date' => now()->toDateString(),
                'due_date' => $validated['due_date'] ?? now()->addDays(30)->toDateString(),
                'currency' => 'USD',
                'tax_rate' => $validated['tax_rate'] ?? 0,
                'discount' => $validated['discount'] ?? 0,
                'notes' => $validated['notes'] ?? "Project billing invoice for \"{$project->name}\".",
            ]);

            $items = [];
            $pos = 1;

            foreach ($milestones as $milestone) {
                $amount = round((float) ($milestone->amount ?? $defaultMilestoneAmount), 2);
                if ($amount <= 0) {
                    continue;
                }
                $items[] = [
                    'description' => mb_substr("Milestone: {$milestone->title}", 0, 255),
                    'quantity' => 1,
                    'unit_price' => $amount,
                    'position' => $pos++,
                ];
            }

            foreach ($tasks as $task) {
                $amount = round((float) $task->fixed_amount, 2);
                if ($amount <= 0) {
                    continue;
                }
                $items[] = [
                    'description' => mb_substr("Task: {$task->title}", 0, 255),
                    'quantity' => 1,
                    'unit_price' => $amount,
                    'position' => $pos++,
                ];
            }

            foreach ($entries as $entry) {
                $prefix = $entry->task ? "{$entry->task->title}: " : '';
                $note = $entry->note ?: 'Billable project work';
                $who = $entry->user ? " ({$entry->user->name})" : '';
                $rate = round((float) ($entry->hourly_rate ?? $entry->task?->hourly_rate ?? $hourlyRate), 2);

                $items[] = [
                    'description' => mb_substr("{$prefix}{$note}{$who}", 0, 255),
                    'quantity' => (float) $entry->hours,
                    'unit_price' => $rate,
                    'position' => $pos++,
                ];
            }

            foreach ($expenses as $expense) {
                $amount = round((float) $expense->amount, 2);
                if ($amount <= 0) {
                    continue;
                }
                $vendor = $expense->vendor ? " ({$expense->vendor})" : '';
                $items[] = [
                    'description' => mb_substr("Expense: {$expense->title}{$vendor}", 0, 255),
                    'quantity' => 1,
                    'unit_price' => $amount,
                    'position' => $pos++,
                ];
            }

            $invoice->syncLineItems($items);

            if ($entries->isNotEmpty()) {
                TimeEntry::query()
                    ->whereIn('id', $entries->pluck('id'))
                    ->update(['invoice_id' => $invoice->id]);
            }

            if ($milestones->isNotEmpty()) {
                $project->milestones()
                    ->whereIn('id', $milestones->pluck('id'))
                    ->update(['invoice_id' => $invoice->id]);
            }

            if ($tasks->isNotEmpty()) {
                $project->tasks()
                    ->whereIn('id', $tasks->pluck('id'))
                    ->update(['invoice_id' => $invoice->id]);
            }

            if ($expenses->isNotEmpty()) {
                $project->expenses()
                    ->whereIn('id', $expenses->pluck('id'))
                    ->update(['invoice_id' => $invoice->id]);
            }

            return $invoice->fresh(['lineItems']);
        });

        $audit->record('invoice.created_from_project', 'invoice', $invoice->id, [
            'number' => $invoice->number,
            'project_id' => $project->id,
            'entries_count' => $entries->count(),
            'milestones_count' => $milestones->count(),
            'tasks_count' => $tasks->count(),
            'expenses_count' => $expenses->count(),
            'hourly_rate' => $hourlyRate,
            'total' => $invoice->total,
        ]);

        return redirect("/invoices/{$invoice->id}")
            ->with('success', "Created Invoice {$invoice->number} for project \"{$project->name}\".");
    }

    private function activeBillingCatalog(): array
    {
        $products = Product::query()
            ->where('status', 'active')
            ->orderBy('name')
            ->get(['id', 'name', 'sku', 'unit_price', 'currency', 'description']);

        $paymentGateways = WorkspacePaymentGateway::query()
            ->where('is_enabled', true)
            ->orderByDesc('is_default')
            ->orderBy('id')
            ->get(['id', 'provider', 'display_name', 'is_default', 'mode']);

        return [$products, $paymentGateways];
    }

    private function validateInvoice(Request $request, bool $requireLineItems): array
    {
        $orgId = TenantContext::id();

        return $request->validate([
            'quote_id' => [
                'nullable',
                'integer',
                Rule::exists('quotes', 'id')->where('org_id', $orgId),
            ],
            'project_id' => [
                'nullable',
                'integer',
                Rule::exists('projects', 'id')->where('org_id', $orgId),
            ],
            'company_id' => [
                'nullable',
                'integer',
                Rule::exists('companies', 'id')->where('org_id', $orgId),
            ],
            'contact_id' => [
                'nullable',
                'integer',
                Rule::exists('contacts', 'id')->where('org_id', $orgId),
            ],
            'title' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', 'in:draft,sent,paid,overdue,void'],
            'issue_date' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
            'currency' => ['nullable', 'string', 'size:3'],
            'tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string'],
            'requested_payment_methods' => ['nullable', 'array'],
            'requested_payment_methods.*' => ['string', 'max:60'],
            'preferred_payment_method' => ['nullable', 'string', 'max:60'],
            'payment_gateway_id' => [
                'nullable',
                'integer',
                Rule::exists('workspace_payment_gateways', 'id')->where('org_id', $orgId),
            ],
            'payment_instructions' => ['nullable', 'string'],
            'terms_conditions' => ['nullable', 'string'],
            'po_number' => ['nullable', 'string', 'max:80'],
            'reference' => ['nullable', 'string', 'max:120'],
            'line_items' => [$requireLineItems ? 'required' : 'sometimes', 'array', 'min:1'],
            'line_items.*.description' => ['required', 'string', 'max:255'],
            'line_items.*.quantity' => ['required', 'numeric', 'min:0.01'],
            'line_items.*.unit_price' => ['required', 'numeric', 'min:0'],
            'line_items.*.position' => ['nullable', 'integer', 'min:0'],
        ]);
    }
}
