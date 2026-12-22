<?php

namespace App\Http\Controllers;

use App\Models\Activity;
use App\Models\Company;
use App\Models\Contact;
use App\Models\ContactList;
use App\Models\FileAttachment;
use App\Models\RecentView;
use App\Models\Task;
use App\Services\AuditService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CompanyController extends Controller
{
    private const VIEWS = ['all', 'mine', 'recent', 'new_this_month'];

    private const SORT_COLUMNS = [
        'name' => 'LOWER(companies.name)',
        'phone' => "COALESCE(companies.phone, '')",
        'website' => "LOWER(COALESCE(companies.website, companies.domain, ''))",
        'city' => "LOWER(COALESCE(companies.city, ''))",
        'state' => "LOWER(COALESCE(companies.state, ''))",
    ];

    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $industry = trim((string) $request->query('industry', ''));
        $size = trim((string) $request->query('size', ''));
        $label = trim((string) $request->query('label', ''));
        $view = (string) $request->query('view', 'all');
        $view = in_array($view, self::VIEWS, true) ? $view : 'all';
        $sort = (string) $request->query('sort', '');
        $sort = array_key_exists($sort, self::SORT_COLUMNS) ? $sort : 'name';
        $sorted = $request->query('sort') === $sort;
        $dir = $request->query('dir') === 'desc' ? 'desc' : 'asc';
        $userId = $request->user()?->id;

        $companies = Company::query()
            ->select('companies.*')
            ->withCount(['contacts', 'deals', 'projects'])
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(name) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(domain, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(website, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(email, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(phone, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(industry, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(location, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(address, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(city, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(country, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(tax_id, \'\')) LIKE ?', [$like]);
                });
            })
            ->when($industry !== '', fn ($q) => $q->where('industry', $industry))
            ->when($size !== '', fn ($q) => $q->where('size', $size))
            ->when($label !== '', fn ($q) => $q->whereJsonContains('labels', $label))
            // Companies have no owner of their own: "mine" follows my contacts and deals.
            ->when($view === 'mine', fn ($q) => $q->where(fn ($sub) => $sub
                ->whereHas('contacts', fn ($cq) => $cq->where('owner_id', $userId))
                ->orWhereHas('deals', fn ($dq) => $dq->where('owner_id', $userId))))
            ->when($view === 'new_this_month', fn ($q) => $q->where('companies.created_at', '>=', now()->startOfMonth()))
            ->when($view === 'recent', fn ($q) => $q
                ->join('recent_views', fn ($join) => $join
                    ->on('recent_views.record_id', '=', 'companies.id')
                    ->where('recent_views.record_type', 'company')
                    ->where('recent_views.org_id', TenantContext::id())
                    ->where('recent_views.user_id', $userId)))
            ->when($view === 'recent' && ! $sorted, fn ($q) => $q->latest('recent_views.viewed_at'))
            ->orderByRaw(self::SORT_COLUMNS[$sort].' '.$dir)
            ->orderBy('companies.id')
            ->with('contacts:id,company_id')
            ->paginate(15)
            ->withQueryString()
            ->through(fn (Company $company) => $company
                ->setAttribute('contact_ids', $company->contacts->modelKeys())
                ->unsetRelation('contacts'));

        $industries = Company::query()
            ->whereNotNull('industry')
            ->distinct()
            ->orderBy('industry')
            ->pluck('industry')
            ->values();

        return Inertia::render('Companies/Index', [
            'companies' => $companies,
            'industries' => $industries,
            'labelOptions' => $this->labelOptions(),
            'contactLists' => ContactList::query()->withCount('contacts')->orderBy('name')->get(),
            'filters' => [
                'search' => $search,
                'industry' => $industry,
                'size' => $size,
                'label' => $label,
                'view' => $view,
                // Recently viewed keeps its own order until a column is chosen.
                'sort' => $view === 'recent' && ! $sorted ? '' : $sort,
                'dir' => $dir,
            ],
        ]);
    }

    /** Add one label to the selected companies, or take it away. */
    public function updateLabels(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:200'],
            'ids.*' => ['integer'],
            'label' => ['required', 'string', 'max:50'],
            'remove' => ['boolean'],
        ]);
        $label = trim($validated['label']);
        $remove = (bool) ($validated['remove'] ?? false);

        // The workspace scope keeps other workspaces' companies out.
        $companies = Company::query()->whereKey($validated['ids'])->get();
        foreach ($companies as $company) {
            $labels = collect($company->labels ?? [])->reject(fn ($item) => $item === $label);
            $company->update(['labels' => ($remove ? $labels : $labels->push($label))->values()->all()]);
        }
        $audit->record($remove ? 'companies.label_removed' : 'companies.label_assigned', 'company', null, [
            'count' => $companies->count(),
            'label' => $label,
        ]);

        return redirect()->back()->with('success', $remove
            ? "Removed \"{$label}\" from {$companies->count()} compan".($companies->count() === 1 ? 'y.' : 'ies.')
            : "Labelled {$companies->count()} compan".($companies->count() === 1 ? 'y' : 'ies')." \"{$label}\".");
    }

    /** @return list<string> the workspace's customer groups plus every label in use */
    private function labelOptions(): array
    {
        $groups = TenantContext::organization()?->resolvedModuleSetup()['companies']['customer_groups'] ?? [];
        $used = Company::query()->whereNotNull('labels')->pluck('labels')->flatten();

        return collect($groups)->merge($used)->filter()->unique()->values()->all();
    }

    public function show(Company $company): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');
        RecentView::record($company);

        $company->load([
            'contacts' => fn ($q) => $q->with('owner:id,name,avatar_color')->orderBy('name'),
            'deals' => fn ($q) => $q->with(['contact:id,name', 'owner:id,name,avatar_color'])->latest('id'),
            'projects' => fn ($q) => $q
                ->with(['owner:id,name,avatar_color', 'deal:id,title'])
                ->withCount([
                    'tasks',
                    'tasks as completed_tasks_count' => fn ($tq) => $tq->where('status', 'done'),
                ])
                ->latest('id'),
            'quotes' => fn ($q) => $q->with(['deal:id,title', 'contact:id,name,email'])->latest('id'),
            'invoices' => fn ($q) => $q->with(['payments', 'quote:id,number', 'project:id,name'])->latest('id'),
            'creditNotes' => fn ($q) => $q->with(['invoice:id,number,status,currency,total,amount_paid'])->latest('id'),
            'subscriptions' => fn ($q) => $q->with(['product:id,name,sku,unit_price,billing_type,currency'])->latest('id'),
            'contracts' => fn ($q) => $q->with(['owner:id,name,email,avatar_color', 'contact:id,name,email'])->latest('id'),
            'expenses' => fn ($q) => $q
                ->with(['project:id,name', 'submitter:id,name,email,avatar_color', 'invoice:id,number,status'])
                ->orderByDesc('expense_date')
                ->orderByDesc('id'),
            'tickets' => fn ($q) => $q->with(['assignee:id,name,email,avatar_color', 'contact:id,name,email'])->latest('id'),
            'vaultItems' => fn ($q) => $q->with('creator:id,name,email')->latest('id'),
            'properties' => fn ($q) => $q->latest('id'),
        ]);

        $projectIds = $company->projects->pluck('id');
        $contactIds = $company->contacts->pluck('id');
        $dealIds = $company->deals->pluck('id');

        $tasks = $projectIds->isNotEmpty()
            ? Task::query()
                ->whereIn('project_id', $projectIds)
                ->with([
                    'project:id,name',
                    'assignee:id,name,email,avatar_color,title',
                    'milestone:id,title,due_date,completed',
                ])
                ->orderBy('position')
                ->orderBy('id')
                ->get()
            : collect();

        $files = FileAttachment::query()
            ->where('attachable_type', 'company')
            ->where('attachable_id', $company->id)
            ->with('uploader:id,name,email,avatar_color')
            ->latest('id')
            ->get();

        $activities = ($contactIds->isNotEmpty() || $dealIds->isNotEmpty() || $projectIds->isNotEmpty())
            ? Activity::query()
                ->where(function ($q) use ($contactIds, $dealIds, $projectIds) {
                    if ($contactIds->isNotEmpty()) {
                        $q->orWhereIn('contact_id', $contactIds);
                    }
                    if ($dealIds->isNotEmpty()) {
                        $q->orWhereIn('deal_id', $dealIds);
                    }
                    if ($projectIds->isNotEmpty()) {
                        $q->orWhereIn('project_id', $projectIds);
                    }
                })
                ->with([
                    'actor:id,name,email,avatar_color',
                    'contact:id,name',
                    'deal:id,title',
                    'project:id,name',
                ])
                ->latest('id')
                ->limit(30)
                ->get()
            : collect();

        $members = $org->users()->orderBy('users.name')->get([
            'users.id',
            'users.name',
            'users.email',
            'users.avatar_color',
            'users.title',
        ]);

        $statementData = $this->buildCompanyStatement($company);

        return Inertia::render('Companies/Show', [
            'company' => $company,
            'contacts' => $company->contacts,
            'deals' => $company->deals,
            'projects' => $company->projects,
            'quotes' => $company->quotes,
            'invoices' => $company->invoices,
            'creditNotes' => $company->creditNotes,
            'subscriptions' => $company->subscriptions,
            'contracts' => $company->contracts,
            'expenses' => $company->expenses,
            'tickets' => $company->tickets,
            'tasks' => $tasks,
            'files' => $files,
            'vaultItems' => $company->vaultItems,
            'activities' => $activities,
            'members' => $members,
            'statement' => $statementData,
        ]);
    }

    /**
     * Build chronological customer financial statement and summary totals.
     *
     * @return array{
     *     entries: array<int, array<string, mixed>>,
     *     totalInvoiced: float,
     *     totalPaid: float,
     *     totalCredited: float,
     *     balanceDue: float,
     *     activeMrr: float,
     * }
     */
    private function buildCompanyStatement(Company $company): array
    {
        $rawEntries = [];
        $totalInvoiced = 0.0;
        $totalPaid = 0.0;
        $totalCredited = 0.0;

        foreach ($company->invoices as $invoice) {
            if ($invoice->status !== 'void') {
                $invoiceTotal = round((float) $invoice->total, 2);
                $totalInvoiced += $invoiceTotal;
                $issueDate = $invoice->issue_date?->toDateString()
                    ?? $invoice->created_at?->toDateString()
                    ?? now()->toDateString();

                $rawEntries[] = [
                    'id' => "inv-{$invoice->id}",
                    'date' => $issueDate,
                    'type' => 'invoice',
                    'reference' => $invoice->number,
                    'description' => 'Invoice '.$invoice->number.($invoice->project ? " ({$invoice->project->name})" : ''),
                    'debit' => $invoiceTotal,
                    'credit' => 0.0,
                    'link' => "/invoices/{$invoice->id}",
                    'sort_ts' => $invoice->issue_date?->timestamp ?? $invoice->created_at?->timestamp ?? 0,
                    'sort_order' => 1,
                ];
            }

            foreach ($invoice->payments as $payment) {
                $paymentAmount = round((float) $payment->amount, 2);
                $totalPaid += $paymentAmount;
                $paidDate = $payment->paid_at?->toDateString()
                    ?? $payment->created_at?->toDateString()
                    ?? now()->toDateString();
                $methodLabel = str_replace('_', ' ', ucfirst((string) $payment->method));

                $rawEntries[] = [
                    'id' => "pay-{$payment->id}",
                    'date' => $paidDate,
                    'type' => 'payment',
                    'reference' => $payment->reference ?: $invoice->number,
                    'description' => "Payment for {$invoice->number} ({$methodLabel})",
                    'debit' => 0.0,
                    'credit' => $paymentAmount,
                    'link' => "/invoices/{$invoice->id}",
                    'sort_ts' => $payment->paid_at?->timestamp ?? $payment->created_at?->timestamp ?? 0,
                    'sort_order' => 2,
                ];
            }
        }

        foreach ($company->creditNotes as $creditNote) {
            if ($creditNote->status === 'void') {
                continue;
            }

            $creditTotal = round((float) $creditNote->total, 2);
            $totalCredited += $creditTotal;
            $issueDate = $creditNote->issue_date?->toDateString()
                ?? $creditNote->created_at?->toDateString()
                ?? now()->toDateString();

            $rawEntries[] = [
                'id' => "cn-{$creditNote->id}",
                'date' => $issueDate,
                'type' => 'credit_note',
                'reference' => $creditNote->number,
                'description' => 'Credit Note '.$creditNote->number.($creditNote->reference ? " ({$creditNote->reference})" : ''),
                'debit' => 0.0,
                'credit' => $creditTotal,
                'link' => '/credit-notes',
                'sort_ts' => $creditNote->issue_date?->timestamp ?? $creditNote->created_at?->timestamp ?? 0,
                'sort_order' => 3,
            ];
        }

        usort($rawEntries, function (array $a, array $b): int {
            $dateCmp = strcmp($a['date'], $b['date']);
            if ($dateCmp !== 0) {
                return $dateCmp;
            }
            if ($a['sort_ts'] !== $b['sort_ts']) {
                return $a['sort_ts'] <=> $b['sort_ts'];
            }
            if ($a['sort_order'] !== $b['sort_order']) {
                return $a['sort_order'] <=> $b['sort_order'];
            }

            return strcmp($a['id'], $b['id']);
        });

        $runningBalance = 0.0;
        $entries = [];
        foreach ($rawEntries as $entry) {
            $runningBalance = round($runningBalance + $entry['debit'] - $entry['credit'], 2);
            $entries[] = [
                'id' => $entry['id'],
                'date' => $entry['date'],
                'type' => $entry['type'],
                'reference' => $entry['reference'],
                'description' => $entry['description'],
                'debit' => $entry['debit'],
                'credit' => $entry['credit'],
                'balance' => $runningBalance,
                'link' => $entry['link'],
            ];
        }

        $activeMrr = 0.0;
        foreach ($company->subscriptions as $subscription) {
            $mrr = $subscription->mrr();
            $subscription->setAttribute('mrr', $mrr);
            if ($subscription->status === 'active') {
                $activeMrr += $mrr;
            }
        }

        $totalInvoiced = round($totalInvoiced, 2);
        $totalPaid = round($totalPaid, 2);
        $totalCredited = round($totalCredited, 2);
        $balanceDue = round($totalInvoiced - $totalPaid - $totalCredited, 2);

        return [
            'entries' => $entries,
            'totalInvoiced' => $totalInvoiced,
            'totalPaid' => $totalPaid,
            'totalCredited' => $totalCredited,
            'balanceDue' => $balanceDue,
            'activeMrr' => round($activeMrr, 2),
        ];
    }

    public function store(Request $request, AuditService $audit): RedirectResponse
    {
        $org = TenantContext::organization();
        if ($org && ! $org->hasPlanFeature('companies')) {
            return redirect()->back()->with('error', 'Companies module is not enabled on your current plan. Upgrade your workspace plan in Settings.');
        }
        if ($org && ! $org->withinQuota('companies_limit', $org->companies()->count())) {
            $limit = $org->planQuotaLimit('companies_limit');

            return redirect()->back()->with('error', "Company quota reached ({$limit} companies on your current plan). Upgrade your workspace plan to add more companies.");
        }

        $validated = $this->validateCompany($request);

        $company = Company::create([
            ...$validated,
            'arr' => $validated['arr'] ?? 0,
        ]);

        $audit->record('company.created', 'company', $company->id, [
            'name' => $company->name,
        ]);

        return redirect()->back()
            ->with('success', "Company \"{$company->name}\" created.")
            ->with('createdCompanyId', $company->id);
    }

    public function update(Request $request, Company $company, AuditService $audit): RedirectResponse
    {
        $validated = $this->validateCompany($request);

        $company->update([
            ...$validated,
            'arr' => $validated['arr'] ?? 0,
        ]);

        $audit->record('company.updated', 'company', $company->id, [
            'name' => $company->name,
        ]);

        return redirect()->back()->with('success', "Company \"{$company->name}\" updated.");
    }

    /**
     * @return array<string, mixed>
     */
    private function validateCompany(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'domain' => ['nullable', 'string', 'max:255'],
            'website' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:100'],
            'email' => ['nullable', 'email', 'max:255'],
            'industry' => ['nullable', 'string', 'max:255'],
            'company_type' => ['nullable', 'string', 'max:50'],
            'size' => ['nullable', 'string', 'max:100'],
            'arr' => ['nullable', 'numeric', 'min:0'],
            'location' => ['nullable', 'string', 'max:255'],
            'address' => ['nullable', 'string', 'max:1000'],
            'city' => ['nullable', 'string', 'max:150'],
            'state' => ['nullable', 'string', 'max:150'],
            'postal_code' => ['nullable', 'string', 'max:50'],
            'country' => ['nullable', 'string', 'max:150'],
            'tax_id' => ['nullable', 'string', 'max:100'],
            'linkedin_url' => ['nullable', 'string', 'max:255'],
            'founded_year' => ['nullable', 'integer', 'min:1800', 'max:2100'],
            'description' => ['nullable', 'string', 'max:5000'],
        ]);
    }

    /** Contacts and leads that can still be linked to this company; people without a company come first. */
    public function availableContacts(Request $request, Company $company): JsonResponse
    {
        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'kind' => ['nullable', 'in:all,contacts,leads'],
        ]);
        $search = trim((string) ($validated['search'] ?? ''));
        $kind = $validated['kind'] ?? 'all';
        $limit = 50;

        $people = Contact::query()
            ->with('company:id,name')
            ->where(fn ($q) => $q->whereNull('company_id')->orWhere('company_id', '!=', $company->id))
            ->when($kind !== 'all', fn ($q) => $q->where('is_lead', $kind === 'leads'))
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(fn ($sub) => $sub
                    ->whereRaw('LOWER(name) LIKE ?', [$like])
                    ->orWhereRaw("LOWER(COALESCE(email, '')) LIKE ?", [$like])
                    ->orWhereRaw("LOWER(COALESCE(phone, '')) LIKE ?", [$like])
                    ->orWhereRaw("LOWER(COALESCE(company_name, '')) LIKE ?", [$like])
                    ->orWhereHas('company', fn ($cq) => $cq->whereRaw('LOWER(name) LIKE ?', [$like])));
            })
            ->orderByRaw('CASE WHEN company_id IS NULL THEN 0 ELSE 1 END')
            ->orderByRaw('LOWER(name)')
            ->orderBy('id')
            ->limit($limit + 1)
            ->get();

        return response()->json([
            'people' => $people->take($limit)->map(fn (Contact $person) => [
                'id' => $person->id,
                'name' => $person->name,
                'email' => $person->email,
                'phone' => $person->phone,
                'is_lead' => $person->is_lead,
                'company' => $person->company?->only(['id', 'name']),
            ])->values(),
            'more' => $people->count() > $limit,
        ]);
    }

    public function addContacts(Request $request, Company $company, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:200'],
            'ids.*' => ['integer'],
        ]);

        // The workspace scope keeps other workspaces' people out.
        $people = Contact::query()->whereKey($validated['ids'])->get();
        if ($people->isEmpty()) {
            return redirect()->back()->with('error', 'The chosen contacts no longer exist.');
        }

        $people->each(fn (Contact $person) => $person->update(['company_id' => $company->id]));
        $audit->record('company.contacts_added', 'company', $company->id, [
            'name' => $company->name,
            'contact_ids' => $people->modelKeys(),
        ]);

        $who = $people->count() === 1 ? $people->first()->name : "{$people->count()} people";

        return redirect()->back()->with('success', "{$who} added to {$company->name}.");
    }

    public function destroy(Company $company, AuditService $audit): RedirectResponse
    {
        $name = $company->name;
        $id = $company->id;

        $company->delete();

        $audit->record('company.deleted', 'company', $id, [
            'name' => $name,
        ]);

        return redirect('/companies')->with('success', "Company \"{$name}\" deleted.");
    }
}
