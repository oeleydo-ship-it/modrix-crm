<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AutomationRun extends Model
{
    use BelongsToOrganization;

    public const STATUSES = [
        'success',
        'skipped',
        'failed',
    ];

    protected $fillable = [
        'org_id',
        'automation_id',
        'trigger_event',
        'entity_type',
        'entity_id',
        'status',
        'summary',
        'executed_at',
    ];

    protected function casts(): array
    {
        return [
            'entity_id' => 'integer',
            'executed_at' => 'datetime',
        ];
    }

    public function automation(): BelongsTo
    {
        return $this->belongsTo(Automation::class);
    }
}
