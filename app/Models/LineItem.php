<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class LineItem extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'billable_type',
        'billable_id',
        'description',
        'quantity',
        'unit_price',
        'amount',
        'position',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'decimal:2',
            'unit_price' => 'decimal:2',
            'amount' => 'decimal:2',
            'position' => 'integer',
        ];
    }

    public function billable(): MorphTo
    {
        return $this->morphTo();
    }
}
