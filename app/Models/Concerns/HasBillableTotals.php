<?php

namespace App\Models\Concerns;

use App\Models\Invoice;
use App\Models\LineItem;
use App\Models\Organization;
use App\Models\Quote;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Relations\MorphMany;

trait HasBillableTotals
{
    public function lineItems(): MorphMany
    {
        return $this->morphMany(LineItem::class, 'billable')
            ->orderBy('position')
            ->orderBy('id');
    }

    public static function nextNumberForOrg(?int $orgId = null, ?string $prefix = null): string
    {
        $resolvedOrgId = $orgId ?? TenantContext::id();
        $resolvedPrefix = $prefix;

        if ($resolvedPrefix === null && $resolvedOrgId !== null) {
            $org = TenantContext::organization();
            if (! $org || $org->id !== $resolvedOrgId) {
                $org = Organization::query()->find($resolvedOrgId);
            }
            if ($org) {
                $salesSetup = $org->resolvedModuleSetup()['sales'] ?? [];
                if (static::class === Invoice::class && ! empty($salesSetup['invoice_prefix'])) {
                    $resolvedPrefix = (string) $salesSetup['invoice_prefix'];
                } elseif (static::class === Quote::class && ! empty($salesSetup['quote_prefix'])) {
                    $resolvedPrefix = (string) $salesSetup['quote_prefix'];
                }
            }
        }

        $resolvedPrefix ??= static::numberPrefix();

        if ($resolvedOrgId === null) {
            return $resolvedPrefix.'0001';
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

        return $resolvedPrefix.str_pad((string) ($max + 1), 4, '0', STR_PAD_LEFT);
    }

    public function syncLineItems(array $items): void
    {
        $this->lineItems()->delete();

        foreach (array_values($items) as $index => $item) {
            $quantity = round((float) ($item['quantity'] ?? 1), 2);
            $unitPrice = round((float) ($item['unit_price'] ?? 0), 2);
            $amount = round($quantity * $unitPrice, 2);

            $this->lineItems()->create([
                'org_id' => $this->org_id,
                'description' => (string) ($item['description'] ?? ''),
                'quantity' => $quantity,
                'unit_price' => $unitPrice,
                'amount' => $amount,
                'position' => (int) ($item['position'] ?? ($index + 1)),
            ]);
        }

        $this->recalculateTotals();
    }

    public function recalculateTotals(): static
    {
        $items = $this->lineItems()->get();
        $subtotal = 0.0;

        foreach ($items as $item) {
            $expected = round((float) $item->quantity * (float) $item->unit_price, 2);
            if (round((float) $item->amount, 2) !== $expected) {
                $item->update(['amount' => $expected]);
            }
            $subtotal += $expected;
        }

        $subtotal = round($subtotal, 2);
        $discount = max(0.0, round((float) ($this->discount ?? 0), 2));
        $taxRate = max(0.0, (float) ($this->tax_rate ?? 0));
        $taxable = max(0.0, round($subtotal - $discount, 2));
        $taxTotal = round($taxable * ($taxRate / 100), 2);
        $total = max(0.0, round($taxable + $taxTotal, 2));

        $this->forceFill([
            'subtotal' => $subtotal,
            'discount' => $discount,
            'tax_total' => $taxTotal,
            'total' => $total,
        ])->save();

        return $this;
    }
}
