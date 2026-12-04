<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use App\Models\Concerns\HasBillableTotals;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CreditNote extends Model
{
    use BelongsToOrganization;
    use HasBillableTotals;

    public const STATUSES = ['open', 'closed', 'void'];

    protected $fillable = [
        'org_id',
        'company_id',
        'invoice_id',
        'number',
        'status',
        'issue_date',
        'currency',
        'subtotal',
        'tax_rate',
        'tax_total',
        'discount',
        'total',
        'amount_applied',
        'reference',
        'notes',
    ];

    protected $appends = [
        'remaining_credits',
    ];

    protected static function numberPrefix(): string
    {
        return 'CN-';
    }

    protected static function booted(): void
    {
        static::creating(function (CreditNote $creditNote): void {
            if (empty($creditNote->number)) {
                $orgId = $creditNote->org_id ?? TenantContext::id();
                $creditNote->number = static::nextNumberForOrg($orgId);
            }
            if (empty($creditNote->status)) {
                $creditNote->status = 'open';
            }
            if (empty($creditNote->currency)) {
                $creditNote->currency = 'USD';
            }
            if (empty($creditNote->issue_date)) {
                $creditNote->issue_date = now()->toDateString();
            }
        });

        static::deleting(function (CreditNote $creditNote): void {
            $creditNote->lineItems()->delete();
        });
    }

    protected function casts(): array
    {
        return [
            'issue_date' => 'date',
            'subtotal' => 'decimal:2',
            'tax_rate' => 'decimal:2',
            'tax_total' => 'decimal:2',
            'discount' => 'decimal:2',
            'total' => 'decimal:2',
            'amount_applied' => 'decimal:2',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    public function remainingCredits(): float
    {
        if ($this->status === 'void') {
            return 0.0;
        }

        return max(0.0, round((float) $this->total - (float) $this->amount_applied, 2));
    }

    public function getRemainingCreditsAttribute(): float
    {
        return $this->remainingCredits();
    }
}
