<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Payment extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'invoice_id',
        'workspace_payment_gateway_id',
        'amount',
        'method',
        'provider',
        'paid_at',
        'reference',
        'receipt_number',
        'gateway_transaction_id',
        'status',
        'receipt_sent_at',
        'metadata',
    ];

    protected static function booted(): void
    {
        static::creating(function (Payment $payment): void {
            if (empty($payment->receipt_number) && ($payment->status ?? 'completed') === 'completed') {
                $orgId = $payment->org_id ?? TenantContext::id();
                $payment->receipt_number = static::nextReceiptNumberForOrg($orgId);
            }
        });
    }

    public static function nextReceiptNumberForOrg(?int $orgId = null): string
    {
        $resolvedOrgId = $orgId ?? TenantContext::id();
        $prefix = 'RCT-';

        if ($resolvedOrgId === null) {
            return $prefix.'0001';
        }

        $numbers = static::withoutGlobalScopes()
            ->where('org_id', $resolvedOrgId)
            ->whereNotNull('receipt_number')
            ->pluck('receipt_number');

        $max = 0;
        foreach ($numbers as $num) {
            if (preg_match('/(\d+)$/', (string) $num, $matches)) {
                $max = max($max, (int) $matches[1]);
            }
        }

        return $prefix.str_pad((string) ($max + 1), 4, '0', STR_PAD_LEFT);
    }

    public function ensureReceiptNumber(): string
    {
        if (empty($this->receipt_number)) {
            $this->forceFill([
                'receipt_number' => static::nextReceiptNumberForOrg($this->org_id),
            ])->save();
        }

        return (string) $this->receipt_number;
    }

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'paid_at' => 'datetime',
            'receipt_sent_at' => 'datetime',
            'metadata' => 'array',
        ];
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    public function gateway(): BelongsTo
    {
        return $this->belongsTo(WorkspacePaymentGateway::class, 'workspace_payment_gateway_id');
    }
}
