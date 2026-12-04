<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PropertyMaintenance extends Model
{
    use BelongsToOrganization;

    public const CATEGORIES = [
        'plumbing',
        'electrical',
        'hvac',
        'ac_cooling',
        'painting',
        'appliances',
        'structural',
        'cleaning',
        'landscaping',
        'security',
        'general',
        'other',
    ];

    public const PRIORITIES = [
        'low',
        'medium',
        'high',
        'urgent',
    ];

    public const STATUSES = [
        'open',
        'in_progress',
        'waiting_for_parts',
        'completed',
        'cancelled',
    ];

    protected $fillable = [
        'org_id',
        'property_id',
        'category',
        'title',
        'description',
        'priority',
        'assigned_user_id',
        'vendor_name',
        'reported_date',
        'scheduled_date',
        'completion_date',
        'estimated_cost',
        'actual_cost',
        'currency',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'reported_date' => 'date',
            'scheduled_date' => 'date',
            'completion_date' => 'date',
            'estimated_cost' => 'decimal:2',
            'actual_cost' => 'decimal:2',
        ];
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function assignedUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_user_id');
    }
}
