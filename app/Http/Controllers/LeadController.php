<?php

namespace App\Http\Controllers;

use App\Models\Activity;
use App\Models\ClientPortal;
use App\Models\Company;
use App\Models\Contact;
use App\Models\ContactList;
use App\Models\Contract;
use App\Models\Deal;
use App\Models\EmailTemplate;
use App\Models\Event;
use App\Models\FileAttachment;
use App\Models\Invoice;
use App\Models\Project;
use App\Models\Quote;
use App\Models\RecentView;
use App\Models\Task;
use App\Models\Ticket;
use App\Services\AuditService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class LeadController extends Controller
{
    public const LEAD_SOURCES = [
        'manual',
        'web_form',
        'outbound',
        'referral',
        'linkedin',
        'partner',
        'import',
    ];

    /** Sortable list columns. Fixed SQL only: the request picks a key, never the SQL. */
    private const SORT_COLUMNS = [
        'name' => 'LOWER(contacts.name)',
        'company' => "LOWER(COALESCE((SELECT companies.name FROM companies WHERE companies.id = contacts.company_id), contacts.company_name, ''))",
        'state' => "LOWER(COALESCE((SELECT companies.state FROM companies WHERE companies.id = contacts.company_id), ''))",
        'phone' => "COALESCE(contacts.phone, '')",
        'email' => "LOWER(COALESCE(contacts.email, ''))",
        'lead_status' => 'contacts.lead_status',
        'created_at' => 'contacts.created_at',
        'owner' => "LOWER(COALESCE((SELECT users.name FROM users WHERE users.id = contacts.owner_id), ''))",
    ];

    public function index(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $search = trim((string) $request->query('search', ''));
        $leadStatus = trim((string) $request->query('lead_status', ''));
        $source = trim((string) $request->query('source', ''));
        $ownerId = $request->query('owner_id');
        $listId = $request->query('list_id');
        $temperature = trim((string) $request->query('temperature', ''));
        $industry = trim((string) $request->query('industry', ''));
        // Asking for one status means any view, including disqualified leads.
        $view = trim((string) $request->query('view', '')) ?: ($leadStatus !== '' ? 'all' : 'open');
        $sort = (string) $request->query('sort', 'name');
        $sort = array_key_exists($sort, self::SORT_COLUMNS) ? $sort : 'name';
        $dir = $request->query('dir') === 'desc' ? 'desc' : 'asc';
        $currentUserId = $request->user()?->id;

        $leadsQuery = Contact::query()
            ->with([
                'company:id,name,domain,industry,location,state',
                'owner:id,name,email,avatar_color',
                'contactLists:id,name,color,audience_type',
                'deals:id,contact_id,title,value,stage,probability,owner_id,expected_close_date',
            ])
            ->withCount(['deals', 'activities'])
            ->where('is_lead', true)
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(name) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(email, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(phone, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(company_name, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(role_title, \'\')) LIKE ?', [$like])
                        ->orWhereHas('company', fn ($cq) => $cq->whereRaw('LOWER(name) LIKE ?', [$like]));
                });
            })
            ->when($leadStatus !== '', fn ($q) => $q->where('lead_status', $leadStatus))
            ->when($source !== '', fn ($q) => $q->where('source', $source))
            ->when($ownerId, fn ($q) => $q->where('owner_id', (int) $ownerId))
            ->when($listId, fn ($q) => $q->whereHas('contactLists', fn ($lq) => $lq->where('contact_lists.id', (int) $listId)))
            ->when($temperature !== '', function ($q) use ($temperature) {
                if ($temperature === 'hot') {
                    $q->where('lead_score', '>=', 80);
                } elseif ($temperature === 'warm') {
                    $q->whereBetween('lead_score', [50, 79]);
                } elseif ($temperature === 'cold') {
                    $q->where('lead_score', '<', 50);
                }
            })
            ->when($industry !== '', fn ($q) => $q->whereHas('company', fn ($cq) => $cq->where('industry', $industry)))
            ->when($view !== '' && $view !== 'all', function ($q) use ($view, $currentUserId) {
                match ($view) {
                    'open' => $q->where('lead_status', '!=', 'churned'),
                    'my_leads' => $currentUserId ? $q->where('owner_id', $currentUserId) : $q,
                    'hot_leads' => $q->where('lead_score', '>=', 80),
                    'uncontacted' => $q->whereNull('last_contacted_at'),
                    'mql' => $q->where('lead_score', '>=', 50)->whereIn('lead_status', ['new', 'contacted']),
                    'sql' => $q->where('lead_status', 'qualified'),
                    'high_revenue' => $q->where('estimated_value', '>=', 10000),
                    'recently_active' => $q->where(function ($sub) {
                        $since = now()->subDays(7);
                        $sub->where('last_contacted_at', '>=', $since)
                            ->orWhereHas('activities', fn ($aq) => $aq->where('created_at', '>=', $since));
                    }),
                    default => $q,
                };
            })
            ->orderByRaw(self::SORT_COLUMNS[$sort].' '.$dir)
            ->orderByDesc('id');

        $leads = $leadsQuery->paginate(15)->withQueryString();

        $allUnconverted = Contact::query()
            ->with(['deals:id,contact_id,value,stage,probability', 'company:id,industry'])
            ->where('is_lead', true)
            ->get(['id', 'company_id', 'lead_status', 'lead_score', 'estimated_value', 'source', 'last_contacted_at']);

        $convertedContacts = Contact::query()
            ->where('is_lead', false)
            ->get(['id', 'source']);

        $totalLeads = $allUnconverted->count();
        $newLeads = $allUnconverted->where('lead_status', 'new')->count();
        $qualifiedLeads = $allUnconverted->where('lead_status', 'qualified')->count();
        $qualifiedRate = $totalLeads > 0 ? round(($qualifiedLeads / $totalLeads) * 100, 1) : 0.0;
        $hotLeads = $allUnconverted->where('lead_score', '>=', 80)->count();
        $pipelineEstimate = round((float) $allUnconverted->sum('estimated_value'), 2);
        $expectedRevenue = round((float) $allUnconverted->sum(function (Contact $lead) {
            $openDeals = $lead->deals->whereNotIn('stage', ['lost']);
            if ($openDeals->isNotEmpty()) {
                return $openDeals->sum(fn (Deal $deal) => (float) $deal->value * (((int) $deal->probability) / 100));
            }

            return (float) ($lead->estimated_value ?? 0) * (((int) $lead->lead_score) / 100);
        }), 2);
        $convertedCustomersCount = $convertedContacts->count();
        $totalUniverse = $totalLeads + $convertedCustomersCount;
        $conversionRate = $totalUniverse > 0 ? round(($convertedCustomersCount / $totalUniverse) * 100, 1) : 0.0;

        $aiInsights = $this->buildAiInsights(
            $allUnconverted,
            $convertedContacts,
            $totalLeads,
            $qualifiedLeads,
            $qualifiedRate
        );

        $companies = Company::query()->orderBy('name')->get(['id', 'name', 'domain', 'industry']);
        $industries = Company::query()
            ->whereNotNull('industry')
            ->where('industry', '!=', '')
            ->distinct()
            ->orderBy('industry')
            ->pluck('industry')
            ->values();
        $members = $org->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color', 'users.title']);
        $contactLists = ContactList::query()
            ->withCount(['contacts', 'subscribedContacts'])
            ->orderBy('name')
            ->get();
        $emailTemplates = EmailTemplate::query()
            ->orderBy('name')
            ->get(['id', 'name', 'subject', 'body', 'category']);

        return Inertia::render('Leads/Index', [
            'leads' => $leads,
            'kpis' => [
                'totalLeads' => $totalLeads,
                'newLeads' => $newLeads,
                'qualifiedLeads' => $qualifiedLeads,
                'qualifiedRate' => $qualifiedRate,
                'hotLeads' => $hotLeads,
                'pipelineEstimate' => $pipelineEstimate,
                'expectedRevenue' => $expectedRevenue,
                'convertedCustomers' => $convertedCustomersCount,
                'conversionRate' => $conversionRate,
            ],
            'aiInsights' => $aiInsights,
            'industries' => $industries,
            'companies' => $companies,
            'members' => $members,
            'contactLists' => $contactLists,
            'emailTemplates' => $emailTemplates,
            'filters' => [
                'search' => $search,
                'lead_status' => $leadStatus,
                'source' => $source,
                'owner_id' => $ownerId ? (string) $ownerId : '',
                'list_id' => $listId ? (string) $listId : '',
                'temperature' => $temperature,
                'industry' => $industry,
                'view' => $view,
                'sort' => $sort,
                'dir' => $dir,
            ],
        ]);
    }

    public function show(Contact $contact): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org || $contact->org_id !== $org->id, 404);
        RecentView::record($contact);

        $contact->load([
            'company' => fn ($q) => $q->with([
                'contacts:id,company_id,name,role_title,email,phone,lead_status,lead_score',
            ]),
            'owner:id,name,email,avatar_color,title',
            'deals' => fn ($q) => $q->with('owner:id,name,avatar_color')->latest('id'),
            'activities' => fn ($q) => $q->with('actor:id,name,avatar_color')->latest('created_at'),
            'contactLists:id,name,color,audience_type',
        ]);

        $dealIds = $contact->deals->pluck('id');
        $projectIds = ($contact->company_id || $dealIds->isNotEmpty())
            ? Project::query()
                ->where(function ($q) use ($contact, $dealIds) {
                    if ($contact->company_id) {
                        $q->where('company_id', $contact->company_id);
                    }
                    if ($dealIds->isNotEmpty()) {
                        $method = $contact->company_id ? 'orWhereIn' : 'whereIn';
                        $q->{$method}('deal_id', $dealIds);
                    }
                })
                ->pluck('id')
            : collect();

        $tasks = Task::query()
            ->with(['assignee:id,name,avatar_color', 'project:id,name'])
            ->where(function ($q) use ($contact, $projectIds): void {
                $q->where('contact_id', $contact->id);
                if ($projectIds->isNotEmpty()) {
                    $q->orWhereIn('project_id', $projectIds);
                }
            })
            ->orderByRaw("CASE WHEN status = 'done' THEN 1 ELSE 0 END")
            ->orderBy('due_date')
            ->orderByDesc('id')
            ->limit(25)
            ->get();

        $scopeToContactOrCompany = function ($query) use ($contact): void {
            $query->where('contact_id', $contact->id);
            if ($contact->company_id) {
                $query->orWhere('company_id', $contact->company_id);
            }
        };

        $supportHistory = [
            'tickets' => Ticket::query()->where($scopeToContactOrCompany)->count(),
            'projects' => $projectIds->count(),
            'contracts' => Contract::query()->where($scopeToContactOrCompany)->count(),
            'invoices' => Invoice::query()->where($scopeToContactOrCompany)->count(),
            'quotes' => Quote::query()->where($scopeToContactOrCompany)->count(),
        ];

        $intelligence = $this->buildLeadIntelligence($contact, $tasks);

        $members = $org->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color', 'users.title']);
        $emailTemplates = EmailTemplate::query()
            ->orderBy('name')
            ->get(['id', 'name', 'subject', 'body', 'category']);
        $companies = Company::query()
            ->orderBy('name')
            ->get(['id', 'name', 'domain', 'industry']);
        $files = FileAttachment::query()
            ->with('uploader:id,name,avatar_color')
            ->where('attachable_type', 'contact')
            ->where('attachable_id', $contact->id)
            ->latest('id')
            ->get();

        return Inertia::render('Leads/Show', [
            'lead' => $contact,
            'tasks' => $tasks,
            'files' => $files,
            'supportHistory' => $supportHistory,
            'intelligence' => $intelligence,
            'members' => $members,
            'emailTemplates' => $emailTemplates,
            'companies' => $companies,
        ]);
    }

    public function store(Request $request, AuditService $audit, WebhookService $webhooks): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:50'],
            'role_title' => ['nullable', 'string', 'max:255'],
            'salutation' => ['nullable', 'string', 'max:20'],
            'website' => ['nullable', 'string', 'max:255', 'regex:'.Contact::WEBSITE_PATTERN],
            'company_name' => ['nullable', 'string', 'max:255'],
            'company_id' => [
                'nullable',
                'integer',
                Rule::exists('companies', 'id')->where('org_id', $orgId),
            ],
            'owner_id' => [
                'nullable',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $orgId),
            ],
            'lead_status' => ['nullable', 'in:new,contacted,qualified,churned'],
            'lead_score' => ['nullable', 'integer', 'min:0', 'max:100'],
            'source' => ['nullable', 'string', 'max:60'],
            'estimated_value' => ['nullable', 'numeric', 'min:0'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:50'],
            'notes' => ['nullable', 'string'],
            'contact_list_ids' => ['nullable', 'array'],
            'contact_list_ids.*' => ['integer', Rule::exists('contact_lists', 'id')->where('org_id', $orgId)],
        ]);

        $lead = Contact::create([
            'org_id' => $orgId,
            'is_lead' => true,
            'name' => $validated['name'],
            'email' => $validated['email'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'role_title' => $validated['role_title'] ?? null,
            'salutation' => $validated['salutation'] ?? null,
            'website' => $validated['website'] ?? null,
            'company_name' => $validated['company_name'] ?? null,
            'company_id' => $validated['company_id'] ?? null,
            'owner_id' => $validated['owner_id'] ?? $request->user()->id,
            'lead_status' => $validated['lead_status'] ?? 'new',
            'lead_score' => $validated['lead_score'] ?? 50,
            'source' => $validated['source'] ?? 'manual',
            'estimated_value' => $validated['estimated_value'] ?? null,
            'tags' => $validated['tags'] ?? [],
            'notes' => $validated['notes'] ?? null,
        ]);

        if (! empty($validated['contact_list_ids'])) {
            $syncData = [];
            foreach (array_unique(array_map('intval', $validated['contact_list_ids'])) as $lid) {
                $syncData[$lid] = [
                    'org_id' => $orgId,
                    'subscribed' => true,
                    'added_at' => now(),
                ];
            }
            $lead->contactLists()->sync($syncData);
        }

        $audit->record('lead.created', 'contact', $lead->id, [
            'name' => $lead->name,
            'company_name' => $lead->company_name,
            'source' => $lead->source,
        ]);

        $webhooks->dispatch('contact.created', $lead->toArray());

        return redirect()->back()->with('success', "Lead \"{$lead->name}\" added to Leads pipeline.");
    }

    public function convert(
        Request $request,
        Contact $contact,
        AuditService $audit,
        WebhookService $webhooks,
    ): RedirectResponse {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'company_mode' => ['required', 'in:create,existing,none'],
            'company_id' => [
                'nullable',
                'integer',
                Rule::exists('companies', 'id')->where('org_id', $orgId),
            ],
            'company_name' => ['nullable', 'string', 'max:255'],
            'company_domain' => ['nullable', 'string', 'max:255'],
            'company_industry' => ['nullable', 'string', 'max:255'],
            'company_phone' => ['nullable', 'string', 'max:100'],
            'company_address' => ['nullable', 'string', 'max:500'],
            'company_city' => ['nullable', 'string', 'max:150'],
            'company_country' => ['nullable', 'string', 'max:150'],
            'create_deal' => ['required', 'boolean'],
            'deal_title' => ['nullable', 'string', 'max:255'],
            'deal_value' => ['nullable', 'numeric', 'min:0'],
            'deal_stage' => ['nullable', 'in:lead,qualified,proposal,negotiation,won'],
            'expected_close_date' => ['nullable', 'date'],
            'enable_portal' => ['nullable', 'boolean'],
            'portal_password' => ['nullable', 'string', 'min:6', 'max:255'],
        ]);

        $result = DB::transaction(function () use ($request, $contact, $validated, $orgId) {
            $company = null;

            if ($validated['company_mode'] === 'existing' && ! empty($validated['company_id'])) {
                $company = Company::query()->find((int) $validated['company_id']);
            } elseif ($validated['company_mode'] === 'create') {
                $resolvedCompanyName = trim((string) ($validated['company_name'] ?? ''))
                    ?: ($contact->company_name ?: "{$contact->name} Organization");

                $domain = trim((string) ($validated['company_domain'] ?? ''));
                if ($domain === '' && $contact->email && str_contains($contact->email, '@')) {
                    $emailDomain = strtolower(substr(strrchr($contact->email, '@') ?: '', 1));
                    if (! in_array($emailDomain, ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com'], true)) {
                        $domain = $emailDomain;
                    }
                }

                $company = Company::query()
                    ->whereRaw('LOWER(name) = ?', [mb_strtolower($resolvedCompanyName)])
                    ->first();

                if (! $company) {
                    $company = Company::create([
                        'org_id' => $orgId,
                        'name' => $resolvedCompanyName,
                        'domain' => $domain ?: null,
                        'website' => $domain ? "https://{$domain}" : null,
                        'industry' => $validated['company_industry'] ?? null,
                        'phone' => $validated['company_phone'] ?? $contact->phone,
                        'email' => $contact->email,
                        'address' => $validated['company_address'] ?? null,
                        'city' => $validated['company_city'] ?? null,
                        'country' => $validated['company_country'] ?? null,
                        'location' => collect([
                            $validated['company_city'] ?? null,
                            $validated['company_country'] ?? null,
                        ])->filter()->implode(', ') ?: null,
                        'arr' => (float) ($validated['deal_value'] ?? $contact->estimated_value ?? 0),
                    ]);
                }
            } elseif ($contact->company_id) {
                $company = Company::query()->find($contact->company_id);
            }

            $rawPassword = isset($validated['portal_password']) ? trim((string) $validated['portal_password']) : '';
            $enablePortal = (bool) ($validated['enable_portal'] ?? ($rawPassword !== ''));

            $contactUpdates = [
                'is_lead' => false,
                'company_id' => $company?->id ?? $contact->company_id,
                'company_name' => $company?->name ?? $contact->company_name,
                'lead_status' => 'customer',
                'lead_score' => max(80, (int) $contact->lead_score),
                'converted_at' => now(),
                'last_contacted_at' => now(),
            ];

            if ($enablePortal) {
                $contactUpdates['portal_enabled'] = true;
            }
            if ($rawPassword !== '') {
                $contactUpdates['portal_password'] = Hash::make($rawPassword);
            }

            $contact->update($contactUpdates);

            // Provision Client Portal if company exists and portal enabled
            if ($company && ($enablePortal || $rawPassword !== '')) {
                ClientPortal::query()->firstOrCreate(
                    ['org_id' => $orgId, 'company_id' => $company->id],
                    [
                        'contact_id' => $contact->id,
                        'name' => "{$company->name} Client Portal",
                        'token' => ClientPortal::generateUniqueToken(),
                        'welcome_message' => "Welcome {$contact->name}!",
                        'allow_ticket_creation' => true,
                        'allow_quote_acceptance' => true,
                        'require_password' => $rawPassword !== '',
                        'active' => true,
                    ]
                );
            }

            $deal = null;
            if (! empty($validated['create_deal'])) {
                $dealTitle = trim((string) ($validated['deal_title'] ?? ''))
                    ?: (($company?->name ?? $contact->name).' — Commercial Deal');
                $dealStage = $validated['deal_stage'] ?? 'qualified';
                $stageProbabilities = [
                    'lead' => 15,
                    'qualified' => 35,
                    'proposal' => 60,
                    'negotiation' => 80,
                    'won' => 100,
                ];

                $deal = Deal::create([
                    'org_id' => $orgId,
                    'company_id' => $company?->id,
                    'contact_id' => $contact->id,
                    'owner_id' => $contact->owner_id ?? $request->user()->id,
                    'title' => $dealTitle,
                    'value' => (float) ($validated['deal_value'] ?? $contact->estimated_value ?? 0),
                    'stage' => $dealStage,
                    'probability' => $stageProbabilities[$dealStage] ?? 35,
                    'expected_close_date' => $validated['expected_close_date'] ?? now()->addDays(30)->toDateString(),
                    'notes' => "Converted from Lead {$contact->name}.",
                ]);
            }

            Activity::create([
                'org_id' => $orgId,
                'contact_id' => $contact->id,
                'deal_id' => $deal?->id,
                'actor_id' => $request->user()->id,
                'type' => 'note',
                'subject' => 'Converted Lead to Customer Contact',
                'body' => sprintf(
                    'Converted %s to a confirmed Customer Contact%s%s.',
                    $contact->name,
                    $company ? " wired to company \"{$company->name}\"" : '',
                    $deal ? " and created deal \"{$deal->title}\"" : ''
                ),
            ]);

            return [
                'company' => $company,
                'deal' => $deal,
            ];
        });

        $audit->record('lead.converted', 'contact', $contact->id, [
            'name' => $contact->name,
            'company_id' => $result['company']?->id,
            'deal_id' => $result['deal']?->id,
        ]);

        $webhooks->dispatch('contact.updated', $contact->fresh()->toArray());

        $companyMsg = $result['company'] ? " wired to \"{$result['company']->name}\"" : '';
        $dealMsg = $result['deal'] ? " with deal \"{$result['deal']->title}\"" : '';

        return redirect()->back()->with(
            'success',
            "Converted \"{$contact->name}\" to Customer Contact{$companyMsg}{$dealMsg}."
        );
    }

    public function updateStage(Request $request, Contact $contact, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $contact->org_id !== $orgId, 404);
        abort_unless($contact->is_lead, 422, 'Only leads can update lead pipeline stage.');

        $validated = $request->validate([
            'lead_status' => ['required', Rule::in(['new', 'contacted', 'qualified', 'churned'])],
        ]);

        $previous = $contact->lead_status;
        $contact->update([
            'lead_status' => $validated['lead_status'],
            'last_contacted_at' => $validated['lead_status'] === 'contacted' ? now() : $contact->last_contacted_at,
        ]);

        if ($previous !== $validated['lead_status']) {
            Activity::create([
                'org_id' => $orgId,
                'actor_id' => $request->user()?->id,
                'contact_id' => $contact->id,
                'type' => 'note',
                'subject' => 'Lead stage updated',
                'body' => "Lead stage changed from {$previous} to {$validated['lead_status']}.",
            ]);
            $audit->record('lead.stage_updated', 'contact', $contact->id, [
                'from' => $previous,
                'to' => $validated['lead_status'],
            ]);
        }

        return redirect()->back()->with('success', "Moved \"{$contact->name}\" to {$validated['lead_status']}.");
    }

    public function quickActivity(Request $request, Contact $contact): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $contact->org_id !== $orgId, 404);

        $validated = $request->validate([
            'type' => ['required', Rule::in(['call', 'note', 'meeting', 'email'])],
            'subject' => ['required', 'string', 'max:255'],
            'body' => ['nullable', 'string', 'max:2000'],
            'scheduled_at' => ['nullable', 'date'],
            'advance_to_contacted' => ['nullable', 'boolean'],
        ]);

        Activity::create([
            'org_id' => $orgId,
            'actor_id' => $request->user()?->id,
            'contact_id' => $contact->id,
            'type' => $validated['type'],
            'subject' => $validated['subject'],
            'body' => $validated['body'] ?? '',
        ]);

        if ($validated['type'] === 'meeting') {
            $startsAt = ! empty($validated['scheduled_at'])
                ? \Carbon\Carbon::parse($validated['scheduled_at'])
                : now()->addHour()->startOfHour();

            Event::create([
                'org_id' => $orgId,
                'owner_id' => $request->user()?->id ?? $contact->owner_id,
                'title' => $validated['subject'],
                'description' => trim((string) ($validated['body'] ?? '')) !== ''
                    ? trim((string) $validated['body'])
                    : "Meeting with lead client {$contact->name}",
                'type' => 'meeting',
                'starts_at' => $startsAt,
                'ends_at' => $startsAt->copy()->addMinutes(45),
                'all_day' => false,
                'contact_id' => $contact->id,
                'attendees' => $contact->email ? [$contact->email] : null,
            ]);
        }

        $updates = ['last_contacted_at' => now()];
        if ($contact->is_lead && $contact->lead_status === 'new' && ($validated['advance_to_contacted'] ?? true)) {
            $updates['lead_status'] = 'contacted';
        }
        $contact->update($updates);

        $msg = $validated['type'] === 'meeting'
            ? "Meeting scheduled in Calendar & logged for {$contact->name}."
            : "Logged {$validated['type']} for {$contact->name}.";

        return redirect()->back()->with('success', $msg);
    }

    public function storeTask(Request $request, Contact $contact): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId || $contact->org_id !== $orgId, 404);

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'due_date' => ['nullable', 'date'],
        ]);

        $title = trim($validated['title']);
        $dueDate = ! empty($validated['due_date'])
            ? \Carbon\Carbon::parse($validated['due_date'])->toDateString()
            : null;

        $dealIds = $contact->deals()->pluck('id');
        $targetProject = ($dealIds->isNotEmpty() || $contact->company_id)
            ? Project::query()
                ->where(function ($q) use ($contact, $dealIds): void {
                    if ($dealIds->isNotEmpty()) {
                        $q->whereIn('deal_id', $dealIds);
                    }
                    if ($contact->company_id) {
                        $method = $dealIds->isNotEmpty() ? 'orWhere' : 'where';
                        $q->{$method}('company_id', $contact->company_id);
                    }
                })
                ->latest('id')
                ->first()
            : null;

        if (! $targetProject) {
            $targetProject = Project::query()
                ->where('name', 'Lead Follow-Up Tasks')
                ->first();
        }

        if (! $targetProject) {
            $targetProject = Project::create([
                'org_id' => $orgId,
                'owner_id' => $contact->owner_id ?? $request->user()?->id,
                'company_id' => $contact->company_id,
                'name' => 'Lead Follow-Up Tasks',
                'description' => 'Follow-up tasks created from Lead & Contact profiles.',
                'status' => 'active',
                'priority' => 'medium',
                'budget' => 0,
            ]);
        }

        $nextPosition = ((int) ($targetProject->tasks()->max('position') ?? 0)) + 1;

        $task = Task::create([
            'org_id' => $orgId,
            'project_id' => $targetProject->id,
            'contact_id' => $contact->id,
            'assignee_id' => $contact->owner_id ?? $request->user()?->id,
            'title' => $title,
            'description' => "Follow-up task for {$contact->name}.",
            'status' => 'todo',
            'priority' => 'medium',
            'due_date' => $dueDate,
            'position' => $nextPosition,
        ]);

        Activity::create([
            'org_id' => $orgId,
            'actor_id' => $request->user()?->id,
            'contact_id' => $contact->id,
            'type' => 'note',
            'subject' => "Follow-up Task: {$task->title}",
            'body' => $dueDate ? "Due Date: {$dueDate}" : 'Scheduled via Lead Profile',
        ]);

        return redirect()->back()->with('success', "Follow-up task \"{$task->title}\" created.");
    }

    public function bulkAction(Request $request, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
            'action' => ['required', Rule::in(['stage', 'assign_owner', 'delete'])],
            'lead_status' => ['nullable', Rule::in(['new', 'contacted', 'qualified', 'churned'])],
            'owner_id' => ['nullable', 'integer'],
        ]);

        $query = Contact::query()
            ->where('org_id', $orgId)
            ->where('is_lead', true)
            ->whereIn('id', $validated['ids']);

        $count = (clone $query)->count();
        if ($count === 0) {
            return redirect()->back()->with('error', 'No matching leads selected.');
        }

        if ($validated['action'] === 'stage') {
            $status = $validated['lead_status'] ?? 'contacted';
            $query->update(['lead_status' => $status]);
            $audit->record('leads.bulk_stage', 'contact', null, ['count' => $count, 'lead_status' => $status]);

            return redirect()->back()->with('success', "Updated stage to \"{$status}\" for {$count} lead(s).");
        }

        if ($validated['action'] === 'assign_owner') {
            $ownerId = $validated['owner_id'] ?: null;
            $query->update(['owner_id' => $ownerId]);
            $audit->record('leads.bulk_assign', 'contact', null, ['count' => $count, 'owner_id' => $ownerId]);

            return redirect()->back()->with('success', "Updated owner for {$count} lead(s).");
        }

        $query->delete();
        $audit->record('leads.bulk_delete', 'contact', null, ['count' => $count]);

        return redirect()->back()->with('success', "Deleted {$count} lead(s).");
    }

    public function exportCsv(Request $request): StreamedResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $leads = Contact::query()
            ->with(['company:id,name', 'owner:id,name'])
            ->where('is_lead', true)
            ->orderByDesc('id')
            ->get();

        $filename = sprintf('modrix-leads-%s.csv', now()->format('Y-m-d'));

        return response()->streamDownload(function () use ($leads): void {
            $handle = fopen('php://output', 'w');
            if ($handle === false) {
                return;
            }
            fputcsv($handle, [
                'name', 'email', 'phone', 'role_title', 'company',
                'lead_status', 'lead_score', 'estimated_value', 'source', 'owner', 'created_at',
                'salutation', 'website',
            ]);
            foreach ($leads as $lead) {
                fputcsv($handle, [
                    $lead->name,
                    $lead->email,
                    $lead->phone,
                    $lead->role_title,
                    $lead->company?->name ?? $lead->company_name,
                    $lead->lead_status,
                    $lead->lead_score,
                    $lead->estimated_value,
                    $lead->source,
                    $lead->owner?->name,
                    $lead->created_at?->toIso8601String(),
                    $lead->salutation,
                    $lead->website,
                ]);
            }
            fclose($handle);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /**
     * Build 3-4 actionable AI insights from live organization lead & conversion data.
     *
     * @return array<int, array{id: string, type: string, title: string, description: string, metric: string, actionLabel: string, filterParams: array<string, string>}>
     */
    private function buildAiInsights(
        Collection $leads,
        Collection $convertedContacts,
        int $totalLeads,
        int $qualifiedLeads,
        float $qualifiedRate,
    ): array {
        $insights = [];

        $uncontactedHot = $leads
            ->filter(fn (Contact $l) => (int) $l->lead_score >= 80 && $l->last_contacted_at === null)
            ->count();

        if ($uncontactedHot > 0) {
            $insights[] = [
                'id' => 'uncontacted-hot',
                'type' => 'warning',
                'title' => 'Uncontacted Hot Leads',
                'description' => "{$uncontactedHot} high-scoring lead(s) (80+) have no recorded outreach yet. Prioritize immediate follow-up.",
                'metric' => "{$uncontactedHot} lead".($uncontactedHot === 1 ? '' : 's'),
                'actionLabel' => 'View Hot Leads',
                'filterParams' => ['view' => 'hot_leads'],
            ];
        } else {
            $uncontactedTotal = $leads->whereNull('last_contacted_at')->count();
            $insights[] = [
                'id' => 'uncontacted-queue',
                'type' => $uncontactedTotal > 0 ? 'info' : 'metric',
                'title' => $uncontactedTotal > 0 ? 'Uncontacted Queue' : 'All Hot Leads Engaged',
                'description' => $uncontactedTotal > 0
                    ? "{$uncontactedTotal} lead(s) are awaiting first outreach."
                    : 'Every lead scoring 80+ has been contacted. Keep momentum on warm leads.',
                'metric' => "{$uncontactedTotal} pending",
                'actionLabel' => $uncontactedTotal > 0 ? 'Filter Uncontacted' : 'View Hot Leads',
                'filterParams' => ['view' => $uncontactedTotal > 0 ? 'uncontacted' : 'hot_leads'],
            ];
        }

        // Highest converting source
        $allBySource = $leads->concat($convertedContacts)->groupBy(fn ($c) => $c->source ?: 'manual');
        $bestSource = null;
        $bestSourceRate = -1.0;
        $bestSourceConverted = 0;

        foreach ($allBySource as $src => $group) {
            $convertedCount = $convertedContacts->filter(fn ($c) => ($c->source ?: 'manual') === $src)->count();
            $totalForSource = $group->count();
            $rate = $totalForSource > 0 ? ($convertedCount / $totalForSource) * 100 : 0.0;
            if ($convertedCount > 0 && ($rate > $bestSourceRate || ($rate === $bestSourceRate && $convertedCount > $bestSourceConverted))) {
                $bestSource = (string) $src;
                $bestSourceRate = round($rate, 1);
                $bestSourceConverted = $convertedCount;
            }
        }

        if ($bestSource !== null) {
            $label = str_replace('_', ' ', ucfirst($bestSource));
            $insights[] = [
                'id' => 'best-source',
                'type' => 'opportunity',
                'title' => 'Top Converting Channel',
                'description' => "{$label} converts at {$bestSourceRate}% ({$bestSourceConverted} customer".($bestSourceConverted === 1 ? '' : 's').' won).',
                'metric' => "{$bestSourceRate}% conv.",
                'actionLabel' => "Filter {$label}",
                'filterParams' => ['source' => $bestSource],
            ];
        }

        // Qualification rate
        $insights[] = [
            'id' => 'qualification-rate',
            'type' => $qualifiedRate >= 30 ? 'metric' : 'info',
            'title' => 'Pipeline Qualification Rate',
            'description' => "{$qualifiedLeads} of {$totalLeads} active leads are SQL-qualified ({$qualifiedRate}%).",
            'metric' => "{$qualifiedRate}%",
            'actionLabel' => 'View SQLs',
            'filterParams' => ['view' => 'sql'],
        ];

        // Top pipeline segment by source
        $topSegment = $leads
            ->groupBy(fn (Contact $l) => $l->source ?: 'manual')
            ->map(fn (Collection $group) => (float) $group->sum('estimated_value'))
            ->sortDesc();

        $topSourceName = $topSegment->keys()->first();
        $topSourceValue = $topSourceName !== null ? (float) $topSegment->first() : 0.0;

        if ($topSourceName !== null && $topSourceValue > 0) {
            $formatted = '$'.number_format($topSourceValue, 0);
            $label = str_replace('_', ' ', ucfirst((string) $topSourceName));
            $insights[] = [
                'id' => 'top-pipeline-segment',
                'type' => 'opportunity',
                'title' => 'Highest Value Segment',
                'description' => "{$label} holds {$formatted} in estimated pipeline value across active leads.",
                'metric' => $formatted,
                'actionLabel' => 'High Revenue Leads',
                'filterParams' => ['view' => 'high_revenue'],
            ];
        }

        return array_slice($insights, 0, 4);
    }

    /**
     * Compute rich intelligence payload for LeadController::show().
     *
     * @return array<string, mixed>
     */
    private function buildLeadIntelligence(Contact $contact, Collection $tasks): array
    {
        $score = max(0, min(100, (int) ($contact->lead_score ?? 0)));
        $scoreBreakdown = $this->buildScoreBreakdown($contact, $score);

        $temperature = $score >= 80 ? 'hot' : ($score >= 50 ? 'warm' : 'cold');

        $openDeals = $contact->deals->whereNotIn('stage', ['lost']);
        $opportunityValue = $openDeals->isNotEmpty()
            ? round((float) $openDeals->sum('value'), 2)
            : round((float) ($contact->estimated_value ?? 0), 2);

        $probability = $score;
        if ($openDeals->isNotEmpty()) {
            $probability = (int) round((float) $openDeals->avg('probability'));
        } elseif ($contact->lead_status === 'qualified') {
            $probability = min(95, max($score, 65));
        } elseif ($contact->lead_status === 'churned') {
            $probability = min($score, 15);
        }
        $probability = max(0, min(100, $probability));

        $priority = ($score >= 80 || $opportunityValue >= 25000)
            ? 'High'
            : (($score >= 50 || $opportunityValue >= 5000) ? 'Medium' : 'Low');

        $expectedRevenue = round($opportunityValue * ($probability / 100), 2);
        $forecast = $probability >= 75
            ? 'Commit'
            : ($probability >= 45 ? 'Best Case' : ($probability > 0 ? 'Pipeline' : 'Low'));

        $salesCycleDays = max(1, (int) ($contact->created_at ? $contact->created_at->diffInDays(now()) : 1));

        $reasons = [];
        if ($score >= 80) {
            $reasons[] = "High lead score ({$score}/100) indicates strong buying intent.";
        } elseif ($score >= 50) {
            $reasons[] = "Moderate lead score ({$score}/100) with room to qualify further.";
        } else {
            $reasons[] = "Early-stage lead score ({$score}/100) requires discovery.";
        }

        if ($contact->role_title) {
            $reasons[] = "Role ({$contact->role_title}) provides stakeholder context.";
        }
        if ($contact->activities->isNotEmpty()) {
            $reasons[] = $contact->activities->count().' logged engagement activit'.($contact->activities->count() === 1 ? 'y' : 'ies').'.';
        } else {
            $reasons[] = 'No outreach activities recorded yet.';
        }
        if ($opportunityValue > 0) {
            $reasons[] = 'Estimated opportunity value of $'.number_format($opportunityValue, 0).'.';
        }

        $completeness = collect([
            ! empty($contact->email),
            ! empty($contact->phone),
            ! empty($contact->company_id) || ! empty($contact->company_name),
            ! empty($contact->role_title),
            $contact->activities->isNotEmpty(),
        ])->filter()->count();

        $confidence = $completeness >= 4 ? 'High' : ($completeness >= 2 ? 'Medium' : 'Low');

        $companyLabel = $contact->company?->name ?? $contact->company_name ?? 'their organization';
        $sourceLabel = str_replace('_', ' ', $contact->source ?: 'manual');

        if ($contact->lead_status === 'qualified') {
            $nextAction = [
                'title' => 'Convert to Customer & Create Commercial Deal',
                'reason' => 'Lead is SQL-qualified and ready for commercial proposal or onboarding.',
                'talkingPoints' => [
                    "Confirm timeline and decision criteria with {$contact->name} at {$companyLabel}.",
                    'Review scope, pricing, and implementation milestones.',
                    'Align on contract signature and portal onboarding.',
                ],
            ];
            $recommendedAction = 'Convert lead to customer and launch proposal.';
        } elseif ($contact->last_contacted_at === null) {
            $nextAction = [
                'title' => 'Initiate First Discovery Outreach',
                'reason' => "Lead arrived via {$sourceLabel} with no recorded outreach yet.",
                'talkingPoints' => [
                    "Reference {$sourceLabel} inquiry and {$companyLabel}'s goals.",
                    'Qualify budget, authority, need, and target timeline.',
                    'Propose a 15-minute discovery call this week.',
                ],
            ];
            $recommendedAction = 'Send personalized intro email or place discovery call.';
        } else {
            $nextAction = [
                'title' => 'Schedule Follow-up & Qualification Review',
                'reason' => 'Maintain momentum and advance lead toward SQL qualification.',
                'talkingPoints' => [
                    'Recap key takeaways from previous touchpoints.',
                    "Address any open blockers for {$companyLabel}.",
                    'Confirm next milestone and stakeholder alignment.',
                ],
            ];
            $recommendedAction = 'Log follow-up call or send tailored case study.';
        }

        $summary = "{$contact->name}".($contact->role_title ? " ({$contact->role_title})" : '')." at {$companyLabel} is a {$temperature} lead ({$score}/100) sourced via {$sourceLabel} with {$probability}% win probability.";

        $buyingSignals = [];
        if ($score >= 80) {
            $buyingSignals[] = [
                'label' => "High intent score ({$score}/100)",
                'timestamp' => $contact->updated_at?->toIso8601String(),
                'type' => 'score',
            ];
        }
        foreach ($contact->deals->take(3) as $deal) {
            $buyingSignals[] = [
                'label' => "Deal \"{$deal->title}\" in {$deal->stage} stage",
                'timestamp' => $deal->created_at?->toIso8601String(),
                'type' => 'deal',
            ];
        }
        foreach ($contact->activities->take(4) as $activity) {
            $buyingSignals[] = [
                'label' => ucfirst((string) $activity->type).': '.$activity->subject,
                'timestamp' => $activity->created_at?->toIso8601String(),
                'type' => (string) $activity->type,
            ];
        }
        if (empty($buyingSignals)) {
            $buyingSignals[] = [
                'label' => "Lead captured via {$sourceLabel}",
                'timestamp' => $contact->created_at?->toIso8601String(),
                'type' => 'acquisition',
            ];
        }

        $emails = $contact->activities->where('type', 'email')->count();
        $calls = $contact->activities->where('type', 'call')->count();
        $meetings = $contact->activities->where('type', 'meeting')->count();
        $notes = $contact->activities->where('type', 'note')->count();
        $totalTouchpoints = $emails + $calls + $meetings;
        $responseRate = $totalTouchpoints > 0
            ? min(100, (int) round((($meetings * 2 + $calls + $emails) / max(1, $totalTouchpoints * 2)) * 100))
            : ($contact->last_contacted_at ? 50 : 0);

        return [
            'scoreBreakdown' => $scoreBreakdown,
            'temperature' => $temperature,
            'probability' => $probability,
            'priority' => $priority,
            'aiAssessment' => [
                'summary' => $summary,
                'reasons' => $reasons,
                'recommendedAction' => $recommendedAction,
                'confidence' => $confidence,
            ],
            'nextBestAction' => $nextAction,
            'revenuePotential' => [
                'opportunityValue' => $opportunityValue,
                'probability' => $probability,
                'expectedRevenue' => $expectedRevenue,
                'forecast' => $forecast,
                'salesCycleDays' => $salesCycleDays,
            ],
            'acquisition' => [
                'source' => $contact->source ?: 'manual',
                'campaign' => $contact->contactLists->first()?->name,
                'utm_source' => null,
                'utm_medium' => null,
                'utm_campaign' => null,
                'landing_page' => null,
                'first_touch' => $contact->created_at?->toIso8601String(),
            ],
            'buyingSignals' => $buyingSignals,
            'communicationSummary' => [
                'emails' => $emails,
                'calls' => $calls,
                'meetings' => $meetings,
                'notes' => $notes,
                'tasks' => $tasks->count(),
                'responseRate' => $responseRate,
                'lastContacted' => $contact->last_contacted_at?->toIso8601String(),
            ],
        ];
    }

    /**
     * Build 5-factor score breakdown that strictly sums to $targetScore (0..100).
     *
     * @return array<int, array{label: string, points: int}>
     */
    private function buildScoreBreakdown(Contact $contact, int $targetScore): array
    {
        $role = mb_strtolower((string) ($contact->role_title ?? ''));
        $isDecisionMaker = preg_match('/(ceo|cto|cfo|coo|vp|vice president|director|head|founder|owner|chief|president|partner)/i', $role) === 1;
        $isManager = preg_match('/(manager|lead|supervisor|architect)/i', $role) === 1;

        $decisionMakerRaw = $isDecisionMaker ? 25 : ($isManager ? 16 : ($role !== '' ? 10 : 5));

        $sourceRaw = match ($contact->source) {
            'referral', 'partner' => 22,
            'web_form' => 20,
            'linkedin' => 16,
            'outbound' => 12,
            default => 10,
        };

        $activityCount = $contact->activities->count();
        $engagementRaw = min(25, 5 + ($activityCount * 5));

        $companyRaw = 5
            + ($contact->company_id || $contact->company_name ? 6 : 0)
            + ($contact->email ? 4 : 0)
            + ($contact->phone ? 3 : 0)
            + ((float) ($contact->estimated_value ?? 0) >= 10000 ? 4 : 0);

        $recencyRaw = 5;
        if ($contact->last_contacted_at) {
            $days = $contact->last_contacted_at->diffInDays(now());
            $recencyRaw = $days <= 3 ? 20 : ($days <= 14 ? 14 : 8);
        }

        $raw = [
            ['label' => 'Decision Maker Title', 'raw' => $decisionMakerRaw],
            ['label' => 'Source & Demo Intent', 'raw' => $sourceRaw],
            ['label' => 'Engagement', 'raw' => $engagementRaw],
            ['label' => 'Company Profile', 'raw' => $companyRaw],
            ['label' => 'Recency', 'raw' => $recencyRaw],
        ];

        $rawSum = max(1, array_sum(array_column($raw, 'raw')));
        $result = [];
        $allocated = 0;

        foreach ($raw as $idx => $item) {
            if ($idx === count($raw) - 1) {
                $points = max(0, $targetScore - $allocated);
            } else {
                $points = (int) round(($item['raw'] / $rawSum) * $targetScore);
                $points = min($points, max(0, $targetScore - $allocated));
                $allocated += $points;
            }
            $result[] = [
                'label' => $item['label'],
                'points' => $points,
            ];
        }

        return $result;
    }
}
