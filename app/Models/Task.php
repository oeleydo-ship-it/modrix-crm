<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Task extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'project_id',
        'contact_id',
        'milestone_id',
        'parent_task_id',
        'assignee_id',
        'title',
        'description',
        'status',
        'priority',
        'due_date',
        'estimated_hours',
        'logged_hours',
        'is_billable',
        'hourly_rate',
        'fixed_amount',
        'invoice_id',
        'tags',
        'position',
    ];

    protected function casts(): array
    {
        return [
            'due_date' => 'date',
            'estimated_hours' => 'decimal:2',
            'logged_hours' => 'decimal:2',
            'is_billable' => 'boolean',
            'hourly_rate' => 'decimal:2',
            'fixed_amount' => 'decimal:2',
            'tags' => 'array',
            'position' => 'integer',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function milestone(): BelongsTo
    {
        return $this->belongsTo(Milestone::class);
    }

    public function parentTask(): BelongsTo
    {
        return $this->belongsTo(Task::class, 'parent_task_id');
    }

    public function subtasks(): HasMany
    {
        return $this->hasMany(Task::class, 'parent_task_id');
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignee_id');
    }

    public function comments(): HasMany
    {
        return $this->hasMany(TaskComment::class);
    }

    public function timeEntries(): HasMany
    {
        return $this->hasMany(TimeEntry::class);
    }

    public function files(): HasMany
    {
        return $this->hasMany(FileAttachment::class, 'attachable_id')
            ->where('attachable_type', 'task')
            ->latest('id');
    }
}
