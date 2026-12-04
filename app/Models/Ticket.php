<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Ticket extends Model
{
    use BelongsToOrganization;

    public const STATUSES = ['open', 'in_progress', 'waiting_customer', 'resolved', 'closed'];

    public const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

    public const CATEGORIES = ['support', 'bug', 'billing', 'onboarding', 'feature'];

    public const SLA_RISK_HOURS = 4;

    protected $fillable = [
        'org_id',
        'number',
        'company_id',
        'contact_id',
        'project_id',
        'assignee_id',
        'subject',
        'description',
        'resolution',
        'status',
        'priority',
        'category',
        'channel',
        'sla_due_at',
        'escalation_level',
        'escalated_at',
        'sla_paused_at',
        'sla_paused_seconds',
        'resolved_at',
        'resolved_by',
        'csat_score',
        'csat_comment',
        'csat_token',
    ];

    protected $appends = [
        'sla_at_risk',
    ];

    protected static function booted(): void
    {
        static::creating(function (Ticket $ticket): void {
            if (empty($ticket->number)) {
                $orgId = $ticket->org_id ?? TenantContext::id();
                $ticket->number = static::nextNumberForOrg($orgId);
            }
            if (empty($ticket->status)) {
                $ticket->status = 'open';
            }
            if (empty($ticket->priority)) {
                $ticket->priority = 'medium';
            }
            if (empty($ticket->category)) {
                $ticket->category = 'support';
            }
            if (in_array($ticket->status, ['resolved', 'closed'], true) && $ticket->resolved_at === null) {
                $ticket->resolved_at = now();
            }
        });
    }

    protected function casts(): array
    {
        return [
            'sla_due_at' => 'datetime',
            'escalated_at' => 'datetime',
            'sla_paused_at' => 'datetime',
            'resolved_at' => 'datetime',
            'escalation_level' => 'integer',
            'sla_paused_seconds' => 'integer',
            'csat_score' => 'integer',
        ];
    }

    public static function nextNumberForOrg(?int $orgId = null): string
    {
        $resolvedOrgId = $orgId ?? TenantContext::id();
        $prefix = 'TKT-';

        if ($resolvedOrgId !== null) {
            $org = TenantContext::organization();
            if (! $org || $org->id !== $resolvedOrgId) {
                $org = Organization::query()->find($resolvedOrgId);
            }
            if ($org && ! empty($org->resolvedModuleSetup()['support']['ticket_prefix'])) {
                $prefix = (string) $org->resolvedModuleSetup()['support']['ticket_prefix'];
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

    public function isSlaAtRisk(): bool
    {
        if (in_array($this->status, ['resolved', 'closed'], true)) {
            return false;
        }

        if ($this->sla_due_at === null) {
            return false;
        }

        return $this->sla_due_at->lte(now()->addHours(self::SLA_RISK_HOURS));
    }

    public function getSlaAtRiskAttribute(): bool
    {
        return $this->isSlaAtRisk();
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignee_id');
    }

    public function resolvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }

    public function replies(): HasMany
    {
        return $this->hasMany(TicketReply::class)
            ->orderBy('created_at')
            ->orderBy('id');
    }

    public function timeEntries(): HasMany
    {
        return $this->hasMany(TicketTimeEntry::class)
            ->orderByDesc('logged_at')
            ->orderByDesc('id');
    }

    public function watchers(): HasMany
    {
        return $this->hasMany(TicketWatcher::class)
            ->orderBy('id');
    }
}
