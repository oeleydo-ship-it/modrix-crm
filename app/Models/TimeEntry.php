<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TimeEntry extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'task_id',
        'project_id',
        'user_id',
        'invoice_id',
        'hours',
        'is_billable',
        'hourly_rate',
        'note',
        'logged_at',
    ];

    protected function casts(): array
    {
        return [
            'hours' => 'decimal:2',
            'is_billable' => 'boolean',
            'hourly_rate' => 'decimal:2',
            'logged_at' => 'datetime',
        ];
    }

    public function task(): BelongsTo
    {
        return $this->belongsTo(Task::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
