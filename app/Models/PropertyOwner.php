<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PropertyOwner extends Model
{
    use BelongsToOrganization;

    public const OWNERSHIP_TYPES = [
        'sole',
        'sole_owner',
        'co_owner',
        'joint',
        'joint_venture',
        'corporate',
        'trust',
        'other',
    ];

    protected $fillable = [
        'org_id',
        'property_id',
        'company_id',
        'contact_id',
        'ownership_type',
        'ownership_percentage',
        'start_date',
        'end_date',
        'is_primary',
        'is_current',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'ownership_percentage' => 'decimal:2',
            'start_date' => 'date',
            'end_date' => 'date',
            'is_primary' => 'boolean',
            'is_current' => 'boolean',
        ];
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }
}
