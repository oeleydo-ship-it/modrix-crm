<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Automation extends Model
{
    use BelongsToOrganization;

    public const TRIGGER_EVENTS = [
        'deal.won',
        'deal.stage_changed',
        'deal.created',
        'contact.created',
        'lead_form.submitted',
        'task.completed',
        'invoice.paid',
        'ticket.created',
    ];

    public const ACTION_TYPES = [
        'create_task',
        'send_notification',
        'send_email',
        'update_lead_score',
        'create_activity',
    ];

    protected $fillable = [
        'org_id',
        'name',
        'description',
        'trigger_event',
        'conditions',
        'actions',
        'active',
        'runs_count',
        'last_run_at',
    ];

    protected function casts(): array
    {
        return [
            'conditions' => 'array',
            'actions' => 'array',
            'active' => 'boolean',
            'runs_count' => 'integer',
            'last_run_at' => 'datetime',
        ];
    }

    public function runs(): HasMany
    {
        return $this->hasMany(AutomationRun::class);
    }
}
