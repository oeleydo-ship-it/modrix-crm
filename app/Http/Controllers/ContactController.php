<?php

namespace App\Http\Controllers;

use App\Models\ClientPortal;
use App\Models\Company;
use App\Models\Contact;
use App\Models\ContactList;
use App\Models\Contract;
use App\Models\EmailTemplate;
use App\Models\FileAttachment;
use App\Models\Invoice;
use App\Models\Project;
use App\Models\Property;
use App\Models\PropertyAgreement;
use App\Models\PropertyMaintenance;
use App\Models\PropertyPayment;
use App\Models\Quote;
use App\Models\RecentView;
use App\Models\Ticket;
use App\Services\AuditService;
use App\Services\WebhookService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ContactController extends Controller
{
    private const VIEWS = ['all', 'recent', 'mine', 'customers', 'new_this_month'];

    private const SORT_COLUMNS = [
        'name' => 'LOWER(contacts.name)',
        'company' => "LOWER(COALESCE((SELECT companies.name FROM companies WHERE companies.id = contacts.company_id), ''))",
        'phone' => "COALESCE(contacts.phone, '')",
        'email' => "LOWER(COALESCE(contacts.email, ''))",
        'owner' => "LOWER(COALESCE((SELECT users.name FROM users WHERE users.id = contacts.owner_id), ''))",
    ];

    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $leadStatus = trim((string) $request->query('lead_status', ''));
        $companyId = $request->query('company_id');
        $ownerId = $request->query('owner_id');
        $listId = $request->query('list_id');
        $portal = (string) $request->query('portal', '');
        $portal = in_array($portal, ['active', 'inactive'], true) ? $portal : '';
        $view = (string) $request->query('view', 'all');
        $view = in_array($view, self::VIEWS, true) ? $view : 'all';
        $sort = (string) $request->query('sort', '');
        $sort = array_key_exists($sort, self::SORT_COLUMNS) ? $sort : '';
        $dir = $request->query('dir') === 'desc' ? 'desc' : 'asc';
        $user = $request->user();

        $contacts = Contact::query()
            ->where('is_lead', false)
            ->with([
                'company:id,name',
                'owner:id,name,email,avatar_color',
                'contactLists:id,name,color,audience_type',
            ])
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(name) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(email, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(phone, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(role_title, \'\')) LIKE ?', [$like])
                        ->orWhereHas('company', fn ($cq) => $cq->whereRaw('LOWER(name) LIKE ?', [$like]));
                });
            })
            ->when($leadStatus !== '', fn ($q) => $q->where('lead_status', $leadStatus))
            ->when($companyId, fn ($q) => $q->where('company_id', (int) $companyId))
            ->when($ownerId, fn ($q) => $q->where('owner_id', (int) $ownerId))
            ->when($listId, fn ($q) => $q->whereHas('contactLists', fn ($lq) => $lq->where('contact_lists.id', (int) $listId)))
            ->when($portal === 'active', fn ($q) => $q->where('portal_enabled', true)->whereNotNull('portal_password'))
            ->when($portal === 'inactive', fn ($q) => $q->where(
                fn ($sub) => $sub->where('portal_enabled', false)->orWhereNull('portal_enabled')->orWhereNull('portal_password')
            ))
            ->when($view === 'mine', fn ($q) => $q->where('owner_id', $user?->id))
            ->when($view === 'customers', fn ($q) => $q->where('lead_status', 'customer'))
            ->when($view === 'new_this_month', fn ($q) => $q->where('contacts.created_at', '>=', now()->startOfMonth()))
            ->when($view === 'recent', fn ($q) => $q
                ->join('recent_views', fn ($join) => $join
                    ->on('recent_views.record_id', '=', 'contacts.id')
                    ->where('recent_views.record_type', 'contact')
                    ->where('recent_views.org_id', TenantContext::id())
                    ->where('recent_views.user_id', $user?->id))
                ->select('contacts.*'))
            ->when($sort !== '', fn ($q) => $q->orderByRaw(self::SORT_COLUMNS[$sort].' '.$dir))
            ->when($sort === '' && $view === 'recent', fn ($q) => $q->latest('recent_views.viewed_at'))
            ->latest('contacts.id')
            ->paginate(15)
            ->withQueryString();

        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $members = TenantContext::organization()
            ->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color', 'users.title']);
        $contactLists = ContactList::query()
            ->withCount(['contacts', 'subscribedContacts'])
            ->orderBy('name')
            ->get();
        $emailTemplates = EmailTemplate::query()
            ->orderBy('name')
            ->get(['id', 'name', 'subject', 'body', 'category']);

        return Inertia::render('Contacts/Index', [
            'contacts' => $contacts,
            'companies' => $companies,
            'members' => $members,
            'contactLists' => $contactLists,
            'emailTemplates' => $emailTemplates,
            'filters' => [
                'search' => $search,
                'lead_status' => $leadStatus,
                'company_id' => $companyId ? (string) $companyId : '',
                'owner_id' => $ownerId ? (string) $ownerId : '',
                'list_id' => $listId ? (string) $listId : '',
                'portal' => $portal,
                'view' => $view,
                'sort' => $sort,
                'dir' => $dir,
            ],
        ]);
    }

    public function show(Contact $contact): Response
    {
        $org = TenantContext::organization();
        RecentView::record($contact);

        $propertiesModuleEnabled = (bool) ($org?->resolvedModuleSetup()['modules']['properties'] ?? true);

        $relations = [
            'company',
            'owner:id,name,email,avatar_color,title',
            'contactLists:id,name,color,audience_type',
            'deals' => fn ($q) => $q->with(['company:id,name', 'owner:id,name,avatar_color'])->latest('id'),
            'activities' => fn ($q) => $q->with(['actor:id,name,avatar_color', 'deal:id,title', 'project:id,name'])->latest('id'),
        ];

        if ($propertiesModuleEnabled) {
            $relations['ownedProperties'] = fn ($q) => $q->select([
                'id', 'code', 'name', 'status', 'property_type', 'city', 'unit_number', 'monthly_rent', 'asking_price', 'currency', 'owner_contact_id',
            ]);
            $relations['rentedProperties'] = fn ($q) => $q->select([
                'id', 'code', 'name', 'status', 'property_type', 'city', 'unit_number', 'monthly_rent', 'lease_end_date', 'currency', 'tenant_contact_id',
            ]);
        }

        $contact->load($relations);

        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $members = $org
            ->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color', 'users.title']);

        $clientPortal = ClientPortal::query()
            ->where(function ($q) use ($contact) {
                $q->where('contact_id', $contact->id);
                if ($contact->company_id) {
                    $q->orWhere('company_id', $contact->company_id);
                }
            })
            ->orderByDesc('active')
            ->latest('id')
            ->first();

        $contactLists = ContactList::query()
            ->withCount(['contacts', 'subscribedContacts'])
            ->orderBy('name')
            ->get(['id', 'name', 'color', 'audience_type']);
        $emailTemplates = EmailTemplate::query()->orderBy('name')->get(['id', 'name', 'subject', 'body', 'category']);

        $quotes = Quote::query()
            ->where(function ($q) use ($contact) {
                $q->where('contact_id', $contact->id);
                if ($contact->company_id) {
                    $q->orWhere('company_id', $contact->company_id);
                }
            })
            ->latest('id')
            ->get(['id', 'number', 'title', 'status', 'currency', 'total', 'valid_until', 'created_at']);

        $invoices = Invoice::query()
            ->where(function ($q) use ($contact) {
                $q->where('contact_id', $contact->id);
                if ($contact->company_id) {
                    $q->orWhere('company_id', $contact->company_id);
                }
            })
            ->latest('id')
            ->get(['id', 'number', 'title', 'status', 'currency', 'total', 'amount_paid', 'due_date', 'created_at']);

        $tickets = Ticket::query()
            ->where(function ($q) use ($contact) {
                $q->where('contact_id', $contact->id);
                if ($contact->company_id) {
                    $q->orWhere('company_id', $contact->company_id);
                }
            })
            ->latest('id')
            ->get(['id', 'number', 'subject', 'status', 'priority', 'created_at']);

        $contracts = Contract::query()
            ->where(function ($q) use ($contact) {
                $q->where('contact_id', $contact->id);
                if ($contact->company_id) {
                    $q->orWhere('company_id', $contact->company_id);
                }
            })
            ->latest('id')
            ->get(['id', 'number', 'title', 'status', 'value', 'created_at']);

        $projects = $contact->company_id
            ? Project::query()
                ->where('company_id', $contact->company_id)
                ->latest('id')
                ->get(['id', 'name', 'status', 'due_date', 'budget'])
            : collect();

        $files = FileAttachment::query()
            ->where(function ($q) use ($contact) {
                $q->where(function ($sub) use ($contact) {
                    $sub->where('attachable_type', 'contact')
                        ->where('attachable_id', $contact->id);
                });
                if ($contact->company_id) {
                    $q->orWhere(function ($sub) use ($contact) {
                        $sub->where('attachable_type', 'company')
                            ->where('attachable_id', $contact->company_id);
                    });
                }
            })
            ->with('uploader:id,name,email,avatar_color')
            ->latest('id')
            ->get();

        $rentedProperties = [];
        $ownedProperties = [];
        $propertyAgreements = [];
        $propertyPayments = [];
        $propertyMaintenances = [];

        if ($propertiesModuleEnabled) {
            $today = Carbon::today();

            $rentedCollection = Property::query()
                ->where(function ($q) use ($contact) {
                    $q->where('tenant_contact_id', $contact->id)
                        ->orWhereHas('agreements', function ($aq) use ($contact) {
                            $aq->whereIn('status', PropertyAgreement::ACTIVE_STATUSES)
                                ->where(function ($sq) use ($contact) {
                                    $sq->where('tenant_contact_id', $contact->id);
                                    if ($contact->company_id) {
                                        $sq->orWhere(function ($cq) use ($contact) {
                                            $cq->where('tenant_company_id', $contact->company_id)
                                                ->whereNull('tenant_contact_id');
                                        });
                                    }
                                });
                        });
                })
                ->with([
                    'currentAgreement',
                    'ownerCompany:id,name',
                    'ownerContact:id,name,email,phone',
                ])
                ->latest('id')
                ->get()
                ->each(function (Property $prop) use ($today) {
                    $endDate = $prop->currentAgreement?->end_date ?? $prop->lease_end_date;
                    $prop->setAttribute(
                        'days_until_expiry',
                        $endDate ? (int) $today->diffInDays(Carbon::parse($endDate)->startOfDay(), false) : null
                    );
                });

            $ownedCollection = Property::query()
                ->where(function ($q) use ($contact) {
                    $q->where('owner_contact_id', $contact->id)
                        ->orWhereHas('owners', fn ($oq) => $oq->where('contact_id', $contact->id));
                })
                ->with([
                    'currentAgreement',
                    'tenantContact:id,name,email,phone',
                    'owners' => fn ($oq) => $oq->where('contact_id', $contact->id),
                ])
                ->latest('id')
                ->get();

            $agreementsCollection = PropertyAgreement::query()
                ->where(function ($q) use ($contact) {
                    $q->where('tenant_contact_id', $contact->id)
                        ->orWhere('landlord_contact_id', $contact->id);
                    if ($contact->company_id) {
                        $q->orWhere(function ($cq) use ($contact) {
                            $cq->where('tenant_company_id', $contact->company_id)
                                ->whereNull('tenant_contact_id');
                        })->orWhere(function ($cq) use ($contact) {
                            $cq->where('landlord_company_id', $contact->company_id)
                                ->whereNull('landlord_contact_id');
                        });
                    }
                })
                ->with([
                    'property:id,code,name,address,city,unit_number,building_name,property_type,status,currency',
                    'landlordCompany:id,name',
                    'landlordContact:id,name',
                    'tenantCompany:id,name',
                    'tenantContact:id,name',
                ])
                ->orderByDesc('start_date')
                ->orderByDesc('version')
                ->orderByDesc('id')
                ->get();

            $agreementIds = $agreementsCollection->pluck('id')->all();

            $paymentsCollection = PropertyPayment::query()
                ->where(function ($q) use ($contact, $agreementIds) {
                    $q->where('tenant_contact_id', $contact->id);
                    if (! empty($agreementIds)) {
                        $q->orWhereIn('agreement_id', $agreementIds);
                    }
                })
                ->with([
                    'property:id,code,name,unit_number,currency',
                    'agreement:id,agreement_number,rental_type,version',
                    'invoice:id,number,status,total',
                ])
                ->orderByDesc('due_date')
                ->orderByDesc('id')
                ->get();

            $relatedPropertyIds = $rentedCollection->pluck('id')
                ->merge($ownedCollection->pluck('id'))
                ->merge($agreementsCollection->pluck('property_id'))
                ->filter()
                ->unique()
                ->values()
                ->all();

            $maintenancesCollection = ! empty($relatedPropertyIds)
                ? PropertyMaintenance::query()
                    ->whereIn('property_id', $relatedPropertyIds)
                    ->with([
                        'property:id,code,name,unit_number,city',
                        'assignedUser:id,name',
                    ])
                    ->orderByDesc('reported_date')
                    ->orderByDesc('id')
                    ->get()
                : collect();

            $rentedProperties = $rentedCollection;
            $ownedProperties = $ownedCollection;
            $propertyAgreements = $agreementsCollection;
            $propertyPayments = $paymentsCollection;
            $propertyMaintenances = $maintenancesCollection;
        }

        return Inertia::render('Contacts/Show', [
            'contact' => $contact,
            'companies' => $companies,
            'members' => $members,
            'clientPortal' => $clientPortal,
            'contactLists' => $contactLists,
            'emailTemplates' => $emailTemplates,
            'quotes' => $quotes,
            'invoices' => $invoices,
            'tickets' => $tickets,
            'contracts' => $contracts,
            'projects' => $projects,
            'files' => $files,
            'propertiesModuleEnabled' => $propertiesModuleEnabled,
            'rentedProperties' => $rentedProperties,
            'ownedProperties' => $ownedProperties,
            'propertyAgreements' => $propertyAgreements,
            'propertyPayments' => $propertyPayments,
            'propertyMaintenances' => $propertyMaintenances,
        ]);
    }

    public function store(Request $request, AuditService $audit, WebhookService $webhooks): RedirectResponse
    {
        $orgId = TenantContext::id();
        $org = TenantContext::organization();

        if ($org && ! $org->hasPlanFeature('contacts')) {
            return redirect()->back()->with('error', 'Contacts module is not enabled on your current plan. Upgrade your workspace plan in Settings.');
        }

        if ($org && ! $org->withinQuota('contacts_limit', $org->contacts()->count())) {
            $limit = $org->planQuotaLimit('contacts_limit');

            return redirect()->back()->with('error', "Contact quota reached ({$limit} contacts on your current plan). Upgrade your workspace plan to add more contacts.");
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:50'],
            'role_title' => ['nullable', 'string', 'max:255'],
            'salutation' => ['nullable', 'string', 'max:20'],
            'website' => ['nullable', 'string', 'max:255', 'regex:'.Contact::WEBSITE_PATTERN],
            'property_role' => ['nullable', 'string', 'max:40'],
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
            'lead_score' => ['nullable', 'integer', 'min:0', 'max:100'],
            'lead_status' => ['nullable', 'in:new,contacted,qualified,customer,churned'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:50'],
            'notes' => ['nullable', 'string'],
            'portal_enabled' => ['nullable', 'boolean'],
            'portal_password' => ['nullable', 'string', 'min:6', 'max:255'],
            'contact_list_ids' => ['nullable', 'array'],
            'contact_list_ids.*' => ['integer', Rule::exists('contact_lists', 'id')->where('org_id', $orgId)],
        ]);

        $rawPassword = isset($validated['portal_password']) ? trim((string) $validated['portal_password']) : '';
        $portalEnabled = (bool) ($validated['portal_enabled'] ?? ($rawPassword !== ''));
        $listIds = $validated['contact_list_ids'] ?? null;

        unset($validated['portal_password'], $validated['portal_enabled'], $validated['contact_list_ids']);

        $contact = Contact::create([
            ...$validated,
            'is_lead' => false,
            'owner_id' => $validated['owner_id'] ?? $request->user()->id,
            'lead_score' => $validated['lead_score'] ?? 50,
            'lead_status' => $validated['lead_status'] ?? 'new',
            'tags' => $validated['tags'] ?? [],
            'portal_enabled' => $portalEnabled,
            'portal_password' => $rawPassword !== '' ? Hash::make($rawPassword) : null,
        ]);

        if (is_array($listIds)) {
            $this->syncContactLists($contact, $listIds, $orgId);
        }

        if ($portalEnabled || $rawPassword !== '') {
            $this->ensurePortalForContact($contact);
        }

        $audit->record('contact.created', 'contact', $contact->id, [
            'name' => $contact->name,
            'email' => $contact->email,
            'portal_enabled' => $contact->portal_enabled,
        ]);

        $webhooks->dispatch('contact.created', $contact->toArray());

        return redirect()->back()->with('success', "Contact \"{$contact->name}\" created.");
    }

    public function update(Request $request, Contact $contact, AuditService $audit, WebhookService $webhooks): RedirectResponse
    {
        $orgId = TenantContext::id();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:50'],
            'role_title' => ['nullable', 'string', 'max:255'],
            'salutation' => ['nullable', 'string', 'max:20'],
            'website' => ['nullable', 'string', 'max:255', 'regex:'.Contact::WEBSITE_PATTERN],
            'property_role' => ['nullable', 'string', 'max:40'],
            'company_name' => ['nullable', 'string', 'max:255'],
            'source' => ['nullable', 'string', 'max:60'],
            'estimated_value' => ['nullable', 'numeric', 'min:0'],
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
            'lead_score' => ['nullable', 'integer', 'min:0', 'max:100'],
            'lead_status' => ['nullable', 'in:new,contacted,qualified,customer,churned'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:50'],
            'notes' => ['nullable', 'string'],
            'portal_enabled' => ['nullable', 'boolean'],
            'portal_password' => ['nullable', 'string', 'min:6', 'max:255'],
            'contact_list_ids' => ['nullable', 'array'],
            'contact_list_ids.*' => ['integer', Rule::exists('contact_lists', 'id')->where('org_id', $orgId)],
        ]);

        $rawPassword = isset($validated['portal_password']) ? trim((string) $validated['portal_password']) : '';
        $hasPortalEnabledField = array_key_exists('portal_enabled', $validated);
        $portalEnabled = $hasPortalEnabledField
            ? (bool) $validated['portal_enabled']
            : ($rawPassword !== '' ? true : $contact->portal_enabled);
        $listIds = array_key_exists('contact_list_ids', $validated)
            ? ($validated['contact_list_ids'] ?? [])
            : null;

        unset($validated['portal_password'], $validated['portal_enabled'], $validated['contact_list_ids']);

        $updatePayload = [
            ...$validated,
            'lead_score' => $validated['lead_score'] ?? $contact->lead_score,
            'lead_status' => $validated['lead_status'] ?? $contact->lead_status,
            'portal_enabled' => $portalEnabled,
        ];

        if ($rawPassword !== '') {
            $updatePayload['portal_password'] = Hash::make($rawPassword);
        }

        $contact->update($updatePayload);

        if ($listIds !== null) {
            $this->syncContactLists($contact, $listIds, $orgId);
        }

        if ($portalEnabled || $rawPassword !== '') {
            $this->ensurePortalForContact($contact);
        }

        $audit->record('contact.updated', 'contact', $contact->id, [
            'name' => $contact->name,
            'portal_enabled' => $contact->portal_enabled,
        ]);

        $webhooks->dispatch('contact.updated', $contact->toArray());

        return redirect()->back()->with('success', "Contact \"{$contact->name}\" updated.");
    }

    public function updatePortalAccess(Request $request, Contact $contact, AuditService $audit): RedirectResponse
    {
        if ($contact->is_lead || $contact->lead_status !== 'customer') {
            return redirect()->back()->withErrors([
                'portal_enabled' => 'Client Portal login can only be offered to converted customers, not leads.',
            ])->with('error', 'Client Portal login can only be offered to converted customers, not leads.');
        }

        $validated = $request->validate([
            'email' => ['nullable', 'email', 'max:255'],
            'portal_enabled' => ['required', 'boolean'],
            'portal_password' => ['nullable', 'string', 'min:6', 'max:255'],
            'require_password' => ['nullable', 'boolean'],
        ]);

        if (! empty($validated['email']) && $validated['email'] !== $contact->email) {
            $contact->email = trim($validated['email']);
        }

        if ($validated['portal_enabled'] && empty($contact->email)) {
            return redirect()->back()->withErrors([
                'email' => 'An email address is required on the contact to enable Client Portal login.',
            ]);
        }

        $rawPassword = isset($validated['portal_password']) ? trim((string) $validated['portal_password']) : '';

        if ($validated['portal_enabled'] && $rawPassword === '' && empty($contact->getRawOriginal('portal_password'))) {
            return redirect()->back()->withErrors([
                'portal_password' => 'Please enter a password (at least 6 characters) to enable Client Portal login.',
            ]);
        }

        $contact->portal_enabled = (bool) $validated['portal_enabled'];
        if ($rawPassword !== '') {
            $contact->portal_password = Hash::make($rawPassword);
        }
        $contact->save();

        $portal = $this->ensurePortalForContact(
            $contact,
            array_key_exists('require_password', $validated)
                ? (bool) $validated['require_password']
                : null
        );

        $audit->record('contact.portal_access_updated', 'contact', $contact->id, [
            'name' => $contact->name,
            'email' => $contact->email,
            'portal_enabled' => $contact->portal_enabled,
            'password_changed' => $rawPassword !== '',
            'portal_id' => $portal->id,
        ]);

        $statusLabel = $contact->portal_enabled
            ? ($rawPassword !== '' ? 'Client Portal password saved and login enabled' : 'Client Portal login enabled')
            : 'Client Portal login disabled';

        return redirect()->back()->with('success', "{$statusLabel} for {$contact->name}.");
    }

    private function ensurePortalForContact(Contact $contact, ?bool $requirePassword = null): ClientPortal
    {
        $orgId = $contact->org_id ?? TenantContext::id();

        if (! $contact->company_id) {
            $company = Company::create([
                'org_id' => $orgId,
                'name' => "{$contact->name} Account",
            ]);
            $contact->update(['company_id' => $company->id]);
        }

        $portal = ClientPortal::query()
            ->where('company_id', $contact->company_id)
            ->orderByDesc('active')
            ->latest('id')
            ->first();

        if (! $portal) {
            $companyName = $contact->company?->name
                ?? Company::query()->find($contact->company_id)?->name
                ?? $contact->name;

            $portal = ClientPortal::create([
                'org_id' => $orgId,
                'company_id' => $contact->company_id,
                'contact_id' => $contact->id,
                'name' => "{$companyName} Client Portal",
                'token' => ClientPortal::generateUniqueToken(),
                'welcome_message' => "Welcome {$contact->name}! Access your projects, quotes, invoices, contracts, and support tickets below.",
                'allow_ticket_creation' => true,
                'allow_quote_acceptance' => true,
                'require_password' => $requirePassword ?? false,
                'active' => true,
            ]);
        } else {
            $updates = [];
            if (! $portal->contact_id) {
                $updates['contact_id'] = $contact->id;
            }
            if ($requirePassword !== null) {
                $updates['require_password'] = $requirePassword;
            }
            if (! empty($updates)) {
                $portal->update($updates);
            }
        }

        return $portal;
    }

    public function bulkAction(Request $request, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
            'action' => ['required', Rule::in(['assign_owner', 'assign_company', 'delete'])],
            'owner_id' => ['nullable', 'integer'],
            'company_id' => ['nullable', 'integer'],
        ]);

        $query = Contact::query()
            ->where('org_id', $orgId)
            ->where('is_lead', false)
            ->whereIn('id', $validated['ids']);

        $count = (clone $query)->count();
        if ($count === 0) {
            return redirect()->back()->with('error', 'No matching contacts selected.');
        }

        if ($validated['action'] === 'assign_owner') {
            $ownerId = $validated['owner_id'] ?: null;
            $query->update(['owner_id' => $ownerId]);
            $audit->record('contacts.bulk_assign_owner', 'contact', null, ['count' => $count, 'owner_id' => $ownerId]);

            return redirect()->back()->with('success', "Updated owner for {$count} contact(s).");
        }

        if ($validated['action'] === 'assign_company') {
            $companyId = $validated['company_id'] ?: null;
            $query->update(['company_id' => $companyId]);
            $audit->record('contacts.bulk_assign_company', 'contact', null, ['count' => $count, 'company_id' => $companyId]);

            return redirect()->back()->with('success', "Updated company for {$count} contact(s).");
        }

        $query->delete();
        $audit->record('contacts.bulk_delete', 'contact', null, ['count' => $count]);

        return redirect()->back()->with('success', "Deleted {$count} contact(s).");
    }

    public function destroy(Contact $contact, AuditService $audit): RedirectResponse
    {
        $name = $contact->name;
        $id = $contact->id;

        $contact->delete();

        $audit->record('contact.deleted', 'contact', $id, [
            'name' => $name,
        ]);

        return redirect('/contacts')->with('success', "Contact \"{$name}\" deleted.");
    }

    /**
     * @param  array<int|string>  $listIds
     */
    private function syncContactLists(Contact $contact, array $listIds, int $orgId): void
    {
        $syncData = [];
        foreach (array_unique(array_map('intval', $listIds)) as $lid) {
            $syncData[$lid] = [
                'org_id' => $orgId,
                'subscribed' => true,
                'added_at' => now(),
            ];
        }
        $contact->contactLists()->sync($syncData);
    }
}
