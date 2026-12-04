<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Property extends Model
{
    use BelongsToOrganization;

    public const PROPERTY_TYPES = [
        'residential',
        'commercial',
        'industrial',
        'retail',
        'mixed_use',
        'land',
        'apartment',
        'villa',
        'office',
        'warehouse',
    ];

    public const LISTING_TYPES = [
        'lease',
        'rent',
        'sale',
        'both',
        'managed',
    ];

    public const STATUSES = [
        'available',
        'leased',
        'occupied',
        'reserved',
        'under_offer',
        'sold',
        'maintenance',
    ];

    public const SALE_STATUSES = [
        'not_listed',
        'active',
        'under_offer',
        'under_contract',
        'sold',
        'off_market',
    ];

    public const FURNISHED_STATUSES = [
        'unfurnished',
        'semi_furnished',
        'furnished',
    ];

    public const CONDITIONS = [
        'new',
        'excellent',
        'good',
        'fair',
        'needs_renovation',
    ];

    public const FREQUENCIES = [
        'monthly',
        'quarterly',
        'semi_annual',
        'yearly',
    ];

    protected $fillable = [
        'org_id',
        'code',
        'name',
        'photo_path',
        'photos',
        'floor_plan_path',
        'property_type',
        'listing_type',
        'is_for_sale',
        'is_for_rent',
        'is_for_lease',
        'status',
        'sale_status',
        'address',
        'building_name',
        'floor_number',
        'unit_number',
        'area_community',
        'street',
        'city',
        'state',
        'country',
        'postal_code',
        'google_maps_url',
        'bedrooms',
        'bathrooms',
        'area_sqft',
        'year_built',
        'parking_spaces',
        'furnished_status',
        'property_condition',
        'permit_number',
        'amenities',
        'asking_price',
        'commission_rate',
        'sold_price',
        'listed_at',
        'sold_at',
        'monthly_rent',
        'rental_frequency',
        'lease_amount',
        'lease_frequency',
        'lease_duration_months',
        'minimum_rental_period',
        'available_from',
        'listing_expiry_date',
        'renewal_options',
        'security_deposit',
        'service_charge_annual',
        'currency',
        'owner_company_id',
        'owner_contact_id',
        'tenant_contact_id',
        'buyer_contact_id',
        'agent_user_id',
        'current_agreement_id',
        'lease_start_date',
        'rented_at',
        'lease_end_date',
        'next_renewal_date',
        'notes',
        'archived_at',
    ];

    protected $appends = [
        'photo_url',
        'photo_urls',
    ];

    protected function casts(): array
    {
        return [
            'photos' => 'array',
            'amenities' => 'array',
            'is_for_sale' => 'boolean',
            'is_for_rent' => 'boolean',
            'is_for_lease' => 'boolean',
            'bedrooms' => 'integer',
            'bathrooms' => 'decimal:1',
            'area_sqft' => 'integer',
            'year_built' => 'integer',
            'parking_spaces' => 'integer',
            'asking_price' => 'decimal:2',
            'commission_rate' => 'decimal:2',
            'sold_price' => 'decimal:2',
            'monthly_rent' => 'decimal:2',
            'lease_amount' => 'decimal:2',
            'lease_duration_months' => 'integer',
            'security_deposit' => 'decimal:2',
            'service_charge_annual' => 'decimal:2',
            'current_agreement_id' => 'integer',
            'listed_at' => 'date',
            'sold_at' => 'date',
            'available_from' => 'date',
            'listing_expiry_date' => 'date',
            'lease_start_date' => 'date',
            'rented_at' => 'date',
            'lease_end_date' => 'date',
            'next_renewal_date' => 'date',
            'archived_at' => 'datetime',
        ];
    }

    public function getPhotoUrlAttribute(): ?string
    {
        $path = $this->photo_path;
        if (! is_string($path) || trim($path) === '') {
            $first = is_array($this->photos) && count($this->photos) > 0 ? $this->photos[0] : null;
            $path = is_string($first) ? $first : null;
        }

        if (! $path) {
            return null;
        }

        if (str_starts_with($path, 'http://') || str_starts_with($path, 'https://') || str_starts_with($path, '/')) {
            return $path;
        }

        return '/storage/'.ltrim($path, '/');
    }

    /**
     * @return array<int, array{path: string, url: string}>
     */
    public function getPhotoUrlsAttribute(): array
    {
        $list = is_array($this->photos) ? $this->photos : [];
        if ($this->photo_path && ! in_array($this->photo_path, $list, true)) {
            array_unshift($list, $this->photo_path);
        }

        return array_values(array_map(function (string $path): array {
            $url = (str_starts_with($path, 'http://') || str_starts_with($path, 'https://') || str_starts_with($path, '/'))
                ? $path
                : '/storage/'.ltrim($path, '/');

            return ['path' => $path, 'url' => $url];
        }, array_filter($list, fn ($p) => is_string($p) && trim($p) !== '')));
    }

    protected static function booted(): void
    {
        static::creating(function (Property $property): void {
            $orgId = $property->org_id ?? TenantContext::id();
            if (empty($property->code)) {
                $property->code = static::nextCodeForOrg($orgId);
            }
            if (empty($property->currency)) {
                $org = TenantContext::organization();
                if (! $org && $orgId !== null) {
                    $org = Organization::query()->find($orgId);
                }
                $property->currency = strtoupper((string) ($org?->resolvedModuleSetup()['properties']['default_currency'] ?? 'USD')) ?: 'USD';
            }
        });
    }

    public static function nextCodeForOrg(?int $orgId = null): string
    {
        $resolvedOrgId = $orgId ?? TenantContext::id();
        $org = TenantContext::organization();
        if ((! $org || $org->id !== $resolvedOrgId) && $resolvedOrgId !== null) {
            $org = Organization::query()->find($resolvedOrgId);
        }

        $configuredPrefix = trim((string) ($org?->resolvedModuleSetup()['properties']['property_prefix'] ?? 'PROP-'));
        $prefix = $configuredPrefix !== '' ? $configuredPrefix : 'PROP-';

        if ($resolvedOrgId === null) {
            return $prefix.'0001';
        }

        $codes = static::withoutGlobalScopes()
            ->where('org_id', $resolvedOrgId)
            ->pluck('code');

        $max = 0;
        foreach ($codes as $code) {
            if (preg_match('/(\d+)$/', (string) $code, $matches)) {
                $max = max($max, (int) $matches[1]);
            }
        }

        return $prefix.str_pad((string) ($max + 1), 4, '0', STR_PAD_LEFT);
    }

    public function ownerCompany(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'owner_company_id');
    }

    public function ownerContact(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'owner_contact_id');
    }

    public function tenantContact(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'tenant_contact_id');
    }

    public function buyerContact(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'buyer_contact_id');
    }

    public function agent(): BelongsTo
    {
        return $this->belongsTo(User::class, 'agent_user_id');
    }

    public function currentAgreement(): BelongsTo
    {
        return $this->belongsTo(PropertyAgreement::class, 'current_agreement_id');
    }

    public function owners(): HasMany
    {
        return $this->hasMany(PropertyOwner::class)
            ->orderByDesc('is_current')
            ->orderByDesc('is_primary')
            ->orderByDesc('id');
    }

    public function agreements(): HasMany
    {
        return $this->hasMany(PropertyAgreement::class)
            ->orderByDesc('start_date')
            ->orderByDesc('version')
            ->orderByDesc('id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(PropertyPayment::class)
            ->orderBy('due_date')
            ->orderBy('id');
    }

    public function maintenances(): HasMany
    {
        return $this->hasMany(PropertyMaintenance::class)
            ->orderByDesc('reported_date')
            ->orderByDesc('id');
    }

    public function offers(): HasMany
    {
        return $this->hasMany(PropertyOffer::class)
            ->orderByDesc('offered_at')
            ->orderByDesc('id');
    }

    public function documents(): HasMany
    {
        return $this->hasMany(PropertyDocument::class)
            ->orderByDesc('id');
    }

    public function deals(): HasMany
    {
        return $this->hasMany(Deal::class);
    }

    public function activities(): HasMany
    {
        return $this->hasMany(PropertyActivity::class)
            ->orderByDesc('scheduled_at')
            ->orderByDesc('id');
    }
}
