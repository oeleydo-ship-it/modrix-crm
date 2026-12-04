<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;

class Product extends Model
{
    use BelongsToOrganization;

    public const BILLING_TYPES = ['one_time', 'monthly', 'annual'];

    public const STATUSES = ['active', 'draft', 'archived'];

    protected $fillable = [
        'org_id',
        'name',
        'sku',
        'category',
        'description',
        'unit_price',
        'currency',
        'billing_type',
        'status',
        'taxable',
        'stock_qty',
    ];

    protected static function booted(): void
    {
        static::creating(function (Product $product): void {
            if (empty($product->currency)) {
                $product->currency = 'USD';
            }
            if (empty($product->billing_type)) {
                $product->billing_type = 'one_time';
            }
            if (empty($product->status)) {
                $product->status = 'active';
            }
        });
    }

    protected function casts(): array
    {
        return [
            'unit_price' => 'decimal:2',
            'taxable' => 'boolean',
            'stock_qty' => 'integer',
        ];
    }
}
