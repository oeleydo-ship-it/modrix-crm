<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Project;
use App\Services\AuditService;
use App\Services\NotificationService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ExpenseController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $status = trim((string) $request->query('status', ''));
        $category = trim((string) $request->query('category', ''));
        $projectId = trim((string) $request->query('project_id', ''));

        $expenses = Expense::query()
            ->with([
                'project:id,name,company_id',
                'company:id,name',
                'submitter:id,name,email,avatar_color',
                'approver:id,name,email',
                'invoice:id,number,status',
            ])
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(title) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(vendor, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(notes, \'\')) LIKE ?', [$like])
                        ->orWhereHas('project', fn ($pq) => $pq->whereRaw('LOWER(name) LIKE ?', [$like]))
                        ->orWhereHas('company', fn ($cq) => $cq->whereRaw('LOWER(name) LIKE ?', [$like]))
                        ->orWhereHas('submitter', fn ($uq) => $uq->whereRaw('LOWER(name) LIKE ?', [$like]));
                });
            })
            ->when($status !== '', fn ($q) => $q->where('status', $status))
            ->when($category !== '', fn ($q) => $q->where('category', $category))
            ->when($projectId !== '', fn ($q) => $q->where('project_id', (int) $projectId))
            ->orderByDesc('expense_date')
            ->orderByDesc('id')
            ->get();

        $allExpenses = Expense::query()->get(['id', 'amount', 'billable', 'status', 'invoice_id']);

        $totalApproved = 0.0;
        $unbilledBillable = 0.0;
        $pendingCount = 0;
        $reimbursedTotal = 0.0;

        foreach ($allExpenses as $exp) {
            $amount = (float) $exp->amount;

            if (in_array($exp->status, ['approved', 'reimbursed'], true)) {
                $totalApproved += $amount;
            }

            if ($exp->status === 'approved' && $exp->billable && $exp->invoice_id === null) {
                $unbilledBillable += $amount;
            }

            if ($exp->status === 'pending') {
                $pendingCount++;
            }

            if ($exp->status === 'reimbursed') {
                $reimbursedTotal += $amount;
            }
        }

        $projects = Project::query()->orderBy('name')->get(['id', 'company_id', 'name']);
        $companies = Company::query()->orderBy('name')->get(['id', 'name']);

        return Inertia::render('Expenses/Index', [
            'expenses' => $expenses,
            'kpis' => [
                'totalApproved' => round($totalApproved, 2),
                'unbilledBillable' => round($unbilledBillable, 2),
                'pendingCount' => $pendingCount,
                'reimbursedTotal' => round($reimbursedTotal, 2),
            ],
            'projects' => $projects,
            'companies' => $companies,
            'filters' => [
                'search' => $search,
                'status' => $status,
                'category' => $category,
                'project_id' => $projectId,
            ],
        ]);
    }

    public function store(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $this->validateExpense($request);

        $companyId = $validated['company_id'] ?? null;
        if ($companyId === null && ! empty($validated['project_id'])) {
            $companyId = Project::query()->whereKey($validated['project_id'])->value('company_id');
        }

        $expense = Expense::create([
            'project_id' => $validated['project_id'] ?? null,
            'company_id' => $companyId,
            'submitted_by' => $request->user()?->id,
            'title' => trim($validated['title']),
            'vendor' => isset($validated['vendor']) && trim((string) $validated['vendor']) !== ''
                ? trim((string) $validated['vendor'])
                : null,
            'category' => $validated['category'],
            'amount' => round((float) $validated['amount'], 2),
            'currency' => strtoupper($validated['currency'] ?? 'USD'),
            'expense_date' => $validated['expense_date'],
            'billable' => array_key_exists('billable', $validated) ? (bool) $validated['billable'] : true,
            'status' => 'pending',
            'notes' => $validated['notes'] ?? null,
        ]);

        $audit->record('expense.created', 'expense', $expense->id, [
            'title' => $expense->title,
            'category' => $expense->category,
            'amount' => (float) $expense->amount,
            'currency' => $expense->currency,
            'billable' => $expense->billable,
            'project_id' => $expense->project_id,
            'company_id' => $expense->company_id,
        ]);

        return redirect()->route('expenses.index')
            ->with('success', "Expense \"{$expense->title}\" submitted for approval.");
    }

    public function update(Request $request, Expense $expense, AuditService $audit): RedirectResponse
    {
        $validated = $this->validateExpense($request);

        $companyId = array_key_exists('company_id', $validated) ? $validated['company_id'] : $expense->company_id;
        $projectId = array_key_exists('project_id', $validated) ? $validated['project_id'] : $expense->project_id;
        if ($companyId === null && ! empty($projectId)) {
            $companyId = Project::query()->whereKey($projectId)->value('company_id');
        }

        $expense->update([
            'project_id' => $projectId,
            'company_id' => $companyId,
            'title' => trim($validated['title']),
            'vendor' => isset($validated['vendor']) && trim((string) $validated['vendor']) !== ''
                ? trim((string) $validated['vendor'])
                : null,
            'category' => $validated['category'],
            'amount' => round((float) $validated['amount'], 2),
            'currency' => isset($validated['currency']) ? strtoupper($validated['currency']) : $expense->currency,
            'expense_date' => $validated['expense_date'],
            'billable' => array_key_exists('billable', $validated) ? (bool) $validated['billable'] : $expense->billable,
            'notes' => array_key_exists('notes', $validated) ? $validated['notes'] : $expense->notes,
        ]);

        $audit->record('expense.updated', 'expense', $expense->id, [
            'title' => $expense->title,
            'category' => $expense->category,
            'amount' => (float) $expense->amount,
            'billable' => $expense->billable,
        ]);

        return redirect()->route('expenses.index')
            ->with('success', "Expense \"{$expense->title}\" updated.");
    }

    public function destroy(Expense $expense, AuditService $audit): RedirectResponse
    {
        $id = $expense->id;
        $title = $expense->title;
        $amount = (float) $expense->amount;

        $expense->delete();

        $audit->record('expense.deleted', 'expense', $id, [
            'title' => $title,
            'amount' => $amount,
        ]);

        return redirect()->route('expenses.index')
            ->with('success', "Expense \"{$title}\" deleted.");
    }

    public function decision(
        Request $request,
        Expense $expense,
        NotificationService $notifications,
        AuditService $audit
    ): RedirectResponse {
        $validated = $request->validate([
            'status' => ['required', Rule::in(['approved', 'rejected', 'reimbursed'])],
            'notes' => ['nullable', 'string', 'max:5000'],
        ]);

        $nextStatus = $validated['status'];
        $approver = $request->user();

        $updates = [
            'status' => $nextStatus,
            'approved_by' => $approver?->id,
            'approved_at' => now(),
        ];

        if (array_key_exists('notes', $validated) && $validated['notes'] !== null) {
            $updates['notes'] = $validated['notes'];
        }

        $expense->update($updates);

        if ($expense->submitted_by) {
            $statusLabel = ucfirst($nextStatus);
            $formattedAmount = number_format((float) $expense->amount, 2);
            $actorName = $approver?->name ?? 'An administrator';

            $notifications->notify(
                $expense->submitted_by,
                "expense.{$nextStatus}",
                "Expense {$statusLabel}: {$expense->title}",
                "Your {$expense->currency} {$formattedAmount} expense was marked as {$nextStatus} by {$actorName}.",
                '/expenses',
                $expense->org_id,
            );
        }

        $audit->record("expense.{$nextStatus}", 'expense', $expense->id, [
            'title' => $expense->title,
            'amount' => (float) $expense->amount,
            'status' => $nextStatus,
            'submitted_by' => $expense->submitted_by,
        ]);

        return redirect()->back()
            ->with('success', "Expense \"{$expense->title}\" marked as {$nextStatus}.");
    }

    public function invoiceBillable(Request $request, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'expense_ids' => ['nullable', 'array', 'min:1'],
            'expense_ids.*' => ['integer'],
            'project_id' => [
                'nullable',
                'integer',
                Rule::exists('projects', 'id')->where('org_id', $orgId),
            ],
            'due_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $requestedIds = collect($validated['expense_ids'] ?? [])
            ->map(static fn ($id) => (int) $id)
            ->unique()
            ->values();

        $projectIdInput = ! empty($validated['project_id']) ? (int) $validated['project_id'] : null;

        if ($requestedIds->isEmpty() && $projectIdInput === null) {
            throw ValidationException::withMessages([
                'expense_ids' => 'Select at least one approved billable expense or provide a project.',
            ]);
        }

        $invoice = DB::transaction(function () use ($orgId, $requestedIds, $projectIdInput, $validated) {
            if ($requestedIds->isNotEmpty()) {
                $expenses = Expense::query()
                    ->whereIn('id', $requestedIds)
                    ->with(['project:id,name,company_id,deal_id', 'project.deal:id,contact_id'])
                    ->orderBy('expense_date')
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();

                if ($expenses->count() !== $requestedIds->count()) {
                    throw ValidationException::withMessages([
                        'expense_ids' => 'One or more selected expenses do not belong to the active organization.',
                    ]);
                }

                foreach ($expenses as $expense) {
                    if ($expense->status !== 'approved') {
                        throw ValidationException::withMessages([
                            'expense_ids' => "Expense \"{$expense->title}\" must be approved before invoicing.",
                        ]);
                    }
                    if (! $expense->billable) {
                        throw ValidationException::withMessages([
                            'expense_ids' => "Expense \"{$expense->title}\" is marked non-billable.",
                        ]);
                    }
                    if ($expense->invoice_id !== null) {
                        throw ValidationException::withMessages([
                            'expense_ids' => "Expense \"{$expense->title}\" has already been invoiced.",
                        ]);
                    }
                }
            } else {
                $expenses = Expense::query()
                    ->where('project_id', $projectIdInput)
                    ->where('status', 'approved')
                    ->where('billable', true)
                    ->whereNull('invoice_id')
                    ->with(['project:id,name,company_id,deal_id', 'project.deal:id,contact_id'])
                    ->orderBy('expense_date')
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();

                if ($expenses->isEmpty()) {
                    throw ValidationException::withMessages([
                        'project_id' => 'No approved unbilled billable expenses found for this project.',
                    ]);
                }
            }

            $distinctProjectIds = $expenses->pluck('project_id')->filter()->unique()->values();
            $resolvedProjectId = $projectIdInput ?? ($distinctProjectIds->count() === 1 ? (int) $distinctProjectIds->first() : null);

            $distinctCompanyIds = $expenses->pluck('company_id')->filter()->unique()->values();
            $resolvedCompanyId = $distinctCompanyIds->first() !== null
                ? (int) $distinctCompanyIds->first()
                : null;

            $resolvedContactId = null;
            if ($resolvedProjectId !== null) {
                $project = $expenses->firstWhere('project_id', $resolvedProjectId)?->project
                    ?? Project::query()->with('deal:id,contact_id')->find($resolvedProjectId);
                if ($resolvedCompanyId === null && $project?->company_id) {
                    $resolvedCompanyId = (int) $project->company_id;
                }
                $resolvedContactId = $project?->deal?->contact_id;
            }

            if ($resolvedContactId === null && $resolvedCompanyId !== null) {
                $resolvedContactId = Contact::query()
                    ->where('company_id', $resolvedCompanyId)
                    ->orderBy('id')
                    ->value('id');
            }

            $currency = strtoupper((string) ($expenses->first()?->currency ?: 'USD'));
            $count = $expenses->count();
            $defaultNotes = "Billable project & workspace expenses ({$count} item".($count === 1 ? '' : 's').').';

            $invoice = Invoice::create([
                'org_id' => $orgId,
                'project_id' => $resolvedProjectId,
                'company_id' => $resolvedCompanyId,
                'contact_id' => $resolvedContactId,
                'status' => 'draft',
                'issue_date' => now()->toDateString(),
                'due_date' => $validated['due_date'] ?? now()->addDays(30)->toDateString(),
                'currency' => $currency,
                'tax_rate' => 0,
                'discount' => 0,
                'notes' => $validated['notes'] ?? $defaultNotes,
            ]);

            $lineItems = $expenses->values()->map(function (Expense $expense, int $index): array {
                $vendorSuffix = $expense->vendor ? " ({$expense->vendor})" : '';
                $dateSuffix = $expense->expense_date ? ' — '.$expense->expense_date->toDateString() : '';
                $description = mb_substr("{$expense->title}{$vendorSuffix}{$dateSuffix}", 0, 255);

                return [
                    'description' => $description,
                    'quantity' => 1,
                    'unit_price' => round((float) $expense->amount, 2),
                    'position' => $index + 1,
                ];
            })->all();

            $invoice->syncLineItems($lineItems);

            $updated = Expense::query()
                ->whereIn('id', $expenses->pluck('id'))
                ->whereNull('invoice_id')
                ->update(['invoice_id' => $invoice->id]);

            if ($updated !== $expenses->count()) {
                throw ValidationException::withMessages([
                    'expense_ids' => 'One or more selected expenses were already invoiced.',
                ]);
            }

            return [
                'invoice' => $invoice->fresh(['lineItems']),
                'expense_ids' => $expenses->pluck('id')->all(),
                'count' => $expenses->count(),
            ];
        });

        $createdInvoice = $invoice['invoice'];

        $audit->record('expense.invoiced', 'invoice', $createdInvoice->id, [
            'invoice_number' => $createdInvoice->number,
            'expense_ids' => $invoice['expense_ids'],
            'expenses_count' => $invoice['count'],
            'total' => (float) $createdInvoice->total,
        ]);

        return redirect()->route('expenses.index')
            ->with('success', "Created invoice {$createdInvoice->number} from {$invoice['count']} billable expense".($invoice['count'] === 1 ? '' : 's').'.');
    }

    private function validateExpense(Request $request): array
    {
        $orgId = TenantContext::id();

        return $request->validate([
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
            'title' => ['required', 'string', 'max:255'],
            'vendor' => ['nullable', 'string', 'max:255'],
            'category' => ['required', Rule::in(Expense::CATEGORIES)],
            'amount' => ['required', 'numeric', 'min:0.01', 'max:999999999.99'],
            'currency' => ['nullable', 'string', 'size:3'],
            'expense_date' => ['required', 'date'],
            'billable' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:5000'],
        ]);
    }
}
