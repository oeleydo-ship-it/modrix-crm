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
        'default_lead_status',
        'create_deal',
        'default_deal_stage',
        'assign_to_id',
        'active',
        'submissions_count',
    ];

    protected function casts(): array
    {
        return [
            'fields' => 'array',
            'create_deal' => 'boolean',
            'active' => 'boolean',
            'submissions_count' => 'integer',
        ];
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assign_to_id');
    }
}
