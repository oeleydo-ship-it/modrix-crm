<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LeadForm extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'name',
        'slug',
        'headline',
        'description',
        'fields',
        'settings',
        'default_lead_status',
        'create_deal',
        'default_deal_stage',
        'assign_to_id',
        'active',
        'submissions_count',
        'views_count',
        'last_submitted_at',
    ];

    protected function casts(): array
    {
        return [
            'fields' => 'array',
            'settings' => 'array',
            'create_deal' => 'boolean',
            'active' => 'boolean',
            'submissions_count' => 'integer',
            'views_count' => 'integer',
            'last_submitted_at' => 'datetime',
        ];
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assign_to_id');
    }
}
