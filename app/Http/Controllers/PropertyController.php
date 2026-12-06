<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\Property;
use App\Models\PropertyActivity;
use App\Models\PropertyAgreement;
use App\Models\PropertyDocument;
use App\Models\PropertyMaintenance;
use App\Models\PropertyOffer;
use App\Models\PropertyOwner;
use App\Models\PropertyPayment;
use App\Services\AuditService;
use App\Services\PropertyLifecycleService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class PropertyController extends Controller
{
    public function index(Request $request, PropertyLifecycleService $lifecycle): Response
    {
        [$org, $propertySetup] = $this->requirePropertiesModule();

        $reminders = $lifecycle->evaluateReminders($org);

        $search = trim((string) $request->query('search', ''));
        $section = trim((string) $request->query('section', $request->query('tab', 'all')));
        $status = trim((string) $request->query('status', ''));
        $type = trim((string) $request->query('property_type', ''));
        $listing = trim((string) $request->query('listing_type', ''));
        $ownerCompanyId = $request->query('owner_company_id');
        $ownerContactId = $request->query('owner_contact_id');
        $tenantContactId = $request->query('tenant_contact_id');
        $forSaleOnly = $request->boolean('for_sale');

        $properties = Property::query()
            ->with([
                'ownerCompany:id,name,company_type',
                'ownerContact:id,name,email,phone,property_role',
                'tenantContact:id,name,email,phone,property_role',
                'buyerContact:id,name,email,phone,property_role',
                'agent:id,name,avatar_color',
                'currentAgreement' => fn ($q) => $q->with([
                    'tenantContact:id,name,email,phone',
                    'tenantCompany:id,name',
                ]),
                'owners' => fn ($q) => $q->with([
                    'company:id,name,company_type',
                    'contact:id,name,email,phone',
                ]),
            ])
            ->withCount(['deals', 'activities', 'agreements', 'maintenances', 'offers', 'documents'])
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(code) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(name) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(address, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(building_name, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(area_community, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(city, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(unit_number, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(permit_number, \'\')) LIKE ?', [$like])
                        ->orWhereHas('ownerCompany', fn ($oq) => $oq->whereRaw('LOWER(name) LIKE ?', [$like]))
                        ->orWhereHas('ownerContact', fn ($oq) => $oq->whereRaw('LOWER(name) LIKE ?', [$like]))
                        ->orWhereHas('tenantContact', fn ($tq) => $tq->whereRaw('LOWER(name) LIKE ?', [$like]));
                });
            })
            ->when($section !== '' && $section !== 'all', function ($q) use ($section) {
                match ($section) {
                    'for_sale' => $q->whereNull('archived_at')->where(function ($sub) {
                        $sub->where('is_for_sale', true)->orWhereIn('listing_type', ['sale', 'both']);
                    }),
                    'for_rent' => $q->whereNull('archived_at')->where(function ($sub) {
                        $sub->where('is_for_rent', true)->orWhereIn('listing_type', ['rent', 'lease', 'both', 'managed']);
                    }),
                    'for_lease' => $q->whereNull('archived_at')->where(function ($sub) {
                        $sub->where('is_for_lease', true)->orWhere('listing_type', 'lease');
                    }),
                    'occupied' => $q->whereNull('archived_at')->whereIn('status', ['leased', 'occupied']),
                    'available' => $q->whereNull('archived_at')->where('status', 'available'),
                    'sold' => $q->whereNull('archived_at')->where(function ($sub) {
                        $sub->where('status', 'sold')->orWhere('sale_status', 'sold');
                    }),
                    'archived' => $q->whereNotNull('archived_at'),
                    default => null,
                };
            })
            ->when($status !== '', function ($q) use ($status) {
                if (in_array($status, ['leased', 'occupied'], true)) {
                    $q->whereIn('status', ['leased', 'occupied']);
                } elseif (in_array($status, ['under_offer', 'reserved'], true)) {
                    $q->whereIn('status', ['under_offer', 'reserved']);
                } else {
                    $q->where('status', $status);
                }
            })
            ->when($type !== '', fn ($q) => $q->where('property_type', $type))
            ->when($listing !== '', fn ($q) => $q->where('listing_type', $listing))
            ->when($ownerCompanyId, fn ($q) => $q->where('owner_company_id', (int) $ownerCompanyId))
            ->when($ownerContactId, fn ($q) => $q->where('owner_contact_id', (int) $ownerContactId))
            ->when($tenantContactId, fn ($q) => $q->where('tenant_contact_id', (int) $tenantContactId))
            ->when($forSaleOnly, fn ($q) => $q->where(function ($sub) {
                $sub->where('is_for_sale', true)->orWhereIn('listing_type', ['sale', 'both']);
            }))
            ->latest('id')
            ->get();

        $activityMaintenanceSpend = (float) PropertyActivity::query()
            ->where('activity_type', 'maintenance')
            ->sum('cost');

        $tableMaintenanceSpend = (float) PropertyMaintenance::query()
            ->where('status', '!=', 'cancelled')
            ->get(['estimated_cost', 'actual_cost'])
            ->sum(fn (PropertyMaintenance $m) => (float) ($m->actual_cost ?? $m->estimated_cost ?? 0));

        $maintenanceSpend = round($activityMaintenanceSpend + $tableMaintenanceSpend, 2);

        $today = Carbon::today();
        $maxReminderDays = max($reminders['reminder_days'] ?? [60]);
        $cutoff = $today->copy()->addDays(max(60, $maxReminderDays));

        $leaseExpiryAlerts = Property::query()
            ->with(['tenantContact:id,name', 'currentAgreement'])
            ->whereNull('archived_at')
            ->whereNotNull('lease_end_date')
            ->where('status', '!=', 'sold')
            ->whereDate('lease_end_date', '<=', $cutoff)
            ->orderBy('lease_end_date')
            ->get()
            ->map(function (Property $p) use ($today, $propertySetup): array {
                $end = Carbon::parse($p->lease_end_date)->startOfDay();
                $daysRemaining = (int) $today->diffInDays($end, false);

                return [
                    'id' => $p->id,
                    'code' => $p->code,
                    'name' => $p->name,
                    'agreement_id' => $p->current_agreement_id,
                    'agreement_number' => $p->currentAgreement?->agreement_number,
                    'lease_end_date' => $end->toDateString(),
                    'next_renewal_date' => $p->next_renewal_date?->toDateString() ?? $end->toDateString(),
                    'days_remaining' => $daysRemaining,
                    'is_overdue' => $daysRemaining < 0,
                    'tenant_name' => $p->tenantContact?->name,
                    'monthly_rent' => $p->monthly_rent !== null ? (float) $p->monthly_rent : null,
                    'currency' => $p->currency ?: ($propertySetup['default_currency'] ?? 'USD'),
                ];
            })
            ->values();

        $leasedProperties = Property::query()
            ->with('currentAgreement')
            ->whereNull('archived_at')
            ->whereIn('status', ['leased', 'occupied'])
            ->get();

        $monthlyRentRoll = round((float) $leasedProperties->sum(function (Property $p): float {
            if ($p->currentAgreement && in_array($p->currentAgreement->status, PropertyAgreement::ACTIVE_STATUSES, true)) {
                return $p->currentAgreement->monthlyEquivalentAmount();
            }

            return (float) ($p->monthly_rent ?? 0);
        }), 2);

        $baseActive = fn () => Property::query()->whereNull('archived_at');

        $kpis = [
            'total' => $baseActive()->count(),
            'available' => $baseActive()->where('status', 'available')->count(),
            'leased' => $baseActive()->whereIn('status', ['leased', 'occupied'])->count(),
            'occupied' => $baseActive()->whereIn('status', ['leased', 'occupied'])->count(),
            'forSale' => $baseActive()->where(function ($sub) {
                $sub->where('is_for_sale', true)->orWhereIn('listing_type', ['sale', 'both']);
            })->count(),
            'forRent' => $baseActive()->where(function ($sub) {
                $sub->where('is_for_rent', true)->orWhereIn('listing_type', ['rent', 'lease', 'both', 'managed']);
            })->count(),
            'forLease' => $baseActive()->where(function ($sub) {
                $sub->where('is_for_lease', true)->orWhere('listing_type', 'lease');
            })->count(),
            'underOffer' => $baseActive()->whereIn('status', ['under_offer', 'reserved'])->count(),
            'sold' => $baseActive()->where(function ($sub) {
                $sub->where('status', 'sold')->orWhere('sale_status', 'sold');
            })->count(),
            'archived' => Property::query()->whereNotNull('archived_at')->count(),
            'monthlyRentRoll' => $monthlyRentRoll,
            'portfolioValue' => (float) $baseActive()->where(function ($sub) {
                $sub->where('is_for_sale', true)->orWhereIn('listing_type', ['sale', 'both']);
            })->sum('asking_price'),
            'maintenanceSpend' => $maintenanceSpend,
            'expiringAgreementsCount' => count($reminders['expiring_agreements']),
            'overduePaymentsCount' => $reminders['overdue_payments_count'],
        ];

        $companies = Company::query()->orderBy('name')->get(['id', 'name', 'company_type']);
        $contacts = Contact::query()->orderBy('name')->get(['id', 'company_id', 'name', 'email', 'phone', 'property_role']);
        $members = $org->users()->orderBy('users.name')->get([
            'users.id',
            'users.name',
            'users.email',
            'users.avatar_color',
        ]);

        return Inertia::render('Properties/Index', [
            'properties' => $properties,
            'kpis' => $kpis,
            'leaseExpiryAlerts' => $leaseExpiryAlerts,
            'reminders' => $reminders,
            'propertySetup' => $propertySetup,
            'companies' => $companies,
            'contacts' => $contacts,
            'members' => $members,
            'filters' => [
                'search' => $search,
                'section' => $section ?: 'all',
                'status' => $status,
                'property_type' => $type,
                'listing_type' => $listing,
                'owner_company_id' => $ownerCompanyId ? (int) $ownerCompanyId : null,
                'owner_contact_id' => $ownerContactId ? (int) $ownerContactId : null,
                'tenant_contact_id' => $tenantContactId ? (int) $tenantContactId : null,
                'for_sale' => $forSaleOnly,
            ],
        ]);
    }

    public function show(Property $property, PropertyLifecycleService $lifecycle): Response
    {
        [$org, $propertySetup] = $this->requirePropertiesModule();

        $this->ensureInitialOwnershipAndAgreement($property, $lifecycle);

        $property->load([
            'ownerCompany:id,name,company_type,phone,email',
            'ownerContact:id,name,email,phone,property_role',
            'tenantContact:id,name,email,phone,property_role',
            'buyerContact:id,name,email,phone,property_role',
            'agent:id,name,email,avatar_color',
            'currentAgreement' => fn ($q) => $q->with([
                'tenantContact:id,name,email,phone,property_role',
                'tenantCompany:id,name,company_type',
                'landlordContact:id,name,email,phone',
                'landlordCompany:id,name',
                'parentAgreement:id,agreement_number,version,start_date,end_date',
            ]),
            'owners' => fn ($q) => $q->with([
                'company:id,name,company_type,email,phone',
                'contact:id,name,email,phone,property_role',
            ])->orderByDesc('is_current')->orderByDesc('is_primary')->orderByDesc('id'),
            'agreements' => fn ($q) => $q->with([
                'tenantContact:id,name,email,phone,property_role',
                'tenantCompany:id,name,company_type',
                'landlordContact:id,name,email,phone',
                'landlordCompany:id,name',
                'parentAgreement:id,agreement_number,version',
                'renewals:id,parent_agreement_id,agreement_number,version,status,start_date,end_date',
                'payments',
            ])->orderByDesc('start_date')->orderByDesc('version')->orderByDesc('id'),
            'payments' => fn ($q) => $q->with([
                'agreement:id,agreement_number,version,rental_type,payment_frequency',
                'tenantContact:id,name,email,phone',
                'invoice:id,number,status,total,amount_paid',
            ])->orderBy('due_date')->orderBy('id'),
            'maintenances' => fn ($q) => $q->with([
                'assignedUser:id,name,email,avatar_color',
            ])->orderByDesc('reported_date')->orderByDesc('id'),
            'offers' => fn ($q) => $q->with([
                'buyerCompany:id,name,company_type',
                'buyerContact:id,name,email,phone,property_role',
                'deal:id,title,stage,value',
                'agent:id,name,email,avatar_color',
            ])->orderByDesc('offered_at')->orderByDesc('id'),
            'documents' => fn ($q) => $q->with([
                'uploader:id,name,email',
                'agreement:id,agreement_number,version',
                'owner:id,ownership_type,company_id,contact_id',
            ])->orderByDesc('id'),
            'deals' => fn ($q) => $q->with(['company:id,name', 'contact:id,name', 'owner:id,name'])->latest('id'),
            'activities' => fn ($q) => $q->with(['user:id,name,avatar_color', 'contact:id,name,email'])->latest('scheduled_at')->latest('id'),
        ]);

        $activityMaintenanceSpend = (float) $property->activities
            ->where('activity_type', 'maintenance')
            ->sum(fn ($a) => (float) ($a->cost ?? 0));

        $requestsMaintenanceSpend = (float) $property->maintenances
            ->where('status', '!=', 'cancelled')
            ->sum(fn ($m) => (float) ($m->actual_cost ?? $m->estimated_cost ?? 0));

        $maintenanceSpend = round($activityMaintenanceSpend + $requestsMaintenanceSpend, 2);

        $monthlyRentalIncome = $property->currentAgreement
            ? $property->currentAgreement->monthlyEquivalentAmount()
            : (float) ($property->monthly_rent ?? 0);
        $annualRentalIncome = round($monthlyRentalIncome * 12, 2);

        $collectedRent = round((float) $property->payments
            ->whereIn('status', ['paid', 'partially_paid'])
            ->sum(fn ($p) => (float) ($p->amount_paid ?? 0)), 2);

        $outstandingRent = round((float) $property->payments
            ->whereIn('status', ['pending', 'partially_paid', 'overdue'])
            ->sum(fn ($p) => max(0.0, (float) ($p->amount_due ?? 0) - (float) ($p->amount_paid ?? 0))), 2);

        $overdueRent = round((float) $property->payments
            ->where('status', 'overdue')
            ->sum(fn ($p) => max(0.0, (float) ($p->amount_due ?? 0) - (float) ($p->amount_paid ?? 0))), 2);

        $securityDepositsHeld = round((float) ($property->currentAgreement?->security_deposit ?? $property->security_deposit ?? 0), 2);

        $financialSummary = [
            'monthly_rental_income' => $monthlyRentalIncome,
            'annual_rental_income' => $annualRentalIncome,
            'collected_rent' => $collectedRent,
            'outstanding_rent' => $outstandingRent,
            'overdue_rent' => $overdueRent,
            'security_deposits_held' => $securityDepositsHeld,
            'maintenance_spend' => $maintenanceSpend,
            'net_income' => round($collectedRent - $maintenanceSpend, 2),
        ];

        $landlordPropertiesQuery = Property::query()->where(function ($q) use ($property) {
            if ($property->owner_company_id) {
                $q->orWhere('owner_company_id', $property->owner_company_id);
            }
            if ($property->owner_contact_id) {
                $q->orWhere('owner_contact_id', $property->owner_contact_id);
            }
            if (! $property->owner_company_id && ! $property->owner_contact_id) {
                $q->whereRaw('1 = 0');
            }
        });
        $landlordProperties = (clone $landlordPropertiesQuery)->get(['id', 'code', 'name', 'status', 'monthly_rent', 'currency']);

        $tenantProperties = $property->tenant_contact_id
            ? Property::query()
                ->where('tenant_contact_id', $property->tenant_contact_id)
                ->get(['id', 'code', 'name', 'status', 'monthly_rent', 'lease_start_date', 'lease_end_date', 'currency'])
            : collect();

        $ownerMonthlyRentRoll = round((float) $landlordProperties->whereIn('status', ['leased', 'occupied'])->sum('monthly_rent'), 2);
        $portfolioStats = [
            'owner_properties_count' => $landlordProperties->count(),
            'owner_occupied_count' => $landlordProperties->whereIn('status', ['leased', 'occupied'])->count(),
            'owner_available_count' => $landlordProperties->where('status', 'available')->count(),
            'owner_annual_rent' => round($ownerMonthlyRentRoll * 12, 2),
            'tenant_active_rentals_count' => $tenantProperties->count(),
            'landlord' => [
                'total_properties' => $landlordProperties->count(),
                'occupied_properties' => $landlordProperties->whereIn('status', ['leased', 'occupied'])->count(),
                'available_properties' => $landlordProperties->where('status', 'available')->count(),
                'monthly_rent_roll' => $ownerMonthlyRentRoll,
                'properties' => $landlordProperties->values(),
            ],
            'tenant' => [
                'active_rentals' => $tenantProperties->count(),
                'total_agreements' => $property->tenant_contact_id
                    ? PropertyAgreement::query()->where('tenant_contact_id', $property->tenant_contact_id)->count()
                    : 0,
                'total_paid' => $property->tenant_contact_id
                    ? round((float) PropertyPayment::query()->where('tenant_contact_id', $property->tenant_contact_id)->sum('amount_paid'), 2)
                    : 0.0,
                'properties' => $tenantProperties->values(),
            ],
        ];

        $leaseExpiryAlert = null;
        $effectiveEndDate = $property->currentAgreement?->end_date ?? $property->lease_end_date;
        if ($effectiveEndDate && $property->status !== 'sold') {
            $today = Carbon::today();
            $end = Carbon::parse($effectiveEndDate)->startOfDay();
            $daysRemaining = (int) $today->diffInDays($end, false);
            if ($daysRemaining <= 90) {
                $leaseExpiryAlert = [
                    'lease_end_date' => $end->toDateString(),
                    'days_remaining' => $daysRemaining,
                    'is_overdue' => $daysRemaining < 0,
                ];
            }
        }

        $companies = Company::query()->orderBy('name')->get(['id', 'name', 'company_type']);
        $contacts = Contact::query()->orderBy('name')->get(['id', 'company_id', 'name', 'email', 'phone', 'property_role']);
        $members = $org->users()->orderBy('users.name')->get([
            'users.id',
            'users.name',
            'users.email',
            'users.avatar_color',
        ]);
        $invoices = Invoice::query()
            ->latest('id')
            ->limit(100)
            ->get(['id', 'number', 'title', 'status', 'total', 'amount_paid', 'currency', 'contact_id', 'company_id']);

        return Inertia::render('Properties/Show', [
            'property' => $property,
            'propertySetup' => $propertySetup,
            'maintenanceSpend' => $maintenanceSpend,
            'financialSummary' => $financialSummary,
            'portfolioStats' => $portfolioStats,
            'leaseExpiryAlert' => $leaseExpiryAlert,
            'companies' => $companies,
            'contacts' => $contacts,
            'members' => $members,
            'invoices' => $invoices,
        ]);
    }

    public function store(Request $request, AuditService $audit, PropertyLifecycleService $lifecycle): RedirectResponse
    {
        [$org] = $this->requirePropertiesModule();

        if (! $org->hasPlanFeature('properties')) {
            return redirect()->back()->with('error', 'Properties module is not enabled on your current plan. Upgrade your workspace plan in Settings.');
        }
        if (! $org->withinQuota('properties_limit', $org->properties()->count())) {
            $limit = $org->planQuotaLimit('properties_limit');

            return redirect()->back()->with('error', "Property quota reached ({$limit} properties on your current plan). Upgrade your workspace plan to add more properties.");
        }

        $validated = $this->validateProperty($request, $org->id);
        $validated['org_id'] = $org->id;

        if ($request->hasFile('photo')) {
            $request->validate([
                'photo' => ['image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            ]);
            $stored = $request->file('photo')->store("properties/{$org->id}", 'public');
            $validated['photo_path'] = $stored;
            $validated['photos'] = [$stored];
        }

        $property = Property::create($validated);

        $this->ensureInitialOwnershipAndAgreement($property, $lifecycle);

        $audit->record('property.created', 'property', $property->id, [
            'code' => $property->code,
            'name' => $property->name,
            'is_for_sale' => $property->is_for_sale,
            'is_for_rent' => $property->is_for_rent,
            'is_for_lease' => $property->is_for_lease,
        ]);

        return back()->with('success', "Property {$property->code} created.");
    }

    public function update(Request $request, Property $property, AuditService $audit, PropertyLifecycleService $lifecycle): RedirectResponse
    {
        [$org] = $this->requirePropertiesModule();

        $validated = $this->validateProperty($request, $org->id, $property);

        if ($request->hasFile('photo')) {
            $request->validate([
                'photo' => ['image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            ]);
            $stored = $request->file('photo')->store("properties/{$org->id}", 'public');
            $existingPhotos = is_array($property->photos) ? $property->photos : [];
            array_unshift($existingPhotos, $stored);
            $validated['photo_path'] = $stored;
            $validated['photos'] = array_values(array_unique($existingPhotos));
        }

        $property->update($validated);

        $this->syncPrimaryOwnerRecord($property);
        $this->ensureInitialOwnershipAndAgreement($property, $lifecycle);

        $audit->record('property.updated', 'property', $property->id, [
            'code' => $property->code,
            'name' => $property->name,
            'is_for_sale' => $property->is_for_sale,
        ]);

        return back()->with('success', "Property {$property->code} updated.");
    }

    public function archive(Request $request, Property $property, AuditService $audit): RedirectResponse
    {
        [$org] = $this->requirePropertiesModule();

        $shouldRestore = $request->boolean('restore') || $property->archived_at !== null;
        $property->update([
            'archived_at' => $shouldRestore ? null : now(),
        ]);

        PropertyActivity::create([
            'org_id' => $org->id,
            'property_id' => $property->id,
            'user_id' => $request->user()?->id,
            'activity_type' => 'status_change',
            'status' => 'completed',
            'title' => $shouldRestore ? "Property {$property->code} restored from archive" : "Property {$property->code} archived",
            'scheduled_at' => now(),
        ]);

        $audit->record($shouldRestore ? 'property.restored' : 'property.archived', 'property', $property->id, [
            'code' => $property->code,
        ]);

        return back()->with('success', $shouldRestore ? "Property {$property->code} restored." : "Property {$property->code} archived.");
    }

    public function destroy(Property $property, AuditService $audit): RedirectResponse
    {
        $this->requirePropertiesModule();

        $audit->record('property.deleted', 'property', $property->id, [
            'code' => $property->code,
            'name' => $property->name,
        ]);

        $property->delete();

        return redirect()->route('properties.index')->with('success', 'Property deleted.');
    }

    public function duplicate(Property $property, AuditService $audit): RedirectResponse
    {
        [$org] = $this->requirePropertiesModule();

        $copy = $property->replicate([
            'code',
            'current_agreement_id',
            'tenant_contact_id',
            'buyer_contact_id',
            'rented_at',
            'lease_start_date',
            'lease_end_date',
            'next_renewal_date',
            'sold_price',
            'sold_at',
            'archived_at',
        ]);
        $copy->org_id = $org->id;
        $copy->code = Property::nextCodeForOrg($org->id);
        $copy->name = $property->name.' (Copy)';
        $copy->status = 'available';
        $copy->sale_status = $property->is_for_sale ? 'active' : 'not_listed';
        $copy->save();

        if ($copy->owner_company_id || $copy->owner_contact_id) {
            PropertyOwner::create([
                'org_id' => $org->id,
                'property_id' => $copy->id,
                'company_id' => $copy->owner_company_id,
                'contact_id' => $copy->owner_contact_id,
                'ownership_type' => 'sole',
                'ownership_percentage' => 100,
                'start_date' => now()->toDateString(),
                'is_primary' => true,
                'is_current' => true,
            ]);
        }

        $audit->record('property.duplicated', 'property', $copy->id, [
            'source_property_id' => $property->id,
            'code' => $copy->code,
            'name' => $copy->name,
        ]);

        return redirect("/properties/{$copy->id}")->with('success', "Duplicated as {$copy->code}.");
    }

    public function updateStatus(Request $request, Property $property, AuditService $audit): RedirectResponse
    {
        [$org] = $this->requirePropertiesModule();

        $validated = $request->validate([
            'status' => ['required', Rule::in(Property::STATUSES)],
        ]);

        $previous = $property->status;
        $property->update([
            'status' => $validated['status'],
        ]);

        PropertyActivity::create([
            'org_id' => $org->id,
            'property_id' => $property->id,
            'user_id' => $request->user()?->id,
            'activity_type' => 'status_change',
            'status' => 'completed',
            'title' => "Status changed from {$previous} to {$validated['status']}",
            'scheduled_at' => now(),
        ]);

        $audit->record('property.status_changed', 'property', $property->id, [
            'from' => $previous,
            'to' => $validated['status'],
        ]);

        return back()->with('success', 'Property status updated.');
    }

    public function storeOwner(Request $request, Property $property, AuditService $audit): RedirectResponse
    {
        [$org] = $this->requirePropertiesModule();

        $validated = $request->validate([
            'company_id' => ['nullable', 'integer', Rule::exists('companies', 'id')->where('org_id', $org->id)],
            'contact_id' => ['nullable', 'integer', Rule::exists('contacts', 'id')->where('org_id', $org->id)],
            'ownership_type' => ['nullable', 'string', Rule::in(PropertyOwner::OWNERSHIP_TYPES)],
            'ownership_percentage' => ['nullable', 'numeric', 'min:0.01', 'max:100'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'is_primary' => ['nullable', 'boolean'],
            'is_current' => ['nullable', 'boolean'],
            'transfer_ownership' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        if (empty($validated['company_id']) && empty($validated['contact_id'])) {
            return back()->withErrors(['owner' => 'Please select an existing CRM company or contact as owner.']);
        }

        $isTransfer = (bool) ($validated['transfer_ownership'] ?? false);
        $isPrimary = array_key_exists('is_primary', $validated) ? (bool) $validated['is_primary'] : $isTransfer;
        $isCurrent = array_key_exists('is_current', $validated) ? (bool) $validated['is_current'] : true;
        $startDate = $validated['start_date'] ?? now()->toDateString();

        if ($isTransfer) {
            PropertyOwner::query()
                ->where('property_id', $property->id)
                ->where('is_current', true)
                ->update([
                    'is_current' => false,
                    'is_primary' => false,
                    'end_date' => $startDate,
                ]);
        } elseif ($isPrimary) {
            PropertyOwner::query()
                ->where('property_id', $property->id)
                ->update(['is_primary' => false]);
        }

        $owner = PropertyOwner::create([
            'org_id' => $org->id,
            'property_id' => $property->id,
            'company_id' => $validated['company_id'] ?? null,
            'contact_id' => $validated['contact_id'] ?? null,
            'ownership_type' => $validated['ownership_type'] ?? ($isTransfer ? 'sole_owner' : 'co_owner'),
            'ownership_percentage' => $validated['ownership_percentage'] ?? 100,
            'start_date' => $startDate,
            'end_date' => $validated['end_date'] ?? null,
            'is_primary' => $isPrimary,
            'is_current' => $isCurrent,
            'notes' => $validated['notes'] ?? null,
        ]);

        if ($isPrimary && $isCurrent) {
            $property->update([
                'owner_company_id' => $owner->company_id ?? $property->owner_company_id,
                'owner_contact_id' => $owner->contact_id ?? $property->owner_contact_id,
            ]);
        }

        PropertyActivity::create([
            'org_id' => $org->id,
            'property_id' => $property->id,
            'user_id' => $request->user()?->id,
            'contact_id' => $owner->contact_id,
            'activity_type' => 'ownership',
            'status' => 'completed',
            'title' => $isTransfer ? 'Property ownership transferred' : 'Owner record added',
            'scheduled_at' => now(),
            'notes' => $owner->notes,
        ]);

        $audit->record('property.owner_added', 'property', $property->id, [
            'owner_id' => $owner->id,
            'transfer' => $isTransfer,
        ]);

        return back()->with('success', $isTransfer ? 'Ownership transferred.' : 'Owner record added.');
    }

    public function destroyOwner(Property $property, PropertyOwner $owner): RedirectResponse
    {
        $this->requirePropertiesModule();
        abort_if($owner->property_id !== $property->id, 404);

        $owner->delete();

        return back()->with('success', 'Owner record removed.');
    }

    public function storeAgreement(
        Request $request,
        Property $property,
        PropertyLifecycleService $lifecycle,
        AuditService $audit
    ): RedirectResponse {
        [$org] = $this->requirePropertiesModule();

        $validated = $this->validateAgreement($request, $org->id);

        $start = Carbon::parse($validated['start_date'])->startOfDay();
        $end = Carbon::parse($validated['end_date'])->startOfDay();
        $durationMonths = ! empty($validated['duration_months'])
            ? (int) $validated['duration_months']
            : max(1, (int) round($start->diffInMonths($end)) ?: 12);

        $desiredStatus = $validated['status'] ?? 'active';
        $shouldActivate = in_array($desiredStatus, PropertyAgreement::ACTIVE_STATUSES, true)
            || $request->boolean('activate_immediately');

        $agreement = PropertyAgreement::create([
            'org_id' => $org->id,
            'property_id' => $property->id,
            'agreement_number' => $validated['agreement_number'] ?? null,
            'version' => 1,
            'landlord_company_id' => $validated['landlord_company_id'] ?? $property->owner_company_id,
            'landlord_contact_id' => $validated['landlord_contact_id'] ?? $property->owner_contact_id,
            'tenant_company_id' => $validated['tenant_company_id'] ?? null,
            'tenant_contact_id' => $validated['tenant_contact_id'] ?? null,
            'rental_type' => $validated['rental_type'] ?? 'rent',
            'rental_amount' => $validated['rental_amount'],
            'currency' => $validated['currency'] ?? $property->currency ?? 'USD',
            'payment_frequency' => $validated['payment_frequency'] ?? 'monthly',
            'security_deposit' => $validated['security_deposit'] ?? $property->security_deposit,
            'start_date' => $start->toDateString(),
            'end_date' => $end->toDateString(),
            'duration_months' => $durationMonths,
            'payment_due_day' => (int) ($validated['payment_due_day'] ?? 1),
            'next_renewal_date' => $validated['next_renewal_date'] ?? $end->toDateString(),
            'status' => $shouldActivate ? 'draft' : $desiredStatus,
            'renewal_terms' => $validated['renewal_terms'] ?? null,
            'additional_conditions' => $validated['additional_conditions'] ?? null,
            'notes' => $validated['notes'] ?? null,
        ]);

        if ($shouldActivate) {
            $agreement = $lifecycle->activateAgreement($agreement, $request->user()?->id);
        }

        $audit->record('property.agreement_created', 'property', $property->id, [
            'agreement_id' => $agreement->id,
            'agreement_number' => $agreement->agreement_number,
            'status' => $agreement->status,
        ]);

        return back()->with('success', "Agreement {$agreement->agreement_number} created.");
    }

    public function updateAgreement(
        Request $request,
        Property $property,
        PropertyAgreement $agreement,
        PropertyLifecycleService $lifecycle
    ): RedirectResponse {
        [$org] = $this->requirePropertiesModule();
        abort_if($agreement->property_id !== $property->id, 404);

        $validated = $this->validateAgreement($request, $org->id, true);
        $wasActive = in_array($agreement->status, PropertyAgreement::ACTIVE_STATUSES, true);
        $wantsActive = isset($validated['status']) && in_array($validated['status'], PropertyAgreement::ACTIVE_STATUSES, true);

        $agreement->update($validated);

        if (! $wasActive && $wantsActive) {
            $lifecycle->activateAgreement($agreement, $request->user()?->id);
        }

        return back()->with('success', "Agreement {$agreement->agreement_number} updated.");
    }

    public function activateAgreement(
        Request $request,
        Property $property,
        PropertyAgreement $agreement,
        PropertyLifecycleService $lifecycle
    ): RedirectResponse {
        $this->requirePropertiesModule();
        abort_if($agreement->property_id !== $property->id, 404);

        $activated = $lifecycle->activateAgreement($agreement, $request->user()?->id);

        return back()->with('success', "Agreement {$activated->agreement_number} activated. Property is now Occupied.");
    }

    public function renewAgreement(
        Request $request,
        Property $property,
        PropertyAgreement $agreement,
        PropertyLifecycleService $lifecycle,
        AuditService $audit
    ): RedirectResponse {
        [$org] = $this->requirePropertiesModule();
        abort_if($agreement->property_id !== $property->id, 404);

        $validated = $request->validate([
            'rental_type' => ['nullable', Rule::in(PropertyAgreement::RENTAL_TYPES)],
            'rental_amount' => ['required', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'max:10'],
            'payment_frequency' => ['nullable', Rule::in(PropertyAgreement::PAYMENT_FREQUENCIES)],
            'security_deposit' => ['nullable', 'numeric', 'min:0'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'duration_months' => ['nullable', 'integer', 'min:1', 'max:240'],
            'payment_due_day' => ['nullable', 'integer', 'min:1', 'max:31'],
            'next_renewal_date' => ['nullable', 'date'],
            'tenant_contact_id' => ['nullable', 'integer', Rule::exists('contacts', 'id')->where('org_id', $org->id)],
            'tenant_company_id' => ['nullable', 'integer', Rule::exists('companies', 'id')->where('org_id', $org->id)],
            'renewal_terms' => ['nullable', 'string', 'max:2000'],
            'additional_conditions' => ['nullable', 'string', 'max:2000'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $renewed = $lifecycle->renewAgreement($agreement, $validated, $request->user()?->id);

        $audit->record('property.agreement_renewed', 'property', $property->id, [
            'old_agreement_id' => $agreement->id,
            'new_agreement_id' => $renewed->id,
            'version' => $renewed->version,
        ]);

        return back()->with('success', "Agreement renewed as {$renewed->agreement_number} (v{$renewed->version}).");
    }

    public function terminateAgreement(
        Request $request,
        Property $property,
        PropertyAgreement $agreement,
        PropertyLifecycleService $lifecycle,
        AuditService $audit
    ): RedirectResponse {
        $this->requirePropertiesModule();
        abort_if($agreement->property_id !== $property->id, 404);

        $validated = $request->validate([
            'status' => ['nullable', Rule::in(['terminated', 'expired'])],
            'vacated_at' => ['nullable', 'date'],
            'termination_reason' => ['nullable', 'string', 'max:2000'],
        ]);

        $terminated = $lifecycle->terminateAgreement($agreement, $validated, $request->user()?->id);

        $audit->record('property.agreement_terminated', 'property', $property->id, [
            'agreement_id' => $terminated->id,
            'status' => $terminated->status,
        ]);

        return back()->with('success', "Agreement {$terminated->agreement_number} marked as {$terminated->status}.");
    }

    public function storePayment(Request $request, Property $property): RedirectResponse
    {
        [$org] = $this->requirePropertiesModule();

        $validated = $request->validate([
            'agreement_id' => ['nullable', 'integer', Rule::exists('property_agreements', 'id')->where('property_id', $property->id)],
            'tenant_contact_id' => ['nullable', 'integer', Rule::exists('contacts', 'id')->where('org_id', $org->id)],
            'invoice_id' => ['nullable', 'integer', Rule::exists('invoices', 'id')->where('org_id', $org->id)],
            'amount_due' => ['required', 'numeric', 'min:0'],
            'amount_paid' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'max:10'],
            'due_date' => ['required', 'date'],
            'paid_date' => ['nullable', 'date'],
            'payment_method' => ['nullable', 'string', 'max:40'],
            'reference' => ['nullable', 'string', 'max:120'],
            'status' => ['nullable', Rule::in(PropertyPayment::STATUSES)],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $amountDue = (float) $validated['amount_due'];
        $amountPaid = array_key_exists('amount_paid', $validated) && $validated['amount_paid'] !== null
            ? (float) $validated['amount_paid']
            : (($validated['status'] ?? 'pending') === 'paid' ? $amountDue : 0.0);

        $requestedStatus = $validated['status'] ?? null;
        if ($amountDue > 0 && $amountPaid >= $amountDue && in_array($requestedStatus, [null, 'pending', 'partially_paid', 'overdue'], true)) {
            $status = 'paid';
        } elseif ($amountPaid > 0 && $amountPaid < $amountDue && in_array($requestedStatus, [null, 'pending', 'overdue'], true)) {
            $status = 'partially_paid';
        } else {
            $status = $requestedStatus ?? 'pending';
        }

        $agreementId = $validated['agreement_id'] ?? $property->current_agreement_id;
        $tenantContactId = $validated['tenant_contact_id'] ?? $property->tenant_contact_id;
        $paidDate = $validated['paid_date'] ?? ($status === 'paid' ? now()->toDateString() : null);

        // If a scheduled unpaid installment already exists for this agreement + due date, settle it instead of creating a duplicate row.
        $existingScheduled = $agreementId
            ? PropertyPayment::query()
                ->where('property_id', $property->id)
                ->where('agreement_id', $agreementId)
                ->whereDate('due_date', $validated['due_date'])
                ->whereIn('status', ['pending', 'partially_paid', 'overdue'])
                ->orderBy('id')
                ->first()
            : null;

        if ($existingScheduled) {
            $existingScheduled->update([
                'tenant_contact_id' => $tenantContactId ?? $existingScheduled->tenant_contact_id,
                'invoice_id' => $validated['invoice_id'] ?? $existingScheduled->invoice_id,
                'amount_due' => $amountDue,
                'amount_paid' => $amountPaid,
                'currency' => $validated['currency'] ?? $existingScheduled->currency ?? $property->currency ?? 'USD',
                'paid_date' => $paidDate,
                'payment_method' => $validated['payment_method'] ?? $existingScheduled->payment_method,
                'reference' => $validated['reference'] ?? $existingScheduled->reference,
                'status' => $status,
                'notes' => $validated['notes'] ?? $existingScheduled->notes,
            ]);
            $payment = $existingScheduled->fresh();
        } else {
            $payment = PropertyPayment::create([
                'org_id' => $org->id,
                'property_id' => $property->id,
                'agreement_id' => $agreementId,
                'tenant_contact_id' => $tenantContactId,
                'invoice_id' => $validated['invoice_id'] ?? null,
                'amount_due' => $amountDue,
                'amount_paid' => $amountPaid,
                'currency' => $validated['currency'] ?? $property->currency ?? 'USD',
                'due_date' => $validated['due_date'],
                'paid_date' => $paidDate,
                'payment_method' => $validated['payment_method'] ?? null,
                'reference' => $validated['reference'] ?? null,
                'status' => $status,
                'notes' => $validated['notes'] ?? null,
            ]);
        }

        if ($amountPaid > 0) {
            PropertyActivity::create([
                'org_id' => $org->id,
                'property_id' => $property->id,
                'user_id' => $request->user()?->id,
                'contact_id' => $payment->tenant_contact_id,
                'activity_type' => 'payment',
                'status' => 'completed',
                'title' => "Rent payment recorded ({$payment->currency} ".number_format($amountPaid, 2).')',
                'scheduled_at' => now(),
                'cost' => $amountPaid,
                'notes' => $payment->reference ? "Ref: {$payment->reference}" : $payment->notes,
            ]);
        }

        return back()->with('success', 'Rent payment recorded.');
    }

    public function updatePayment(Request $request, Property $property, PropertyPayment $payment): RedirectResponse
    {
        [$org] = $this->requirePropertiesModule();
        abort_if($payment->property_id !== $property->id, 404);

        $validated = $request->validate([
            'status' => ['required', Rule::in(PropertyPayment::STATUSES)],
            'amount_due' => ['nullable', 'numeric', 'min:0'],
            'amount_paid' => ['nullable', 'numeric', 'min:0'],
            'paid_date' => ['nullable', 'date'],
            'payment_method' => ['nullable', 'string', 'max:40'],
            'reference' => ['nullable', 'string', 'max:120'],
            'invoice_id' => ['nullable', 'integer', Rule::exists('invoices', 'id')->where('org_id', $org->id)],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $amountDue = isset($validated['amount_due']) ? (float) $validated['amount_due'] : (float) $payment->amount_due;
        $status = $validated['status'];

        if (in_array($status, ['pending', 'overdue', 'cancelled'], true)) {
            $amountPaid = 0.0;
            $paidDate = null;
        } else {
            $amountPaid = isset($validated['amount_paid'])
                ? (float) $validated['amount_paid']
                : ($status === 'paid' ? $amountDue : (float) $payment->amount_paid);

            if ($amountDue > 0 && $amountPaid >= $amountDue) {
                $status = 'paid';
            } elseif ($amountPaid > 0 && $amountPaid < $amountDue) {
                $status = 'partially_paid';
            }

            $paidDate = $validated['paid_date'] ?? ($payment->paid_date ?? now()->toDateString());
        }

        $payment->update([
            'status' => $status,
            'amount_due' => $amountDue,
            'amount_paid' => $amountPaid,
            'paid_date' => $paidDate,
            'payment_method' => $validated['payment_method'] ?? $payment->payment_method,
            'reference' => $validated['reference'] ?? $payment->reference,
            'invoice_id' => array_key_exists('invoice_id', $validated) ? $validated['invoice_id'] : $payment->invoice_id,
            'notes' => array_key_exists('notes', $validated) ? $validated['notes'] : $payment->notes,
        ]);

        return back()->with('success', 'Payment updated.');
    }

    public function storeMaintenance(Request $request, Property $property): RedirectResponse
    {
        [$org] = $this->requirePropertiesModule();

        $validated = $request->validate([
            'category' => ['nullable', 'string', 'max:50'],
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:3000'],
            'priority' => ['nullable', Rule::in(PropertyMaintenance::PRIORITIES)],
            'assigned_user_id' => ['nullable', 'integer', Rule::exists('organization_user', 'user_id')->where('org_id', $org->id)],
            'vendor_name' => ['nullable', 'string', 'max:160'],
            'reported_date' => ['nullable', 'date'],
            'scheduled_date' => ['nullable', 'date'],
            'completion_date' => ['nullable', 'date'],
            'estimated_cost' => ['nullable', 'numeric', 'min:0'],
            'actual_cost' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'max:10'],
            'status' => ['nullable', Rule::in(PropertyMaintenance::STATUSES)],
        ]);

        $maintenance = PropertyMaintenance::create([
            'org_id' => $org->id,
            'property_id' => $property->id,
            'category' => $validated['category'] ?? 'general',
            'title' => $validated['title'],
            'description' => $validated['description'] ?? null,
            'priority' => $validated['priority'] ?? 'medium',
            'assigned_user_id' => $validated['assigned_user_id'] ?? $request->user()?->id,
            'vendor_name' => $validated['vendor_name'] ?? null,
            'reported_date' => $validated['reported_date'] ?? now()->toDateString(),
            'scheduled_date' => $validated['scheduled_date'] ?? null,
            'completion_date' => $validated['completion_date'] ?? null,
            'estimated_cost' => $validated['estimated_cost'] ?? null,
            'actual_cost' => $validated['actual_cost'] ?? null,
            'currency' => $validated['currency'] ?? $property->currency ?? 'USD',
            'status' => $validated['status'] ?? 'open',
        ]);

        PropertyActivity::create([
            'org_id' => $org->id,
            'property_id' => $property->id,
            'user_id' => $request->user()?->id,
            'activity_type' => 'maintenance',
            'status' => $maintenance->status === 'completed' ? 'completed' : 'scheduled',
            'title' => "Maintenance: {$maintenance->title}",
            'scheduled_at' => $maintenance->scheduled_date ?? now(),
            'cost' => $maintenance->actual_cost ?? $maintenance->estimated_cost,
            'notes' => $maintenance->description,
        ]);

        return back()->with('success', 'Maintenance request logged.');
    }

    public function updateMaintenance(Request $request, Property $property, PropertyMaintenance $maintenance): RedirectResponse
    {
        [$org] = $this->requirePropertiesModule();
        abort_if($maintenance->property_id !== $property->id, 404);

        $validated = $request->validate([
            'category' => ['nullable', 'string', 'max:50'],
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:3000'],
            'priority' => ['nullable', Rule::in(PropertyMaintenance::PRIORITIES)],
            'assigned_user_id' => ['nullable', 'integer', Rule::exists('organization_user', 'user_id')->where('org_id', $org->id)],
            'vendor_name' => ['nullable', 'string', 'max:160'],
            'reported_date' => ['nullable', 'date'],
            'scheduled_date' => ['nullable', 'date'],
            'completion_date' => ['nullable', 'date'],
            'estimated_cost' => ['nullable', 'numeric', 'min:0'],
            'actual_cost' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'max:10'],
            'status' => ['nullable', Rule::in(PropertyMaintenance::STATUSES)],
        ]);

        if (($validated['status'] ?? null) === 'completed' && empty($validated['completion_date']) && ! $maintenance->completion_date) {
            $validated['completion_date'] = now()->toDateString();
        }

        $maintenance->update($validated);

        return back()->with('success', 'Maintenance request updated.');
    }

    public function destroyMaintenance(Property $property, PropertyMaintenance $maintenance): RedirectResponse
    {
        $this->requirePropertiesModule();
        abort_if($maintenance->property_id !== $property->id, 404);

        $maintenance->delete();

        return back()->with('success', 'Maintenance request removed.');
    }

    public function storeOffer(
        Request $request,
        Property $property,
        PropertyLifecycleService $lifecycle
    ): RedirectResponse {
        [$org] = $this->requirePropertiesModule();

        $validated = $request->validate([
            'buyer_company_id' => ['nullable', 'integer', Rule::exists('companies', 'id')->where('org_id', $org->id)],
            'buyer_contact_id' => ['nullable', 'integer', Rule::exists('contacts', 'id')->where('org_id', $org->id)],
            'deal_id' => ['nullable', 'integer', Rule::exists('deals', 'id')->where('org_id', $org->id)],
            'agent_user_id' => ['nullable', 'integer', Rule::exists('organization_user', 'user_id')->where('org_id', $org->id)],
            'offer_amount' => ['required', 'numeric', 'min:0'],
            'negotiated_amount' => ['nullable', 'numeric', 'min:0'],
            'deposit_amount' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'max:10'],
            'status' => ['nullable', Rule::in(PropertyOffer::STATUSES)],
            'offered_at' => ['nullable', 'date'],
            'completed_at' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $offer = PropertyOffer::create([
            'org_id' => $org->id,
            'property_id' => $property->id,
            'buyer_company_id' => $validated['buyer_company_id'] ?? null,
            'buyer_contact_id' => $validated['buyer_contact_id'] ?? null,
            'deal_id' => $validated['deal_id'] ?? null,
            'agent_user_id' => $validated['agent_user_id'] ?? $property->agent_user_id ?? $request->user()?->id,
            'offer_amount' => $validated['offer_amount'],
            'negotiated_amount' => $validated['negotiated_amount'] ?? null,
            'deposit_amount' => $validated['deposit_amount'] ?? null,
            'currency' => $validated['currency'] ?? $property->currency ?? 'USD',
            'status' => $validated['status'] ?? 'submitted',
            'offered_at' => $validated['offered_at'] ?? now()->toDateString(),
            'completed_at' => $validated['completed_at'] ?? null,
            'notes' => $validated['notes'] ?? null,
        ]);

        if ($offer->status === 'accepted' && $property->status !== 'sold') {
            $property->update([
                'status' => 'under_offer',
                'sale_status' => 'under_offer',
                'buyer_contact_id' => $offer->buyer_contact_id ?? $property->buyer_contact_id,
            ]);
        } elseif ($offer->status === 'completed') {
            $lifecycle->completeSale($property, [
                'offer_id' => $offer->id,
                'buyer_contact_id' => $offer->buyer_contact_id,
                'buyer_company_id' => $offer->buyer_company_id,
                'deal_id' => $offer->deal_id,
                'sold_price' => $offer->negotiated_amount ?? $offer->offer_amount,
                'sold_at' => $offer->completed_at?->toDateString() ?? now()->toDateString(),
                'notes' => $offer->notes,
            ], $request->user()?->id);
        }

        PropertyActivity::create([
            'org_id' => $org->id,
            'property_id' => $property->id,
            'user_id' => $request->user()?->id,
            'contact_id' => $offer->buyer_contact_id,
            'activity_type' => 'offer',
            'status' => 'completed',
            'title' => "Buyer offer submitted ({$offer->currency} ".number_format((float) $offer->offer_amount, 2).')',
            'scheduled_at' => now(),
            'cost' => $offer->offer_amount,
            'notes' => $offer->notes,
        ]);

        return back()->with('success', 'Buyer offer recorded.');
    }

    public function updateOffer(
        Request $request,
        Property $property,
        PropertyOffer $offer,
        PropertyLifecycleService $lifecycle
    ): RedirectResponse {
        $this->requirePropertiesModule();
        abort_if($offer->property_id !== $property->id, 404);

        $validated = $request->validate([
            'status' => ['required', Rule::in(PropertyOffer::STATUSES)],
            'negotiated_amount' => ['nullable', 'numeric', 'min:0'],
            'deposit_amount' => ['nullable', 'numeric', 'min:0'],
            'completed_at' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $offer->update($validated);

        if ($offer->status === 'accepted' && $property->status !== 'sold') {
            $property->update([
                'status' => 'under_offer',
                'sale_status' => 'under_offer',
                'buyer_contact_id' => $offer->buyer_contact_id ?? $property->buyer_contact_id,
            ]);
        } elseif ($offer->status === 'completed') {
            $lifecycle->completeSale($property, [
                'offer_id' => $offer->id,
                'buyer_contact_id' => $offer->buyer_contact_id,
                'buyer_company_id' => $offer->buyer_company_id,
                'deal_id' => $offer->deal_id,
                'sold_price' => $offer->negotiated_amount ?? $offer->offer_amount,
                'sold_at' => $validated['completed_at'] ?? now()->toDateString(),
                'notes' => $offer->notes,
            ], $request->user()?->id);
        }

        return back()->with('success', 'Offer updated.');
    }

    public function markSold(
        Request $request,
        Property $property,
        PropertyLifecycleService $lifecycle,
        AuditService $audit
    ): RedirectResponse {
        [$org] = $this->requirePropertiesModule();

        $validated = $request->validate([
            'offer_id' => ['nullable', 'integer', Rule::exists('property_offers', 'id')->where('property_id', $property->id)],
            'buyer_contact_id' => ['nullable', 'integer', Rule::exists('contacts', 'id')->where('org_id', $org->id)],
            'buyer_company_id' => ['nullable', 'integer', Rule::exists('companies', 'id')->where('org_id', $org->id)],
            'deal_id' => ['nullable', 'integer', Rule::exists('deals', 'id')->where('org_id', $org->id)],
            'sold_price' => ['nullable', 'numeric', 'min:0'],
            'sold_at' => ['nullable', 'date'],
            'transfer_ownership' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $updated = $lifecycle->completeSale($property, $validated, $request->user()?->id);

        $audit->record('property.marked_sold', 'property', $property->id, [
            'sold_price' => $updated->sold_price,
            'buyer_contact_id' => $updated->buyer_contact_id,
        ]);

        return back()->with('success', "Property {$property->code} marked as Sold.");
    }

    public function storeDocument(Request $request, Property $property): RedirectResponse
    {
        [$org] = $this->requirePropertiesModule();

        $validated = $request->validate([
            'category' => ['required', Rule::in(PropertyDocument::CATEGORIES)],
            'title' => ['required', 'string', 'max:255'],
            'agreement_id' => ['nullable', 'integer', Rule::exists('property_agreements', 'id')->where('property_id', $property->id)],
            'owner_id' => ['nullable', 'integer', Rule::exists('property_owners', 'id')->where('property_id', $property->id)],
            'file' => ['nullable', 'file', 'max:10240'],
            'file_path' => ['nullable', 'string', 'max:500'],
        ]);

        $filePath = $validated['file_path'] ?? null;
        $fileName = null;
        $fileSize = null;

        if ($request->hasFile('file')) {
            $uploaded = $request->file('file');
            $filePath = $uploaded->store("property-documents/{$org->id}", 'public');
            $fileName = $uploaded->getClientOriginalName();
            $fileSize = $uploaded->getSize();
        }

        if (! $filePath) {
            $slug = \Illuminate\Support\Str::slug($validated['title']) ?: 'document';
            $filePath = "property-documents/{$org->id}/{$slug}.pdf";
            $fileName = "{$slug}.pdf";
        }

        $doc = PropertyDocument::create([
            'org_id' => $org->id,
            'property_id' => $property->id,
            'agreement_id' => $validated['agreement_id'] ?? null,
            'owner_id' => $validated['owner_id'] ?? null,
            'category' => $validated['category'],
            'title' => $validated['title'],
            'file_path' => $filePath,
            'file_name' => $fileName ?: basename($filePath),
            'file_size' => $fileSize,
            'uploaded_by' => $request->user()?->id,
        ]);

        PropertyActivity::create([
            'org_id' => $org->id,
            'property_id' => $property->id,
            'user_id' => $request->user()?->id,
            'activity_type' => 'document',
            'status' => 'completed',
            'title' => "Document uploaded: {$doc->title}",
            'scheduled_at' => now(),
        ]);

        return back()->with('success', 'Document uploaded.');
    }

    public function destroyDocument(Property $property, PropertyDocument $document): RedirectResponse
    {
        $this->requirePropertiesModule();
        abort_if($document->property_id !== $property->id, 404);

        if (is_string($document->file_path) && str_starts_with($document->file_path, 'property-documents/')) {
            Storage::disk('public')->delete($document->file_path);
        }

        $document->delete();

        return back()->with('success', 'Document removed.');
    }

    public function uploadPhotos(Request $request, Property $property, AuditService $audit): RedirectResponse
    {
        [$org, $propertySetup] = $this->requirePropertiesModule();
        abort_unless((bool) ($propertySetup['enable_photo_gallery'] ?? true), 403, 'Photo gallery is disabled in Module Setup.');

        $request->validate([
            'photos' => ['required', 'array', 'min:1', 'max:10'],
            'photos.*' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);

        $existing = is_array($property->photos) ? $property->photos : [];
        if ($property->photo_path && ! in_array($property->photo_path, $existing, true)) {
            array_unshift($existing, $property->photo_path);
        }

        $added = [];
        foreach ($request->file('photos', []) as $file) {
            $path = $file->store("properties/{$org->id}", 'public');
            $existing[] = $path;
            $added[] = $path;
        }

        $property->update([
            'photo_path' => $property->photo_path ?: ($added[0] ?? null),
            'photos' => array_values($existing),
        ]);

        $audit->record('property.photos_uploaded', 'property', $property->id, [
            'count' => count($added),
        ]);

        return back()->with('success', count($added).' photo(s) uploaded.');
    }

    public function setPrimaryPhoto(Request $request, Property $property): RedirectResponse
    {
        $this->requirePropertiesModule();

        $validated = $request->validate([
            'path' => ['required', 'string', 'max:255'],
        ]);

        $photos = is_array($property->photos) ? $property->photos : [];
        if (! in_array($validated['path'], $photos, true)) {
            return back()->with('error', 'Photo not found on this property.');
        }

        $property->update([
            'photo_path' => $validated['path'],
        ]);

        return back()->with('success', 'Cover photo updated.');
    }

    public function deletePhoto(Request $request, Property $property): RedirectResponse
    {
        $this->requirePropertiesModule();

        $validated = $request->validate([
            'path' => ['required', 'string', 'max:255'],
        ]);

        $target = $validated['path'];
        $photos = is_array($property->photos) ? $property->photos : [];
        $remaining = array_values(array_filter($photos, fn ($p) => $p !== $target));

        if (str_starts_with($target, 'properties/')) {
            Storage::disk('public')->delete($target);
        }

        $nextPrimary = $property->photo_path === $target
            ? ($remaining[0] ?? null)
            : $property->photo_path;

        $property->update([
            'photo_path' => $nextPrimary,
            'photos' => $remaining,
        ]);

        return back()->with('success', 'Photo removed.');
    }

    public function storeActivity(Request $request, Property $property): RedirectResponse
    {
        [$org, $propertySetup] = $this->requirePropertiesModule();
        abort_unless(
            (bool) ($propertySetup['enable_viewings_maintenance'] ?? $propertySetup['enable_maintenance'] ?? true),
            403,
            'Viewings & maintenance tracking is disabled in Module Setup.'
        );

        $validated = $request->validate([
            'activity_type' => ['required', Rule::in(PropertyActivity::TYPES)],
            'status' => ['nullable', Rule::in(PropertyActivity::STATUSES)],
            'title' => ['required', 'string', 'max:255'],
            'scheduled_at' => ['nullable', 'date'],
            'cost' => ['nullable', 'numeric', 'min:0'],
            'contact_id' => ['nullable', 'integer', Rule::exists('contacts', 'id')->where('org_id', $org->id)],
            'user_id' => ['nullable', 'integer', Rule::exists('organization_user', 'user_id')->where('org_id', $org->id)],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        PropertyActivity::create([
            ...$validated,
            'org_id' => $org->id,
            'property_id' => $property->id,
            'status' => $validated['status'] ?? 'scheduled',
            'user_id' => $validated['user_id'] ?? $request->user()?->id,
        ]);

        return back()->with('success', 'Property activity logged.');
    }

    public function updateActivity(Request $request, Property $property, PropertyActivity $activity): RedirectResponse
    {
        $this->requirePropertiesModule();
        abort_if($activity->property_id !== $property->id, 404);

        $validated = $request->validate([
            'status' => ['required', Rule::in(PropertyActivity::STATUSES)],
        ]);

        $activity->update($validated);

        return back()->with('success', 'Activity status updated.');
    }

    public function destroyActivity(Property $property, PropertyActivity $activity): RedirectResponse
    {
        $this->requirePropertiesModule();
        abort_if($activity->property_id !== $property->id, 404);

        $activity->delete();

        return back()->with('success', 'Activity removed.');
    }

    public function createDeal(Request $request, Property $property, AuditService $audit): RedirectResponse
    {
        [$org, $propertySetup] = $this->requirePropertiesModule();
        abort_unless((bool) ($propertySetup['enable_one_click_deal'] ?? true), 403, 'One-click deal creation is disabled in Module Setup.');

        $dealType = $request->input('deal_type') ?: ($property->is_for_sale ? 'sale' : 'lease');
        $isSale = $dealType === 'sale';

        $value = $isSale
            ? (float) ($property->asking_price ?? 0)
            : (float) (($property->monthly_rent ?? 0) * 12);

        $deal = Deal::create([
            'org_id' => $org->id,
            'property_id' => $property->id,
            'company_id' => $property->owner_company_id,
            'contact_id' => $isSale
                ? ($property->buyer_contact_id ?? $property->owner_contact_id)
                : ($property->tenant_contact_id ?? $property->owner_contact_id),
            'owner_id' => $property->agent_user_id ?? $request->user()?->id,
            'title' => ($isSale ? 'Sale: ' : 'Lease: ').$property->name,
            'deal_type' => $dealType,
            'value' => $value,
            'stage' => 'qualified',
            'probability' => 40,
            'position' => ((int) Deal::query()->where('stage', 'qualified')->max('position')) + 1,
        ]);

        $audit->record('deal.created_from_property', 'deal', $deal->id, [
            'property_id' => $property->id,
            'deal_type' => $dealType,
        ]);

        return back()->with('success', "Deal \"{$deal->title}\" created and linked to {$property->code}.");
    }

    /**
     * @return array{0: Organization, 1: array<string, mixed>}
     */
    private function requirePropertiesModule(): array
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');
        $resolvedSetup = $org->resolvedModuleSetup();
        abort_unless((bool) ($resolvedSetup['modules']['properties'] ?? true), 404, 'Properties module is disabled.');
        $propertySetup = $resolvedSetup['properties'] ?? Organization::defaultModuleSetup()['properties'];

        return [$org, $propertySetup];
    }

    private function ensureInitialOwnershipAndAgreement(Property $property, PropertyLifecycleService $lifecycle): void
    {
        if (($property->owner_company_id || $property->owner_contact_id) && $property->owners()->count() === 0) {
            PropertyOwner::create([
                'org_id' => $property->org_id,
                'property_id' => $property->id,
                'company_id' => $property->owner_company_id,
                'contact_id' => $property->owner_contact_id,
                'ownership_type' => 'sole_owner',
                'ownership_percentage' => 100,
                'start_date' => $property->listed_at?->toDateString() ?? $property->created_at?->toDateString() ?? now()->toDateString(),
                'is_primary' => true,
                'is_current' => true,
                'notes' => 'Primary registered owner',
            ]);
        }

        if (
            in_array($property->status, ['leased', 'occupied'], true)
            && $property->tenant_contact_id
            && $property->agreements()->count() === 0
        ) {
            $start = $property->lease_start_date
                ? Carbon::parse($property->lease_start_date)->startOfDay()
                : Carbon::today()->startOfMonth();
            $end = $property->lease_end_date
                ? Carbon::parse($property->lease_end_date)->startOfDay()
                : $start->copy()->addYear()->subDay();
            $duration = max(1, (int) round($start->diffInMonths($end)) ?: 12);

            $agreement = PropertyAgreement::create([
                'org_id' => $property->org_id,
                'property_id' => $property->id,
                'version' => 1,
                'landlord_company_id' => $property->owner_company_id,
                'landlord_contact_id' => $property->owner_contact_id,
                'tenant_contact_id' => $property->tenant_contact_id,
                'rental_type' => $property->is_for_lease ? 'lease' : 'rent',
                'rental_amount' => (float) ($property->monthly_rent ?? $property->lease_amount ?? 0),
                'currency' => $property->currency ?: 'USD',
                'payment_frequency' => $property->rental_frequency ?: 'monthly',
                'security_deposit' => $property->security_deposit,
                'start_date' => $start->toDateString(),
                'end_date' => $end->toDateString(),
                'duration_months' => $duration,
                'payment_due_day' => 1,
                'next_renewal_date' => $end->toDateString(),
                'status' => 'active',
            ]);

            $property->update([
                'current_agreement_id' => $agreement->id,
                'rented_at' => $property->rented_at ?? $start->toDateString(),
                'next_renewal_date' => $property->next_renewal_date ?? $end->toDateString(),
            ]);

            $lifecycle->generatePaymentSchedule($agreement);
        }
    }

    private function syncPrimaryOwnerRecord(Property $property): void
    {
        if (! $property->owner_company_id && ! $property->owner_contact_id) {
            return;
        }

        $primary = PropertyOwner::query()
            ->where('property_id', $property->id)
            ->where('is_primary', true)
            ->where('is_current', true)
            ->first();

        if ($primary) {
            $primary->update([
                'company_id' => $property->owner_company_id,
                'contact_id' => $property->owner_contact_id,
            ]);
        }
    }

    private function validateAgreement(Request $request, int $orgId, bool $isUpdate = false): array
    {
        $req = $isUpdate ? 'sometimes' : 'required';

        return $request->validate([
            'agreement_number' => ['nullable', 'string', 'max:40'],
            'landlord_company_id' => ['nullable', 'integer', Rule::exists('companies', 'id')->where('org_id', $orgId)],
            'landlord_contact_id' => ['nullable', 'integer', Rule::exists('contacts', 'id')->where('org_id', $orgId)],
            'tenant_company_id' => ['nullable', 'integer', Rule::exists('companies', 'id')->where('org_id', $orgId)],
            'tenant_contact_id' => ['nullable', 'integer', Rule::exists('contacts', 'id')->where('org_id', $orgId)],
            'rental_type' => ['nullable', Rule::in(PropertyAgreement::RENTAL_TYPES)],
            'rental_amount' => [$req, 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'max:10'],
            'payment_frequency' => ['nullable', Rule::in(PropertyAgreement::PAYMENT_FREQUENCIES)],
            'security_deposit' => ['nullable', 'numeric', 'min:0'],
            'start_date' => [$req, 'date'],
            'end_date' => [$req, 'date'],
            'duration_months' => ['nullable', 'integer', 'min:1', 'max:240'],
            'payment_due_day' => ['nullable', 'integer', 'min:1', 'max:31'],
            'next_renewal_date' => ['nullable', 'date'],
            'status' => ['nullable', Rule::in(PropertyAgreement::STATUSES)],
            'renewal_terms' => ['nullable', 'string', 'max:2000'],
            'additional_conditions' => ['nullable', 'string', 'max:2000'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
    }

    private function validateProperty(Request $request, int $orgId, ?Property $existing = null): array
    {
        $org = TenantContext::organization();
        $propertySetup = $org?->resolvedModuleSetup()['properties'] ?? Organization::defaultModuleSetup()['properties'];
        $requirePermit = (bool) ($propertySetup['require_permit_number'] ?? false);

        $validated = $request->validate([
            'code' => [
                'nullable',
                'string',
                'max:32',
                Rule::unique('properties', 'code')
                    ->where('org_id', $orgId)
                    ->ignore($existing?->id),
            ],
            'name' => ['required', 'string', 'max:255'],
            'property_type' => ['required', Rule::in(Property::PROPERTY_TYPES)],
            'listing_type' => ['required', Rule::in(Property::LISTING_TYPES)],
            'is_for_sale' => ['nullable', 'boolean'],
            'is_for_rent' => ['nullable', 'boolean'],
            'is_for_lease' => ['nullable', 'boolean'],
            'status' => ['required', Rule::in(Property::STATUSES)],
            'sale_status' => ['nullable', Rule::in(Property::SALE_STATUSES)],
            'address' => ['nullable', 'string', 'max:255'],
            'building_name' => ['nullable', 'string', 'max:160'],
            'floor_number' => ['nullable', 'string', 'max:32'],
            'unit_number' => ['nullable', 'string', 'max:64'],
            'area_community' => ['nullable', 'string', 'max:160'],
            'street' => ['nullable', 'string', 'max:160'],
            'city' => ['nullable', 'string', 'max:120'],
            'state' => ['nullable', 'string', 'max:120'],
            'country' => ['nullable', 'string', 'max:120'],
            'postal_code' => ['nullable', 'string', 'max:32'],
            'google_maps_url' => ['nullable', 'string', 'max:500'],
            'bedrooms' => ['nullable', 'integer', 'min:0', 'max:99'],
            'bathrooms' => ['nullable', 'numeric', 'min:0', 'max:99'],
            'area_sqft' => ['nullable', 'integer', 'min:0'],
            'year_built' => ['nullable', 'integer', 'min:1800', 'max:2100'],
            'parking_spaces' => ['nullable', 'integer', 'min:0', 'max:99'],
            'furnished_status' => ['nullable', Rule::in(Property::FURNISHED_STATUSES)],
            'property_condition' => ['nullable', 'string', 'max:40'],
            'permit_number' => [$requirePermit ? 'required' : 'nullable', 'string', 'max:100'],
            'amenities' => ['nullable', 'array'],
            'amenities.*' => ['string', 'max:60'],
            'asking_price' => ['nullable', 'numeric', 'min:0'],
            'commission_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'sold_price' => ['nullable', 'numeric', 'min:0'],
            'listed_at' => ['nullable', 'date'],
            'sold_at' => ['nullable', 'date'],
            'monthly_rent' => ['nullable', 'numeric', 'min:0'],
            'rental_frequency' => ['nullable', 'string', 'max:32'],
            'lease_amount' => ['nullable', 'numeric', 'min:0'],
            'lease_frequency' => ['nullable', 'string', 'max:32'],
            'lease_duration_months' => ['nullable', 'integer', 'min:1', 'max:600'],
            'minimum_rental_period' => ['nullable', 'string', 'max:64'],
            'available_from' => ['nullable', 'date'],
            'listing_expiry_date' => ['nullable', 'date'],
            'renewal_options' => ['nullable', 'string', 'max:2000'],
            'security_deposit' => ['nullable', 'numeric', 'min:0'],
            'service_charge_annual' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'max:10'],
            'owner_company_id' => [
                'nullable',
                'integer',
                Rule::exists('companies', 'id')->where('org_id', $orgId),
            ],
            'owner_contact_id' => [
                'nullable',
                'integer',
                Rule::exists('contacts', 'id')->where('org_id', $orgId),
            ],
            'tenant_contact_id' => [
                'nullable',
                'integer',
                Rule::exists('contacts', 'id')->where('org_id', $orgId),
            ],
            'buyer_contact_id' => [
                'nullable',
                'integer',
                Rule::exists('contacts', 'id')->where('org_id', $orgId),
            ],
            'agent_user_id' => [
                'nullable',
                'integer',
                Rule::exists('organization_user', 'user_id')->where('org_id', $orgId),
            ],
            'lease_start_date' => ['nullable', 'date'],
            'rented_at' => ['nullable', 'date'],
            'lease_end_date' => ['nullable', 'date'],
            'next_renewal_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string'],
        ]);

        if (empty($validated['code'])) {
            unset($validated['code']);
        }

        // Normalize 'occupied' -> 'leased' and 'reserved' -> 'under_offer' for consistency
        if (($validated['status'] ?? '') === 'occupied') {
            $validated['status'] = 'leased';
        } elseif (($validated['status'] ?? '') === 'reserved') {
            $validated['status'] = 'under_offer';
        }

        // Keep is_for_sale / is_for_rent / is_for_lease in sync with listing_type if not explicitly provided
        $forSale = array_key_exists('is_for_sale', $validated)
            ? (bool) $validated['is_for_sale']
            : in_array($validated['listing_type'], ['sale', 'both'], true);
        $forRent = array_key_exists('is_for_rent', $validated)
            ? (bool) $validated['is_for_rent']
            : in_array($validated['listing_type'], ['lease', 'rent', 'both', 'managed'], true);
        $forLease = array_key_exists('is_for_lease', $validated)
            ? (bool) $validated['is_for_lease']
            : ($validated['listing_type'] === 'lease' || ! empty($validated['lease_amount']));

        $validated['is_for_sale'] = $forSale;
        $validated['is_for_rent'] = $forRent;
        $validated['is_for_lease'] = $forLease;
        $validated['rental_frequency'] = $validated['rental_frequency'] ?? 'monthly';
        $validated['lease_frequency'] = $validated['lease_frequency'] ?? 'yearly';

        if ($forSale && empty($validated['sale_status'])) {
            $validated['sale_status'] = $validated['status'] === 'sold' ? 'sold' : 'active';
        }

        return $validated;
    }
}
