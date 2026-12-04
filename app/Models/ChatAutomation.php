<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ChatAutomation extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'website_id',
        'department_id',
        'name',
        'trigger_type',
        'conditions',
        'action_type',
        'message_body',
        'cooldown_minutes',
        'is_active',
        'triggered_count',
    ];

    protected function casts(): array
    {
        return [
            'conditions' => 'array',
            'cooldown_minutes' => 'integer',
            'is_active' => 'boolean',
            'triggered_count' => 'integer',
        ];
    }

    public function website(): BelongsTo
    {
        return $this->belongsTo(ChatWebsite::class, 'website_id');
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(ChatDepartment::class, 'department_id');
    }
}
