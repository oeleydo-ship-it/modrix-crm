<?php

namespace App\Http\Controllers;

use App\Models\Contact;
use App\Models\Deal;
use App\Models\Project;
use App\Models\Task;
use App\Support\TenantContext;
use Carbon\CarbonPeriod;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportController extends Controller
{
    private const STAGES = ['lead', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];

    private const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'customer', 'churned'];

    public function index(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        [$from, $to, $preset] = $this->resolveDateRange($request);

        $deals = Deal::query()
            ->with(['company:id,name', 'owner:id,name,avatar_color,title'])
            ->get([
                'id',
                'org_id',
                'company_id',
                'owner_id',
                'title',
                'value',
                'stage',
                'probability',
                'expected_close_date',
                'created_at',
                'updated_at',
            ]);

        $contacts = Contact::query()
            ->get(['id', 'org_id', 'lead_status', 'lead_score', 'tags', 'created_at']);

        $projects = Project::query()
            ->with([
                'company:id,name',
                'tasks:id,project_id,estimated_hours,logged_hours',
                'timeEntries:id,project_id,hours,logged_at',
            ])
            ->orderBy('name')
            ->get(['id', 'org_id', 'company_id', 'name', 'status', 'budget']);

        $tasks = Task::query()
            ->get(['id', 'org_id', 'project_id', 'status', 'created_at', 'updated_at']);

        $members = $org->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color', 'users.title']);

        $inRange = static function (?Carbon $dt) use ($from, $to): bool {
            if (! $dt) {
                return false;
            }

            return $dt->betweenIncluded($from, $to);
        };

        // 1. Revenue Won per Month (12-month window ending at $to, or month range)
        $monthEnd = $to->copy()->startOfMonth();
        $monthStart = $from->copy()->startOfMonth();
        if ($monthStart->diffInMonths($monthEnd) < 11 && $preset === '12m') {
            $monthStart = $monthEnd->copy()->subMonths(11);
        }

        $wonDealsInRange = $deals->filter(function (Deal $deal) use ($inRange) {
            if ($deal->stage !== 'won') {
                return false;
            }
            $refDate = $deal->expected_close_date ?? $deal->updated_at ?? $deal->created_at;

            return $inRange($refDate);
        });

        $revenueBuckets = [];
        foreach (CarbonPeriod::create($monthStart, '1 month', $monthEnd) as $month) {
            $key = $month->format('Y-m');
            $revenueBuckets[$key] = [
                'month' => $key,
                'label' => $month->format('M Y'),
                'revenue' => 0.0,
                'deals_count' => 0,
            ];
        }

        foreach ($wonDealsInRange as $deal) {
            $refDate = $deal->expected_close_date ?? $deal->updated_at ?? $deal->created_at;
            if (! $refDate) {
                continue;
            }
            $key = $refDate->format('Y-m');
            if (isset($revenueBuckets[$key])) {
                $revenueBuckets[$key]['revenue'] += (float) $deal->value;
                $revenueBuckets[$key]['deals_count']++;
            }
        }
        $revenueByMonth = array_values(array_map(static function (array $row) {
            $row['revenue'] = round($row['revenue'], 2);

            return $row;
        }, $revenueBuckets));

        // 2. Pipeline Forecast by Expected Close Month (weighted vs total)
        $openDeals = $deals->whereNotIn('stage', ['won', 'lost']);
        $forecastStart = now()->startOfMonth();
        $forecastEnd = now()->addMonths(5)->endOfMonth();
        if ($request->filled('from') || $request->filled('to')) {
            $forecastStart = $from->copy()->startOfMonth();
            $forecastEnd = $to->copy()->endOfMonth()->max(now()->addMonths(3)->endOfMonth());
        }

        $forecastBuckets = [];
        foreach (CarbonPeriod::create($forecastStart, '1 month', $forecastEnd) as $month) {
            $key = $month->format('Y-m');
            $forecastBuckets[$key] = [
                'month' => $key,
                'label' => $month->format('M Y'),
                'weighted' => 0.0,
                'unweighted' => 0.0,
                'deals_count' => 0,
            ];
        }

        $unscheduledWeighted = 0.0;
        $unscheduledUnweighted = 0.0;
        $unscheduledCount = 0;

        foreach ($openDeals as $deal) {
            $val = (float) $deal->value;
            $weighted = $val * (((int) $deal->probability) / 100);
            if ($deal->expected_close_date) {
                $key = $deal->expected_close_date->format('Y-m');
                if (isset($forecastBuckets[$key])) {
                    $forecastBuckets[$key]['weighted'] += $weighted;
                    $forecastBuckets[$key]['unweighted'] += $val;
                    $forecastBuckets[$key]['deals_count']++;
                }
            } else {
                $unscheduledWeighted += $weighted;
                $unscheduledUnweighted += $val;
                $unscheduledCount++;
            }
        }

        $pipelineForecast = array_values(array_map(static function (array $row) {
            $row['weighted'] = round($row['weighted'], 2);
            $row['unweighted'] = round($row['unweighted'], 2);

            return $row;
        }, $forecastBuckets));

        if ($unscheduledCount > 0) {
            $pipelineForecast[] = [
                'month' => 'unscheduled',
                'label' => 'Unscheduled',
                'weighted' => round($unscheduledWeighted, 2),
                'unweighted' => round($unscheduledUnweighted, 2),
                'deals_count' => $unscheduledCount,
            ];
        }

        // 3. Win/Loss Rate by Owner (Team Leaderboard)
        $dealsInRange = $deals->filter(function (Deal $deal) use ($inRange) {
            $refDate = $deal->expected_close_date ?? $deal->created_at;

            return $inRange($refDate) || $inRange($deal->created_at);
        });

        $winLossByOwner = $members->map(function ($member) use ($dealsInRange) {
            $ownerDeals = $dealsInRange->where('owner_id', $member->id);
            $won = $ownerDeals->where('stage', 'won');
            $lost = $ownerDeals->where('stage', 'lost');
            $open = $ownerDeals->whereNotIn('stage', ['won', 'lost']);
            $closedCount = $won->count() + $lost->count();

            $wonValue = (float) $won->sum('value');
            $pipelineValue = (float) $open->sum('value');
            $weightedValue = (float) $open->sum(
                fn (Deal $d) => (float) $d->value * (((int) $d->probability) / 100)
            );

            return [
                'owner_id' => $member->id,
                'owner_name' => $member->name,
                'avatar_color' => $member->avatar_color,
                'title' => $member->title,
                'total_deals' => $ownerDeals->count(),
                'open_deals' => $open->count(),
                'won_deals' => $won->count(),
                'lost_deals' => $lost->count(),
                'won_value' => round($wonValue, 2),
                'pipeline_value' => round($pipelineValue, 2),
                'weighted_value' => round($weightedValue, 2),
                'win_rate' => $closedCount > 0 ? round(($won->count() / $closedCount) * 100, 1) : 0.0,
            ];
        })->sortByDesc('won_value')->values()->all();

        // 4. Deal Velocity (avg days per stage / cycle)
        $dealVelocity = collect(self::STAGES)->map(function (string $stage) use ($dealsInRange) {
            $stageDeals = $dealsInRange->where('stage', $stage);
            $count = $stageDeals->count();
            $totalVal = (float) $stageDeals->sum('value');

            $avgDays = $count > 0
                ? round($stageDeals->avg(function (Deal $deal) use ($stage) {
                    $start = $deal->created_at ?? now();
                    $end = in_array($stage, ['won', 'lost'], true)
                        ? ($deal->updated_at ?? now())
                        : now();

                    return max(0, $start->diffInDays($end));
                }), 1)
                : 0.0;

            return [
                'stage' => $stage,
                'label' => ucfirst($stage),
                'count' => $count,
                'total_value' => round($totalVal, 2),
                'avg_value' => $count > 0 ? round($totalVal / $count, 2) : 0.0,
                'avg_days' => $avgDays,
            ];
        })->values()->all();

        $closedDealsInRange = $dealsInRange->whereIn('stage', ['won', 'lost']);
        $avgCycleDays = $closedDealsInRange->isNotEmpty()
            ? round($closedDealsInRange->avg(function (Deal $deal) {
                $start = $deal->created_at ?? now();
                $end = $deal->updated_at ?? now();

                return max(0, $start->diffInDays($end));
            }), 1)
            : 0.0;

        // 5. Lead Source / Status Funnel
        $contactsInRange = $contacts->filter(fn (Contact $c) => $inRange($c->created_at));
        $totalContacts = $contactsInRange->count();
        $leadFunnel = collect(self::LEAD_STATUSES)->map(function (string $status) use ($contactsInRange, $totalContacts) {
            $subset = $contactsInRange->where('lead_status', $status);
            $count = $subset->count();

            return [
                'status' => $status,
                'label' => ucfirst($status),
                'count' => $count,
                'percentage' => $totalContacts > 0 ? round(($count / $totalContacts) * 100, 1) : 0.0,
                'avg_score' => $count > 0 ? round((float) $subset->avg('lead_score'), 1) : 0.0,
            ];
        })->values()->all();

        $tagCounts = [];
        foreach ($contactsInRange as $contact) {
            foreach ((array) ($contact->tags ?? []) as $tag) {
                $normalized = trim((string) $tag);
                if ($normalized === '') {
                    continue;
                }
                $tagCounts[$normalized] = ($tagCounts[$normalized] ?? 0) + 1;
            }
        }
        arsort($tagCounts);
        $leadSources = collect(array_slice($tagCounts, 0, 8, true))
            ->map(fn (int $count, string $tag) => [
                'source' => $tag,
                'count' => $count,
                'percentage' => $totalContacts > 0 ? round(($count / $totalContacts) * 100, 1) : 0.0,
            ])
            ->values()
            ->all();

        // 6. Project Hours Logged vs Estimated per Project
        $projectHours = $projects->map(function (Project $project) use ($inRange) {
            $estimated = (float) $project->tasks->sum('estimated_hours');
            $entriesInRange = $project->timeEntries->filter(fn ($entry) => $inRange($entry->logged_at ?? $entry->created_at));
            $loggedEntries = (float) $entriesInRange->sum('hours');
            $loggedTasks = (float) $project->tasks->sum('logged_hours');
            $logged = $loggedEntries > 0 ? $loggedEntries : $loggedTasks;

            return [
                'project_id' => $project->id,
                'project_name' => $project->name,
                'company_name' => $project->company?->name,
                'status' => $project->status,
                'estimated_hours' => round($estimated, 2),
                'logged_hours' => round($logged, 2),
                'utilization' => $estimated > 0 ? round(($logged / $estimated) * 100, 1) : 0.0,
            ];
        })->values()->all();

        // 7. Task Completion Trend
        $useWeekly = $from->diffInDays($to) <= 90;
        $trendBuckets = [];

        if ($useWeekly) {
            $cursor = $from->copy()->startOfWeek();
            $endCursor = $to->copy()->endOfWeek();
            while ($cursor->lte($endCursor)) {
                $key = $cursor->format('o-W');
                $trendBuckets[$key] = [
                    'period' => $key,
                    'label' => $cursor->format('M d'),
                    'completed' => 0,
                    'created' => 0,
                ];
                $cursor->addWeek();
            }
        } else {
            foreach (CarbonPeriod::create($monthStart, '1 month', $monthEnd) as $month) {
                $key = $month->format('Y-m');
                $trendBuckets[$key] = [
                    'period' => $key,
                    'label' => $month->format('M Y'),
                    'completed' => 0,
                    'created' => 0,
                ];
            }
        }

        foreach ($tasks as $task) {
            if ($task->created_at && $inRange($task->created_at)) {
                $key = $useWeekly ? $task->created_at->format('o-W') : $task->created_at->format('Y-m');
                if (isset($trendBuckets[$key])) {
                    $trendBuckets[$key]['created']++;
                }
            }
            if ($task->status === 'done') {
                $doneAt = $task->updated_at ?? $task->created_at;
                if ($doneAt && $inRange($doneAt)) {
                    $key = $useWeekly ? $doneAt->format('o-W') : $doneAt->format('Y-m');
                    if (isset($trendBuckets[$key])) {
                        $trendBuckets[$key]['completed']++;
                    }
                }
            }
        }

        $taskCompletionTrend = array_values($trendBuckets);

        // Summary KPIs
        $wonRevenue = (float) $wonDealsInRange->sum('value');
        $weightedForecast = (float) $openDeals->sum(
            fn (Deal $d) => (float) $d->value * (((int) $d->probability) / 100)
        );
        $wonCount = $dealsInRange->where('stage', 'won')->count();
        $lostCount = $dealsInRange->where('stage', 'lost')->count();
        $overallWinRate = ($wonCount + $lostCount) > 0
            ? round(($wonCount / ($wonCount + $lostCount)) * 100, 1)
            : 0.0;
        $totalTasks = $tasks->count();
        $completedTasks = $tasks->where('status', 'done')->count();
        $taskCompletionRate = $totalTasks > 0 ? round(($completedTasks / $totalTasks) * 100, 1) : 0.0;

        return Inertia::render('Reports/Index', [
            'filters' => [
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'preset' => $preset,
            ],
            'summary' => [
                'wonRevenue' => round($wonRevenue, 2),
                'weightedForecast' => round($weightedForecast, 2),
                'winRate' => $overallWinRate,
                'avgCycleDays' => $avgCycleDays,
                'totalContacts' => $totalContacts,
                'taskCompletionRate' => $taskCompletionRate,
                'totalHoursLogged' => round(collect($projectHours)->sum('logged_hours'), 1),
                'totalHoursEstimated' => round(collect($projectHours)->sum('estimated_hours'), 1),
            ],
            'revenueByMonth' => $revenueByMonth,
            'pipelineForecast' => $pipelineForecast,
            'winLossByOwner' => $winLossByOwner,
            'dealVelocity' => $dealVelocity,
            'leadFunnel' => $leadFunnel,
            'leadSources' => $leadSources,
            'projectHours' => $projectHours,
            'taskCompletionTrend' => $taskCompletionTrend,
        ]);
    }

    public function export(Request $request): StreamedResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $validated = $request->validate([
            'type' => ['nullable', 'in:deals,revenue'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'preset' => ['nullable', 'string', 'in:30d,90d,6m,12m,ytd,all'],
        ]);

        $type = $validated['type'] ?? 'deals';
        [$from, $to] = $this->resolveDateRange($request);

        $deals = Deal::query()
            ->with(['company:id,name', 'contact:id,name', 'owner:id,name'])
            ->orderByDesc('id')
            ->get();

        $filename = sprintf('modrix-%s-report-%s.csv', $type, now()->format('Y-m-d'));

        return response()->streamDownload(function () use ($type, $deals, $from, $to): void {
            $handle = fopen('php://output', 'w');
            if ($handle === false) {
                return;
            }

            if ($type === 'revenue') {
                fputcsv($handle, [
                    'Month',
                    'Won Deals Count',
                    'Won Revenue',
                    'Open Pipeline Deals',
                    'Open Pipeline Value',
                    'Weighted Forecast',
                ]);

                $monthStart = $from->copy()->startOfMonth();
                $monthEnd = $to->copy()->startOfMonth()->max(now()->addMonths(3)->startOfMonth());

                foreach (CarbonPeriod::create($monthStart, '1 month', $monthEnd) as $month) {
                    $ym = $month->format('Y-m');
                    $wonInMonth = $deals->filter(function (Deal $deal) use ($ym) {
                        if ($deal->stage !== 'won') {
                            return false;
                        }
                        $ref = $deal->expected_close_date ?? $deal->updated_at ?? $deal->created_at;

                        return $ref && $ref->format('Y-m') === $ym;
                    });
                    $openInMonth = $deals->filter(function (Deal $deal) use ($ym) {
                        if (in_array($deal->stage, ['won', 'lost'], true)) {
                            return false;
                        }

                        return $deal->expected_close_date && $deal->expected_close_date->format('Y-m') === $ym;
                    });

                    $weighted = (float) $openInMonth->sum(
                        fn (Deal $d) => (float) $d->value * (((int) $d->probability) / 100)
                    );

                    fputcsv($handle, [
                        $month->format('Y-m'),
                        $wonInMonth->count(),
                        number_format((float) $wonInMonth->sum('value'), 2, '.', ''),
                        $openInMonth->count(),
                        number_format((float) $openInMonth->sum('value'), 2, '.', ''),
                        number_format($weighted, 2, '.', ''),
                    ]);
                }
            } else {
                fputcsv($handle, [
                    'ID',
                    'Title',
                    'Company',
                    'Contact',
                    'Owner',
                    'Stage',
                    'Value',
                    'Probability (%)',
                    'Weighted Value',
                    'AI Win Score',
                    'Expected Close Date',
                    'Created At',
                ]);

                foreach ($deals as $deal) {
                    $refDate = $deal->expected_close_date ?? $deal->created_at;
                    if ($refDate && ! $refDate->betweenIncluded($from, $to) && ($deal->created_at && ! $deal->created_at->betweenIncluded($from, $to))) {
                        continue;
                    }

                    $weighted = (float) $deal->value * (((int) $deal->probability) / 100);
                    fputcsv($handle, [
                        $deal->id,
                        $deal->title,
                        $deal->company?->name ?? '',
                        $deal->contact?->name ?? '',
                        $deal->owner?->name ?? '',
                        $deal->stage,
                        number_format((float) $deal->value, 2, '.', ''),
                        $deal->probability,
                        number_format($weighted, 2, '.', ''),
                        $deal->ai_win_score ?? '',
                        $deal->expected_close_date?->toDateString() ?? '',
                        $deal->created_at?->toDateString() ?? '',
                    ]);
                }
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * @return array{0: Carbon, 1: Carbon, 2: string}
     */
    private function resolveDateRange(Request $request): array
    {
        $preset = (string) $request->query('preset', '');
        $rawFrom = $request->query('from');
        $rawTo = $request->query('to');

        if (is_string($rawFrom) && $rawFrom !== '' && is_string($rawTo) && $rawTo !== '') {
            $from = Carbon::parse($rawFrom)->startOfDay();
            $to = Carbon::parse($rawTo)->endOfDay();
            if ($from->gt($to)) {
                [$from, $to] = [$to->copy()->startOfDay(), $from->copy()->endOfDay()];
            }

            return [$from, $to, $preset !== '' ? $preset : 'custom'];
        }

        $to = now()->endOfMonth();
        $from = match ($preset) {
            '30d' => now()->subDays(29)->startOfDay(),
            '90d' => now()->subDays(89)->startOfDay(),
            '6m' => now()->subMonths(5)->startOfMonth(),
            'ytd' => now()->startOfYear(),
            'all' => now()->subYears(5)->startOfYear(),
            default => now()->subMonths(11)->startOfMonth(),
        };

        return [$from, $to, $preset !== '' ? $preset : '12m'];
    }
}
