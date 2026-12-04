<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PropertyActivity extends Model
{
    use BelongsToOrganization;

    public const TYPES = [
        'viewing',
        'inspection',
        'maintenance',
        'valuation',
        'handover',
        'lease',
        'renewal',
        'termination',
        'payment',
        'offer',
        'sale',
        'ownership',
        'document',
        'status_change',
    ];

    public const STATUSES = ['scheduled', 'in_progress', 'completed', 'cancelled'];

    protected $fillable = [
        'org_id',
        'property_id',
        'user_id',
        'contact_id',
        'activity_type',
        'status',
        'title',
        'scheduled_at',
        'cost',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'scheduled_at' => 'datetime',
            'cost' => 'decimal:2',
        ];
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }
}
