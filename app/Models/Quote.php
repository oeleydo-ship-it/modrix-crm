<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use App\Models\Concerns\HasBillableTotals;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Quote extends Model
{
    use BelongsToOrganization;
    use HasBillableTotals;

    protected $fillable = [
        'org_id',
        'deal_id',
        'company_id',
        'contact_id',
        'number',
        'title',
        'status',
        'issue_date',
        'valid_until',
        'currency',
        'subtotal',
        'tax_rate',
        'tax_total',
        'discount',
        'total',
        'notes',
        'requested_payment_methods',
        'preferred_payment_method',
        'payment_gateway_id',
        'payment_instructions',
        'terms_conditions',
        'po_number',
        'reference',
    ];

    protected static function numberPrefix(): string
    {
        return 'Q-';
    }

    protected static function booted(): void
    {
        static::creating(function (Quote $quote): void {
            if (empty($quote->number)) {
                $orgId = $quote->org_id ?? TenantContext::id();
                $quote->number = static::nextNumberForOrg($orgId);
            }
            if (empty($quote->currency)) {
                $quote->currency = 'USD';
            }
            if (empty($quote->issue_date)) {
                $quote->issue_date = now()->toDateString();
            }
        });

        static::deleting(function (Quote $quote): void {
            $quote->lineItems()->delete();
        });
    }

    protected function casts(): array
    {
        return [
            'issue_date' => 'date',
            'valid_until' => 'date',
            'subtotal' => 'decimal:2',
            'tax_rate' => 'decimal:3',
            'tax_total' => 'decimal:2',
            'discount' => 'decimal:2',
            'total' => 'decimal:2',
            'requested_payment_methods' => 'array',
        ];
    }

    public function deal(): BelongsTo
    {
        return $this->belongsTo(Deal::class);
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function paymentGateway(): BelongsTo
    {
        return $this->belongsTo(WorkspacePaymentGateway::class, 'payment_gateway_id');
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class);
    }

    public function portalComments(): HasMany
    {
        return $this->hasMany(PortalComment::class, 'commentable_id')
            ->where('commentable_type', 'quote')
            ->orderBy('created_at')
            ->orderBy('id');
    }
}
