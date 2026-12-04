<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

class PropertyAgreement extends Model
{
    use BelongsToOrganization;

    public const RENTAL_TYPES = [
        'rent',
        'lease',
    ];

    public const PAYMENT_FREQUENCIES = [
        'monthly',
        'quarterly',
        'semi_annual',
        'yearly',
    ];

    public const STATUSES = [
        'draft',
        'pending_approval',
        'active',
        'expiring_soon',
        'renewal_pending',
        'renewed',
        'expired',
        'terminated',
    ];

    public const ACTIVE_STATUSES = [
        'active',
        'expiring_soon',
        'renewal_pending',
    ];

    protected $fillable = [
        'org_id',
        'property_id',
        'agreement_number',
        'parent_agreement_id',
        'version',
        'landlord_company_id',
        'landlord_contact_id',
        'tenant_company_id',
        'tenant_contact_id',
        'rental_type',
        'rental_amount',
        'currency',
        'payment_frequency',
        'security_deposit',
        'start_date',
        'end_date',
        'duration_months',
        'payment_due_day',
        'next_renewal_date',
        'status',
        'renewal_terms',
        'additional_conditions',
        'notes',
        'terminated_at',
        'vacated_at',
        'termination_reason',
    ];

    protected $appends = [
        'days_remaining',
        'is_expiring_soon',
    ];

    protected function casts(): array
    {
        return [
            'version' => 'integer',
            'rental_amount' => 'decimal:2',
            'security_deposit' => 'decimal:2',
            'start_date' => 'date',
            'end_date' => 'date',
            'duration_months' => 'integer',
            'payment_due_day' => 'integer',
            'next_renewal_date' => 'date',
            'terminated_at' => 'datetime',
            'vacated_at' => 'date',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (PropertyAgreement $agreement): void {
            $orgId = $agreement->org_id ?? TenantContext::id();
            if (empty($agreement->agreement_number)) {
                $agreement->agreement_number = static::nextNumberForOrg($orgId);
            }
            if (empty($agreement->version)) {
                $agreement->version = 1;
            }
            if (empty($agreement->next_renewal_date) && $agreement->end_date) {
                $agreement->next_renewal_date = $agreement->end_date;
            }
        });
    }

    public static function nextNumberForOrg(?int $orgId = null): string
    {
        $resolvedOrgId = $orgId ?? TenantContext::id();
        $prefix = 'AGR-';

        if ($resolvedOrgId === null) {
            return $prefix.'0001';
        }

        $numbers = static::withoutGlobalScopes()
            ->where('org_id', $resolvedOrgId)
            ->pluck('agreement_number');

        $max = 0;
        foreach ($numbers as $num) {
            if (preg_match('/(\d+)$/', (string) $num, $matches)) {
                $max = max($max, (int) $matches[1]);
            }
        }

        return $prefix.str_pad((string) ($max + 1), 4, '0', STR_PAD_LEFT);
    }

    public function getDaysRemainingAttribute(): ?int
    {
        if (! $this->end_date) {
            return null;
        }

        $today = Carbon::today();
        $end = Carbon::parse($this->end_date)->startOfDay();

        return (int) $today->diffInDays($end, false);
    }

    public function getIsExpiringSoonAttribute(): bool
    {
        if (! in_array($this->status, self::ACTIVE_STATUSES, true)) {
            return false;
        }
        $days = $this->days_remaining;

        return $days !== null && $days >= 0 && $days <= 60;
    }

    public function monthlyEquivalentAmount(): float
    {
        $amount = (float) ($this->rental_amount ?? 0);

        return match ($this->payment_frequency) {
            'yearly' => round($amount / 12, 2),
            'semi_annual' => round($amount / 6, 2),
            'quarterly' => round($amount / 3, 2),
            default => round($amount, 2),
        };
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function parentAgreement(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_agreement_id');
    }

    public function renewals(): HasMany
    {
        return $this->hasMany(self::class, 'parent_agreement_id')->orderBy('version');
    }

    public function landlordCompany(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'landlord_company_id');
    }

    public function landlordContact(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'landlord_contact_id');
    }

    public function tenantCompany(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'tenant_company_id');
    }

    public function tenantContact(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'tenant_contact_id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(PropertyPayment::class, 'agreement_id')->orderBy('due_date');
    }

    public function documents(): HasMany
    {
        return $this->hasMany(PropertyDocument::class, 'agreement_id');
    }
}
