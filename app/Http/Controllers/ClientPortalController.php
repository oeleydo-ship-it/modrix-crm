<?php

namespace App\Http\Controllers;

use App\Models\ClientPortal;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Contract;
use App\Models\FileAttachment;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\PortalComment;
use App\Models\Project;
use App\Models\Property;
use App\Models\PropertyAgreement;
use App\Models\PropertyMaintenance;
use App\Models\PropertyPayment;
use App\Models\Quote;
use App\Models\Ticket;
use App\Models\WorkspacePaymentGateway;
use App\Services\AuditService;
use App\Services\BillingPdfService;
use App\Services\ContractPdfService;
use App\Services\NotificationService;
use App\Services\WebhookService;
use App\Services\WorkspacePaymentGatewayService;
use App\Support\AuthThrottle;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class ClientPortalController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly NotificationService $notifications,
        private readonly WebhookService $webhooks,
    ) {}

    public function index(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $search = trim((string) $request->query('search', ''));
        $status = trim((string) $request->query('status', ''));

        $portals = ClientPortal::query()
            ->with([
                'company:id,name,domain,industry',
                'contact:id,company_id,name,email,role_title',
            ])
            ->when($search !== '', function ($query) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $query->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(name) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(token) LIKE ?', [$like])
                        ->orWhereHas('company', fn ($q) => $q->whereRaw('LOWER(name) LIKE ?', [$like]))
                        ->orWhereHas('contact', fn ($q) => $q->whereRaw('LOWER(name) LIKE ?', [$like]));
                });
            })
            ->when($status === 'active', fn ($query) => $query->where('active', true))
            ->when($status === 'inactive', fn ($query) => $query->where('active', false))
            ->latest('id')
            ->get();

        $allPortals = ClientPortal::query()->get(['id', 'company_id', 'active', 'views_count']);

        $companies = Company::query()->orderBy('name')->get(['id', 'name']);
        $contacts = Contact::query()->orderBy('name')->get([
            'id',
            'company_id',
            'name',
            'email',
            'portal_enabled',
            'portal_password',
        ]);

        return Inertia::render('Portals/Index', [
            'portals' => $portals,
            'kpis' => [
                'total' => $allPortals->count(),
                'active' => $allPortals->where('active', true)->count(),
                'totalViews' => (int) $allPortals->sum('views_count'),
                'companiesCovered' => $allPortals->pluck('company_id')->filter()->unique()->count(),
            ],
            'companies' => $companies,
            'contacts' => $contacts,
            'filters' => [
                'search' => $search,
                'status' => $status,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $this->validatePortal($request, $orgId, true);

        $portal = ClientPortal::create([
            'org_id' => $orgId,
            'company_id' => $validated['company_id'],
            'contact_id' => $validated['contact_id'] ?? null,
            'name' => trim($validated['name']),
            'token' => ClientPortal::generateUniqueToken(),
            'welcome_message' => isset($validated['welcome_message'])
                ? trim((string) $validated['welcome_message']) ?: null
                : null,
            'allow_ticket_creation' => (bool) ($validated['allow_ticket_creation'] ?? true),
            'allow_quote_acceptance' => (bool) ($validated['allow_quote_acceptance'] ?? true),
            'require_password' => (bool) ($validated['require_password'] ?? false),
            'active' => (bool) ($validated['active'] ?? true),
        ]);

        if (! empty($validated['contact_id']) && ! empty($validated['contact_password'])) {
            $contact = Contact::query()->find((int) $validated['contact_id']);
            if ($contact) {
                $contact->update([
                    'portal_enabled' => true,
                    'portal_password' => Hash::make(trim((string) $validated['contact_password'])),
                ]);
            }
        }

        $this->audit->record('client_portal.created', 'client_portal', $portal->id, [
            'name' => $portal->name,
            'company_id' => $portal->company_id,
            'contact_id' => $portal->contact_id,
        ]);

        return redirect()->back()->with('success', "Client portal \"{$portal->name}\" created.");
    }

    public function update(Request $request, ClientPortal $portal): RedirectResponse
    {
        $orgId = TenantContext::id();
        abort_if(! $orgId, 403, 'No active organization.');

        $validated = $this->validatePortal($request, $orgId, false);

        $portal->update([
            'company_id' => $validated['company_id'] ?? $portal->company_id,
            'contact_id' => array_key_exists('contact_id', $validated)
                ? $validated['contact_id']
                : $portal->contact_id,
            'name' => isset($validated['name']) ? trim($validated['name']) : $portal->name,
            'welcome_message' => array_key_exists('welcome_message', $validated)
                ? (trim((string) $validated['welcome_message']) ?: null)
                : $portal->welcome_message,
            'allow_ticket_creation' => array_key_exists('allow_ticket_creation', $validated)
                ? (bool) $validated['allow_ticket_creation']
                : $portal->allow_ticket_creation,
            'allow_quote_acceptance' => array_key_exists('allow_quote_acceptance', $validated)
                ? (bool) $validated['allow_quote_acceptance']
                : $portal->allow_quote_acceptance,
            'require_password' => array_key_exists('require_password', $validated)
                ? (bool) $validated['require_password']
                : $portal->require_password,
            'active' => array_key_exists('active', $validated)
                ? (bool) $validated['active']
                : $portal->active,
        ]);

        $targetContactId = $portal->contact_id;
        if ($targetContactId && ! empty($validated['contact_password'])) {
            $contact = Contact::query()->find((int) $targetContactId);
            if ($contact) {
                $contact->update([
                    'portal_enabled' => true,
                    'portal_password' => Hash::make(trim((string) $validated['contact_password'])),
                ]);
            }
        }

        $this->audit->record('client_portal.updated', 'client_portal', $portal->id, [
            'name' => $portal->name,
            'company_id' => $portal->company_id,
            'active' => $portal->active,
        ]);

        return redirect()->back()->with('success', "Client portal \"{$portal->name}\" updated.");
    }

    public function toggle(ClientPortal $portal): RedirectResponse
    {
        $portal->update([
            'active' => ! $portal->active,
        ]);

        $this->audit->record('client_portal.toggled', 'client_portal', $portal->id, [
            'name' => $portal->name,
            'active' => $portal->active,
        ]);

        $label = $portal->active ? 'activated' : 'deactivated';

        return redirect()->back()->with('success', "Client portal \"{$portal->name}\" {$label}.");
    }

    public function regenerateToken(ClientPortal $portal): RedirectResponse
    {
        $portal->update([
            'token' => ClientPortal::generateUniqueToken(),
        ]);

        $this->audit->record('client_portal.token_regenerated', 'client_portal', $portal->id, [
            'name' => $portal->name,
        ]);

        return redirect()->back()->with('success', "Share link regenerated for \"{$portal->name}\".");
    }

    public function destroy(ClientPortal $portal): RedirectResponse
    {
        $id = $portal->id;
        $name = $portal->name;

        $portal->delete();

        $this->audit->record('client_portal.deleted', 'client_portal', $id, [
            'name' => $name,
        ]);

        return redirect()->back()->with('success', "Client portal \"{$name}\" deleted.");
    }

    public function showLogin(Request $request): Response
    {
        $portalToken = trim((string) $request->query('portal', ''));
        $orgParam = trim((string) $request->query('org', ''));
        $targetPortal = null;
        $resolvedOrg = null;

        if ($portalToken !== '') {
            $portal = ClientPortal::withoutGlobalScopes()
                ->with(['organization:id,name,slug,logo_path', 'company:id,name', 'contact:id,name,email'])
                ->where('token', $portalToken)
                ->where('active', true)
                ->first();

            if ($portal && $portal->organization) {
                $resolvedOrg = $portal->organization;
                $targetPortal = [
                    'token' => $portal->token,
                    'name' => $portal->name,
                    'orgName' => $portal->organization->name,
                    'orgLogoUrl' => $portal->organization->resolvedLogoUrl(),
                    'companyName' => $portal->company?->name,
                    'defaultEmail' => $portal->contact?->email,
                ];
            }
        }

        if (! $resolvedOrg && $orgParam !== '') {
            $resolvedOrg = Organization::query()
                ->where('slug', $orgParam)
                ->orWhere('id', is_numeric($orgParam) ? (int) $orgParam : 0)
                ->first();
        }

        if (! $resolvedOrg) {
            $hostOrg = $request->attributes->get('hostWorkspace');
            if ($hostOrg instanceof Organization) {
                $resolvedOrg = $hostOrg;
            }
        }

        if (! $resolvedOrg && $request->hasSession()) {
            $sessionPortalId = (int) $request->session()->get('portal_auth_portal_id', 0);
            if ($sessionPortalId > 0) {
                $sessionPortal = ClientPortal::withoutGlobalScopes()
                    ->with('organization:id,name,slug,logo_path')
                    ->find($sessionPortalId);
                $resolvedOrg = $sessionPortal?->organization;
            }

            if (! $resolvedOrg) {
                $sessionOrgId = (int) $request->session()->get('current_org_id', 0);
                if ($sessionOrgId > 0) {
                    $resolvedOrg = Organization::query()->find($sessionOrgId);
                }
            }
        }

        if (! $resolvedOrg && $request->user()) {
            $resolvedOrg = TenantContext::organization()
                ?? $request->user()->organizations()->orderBy('organizations.id')->first();
        }

        if (! $resolvedOrg) {
            $resolvedOrg = Organization::query()
                ->whereNotNull('logo_path')
                ->where('logo_path', '!=', '')
                ->orderBy('id')
                ->first()
                ?? Organization::query()->orderBy('id')->first();
        }

        return Inertia::render('Portals/Login', [
            'targetPortal' => $targetPortal,
            'organization' => $resolvedOrg ? [
                'id' => $resolvedOrg->id,
                'name' => $resolvedOrg->name,
                'slug' => $resolvedOrg->slug,
                'logo_url' => $resolvedOrg->resolvedLogoUrl(),
            ] : null,
        ]);
    }

    public function login(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'portal_token' => ['nullable', 'string'],
        ]);

        $emailLower = mb_strtolower(trim($validated['email']));

        $throttleKey = AuthThrottle::emailAndIpKey('portal-login', $emailLower, $request);
        AuthThrottle::attempt(AuthThrottle::ipKey('portal-login', $request), 100, 600);
        AuthThrottle::attempt($throttleKey, 5, 60);

        $portalToken = trim((string) ($validated['portal_token'] ?? ''));

        $targetPortal = null;
        if ($portalToken !== '') {
            $targetPortal = ClientPortal::withoutGlobalScopes()
                ->where('token', $portalToken)
                ->where('active', true)
                ->first();
        }

        $contactsQuery = Contact::withoutGlobalScopes()
            ->whereRaw('LOWER(email) = ?', [$emailLower])
            ->where('is_lead', false)
            ->where('lead_status', 'customer')
            ->where('portal_enabled', true);

        if ($targetPortal) {
            $contactsQuery->where('org_id', $targetPortal->org_id)
                ->where('company_id', $targetPortal->company_id);
        }

        $candidates = $contactsQuery->latest('id')->get();
        $matchedContact = null;

        foreach ($candidates as $candidate) {
            $storedHash = $candidate->getRawOriginal('portal_password');
            if ($storedHash && Hash::check($validated['password'], $storedHash)) {
                $matchedContact = $candidate;
                break;
            }
        }

        if (! $matchedContact) {
            return redirect()->back()->withErrors([
                'email' => 'Invalid client portal email or password, or portal access is not enabled for this contact.',
            ]);
        }

        // Resolve or auto-create an active ClientPortal for this contact's company
        $portal = $targetPortal ?: ClientPortal::withoutGlobalScopes()
            ->where('org_id', $matchedContact->org_id)
            ->where(function ($q) use ($matchedContact) {
                $q->where('contact_id', $matchedContact->id);
                if ($matchedContact->company_id) {
                    $q->orWhere('company_id', $matchedContact->company_id);
                }
            })
            ->where('active', true)
            ->latest('id')
            ->first();

        if (! $portal && $matchedContact->company_id) {
            $company = Company::withoutGlobalScopes()->find($matchedContact->company_id);
            $portal = ClientPortal::withoutGlobalScopes()->create([
                'org_id' => $matchedContact->org_id,
                'company_id' => $matchedContact->company_id,
                'contact_id' => $matchedContact->id,
                'name' => ($company?->name ?? $matchedContact->name).' Client Portal',
                'token' => ClientPortal::generateUniqueToken(),
                'welcome_message' => "Welcome {$matchedContact->name}!",
                'allow_ticket_creation' => true,
                'allow_quote_acceptance' => true,
                'require_password' => false,
                'active' => true,
            ]);
        }

        if (! $portal) {
            return redirect()->back()->withErrors([
                'email' => 'No active Client Portal is linked to this contact account.',
            ]);
        }

        $matchedContact->forceFill([
            'portal_last_login_at' => now(),
        ])->save();

        AuthThrottle::clear($throttleKey);
        $request->session()->regenerate();
        $request->session()->put([
            'portal_auth_contact_id' => $matchedContact->id,
            'portal_auth_company_id' => $portal->company_id,
            'portal_auth_portal_id' => $portal->id,
        ]);

        return redirect("/portal/{$portal->token}")
            ->with('success', "Welcome back, {$matchedContact->name}!");
    }

    public function logout(Request $request): RedirectResponse
    {
        $portalToken = trim((string) $request->input('portal_token', ''));

        $request->session()->forget([
            'portal_auth_contact_id',
            'portal_auth_company_id',
            'portal_auth_portal_id',
        ]);

        $redirectUrl = $portalToken !== ''
            ? "/portal/login?portal={$portalToken}"
            : '/portal/login';

        return redirect($redirectUrl)->with('success', 'You have been signed out of the Client Portal.');
    }

    public function publicShow(Request $request, string $token): Response|RedirectResponse
    {
        $portal = $this->resolveActivePortalOrFail($token);

        $sessionContactId = (int) $request->session()->get('portal_auth_contact_id', 0);
        $sessionCompanyId = (int) $request->session()->get('portal_auth_company_id', 0);
        $sessionPortalId = (int) $request->session()->get('portal_auth_portal_id', 0);

        $isClientAuthenticated = $sessionPortalId === (int) $portal->id
            || ($sessionCompanyId > 0 && $sessionCompanyId === (int) $portal->company_id);

        if ($portal->require_password && ! $isClientAuthenticated) {
            return redirect("/portal/login?portal={$portal->token}");
        }

        $authenticatedContact = $isClientAuthenticated && $sessionContactId > 0
            ? Contact::withoutGlobalScopes()->find($sessionContactId, ['id', 'name', 'email', 'phone', 'role_title'])
            : null;

        TenantContext::set($portal->organization);

        try {
            $portal->forceFill([
                'views_count' => $portal->views_count + 1,
                'last_accessed_at' => now(),
            ])->save();

            $projects = Project::query()
                ->where('company_id', $portal->company_id)
                ->with(['milestones' => fn ($q) => $q->orderBy('due_date')->orderBy('id')])
                ->latest('id')
                ->get();

            $quotes = Quote::query()
                ->where('company_id', $portal->company_id)
                ->with([
                    'lineItems',
                    'company:id,name,domain,address,city,country,location,phone,email,tax_id',
                    'contact:id,name,email,phone,role_title',
                    'deal:id,title',
                    'portalComments',
                ])
                ->latest('id')
                ->get();

            $invoices = Invoice::query()
                ->where('company_id', $portal->company_id)
                ->with([
                    'lineItems',
                    'company:id,name,domain,address,city,country,location,phone,email,tax_id',
                    'contact:id,name,email,phone,role_title',
                    'project:id,name',
                    'quote:id,number',
                    'paymentGateway:id,provider,display_name,mode',
                    'payments:id,invoice_id,workspace_payment_gateway_id,amount,method,provider,paid_at,reference,receipt_number,receipt_sent_at,status',
                    'payments.gateway:id,display_name,provider',
                    'portalComments',
                ])
                ->latest('id')
                ->get()
                ->each(fn (Invoice $inv) => $inv->ensurePaymentToken());

            $paymentGateways = WorkspacePaymentGateway::query()
                ->where('org_id', $portal->org_id)
                ->where('is_enabled', true)
                ->orderByDesc('is_default')
                ->orderBy('id')
                ->get()
                ->map(fn (WorkspacePaymentGateway $gw) => $gw->toPublicCheckoutArray())
                ->values();

            $hasPaymentGateways = $paymentGateways->isNotEmpty();

            $contracts = Contract::query()
                ->where('company_id', $portal->company_id)
                ->whereIn('status', ['sent', 'signed'])
                ->whereNotNull('sign_token')
                ->with([
                    'company:id,name,domain,address,city,country,location,phone,email,tax_id',
                    'contact:id,name,email,phone,role_title',
                    'deal:id,title',
                    'owner:id,name,title',
                    'portalComments',
                ])
                ->latest('id')
                ->get();

            $tickets = Ticket::query()
                ->where('company_id', $portal->company_id)
                ->with(['contact:id,name,email'])
                ->latest('id')
                ->limit(20)
                ->get();

            $files = FileAttachment::query()
                ->where('attachable_type', 'company')
                ->where('attachable_id', $portal->company_id)
                ->where('visible_to_client', true)
                ->with('uploader:id,name')
                ->latest('id')
                ->get([
                    'id',
                    'org_id',
                    'attachable_type',
                    'attachable_id',
                    'uploaded_by',
                    'original_name',
                    'mime_type',
                    'size_bytes',
                    'visible_to_client',
                    'description',
                    'created_at',
                ]);

            $propertiesModuleEnabled = (bool) ($portal->organization->resolvedModuleSetup()['modules']['properties'] ?? true);
            $rentedProperties = [];
            $ownedProperties = [];
            $leaseAgreements = [];
            $rentPayments = [];
            $propertyMaintenances = [];

            if ($propertiesModuleEnabled) {
                $today = Carbon::today();
                $targetCompanyId = $portal->company_id ? (int) $portal->company_id : null;

                $contactIds = collect([$authenticatedContact?->id, $portal->contact_id])
                    ->filter()
                    ->map(fn ($id) => (int) $id);

                if ($targetCompanyId) {
                    $companyContactIds = Contact::query()
                        ->where('company_id', $targetCompanyId)
                        ->pluck('id')
                        ->map(fn ($id) => (int) $id);
                    $contactIds = $contactIds->merge($companyContactIds);
                }

                $contactIds = $contactIds->unique()->values()->all();

                $rentedCollection = Property::query()
                    ->where(function ($q) use ($contactIds, $targetCompanyId) {
                        $hasClause = false;
                        if (! empty($contactIds)) {
                            $q->whereIn('tenant_contact_id', $contactIds);
                            $hasClause = true;
                        }
                        if (! empty($contactIds) || $targetCompanyId) {
                            $method = $hasClause ? 'orWhereHas' : 'whereHas';
                            $q->{$method}('agreements', function ($aq) use ($contactIds, $targetCompanyId) {
                                $aq->whereIn('status', PropertyAgreement::ACTIVE_STATUSES)
                                    ->where(function ($sq) use ($contactIds, $targetCompanyId) {
                                        if (! empty($contactIds)) {
                                            $sq->whereIn('tenant_contact_id', $contactIds);
                                            if ($targetCompanyId) {
                                                $sq->orWhere('tenant_company_id', $targetCompanyId);
                                            }
                                        } elseif ($targetCompanyId) {
                                            $sq->where('tenant_company_id', $targetCompanyId);
                                        }
                                    });
                            });
                        } else {
                            $q->whereRaw('1 = 0');
                        }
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
                    ->where(function ($q) use ($contactIds, $targetCompanyId) {
                        $hasClause = false;
                        if (! empty($contactIds)) {
                            $q->whereIn('owner_contact_id', $contactIds);
                            $hasClause = true;
                        }
                        if ($targetCompanyId) {
                            $method = $hasClause ? 'orWhere' : 'where';
                            $q->{$method}('owner_company_id', $targetCompanyId);
                            $hasClause = true;
                        }
                        if (! empty($contactIds) || $targetCompanyId) {
                            $method = $hasClause ? 'orWhereHas' : 'whereHas';
                            $q->{$method}('owners', function ($oq) use ($contactIds, $targetCompanyId) {
                                $oq->where(function ($sq) use ($contactIds, $targetCompanyId) {
                                    if (! empty($contactIds)) {
                                        $sq->whereIn('contact_id', $contactIds);
                                        if ($targetCompanyId) {
                                            $sq->orWhere('company_id', $targetCompanyId);
                                        }
                                    } elseif ($targetCompanyId) {
                                        $sq->where('company_id', $targetCompanyId);
                                    }
                                });
                            });
                        } else {
                            $q->whereRaw('1 = 0');
                        }
                    })
                    ->with([
                        'currentAgreement',
                        'tenantContact:id,name,email,phone',
                    ])
                    ->latest('id')
                    ->get();

                $agreementsCollection = PropertyAgreement::query()
                    ->where(function ($q) use ($contactIds, $targetCompanyId) {
                        $hasClause = false;
                        if (! empty($contactIds)) {
                            $q->whereIn('tenant_contact_id', $contactIds)
                                ->orWhereIn('landlord_contact_id', $contactIds);
                            $hasClause = true;
                        }
                        if ($targetCompanyId) {
                            if ($hasClause) {
                                $q->orWhere('tenant_company_id', $targetCompanyId)
                                    ->orWhere('landlord_company_id', $targetCompanyId);
                            } else {
                                $q->where('tenant_company_id', $targetCompanyId)
                                    ->orWhere('landlord_company_id', $targetCompanyId);
                                $hasClause = true;
                            }
                        }
                        if (! $hasClause) {
                            $q->whereRaw('1 = 0');
                        }
                    })
                    ->with([
                        'property:id,code,name,property_type,status,unit_number,building_name,address,city,country,currency',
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

                $paymentsCollection = (! empty($contactIds) || ! empty($agreementIds))
                    ? PropertyPayment::query()
                        ->where(function ($q) use ($contactIds, $agreementIds) {
                            $hasClause = false;
                            if (! empty($contactIds)) {
                                $q->whereIn('tenant_contact_id', $contactIds);
                                $hasClause = true;
                            }
                            if (! empty($agreementIds)) {
                                $method = $hasClause ? 'orWhereIn' : 'whereIn';
                                $q->{$method}('agreement_id', $agreementIds);
                            }
                        })
                        ->with([
                            'property:id,code,name,unit_number,city,currency',
                            'agreement:id,agreement_number,rental_type,version',
                            'invoice:id,number,status,total,amount_paid,payment_token',
                        ])
                        ->orderBy('due_date')
                        ->orderBy('id')
                        ->get()
                    : collect();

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
                        ])
                        ->orderByDesc('reported_date')
                        ->orderByDesc('id')
                        ->get([
                            'id',
                            'org_id',
                            'property_id',
                            'category',
                            'title',
                            'description',
                            'priority',
                            'status',
                            'reported_date',
                            'scheduled_date',
                            'completion_date',
                            'created_at',
                        ])
                    : collect();

                $rentedProperties = $rentedCollection;
                $ownedProperties = $ownedCollection;
                $leaseAgreements = $agreementsCollection;
                $rentPayments = $paymentsCollection;
                $propertyMaintenances = $maintenancesCollection;
            }

            return Inertia::render('Portals/PublicPortal', [
                'portal' => [
                    'id' => $portal->id,
                    'name' => $portal->name,
                    'token' => $portal->token,
                    'welcome_message' => $portal->welcome_message,
                    'allow_ticket_creation' => $portal->allow_ticket_creation,
                    'allow_quote_acceptance' => $portal->allow_quote_acceptance,
                    'require_password' => $portal->require_password,
                    'views_count' => $portal->views_count,
                    'last_accessed_at' => $portal->last_accessed_at?->toIso8601String(),
                    'contact' => $portal->contact,
                ],
                'authenticatedContact' => $authenticatedContact,
                'orgName' => $portal->organization->name,
                'orgLogoUrl' => $portal->organization->resolvedLogoUrl(),
                'company' => $portal->company,
                'projects' => $projects,
                'quotes' => $quotes,
                'invoices' => $invoices,
                'hasPaymentGateways' => $hasPaymentGateways,
                'paymentGateways' => $paymentGateways,
                'contracts' => $contracts,
                'tickets' => $tickets,
                'files' => $files,
                'propertiesModuleEnabled' => $propertiesModuleEnabled,
                'rentedProperties' => $rentedProperties,
                'ownedProperties' => $ownedProperties,
                'leaseAgreements' => $leaseAgreements,
                'rentPayments' => $rentPayments,
                'propertyMaintenances' => $propertyMaintenances,
            ]);
        } finally {
            TenantContext::clear();
        }
    }

    public function publicRespondQuote(Request $request, string $token, int $quote): RedirectResponse
    {
        $portal = $this->resolveActivePortalOrFail($token);
        $this->ensurePortalSessionAuthorized($request, $portal);

        TenantContext::set($portal->organization);

        try {
            $quoteModel = Quote::query()->find($quote);
            if (! $quoteModel || (int) $quoteModel->company_id !== (int) $portal->company_id) {
                abort(404);
            }

            if (! $portal->allow_quote_acceptance) {
                abort(403, 'Quote responses are disabled on this portal.');
            }

            $validated = $request->validate([
                'action' => ['required', Rule::in(['accept', 'approve', 'decline', 'reject'])],
                'comment' => ['nullable', 'string', 'max:2000'],
                'signer_name' => ['nullable', 'string', 'max:160'],
                'signature_method' => ['nullable', Rule::in(['typed', 'drawn'])],
            ]);

            if (in_array($quoteModel->status, ['accepted', 'declined'], true)) {
                return redirect()->back()->with('error', "Quote {$quoteModel->number} has already been {$quoteModel->status}.");
            }

            $isApprove = in_array($validated['action'], ['accept', 'approve'], true);
            $newStatus = $isApprove ? 'accepted' : 'declined';
            $quoteModel->update([
                'status' => $newStatus,
            ]);

            $commentBody = trim((string) ($validated['comment'] ?? ''));
            $signerName = trim((string) ($validated['signer_name'] ?? ''));
            $sigMethod = (string) ($validated['signature_method'] ?? 'typed');
            if ($signerName !== '') {
                $sigLine = "E-Signature recorded by {$signerName} ({$sigMethod}).";
                $commentBody = $commentBody !== '' ? "{$sigLine}\n{$commentBody}" : $sigLine;
            }
            $actor = $this->resolvePortalActor($request, $portal);
            if ($commentBody !== '') {
                PortalComment::create([
                    'org_id' => $portal->org_id,
                    'client_portal_id' => $portal->id,
                    'contact_id' => $actor['contact_id'],
                    'commentable_type' => 'quote',
                    'commentable_id' => $quoteModel->id,
                    'author_name' => $actor['name'],
                    'author_type' => 'client',
                    'body' => $commentBody,
                ]);
            }

            $companyLabel = $portal->company?->name ?? $portal->name;

            $this->notifyOrgAdmins(
                $portal,
                'quote.responded',
                "Quote {$quoteModel->number} {$newStatus}",
                "{$companyLabel} {$newStatus} quote {$quoteModel->number} via Client Portal.".($commentBody !== '' ? " Comment: \"{$commentBody}\"" : ''),
                "/quotes/{$quoteModel->id}",
            );

            $this->audit->record(
                $newStatus === 'accepted' ? 'quote.accepted' : 'quote.declined',
                'quote',
                $quoteModel->id,
                [
                    'org_id' => $portal->org_id,
                    'number' => $quoteModel->number,
                    'status' => $newStatus,
                    'source' => 'client_portal',
                    'portal_id' => $portal->id,
                    'actor' => $actor['name'],
                ],
            );

            return redirect()->back()->with('success', "Quote {$quoteModel->number} has been {$newStatus}.");
        } finally {
            TenantContext::clear();
        }
    }

    public function publicCommentQuote(Request $request, string $token, int $quote): RedirectResponse
    {
        $portal = $this->resolveActivePortalOrFail($token);
        $this->ensurePortalSessionAuthorized($request, $portal);

        TenantContext::set($portal->organization);

        try {
            $quoteModel = Quote::query()->find($quote);
            if (! $quoteModel || (int) $quoteModel->company_id !== (int) $portal->company_id) {
                abort(404);
            }

            return $this->storePortalCommentResponse(
                $request,
                $portal,
                'quote',
                $quoteModel->id,
                "Quote {$quoteModel->number}",
                "/quotes/{$quoteModel->id}",
                'quote.commented'
            );
        } finally {
            TenantContext::clear();
        }
    }

    public function publicDownloadQuote(Request $request, string $token, int $quote, BillingPdfService $pdf): HttpResponse
    {
        $portal = $this->resolveActivePortalOrFail($token);
        $this->ensurePortalSessionAuthorized($request, $portal);

        TenantContext::set($portal->organization);

        try {
            $quoteModel = Quote::query()->find($quote);
            if (! $quoteModel || (int) $quoteModel->company_id !== (int) $portal->company_id) {
                abort(404);
            }

            $binary = $pdf->renderQuotePdf($quoteModel, $portal->organization->name);
            $filename = preg_replace('/[^A-Za-z0-9\-_]/', '-', (string) $quoteModel->number).'.pdf';

            return response($binary, 200, [
                'Content-Type' => 'application/pdf',
                'Content-Disposition' => 'attachment; filename="'.$filename.'"',
            ]);
        } finally {
            TenantContext::clear();
        }
    }

    public function publicRespondInvoice(Request $request, string $token, int $invoice): RedirectResponse
    {
        $portal = $this->resolveActivePortalOrFail($token);
        $this->ensurePortalSessionAuthorized($request, $portal);

        TenantContext::set($portal->organization);

        try {
            $invoiceModel = Invoice::query()->find($invoice);
            if (! $invoiceModel || (int) $invoiceModel->company_id !== (int) $portal->company_id) {
                abort(404);
            }

            if (in_array($invoiceModel->status, ['draft', 'void'], true)) {
                return redirect()->back()->with('error', "Invoice {$invoiceModel->number} is not open for client review.");
            }

            $validated = $request->validate([
                'action' => ['required', Rule::in(['approve', 'reject'])],
                'comment' => ['nullable', 'string', 'max:2000'],
            ]);

            if (in_array($invoiceModel->client_status, ['approved', 'rejected'], true)) {
                return redirect()->back()->with('error', "Invoice {$invoiceModel->number} has already been {$invoiceModel->client_status}.");
            }

            $newClientStatus = $validated['action'] === 'approve' ? 'approved' : 'rejected';
            $actor = $this->resolvePortalActor($request, $portal);
            $commentBody = trim((string) ($validated['comment'] ?? ''));

            $invoiceModel->forceFill([
                'client_status' => $newClientStatus,
                'client_responded_at' => now(),
                'client_responded_by' => $actor['name'],
            ])->save();

            if ($commentBody !== '') {
                PortalComment::create([
                    'org_id' => $portal->org_id,
                    'client_portal_id' => $portal->id,
                    'contact_id' => $actor['contact_id'],
                    'commentable_type' => 'invoice',
                    'commentable_id' => $invoiceModel->id,
                    'author_name' => $actor['name'],
                    'author_type' => 'client',
                    'body' => $commentBody,
                ]);
            }

            $companyLabel = $portal->company?->name ?? $portal->name;

            $this->notifyOrgAdmins(
                $portal,
                'invoice.responded',
                "Invoice {$invoiceModel->number} {$newClientStatus} by client",
                "{$companyLabel} {$newClientStatus} invoice {$invoiceModel->number} via Client Portal.".($commentBody !== '' ? " Comment: \"{$commentBody}\"" : ''),
                "/invoices/{$invoiceModel->id}",
            );

            $this->audit->record(
                $newClientStatus === 'approved' ? 'invoice.client_approved' : 'invoice.client_rejected',
                'invoice',
                $invoiceModel->id,
                [
                    'org_id' => $portal->org_id,
                    'number' => $invoiceModel->number,
                    'client_status' => $newClientStatus,
                    'source' => 'client_portal',
                    'portal_id' => $portal->id,
                    'actor' => $actor['name'],
                ],
            );

            return redirect()->back()->with('success', "Invoice {$invoiceModel->number} has been marked as {$newClientStatus}.");
        } finally {
            TenantContext::clear();
        }
    }

    public function publicCommentInvoice(Request $request, string $token, int $invoice): RedirectResponse
    {
        $portal = $this->resolveActivePortalOrFail($token);
        $this->ensurePortalSessionAuthorized($request, $portal);

        TenantContext::set($portal->organization);

        try {
            $invoiceModel = Invoice::query()->find($invoice);
            if (! $invoiceModel || (int) $invoiceModel->company_id !== (int) $portal->company_id) {
                abort(404);
            }

            return $this->storePortalCommentResponse(
                $request,
                $portal,
                'invoice',
                $invoiceModel->id,
                "Invoice {$invoiceModel->number}",
                "/invoices/{$invoiceModel->id}",
                'invoice.commented'
            );
        } finally {
            TenantContext::clear();
        }
    }

    public function publicDownloadInvoice(Request $request, string $token, int $invoice, BillingPdfService $pdf): HttpResponse
    {
        $portal = $this->resolveActivePortalOrFail($token);
        $this->ensurePortalSessionAuthorized($request, $portal);

        TenantContext::set($portal->organization);

        try {
            $invoiceModel = Invoice::query()->find($invoice);
            if (! $invoiceModel || (int) $invoiceModel->company_id !== (int) $portal->company_id) {
                abort(404);
            }

            $binary = $pdf->renderInvoicePdf($invoiceModel, $portal->organization->name);
            $filename = preg_replace('/[^A-Za-z0-9\-_]/', '-', (string) $invoiceModel->number).'.pdf';

            return response($binary, 200, [
                'Content-Type' => 'application/pdf',
                'Content-Disposition' => 'attachment; filename="'.$filename.'"',
            ]);
        } finally {
            TenantContext::clear();
        }
    }

    public function publicDownloadReceipt(
        Request $request,
        string $token,
        int $invoice,
        BillingPdfService $pdf,
        ?int $payment = null,
    ): HttpResponse {
        $portal = $this->resolveActivePortalOrFail($token);
        $this->ensurePortalSessionAuthorized($request, $portal);

        TenantContext::set($portal->organization);

        try {
            $invoiceModel = Invoice::query()->find($invoice);
            if (! $invoiceModel || (int) $invoiceModel->company_id !== (int) $portal->company_id) {
                abort(404);
            }

            $paymentQuery = $invoiceModel->payments()->where('status', 'completed');
            if ($payment !== null) {
                $paymentQuery->where('id', $payment);
            }
            $paymentModel = $paymentQuery->first();
            if (! $paymentModel) {
                abort(404);
            }

            $binary = $pdf->renderPaymentReceiptPdf($paymentModel, $portal->organization->name);
            $filename = preg_replace('/[^A-Za-z0-9\-_]/', '-', $paymentModel->ensureReceiptNumber()).'.pdf';

            return response($binary, 200, [
                'Content-Type' => 'application/pdf',
                'Content-Disposition' => 'attachment; filename="'.$filename.'"',
            ]);
        } finally {
            TenantContext::clear();
        }
    }

    public function publicPayInvoice(
        Request $request,
        string $token,
        int $invoice,
        WorkspacePaymentGatewayService $gatewayService,
    ): SymfonyResponse {
        $portal = $this->resolveActivePortalOrFail($token);
        $this->ensurePortalSessionAuthorized($request, $portal);

        TenantContext::set($portal->organization);

        try {
            $invoiceModel = Invoice::query()->find($invoice);
            if (! $invoiceModel || (int) $invoiceModel->company_id !== (int) $portal->company_id) {
                abort(404);
            }

            if (in_array($invoiceModel->status, ['draft', 'void', 'paid'], true) || $invoiceModel->remainingBalance() <= 0) {
                return redirect()->back()->with('error', "Invoice {$invoiceModel->number} is not available for online payment.");
            }

            $validated = $request->validate([
                'gateway_id' => ['required', 'integer'],
                'amount' => ['nullable', 'numeric', 'min:0.01'],
                'customer_note' => ['nullable', 'string', 'max:500'],
            ]);

            $gateway = WorkspacePaymentGateway::query()
                ->where('org_id', $portal->org_id)
                ->where('is_enabled', true)
                ->find((int) $validated['gateway_id']);

            if (! $gateway) {
                return redirect()->back()->with('error', 'Selected payment gateway is not enabled.');
            }

            $amount = isset($validated['amount'])
                ? min((float) $validated['amount'], $invoiceModel->remainingBalance())
                : $invoiceModel->remainingBalance();

            try {
                $session = $gatewayService->createCheckoutSession(
                    $invoiceModel,
                    $gateway,
                    $amount,
                    url('/'),
                    $validated['customer_note'] ?? null
                );

                $this->audit->record('invoice.portal_checkout_started', 'invoice', $invoiceModel->id, [
                    'org_id' => $portal->org_id,
                    'portal_id' => $portal->id,
                    'gateway_id' => $gateway->id,
                    'provider' => $gateway->provider,
                    'amount' => $amount,
                ]);

                if ($gateway->provider === 'manual') {
                    return redirect()->back()->with(
                        'success',
                        "Payment request recorded for {$invoiceModel->number}. Follow the bank/manual instructions provided."
                    );
                }

                if ($gateway->mode === 'live' && $request->header('X-Inertia')) {
                    return Inertia::location((string) $session->checkout_url);
                }

                return redirect()->away((string) $session->checkout_url);
            } catch (Throwable $e) {
                return redirect()->back()->with('error', $e->getMessage());
            }
        } finally {
            TenantContext::clear();
        }
    }

    public function publicDownloadContract(Request $request, string $token, int $contract, ContractPdfService $pdf): HttpResponse
    {
        $portal = $this->resolveActivePortalOrFail($token);
        $this->ensurePortalSessionAuthorized($request, $portal);

        TenantContext::set($portal->organization);

        try {
            $contractModel = Contract::query()->find($contract);
            if (
                ! $contractModel
                || (int) $contractModel->company_id !== (int) $portal->company_id
                || ! in_array($contractModel->status, ['sent', 'signed'], true)
            ) {
                abort(404);
            }

            $binary = $pdf->renderPdf($contractModel, $portal->organization->name);
            $filename = preg_replace('/[^A-Za-z0-9\-_]/', '-', (string) $contractModel->number).'.pdf';

            return response($binary, 200, [
                'Content-Type' => 'application/pdf',
                'Content-Disposition' => 'attachment; filename="'.$filename.'"',
            ]);
        } finally {
            TenantContext::clear();
        }
    }

    public function publicCommentContract(Request $request, string $token, int $contract): RedirectResponse
    {
        $portal = $this->resolveActivePortalOrFail($token);
        $this->ensurePortalSessionAuthorized($request, $portal);

        TenantContext::set($portal->organization);

        try {
            $contractModel = Contract::query()->find($contract);
            if (
                ! $contractModel
                || (int) $contractModel->company_id !== (int) $portal->company_id
                || ! in_array($contractModel->status, ['sent', 'signed'], true)
            ) {
                abort(404);
            }

            return $this->storePortalCommentResponse(
                $request,
                $portal,
                'contract',
                $contractModel->id,
                "Contract {$contractModel->number}",
                '/contracts',
                'contract.commented'
            );
        } finally {
            TenantContext::clear();
        }
    }

    public function publicCreateTicket(Request $request, string $token): RedirectResponse
    {
        $portal = $this->resolveActivePortalOrFail($token);

        TenantContext::set($portal->organization);

        try {
            if (! $portal->allow_ticket_creation) {
                abort(403, 'Ticket submission is disabled on this portal.');
            }

            $validated = $request->validate([
                'subject' => ['required', 'string', 'max:255'],
                'description' => ['nullable', 'string', 'max:5000'],
                'priority' => ['nullable', Rule::in(Ticket::PRIORITIES)],
                'category' => ['nullable', Rule::in(Ticket::CATEGORIES)],
            ]);

            $ticket = Ticket::create([
                'org_id' => $portal->org_id,
                'company_id' => $portal->company_id,
                'contact_id' => $portal->contact_id,
                'subject' => trim($validated['subject']),
                'description' => isset($validated['description'])
                    ? (trim((string) $validated['description']) ?: null)
                    : null,
                'status' => 'open',
                'priority' => $validated['priority'] ?? 'medium',
                'category' => $validated['category'] ?? 'support',
            ]);

            $companyLabel = $portal->company?->name ?? $portal->name;

            $this->notifyOrgAdmins(
                $portal,
                'ticket.created',
                "New portal ticket {$ticket->number}: {$ticket->subject}",
                "{$companyLabel} • Priority: ".ucfirst($ticket->priority),
                "/tickets/{$ticket->id}",
            );

            $this->webhooks->dispatch('ticket.created', $ticket->toArray());

            $this->audit->record('ticket.created', 'ticket', $ticket->id, [
                'org_id' => $portal->org_id,
                'number' => $ticket->number,
                'subject' => $ticket->subject,
                'priority' => $ticket->priority,
                'category' => $ticket->category,
                'source' => 'client_portal',
                'portal_id' => $portal->id,
            ]);

            return redirect()->back()->with('success', "Support ticket {$ticket->number} submitted.");
        } finally {
            TenantContext::clear();
        }
    }

    public function publicDownloadFile(string $token, int $file): StreamedResponse
    {
        $portal = $this->resolveActivePortalOrFail($token);

        TenantContext::set($portal->organization);

        try {
            $attachment = FileAttachment::query()->find($file);

            if (
                ! $attachment
                || (int) $attachment->org_id !== (int) $portal->org_id
                || $attachment->attachable_type !== 'company'
                || (int) $attachment->attachable_id !== (int) $portal->company_id
                || ! $attachment->visible_to_client
                || ! $attachment->stored_path
                || ! Storage::disk('local')->exists($attachment->stored_path)
            ) {
                abort(404);
            }

            return Storage::disk('local')->download($attachment->stored_path, $attachment->original_name);
        } finally {
            TenantContext::clear();
        }
    }

    private function resolveActivePortalOrFail(string $token): ClientPortal
    {
        $portal = ClientPortal::withoutGlobalScopes()
            ->with([
                'organization:id,name,slug,logo_path,settings,module_setup',
                'company:id,name,domain,industry,location,address,city,country,phone,email,tax_id',
                'contact:id,name,email,phone,role_title',
            ])
            ->where('token', $token)
            ->first();

        if (! $portal || ! $portal->active || ! $portal->organization) {
            abort(404);
        }

        return $portal;
    }

    private function ensurePortalSessionAuthorized(Request $request, ClientPortal $portal): void
    {
        if (! $portal->require_password) {
            return;
        }

        $sessionCompanyId = (int) $request->session()->get('portal_auth_company_id', 0);
        $sessionPortalId = (int) $request->session()->get('portal_auth_portal_id', 0);

        $authorized = $sessionPortalId === (int) $portal->id
            || ($sessionCompanyId > 0 && $sessionCompanyId === (int) $portal->company_id);

        abort_if(! $authorized, 403, 'Client portal authentication required.');
    }

    /**
     * @return array{contact_id: ?int, name: string}
     */
    private function resolvePortalActor(Request $request, ClientPortal $portal): array
    {
        $sessionContactId = (int) $request->session()->get('portal_auth_contact_id', 0);
        if ($sessionContactId > 0) {
            $contact = Contact::withoutGlobalScopes()
                ->where('org_id', $portal->org_id)
                ->where('company_id', $portal->company_id)
                ->find($sessionContactId, ['id', 'name']);

            if ($contact) {
                return ['contact_id' => $contact->id, 'name' => $contact->name];
            }
        }

        if ($portal->contact) {
            return ['contact_id' => $portal->contact->id, 'name' => $portal->contact->name];
        }

        return [
            'contact_id' => null,
            'name' => $portal->company?->name ?? $portal->name,
        ];
    }

    private function storePortalCommentResponse(
        Request $request,
        ClientPortal $portal,
        string $commentableType,
        int $commentableId,
        string $docLabel,
        string $adminUrl,
        string $notificationType,
    ): RedirectResponse {
        $validated = $request->validate([
            'body' => ['required', 'string', 'min:1', 'max:2000'],
        ]);

        $body = trim($validated['body']);
        if ($body === '') {
            return redirect()->back()->with('error', 'Comment cannot be empty.');
        }

        $actor = $this->resolvePortalActor($request, $portal);

        $comment = PortalComment::create([
            'org_id' => $portal->org_id,
            'client_portal_id' => $portal->id,
            'contact_id' => $actor['contact_id'],
            'commentable_type' => $commentableType,
            'commentable_id' => $commentableId,
            'author_name' => $actor['name'],
            'author_type' => 'client',
            'body' => $body,
        ]);

        $this->notifyOrgAdmins(
            $portal,
            $notificationType,
            "New client comment on {$docLabel}",
            "{$actor['name']} commented: \"{$body}\"",
            $adminUrl,
        );

        $this->audit->record("{$commentableType}.commented", $commentableType, $commentableId, [
            'org_id' => $portal->org_id,
            'comment_id' => $comment->id,
            'actor' => $actor['name'],
            'source' => 'client_portal',
            'portal_id' => $portal->id,
        ]);

        return redirect()->back()->with('success', "Comment posted on {$docLabel}.");
    }

    private function notifyOrgAdmins(
        ClientPortal $portal,
        string $type,
        string $title,
        string $body,
        string $url,
    ): void {
        $recipientIds = $portal->organization->users()
            ->wherePivotIn('role', ['owner', 'admin'])
            ->pluck('users.id');

        foreach ($recipientIds as $userId) {
            $this->notifications->notify(
                user: $userId,
                type: $type,
                title: $title,
                body: $body,
                url: $url,
                orgId: $portal->org_id,
            );
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function validatePortal(Request $request, int $orgId, bool $isCreate): array
    {
        $presence = $isCreate ? 'required' : 'sometimes';

        return $request->validate([
            'name' => [$presence, 'required', 'string', 'max:255'],
            'company_id' => [
                $presence,
                'required',
                'integer',
                Rule::exists('companies', 'id')->where('org_id', $orgId),
            ],
            'contact_id' => [
                'nullable',
                'integer',
                Rule::exists('contacts', 'id')->where('org_id', $orgId),
            ],
            'welcome_message' => ['nullable', 'string', 'max:2000'],
            'allow_ticket_creation' => ['sometimes', 'boolean'],
            'allow_quote_acceptance' => ['sometimes', 'boolean'],
            'require_password' => ['sometimes', 'boolean'],
            'contact_password' => ['nullable', 'string', 'min:6', 'max:255'],
            'active' => ['sometimes', 'boolean'],
        ]);
    }
}
