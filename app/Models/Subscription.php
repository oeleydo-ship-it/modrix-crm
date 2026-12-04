<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

class Subscription extends Model
{
    use BelongsToOrganization;

    public const BILLING_CYCLES = ['monthly', 'annual'];

    public const STATUSES = ['trialing', 'active', 'past_due', 'canceled'];

    protected $fillable = [
        'org_id',
        'company_id',
        'product_id',
        'plan_name',
        'billing_cycle',
        'amount',
        'seats',
        'status',
        'started_at',
        'current_period_end',
        'canceled_at',
        'auto_renew',
    ];

    protected static function booted(): void
    {
        static::creating(function (Subscription $subscription): void {
            if (empty($subscription->billing_cycle)) {
                $subscription->billing_cycle = 'monthly';
            }
            if (empty($subscription->seats)) {
                $subscription->seats = 1;
            }
            if (empty($subscription->status)) {
                $subscription->status = 'active';
            }
            if ($subscription->auto_renew === null) {
                $subscription->auto_renew = true;
            }
            if (empty($subscription->started_at)) {
                $subscription->started_at = now()->toDateString();
            }
            if (empty($subscription->current_period_end)) {
                $start = Carbon::parse($subscription->started_at);
                $subscription->current_period_end = $subscription->billing_cycle === 'annual'
                    ? $start->copy()->addYear()->toDateString()
                    : $start->copy()->addMonth()->toDateString();
            }
        });
    }

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'seats' => 'integer',
            'started_at' => 'date',
            'current_period_end' => 'date',
            'canceled_at' => 'datetime',
            'auto_renew' => 'boolean',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /**
     * Normalized Monthly Recurring Revenue for this subscription.
     */
    public function mrr(): float
    {
        $amount = (float) $this->amount;

        return $this->billing_cycle === 'annual'
            ? round($amount / 12, 2)
            : round($amount, 2);
    }
}
