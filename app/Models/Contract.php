<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Contract extends Model
{
    use BelongsToOrganization;

    public const STATUSES = [
        'draft',
        'sent',
        'signed',
        'expired',
        'cancelled',
    ];

    protected $fillable = [
        'org_id',
        'number',
        'title',
        'company_id',
        'contact_id',
        'deal_id',
        'owner_id',
        'status',
        'value',
        'start_date',
        'end_date',
        'auto_renew',
        'terms',
        'sent_at',
        'signed_at',
        'signed_by_name',
        'signed_ip',
        'sign_token',
    ];

    protected static function booted(): void
    {
        static::creating(function (Contract $contract): void {
            if (empty($contract->number)) {
                $orgId = $contract->org_id ?? TenantContext::id();
                $contract->number = static::nextNumberForOrg($orgId);
            }
            if (empty($contract->status)) {
                $contract->status = 'draft';
            }
        });
    }

    public static function nextNumberForOrg(?int $orgId = null): string
    {
        $resolvedOrgId = $orgId ?? TenantContext::id();
        $prefix = 'CTR-';

        if ($resolvedOrgId !== null) {
            $org = TenantContext::organization();
            if (! $org || $org->id !== $resolvedOrgId) {
                $org = Organization::query()->find($resolvedOrgId);
            }
            if ($org && ! empty($org->resolvedModuleSetup()['sales']['contract_prefix'])) {
                $prefix = (string) $org->resolvedModuleSetup()['sales']['contract_prefix'];
            }
        } else {
            return $prefix.'0001';
        }

        $numbers = static::withoutGlobalScopes()
            ->where('org_id', $resolvedOrgId)
            ->pluck('number');

        $max = 0;
        foreach ($numbers as $num) {
            if (preg_match('/(\d+)$/', (string) $num, $matches)) {
                $max = max($max, (int) $matches[1]);
            }
        }

        return $prefix.str_pad((string) ($max + 1), 4, '0', STR_PAD_LEFT);
    }

    protected function casts(): array
    {
        return [
            'value' => 'decimal:2',
            'start_date' => 'date',
            'end_date' => 'date',
            'auto_renew' => 'boolean',
            'sent_at' => 'datetime',
            'signed_at' => 'datetime',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function deal(): BelongsTo
    {
        return $this->belongsTo(Deal::class);
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function portalComments(): HasMany
    {
        return $this->hasMany(PortalComment::class, 'commentable_id')
            ->where('commentable_type', 'contract')
            ->orderBy('created_at')
            ->orderBy('id');
    }
}
