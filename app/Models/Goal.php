<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

class Goal extends Model
{
    use BelongsToOrganization;

    public const METRICS = [
        'revenue_won',
        'deals_won',
        'contacts_created',
        'tasks_completed',
        'invoices_paid',
    ];

    public const STATUSES = [
        'active',
        'completed',
        'missed',
    ];

    protected $fillable = [
        'org_id',
        'owner_id',
        'title',
        'metric',
        'target_value',
        'period_start',
        'period_end',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'target_value' => 'decimal:2',
            'period_start' => 'date',
            'period_end' => 'date',
        ];
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    /**
     * Compute live progress against CRM/Delivery/Billing records within [period_start, period_end].
     *
     * @return array{current: float, target: float, percentage: int, paceStatus: 'on_track'|'at_risk'|'achieved'}
     */
    public function computeProgress(): array
    {
        $start = Carbon::parse($this->period_start)->startOfDay();
        $end = Carbon::parse($this->period_end)->endOfDay();
        $orgId = (int) $this->org_id;
        $ownerId = $this->owner_id !== null ? (int) $this->owner_id : null;

        $current = match ($this->metric) {
            'revenue_won' => (float) $this->wonDealsQuery($orgId, $ownerId, $start, $end)->sum('value'),
            'deals_won' => (float) $this->wonDealsQuery($orgId, $ownerId, $start, $end)->count(),
            'contacts_created' => (float) Contact::withoutGlobalScopes()
                ->where('org_id', $orgId)
                ->when($ownerId !== null, fn ($q) => $q->where('owner_id', $ownerId))
                ->whereBetween('created_at', [$start, $end])
                ->count(),
            'tasks_completed' => (float) Task::withoutGlobalScopes()
                ->where('org_id', $orgId)
                ->where('status', 'done')
                ->when($ownerId !== null, fn ($q) => $q->where('assignee_id', $ownerId))
                ->whereBetween('updated_at', [$start, $end])
                ->count(),
            'invoices_paid' => (float) Invoice::withoutGlobalScopes()
                ->where('org_id', $orgId)
                ->where('status', 'paid')
                ->when($ownerId !== null, function ($q) use ($ownerId) {
                    $q->where(function ($sub) use ($ownerId) {
                        $sub->whereHas('contact', fn ($cq) => $cq->withoutGlobalScopes()->where('owner_id', $ownerId))
                            ->orWhereHas('project', fn ($pq) => $pq->withoutGlobalScopes()->where('owner_id', $ownerId));
                    });
                })
                ->where(function ($q) use ($start, $end) {
                    $q->whereBetween('paid_at', [$start, $end])
                        ->orWhere(function ($sub) use ($start, $end) {
                            $sub->whereNull('paid_at')
                                ->whereBetween('updated_at', [$start, $end]);
                        });
                })
                ->sum('total'),
            default => 0.0,
        };

        $current = round($current, 2);
        $target = round((float) $this->target_value, 2);
        $percentage = $target > 0
            ? (int) min(100, max(0, round(($current / $target) * 100)))
            : ($current > 0 ? 100 : 0);

        return [
            'current' => $current,
            'target' => $target,
            'percentage' => $percentage,
            'paceStatus' => $this->resolvePaceStatus($current, $target, $start, $end),
        ];
    }

    private function wonDealsQuery(int $orgId, ?int $ownerId, Carbon $start, Carbon $end)
    {
        return Deal::withoutGlobalScopes()
            ->where('org_id', $orgId)
            ->where('stage', 'won')
            ->when($ownerId !== null, fn ($q) => $q->where('owner_id', $ownerId))
            ->where(function ($q) use ($start, $end) {
                $q->whereBetween('expected_close_date', [$start->toDateString(), $end->toDateString()])
                    ->orWhere(function ($sub) use ($start, $end) {
                        $sub->whereNull('expected_close_date')
                            ->whereBetween('updated_at', [$start, $end]);
                    });
            });
    }

    /**
     * @return 'on_track'|'at_risk'|'achieved'
     */
    private function resolvePaceStatus(float $current, float $target, Carbon $start, Carbon $end): string
    {
        if (($target > 0 && $current >= $target) || $this->status === 'completed') {
            return 'achieved';
        }

        if ($this->status === 'missed') {
            return 'at_risk';
        }

        $now = now();
        if ($now->lt($start)) {
            return 'on_track';
        }

        if ($now->gt($end)) {
            return 'at_risk';
        }

        $totalSeconds = max(1, $start->diffInSeconds($end));
        $elapsedSeconds = max(0, $start->diffInSeconds($now));
        $expectedRatio = min(1.0, $elapsedSeconds / $totalSeconds);
        $actualRatio = $target > 0 ? ($current / $target) : 0.0;

        if ($expectedRatio <= 0.1 || $actualRatio >= ($expectedRatio * 0.75)) {
            return 'on_track';
        }

        return 'at_risk';
    }
}
