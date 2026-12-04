<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Project extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'number',
        'company_id',
        'deal_id',
        'owner_id',
        'name',
        'description',
        'status',
        'priority',
        'budget',
        'start_date',
        'due_date',
    ];

    protected static function booted(): void
    {
        static::creating(function (Project $project): void {
            if (empty($project->number)) {
                $orgId = $project->org_id ?? TenantContext::id();
                $project->number = static::nextNumberForOrg($orgId);
            }
        });
    }

    public static function nextNumberForOrg(?int $orgId = null): string
    {
        $resolvedOrgId = $orgId ?? TenantContext::id();
        $prefix = 'PRJ-';

        if ($resolvedOrgId !== null) {
            $org = TenantContext::organization();
            if (! $org || $org->id !== $resolvedOrgId) {
                $org = Organization::query()->find($resolvedOrgId);
            }
            if ($org && ! empty($org->resolvedModuleSetup()['projects']['project_prefix'])) {
                $prefix = (string) $org->resolvedModuleSetup()['projects']['project_prefix'];
            }
        } else {
            return $prefix.'0001';
        }

        $numbers = static::withoutGlobalScopes()
            ->where('org_id', $resolvedOrgId)
            ->pluck('number');

        $max = 0;
        foreach ($numbers as $num) {
            if (preg_match('/(\d+)$/', (string) $num, $matches)) {
                $max = max($max, (int) $matches[1]);
            }
        }

        return $prefix.str_pad((string) ($max + 1), 4, '0', STR_PAD_LEFT);
    }

    protected function casts(): array
    {
        return [
            'budget' => 'decimal:2',
            'start_date' => 'date',
            'due_date' => 'date',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function deal(): BelongsTo
    {
        return $this->belongsTo(Deal::class);
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function milestones(): HasMany
    {
        return $this->hasMany(Milestone::class);
    }

    public function tasks(): HasMany
    {
        return $this->hasMany(Task::class);
    }

    public function timeEntries(): HasMany
    {
        return $this->hasMany(TimeEntry::class);
    }

    public function activities(): HasMany
    {
        return $this->hasMany(Activity::class);
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class);
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class);
    }
}
