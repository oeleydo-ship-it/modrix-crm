import React, { useMemo, useState } from 'react';
import {
    Activity,
    AlertTriangle,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Clock,
    DollarSign,
    FileDiff,
    Flag,
    Gauge,
    HeartHandshake,
    Maximize2,
    Minimize2,
    ShieldAlert,
    TrendingUp,
    Wallet,
} from 'lucide-react';
import { Badge, type BadgeVariant } from '@/Components/Badge';
import type { Milestone, Project, Task, TimeEntry, User } from '@/types';

export type ProjectHealthStatus =
    | 'Excellent'
    | 'Healthy'
    | 'Attention Required'
    | 'At Risk';

export interface HealthDimension {
    key:
        | 'budget'
        | 'schedule'
        | 'resource'
        | 'tasks'
        | 'risks'
        | 'issues'
        | 'milestones';
    label: string;
    score: number;
    weight: number;
    detail: string;
}

export interface ProjectHealthResult {
    score: number;
    status: ProjectHealthStatus;
    variant: BadgeVariant;
    dimensions: HealthDimension[];
}

export interface ProjectCommandCenterProps {
    project: Project;
    tasks?: Task[];
    milestones?: Milestone[];
    timeEntries?: TimeEntry[];
    members?: User[];
    hourlyRate?: number;
    openRisksCount?: number;
    openIssuesCount?: number;
    changeRequestsCount?: number;
    csatScore?: number;
    invoicedAmount?: number;
    collectedAmount?: number;
    onSelectKpiTab?: (tab: string) => void;
}

function clamp(val: number, min = 0, max = 100): number {
    return Math.max(min, Math.min(max, Math.round(val)));
}

function formatCurrency(value: number | string | null | undefined): string {
    const num = Number(value ?? 0);
    if (Number.isNaN(num)) return '$0';
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(num);
}

export function computeProjectHealth({
    project,
    tasks,
    milestones,
    timeEntries,
    members = [],
    hourlyRate = 150,
    openRisksCount = 2,
    openIssuesCount = 1,
}: {
    project: Project;
    tasks: Task[];
    milestones: Milestone[];
    timeEntries: TimeEntry[];
    members?: User[];
    hourlyRate?: number;
    openRisksCount?: number;
    openIssuesCount?: number;
}): ProjectHealthResult {
    const topTasks = tasks.filter((t) => !t.parent_task_id);
    const totalTasks = topTasks.length;
    const doneTasks = topTasks.filter((t) => t.status === 'done').length;
    const taskCompletionPct = totalTasks > 0 ? (doneTasks / totalTasks) * 100 : 80;

    const now = Date.now();
    const overdueTasks = topTasks.filter(
        (t) => t.status !== 'done' && t.due_date && new Date(t.due_date).getTime() < now,
    ).length;

    const totalLogged =
        timeEntries.length > 0
            ? timeEntries.reduce((s, te) => s + Number(te.hours || 0), 0)
            : topTasks.reduce((s, t) => s + Number(t.logged_hours || 0), 0);

    const budget = Number(project.budget || 0);
    const spent = totalLogged * hourlyRate;

    // 1. Budget score
    let budgetScore = 92;
    if (budget > 0) {
        const burnRatio = spent / budget;
        if (burnRatio <= 0.75) budgetScore = 96;
        else if (burnRatio <= 0.95) budgetScore = 85;
        else if (burnRatio <= 1.05) budgetScore = 68;
        else budgetScore = clamp(60 - (burnRatio - 1) * 100, 15, 65);
    }

    // 2. Schedule score
    let scheduleScore = 88;
    if (project.start_date && project.due_date) {
        const start = new Date(project.start_date).getTime();
        const due = new Date(project.due_date).getTime();
        if (due > start) {
            const elapsedPct = clamp(((now - start) / (due - start)) * 100, 0, 120);
            const gap = elapsedPct - taskCompletionPct;
            scheduleScore = clamp(95 - Math.max(0, gap) * 0.8 - overdueTasks * 8, 20, 100);
        }
    } else if (overdueTasks > 0) {
        scheduleScore = clamp(90 - overdueTasks * 10, 25, 95);
    }

    // 3. Resource score
    const activeMembers = Math.max(1, members.length || 3);
    const openTasksCount = totalTasks - doneTasks;
    const tasksPerMember = openTasksCount / activeMembers;
    const resourceScore =
        tasksPerMember <= 4 ? 94 : tasksPerMember <= 7 ? 80 : clamp(80 - (tasksPerMember - 7) * 8, 30, 78);

    // 4. Task Completion score
    const tasksScore = totalTasks > 0 ? clamp(taskCompletionPct * 0.65 + 35 - overdueTasks * 5, 25, 100) : 85;

    // 5. Risks score
    const risksScore = clamp(100 - openRisksCount * 11, 20, 100);

    // 6. Issues score
    const issuesScore = clamp(100 - openIssuesCount * 14, 15, 100);

    // 7. Milestones score
    const totalMs = milestones.length;
    const doneMs = milestones.filter((m) => m.completed).length;
    const overdueMs = milestones.filter(
        (m) => !m.completed && m.due_date && new Date(m.due_date).getTime() < now,
    ).length;
    const milestonesScore =
        totalMs > 0
            ? clamp((doneMs / totalMs) * 70 + 30 - overdueMs * 15, 20, 100)
            : 88;

    const dimensions: HealthDimension[] = [
        {
            key: 'budget',
            label: 'Budget',
            score: budgetScore,
            weight: 0.2,
            detail: budget > 0 ? `${Math.round((spent / budget) * 100)}% burned` : 'No cap set',
        },
        {
            key: 'schedule',
            label: 'Schedule',
            score: scheduleScore,
            weight: 0.18,
            detail: overdueTasks > 0 ? `${overdueTasks} overdue` : 'On track',
        },
        {
            key: 'resource',
            label: 'Resource',
            score: resourceScore,
            weight: 0.12,
            detail: `${tasksPerMember.toFixed(1)} open/member`,
        },
        {
            key: 'tasks',
            label: 'Task Completion',
            score: tasksScore,
            weight: 0.18,
            detail: `${doneTasks}/${totalTasks} done`,
        },
        {
            key: 'risks',
            label: 'Risks',
            score: risksScore,
            weight: 0.12,
            detail: `${openRisksCount} open`,
        },
        {
            key: 'issues',
            label: 'Issues',
            score: issuesScore,
            weight: 0.1,
            detail: `${openIssuesCount} open`,
        },
        {
            key: 'milestones',
            label: 'Milestones',
            score: milestonesScore,
            weight: 0.1,
            detail: totalMs > 0 ? `${doneMs}/${totalMs} met` : 'None defined',
        },
    ];

    const weighted = dimensions.reduce((sum, d) => sum + d.score * d.weight, 0);
    const score = clamp(weighted, 0, 100);

    let status: ProjectHealthStatus = 'At Risk';
    let variant: BadgeVariant = 'rose';
    if (score >= 90) {
        status = 'Excellent';
        variant = 'emerald';
    } else if (score >= 75) {
        status = 'Healthy';
        variant = 'sky';
    } else if (score >= 50) {
        status = 'Attention Required';
        variant = 'amber';
    }

    return { score, status, variant, dimensions };
}

const COLLAPSE_STORAGE_KEY = 'modrix_project_health_kpi_collapsed_v1';

export default function ProjectCommandCenter({
    project,
    tasks: tasksProp,
    milestones: milestonesProp,
    timeEntries: timeEntriesProp,
    members = [],
    hourlyRate = 150,
    openRisksCount = 2,
    openIssuesCount = 1,
    changeRequestsCount = 1,
    csatScore = 4.8,
    onSelectKpiTab,
}: ProjectCommandCenterProps) {
    const [healthExpanded, setHealthExpanded] = useState(false);
    const [collapsed, setCollapsed] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        try {
            return window.localStorage.getItem(COLLAPSE_STORAGE_KEY) === '1';
        } catch {
            return false;
        }
    });

    const toggleCollapsed = () => {
        setCollapsed((prev) => {
            const next = !prev;
            try {
                window.localStorage.setItem(
                    COLLAPSE_STORAGE_KEY,
                    next ? '1' : '0',
                );
            } catch {
                // ignore storage errors
            }
            return next;
        });
    };

    const tasks = tasksProp ?? project.tasks ?? [];
    const milestones = milestonesProp ?? project.milestones ?? [];
    const timeEntries = timeEntriesProp ?? project.time_entries ?? [];

    const topTasks = useMemo(() => tasks.filter((t) => !t.parent_task_id), [tasks]);
    const completedTasks = useMemo(
        () => topTasks.filter((t) => t.status === 'done').length,
        [topTasks],
    );
    const completedMilestones = useMemo(
        () => milestones.filter((m) => m.completed).length,
        [milestones],
    );

    const hoursLogged = useMemo(() => {
        if (timeEntries.length > 0) {
            return timeEntries.reduce((s, te) => s + Number(te.hours || 0), 0);
        }
        return topTasks.reduce((s, t) => s + Number(t.logged_hours || 0), 0);
    }, [timeEntries, topTasks]);

    const budget = Number(project.budget || 0);
    const spent = Math.round(hoursLogged * hourlyRate);
    const dealValue = Number(project.deal?.value || 0);
    const revenue = dealValue > 0 ? dealValue : Math.max(budget, Math.round(spent * 1.25));
    const profitMargin = revenue > 0 ? Math.round(((revenue - spent) / revenue) * 100) : 0;

    const health = useMemo(
        () =>
            computeProjectHealth({
                project,
                tasks,
                milestones,
                timeEntries,
                members,
                hourlyRate,
                openRisksCount,
                openIssuesCount,
            }),
        [project, tasks, milestones, timeEntries, members, hourlyRate, openRisksCount, openIssuesCount],
    );

    const healthBarColor =
        health.score >= 90
            ? 'bg-emerald-500'
            : health.score >= 75
              ? 'bg-sky-500'
              : health.score >= 50
                ? 'bg-amber-500'
                : 'bg-rose-500';

    const kpis: {
        id: string;
        label: string;
        value: string;
        sub: string;
        icon: React.ComponentType<{ className?: string }>;
        accent: string;
        tab?: string;
    }[] = [
        {
            id: 'budget',
            label: 'Budget',
            value: formatCurrency(budget),
            sub: `${budget > 0 ? Math.round((spent / budget) * 100) : 0}% utilized`,
            icon: Wallet,
            accent: 'text-indigo-600 dark:text-indigo-400',
            tab: 'finance',
        },
        {
            id: 'spent',
            label: 'Spent',
            value: formatCurrency(spent),
            sub: `@ $${hourlyRate}/hr`,
            icon: DollarSign,
            accent: 'text-slate-700 dark:text-slate-300',
            tab: 'finance',
        },
        {
            id: 'revenue',
            label: 'Revenue',
            value: formatCurrency(revenue),
            sub: dealValue > 0 ? 'Linked deal' : 'Projected',
            icon: TrendingUp,
            accent: 'text-emerald-600 dark:text-emerald-400',
            tab: 'finance',
        },
        {
            id: 'margin',
            label: 'Profit Margin',
            value: `${profitMargin}%`,
            sub: formatCurrency(revenue - spent) + ' net',
            icon: Activity,
            accent: profitMargin >= 30 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400',
            tab: 'finance',
        },
        {
            id: 'hours',
            label: 'Hours Logged',
            value: `${hoursLogged.toFixed(1)}h`,
            sub: `${timeEntries.length} entries`,
            icon: Clock,
            accent: 'text-sky-600 dark:text-sky-400',
            tab: 'tasks',
        },
        {
            id: 'tasks',
            label: 'Tasks Completed',
            value: `${completedTasks}/${topTasks.length}`,
            sub: `${topTasks.length > 0 ? Math.round((completedTasks / topTasks.length) * 100) : 0}% done`,
            icon: CheckCircle2,
            accent: 'text-emerald-600 dark:text-emerald-400',
            tab: 'tasks',
        },
        {
            id: 'milestones',
            label: 'Milestones',
            value: `${completedMilestones}/${milestones.length}`,
            sub: `${milestones.length - completedMilestones} remaining`,
            icon: Flag,
            accent: 'text-violet-600 dark:text-violet-400',
            tab: 'milestones',
        },
        {
            id: 'risks',
            label: 'Open Risks',
            value: String(openRisksCount),
            sub: openRisksCount > 2 ? 'Needs mitigation' : 'Monitored',
            icon: ShieldAlert,
            accent: openRisksCount > 2 ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400',
            tab: 'risks',
        },
        {
            id: 'issues',
            label: 'Open Issues',
            value: String(openIssuesCount),
            sub: openIssuesCount === 0 ? 'All clear' : 'Active triage',
            icon: AlertTriangle,
            accent: openIssuesCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400',
            tab: 'issues',
        },
        {
            id: 'cr',
            label: 'Change Requests',
            value: String(changeRequestsCount),
            sub: 'Scope governance',
            icon: FileDiff,
            accent: 'text-indigo-600 dark:text-indigo-400',
            tab: 'risks',
        },
        {
            id: 'csat',
            label: 'CSAT',
            value: `${csatScore.toFixed(1)}/5.0`,
            sub: 'Client pulse',
            icon: HeartHandshake,
            accent: 'text-emerald-600 dark:text-emerald-400',
            tab: 'overview',
        },
    ];

    return (
        <section className="space-y-3">
            {/* Compact Collapsed Bar vs Full Health Engine + KPI Grid */}
            {collapsed ? (
                <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                            <Gauge className="h-3.5 w-3.5" />
                        </div>
                        <span className="font-semibold uppercase tracking-wider text-[11px] text-slate-500 dark:text-slate-400">
                            Health
                        </span>
                        <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                            {health.score}/100
                        </span>
                        <Badge variant={health.variant} dot size="sm">
                            {health.status}
                        </Badge>

                        <div className="hidden items-center gap-3 border-l border-slate-200 pl-3 text-[11.5px] text-slate-600 md:flex dark:border-slate-800 dark:text-slate-300">
                            <span>
                                Budget:{' '}
                                <strong className="text-slate-900 dark:text-white">
                                    {formatCurrency(budget)}
                                </strong>
                            </span>
                            <span>•</span>
                            <span>
                                Hours:{' '}
                                <strong className="text-slate-900 dark:text-white">
                                    {hoursLogged.toFixed(1)}h
                                </strong>
                            </span>
                            <span>•</span>
                            <span>
                                Tasks:{' '}
                                <strong className="text-slate-900 dark:text-white">
                                    {completedTasks}/{topTasks.length}
                                </strong>
                            </span>
                            <span>•</span>
                            <span>
                                Risks:{' '}
                                <strong className="text-slate-900 dark:text-white">
                                    {openRisksCount}
                                </strong>
                            </span>
                            <span>•</span>
                            <span>
                                Issues:{' '}
                                <strong className="text-slate-900 dark:text-white">
                                    {openIssuesCount}
                                </strong>
                            </span>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={toggleCollapsed}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        title="Expand Project Health Engine & KPI Cards"
                    >
                        <Maximize2 className="h-3.5 w-3.5" />
                        Expand KPIs
                    </button>
                </div>
            ) : (
                <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                                <Gauge className="h-5 w-5" />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        Project Health Engine
                                    </span>
                                    <Badge
                                        variant={health.variant}
                                        dot
                                        size="sm"
                                    >
                                        {health.status}
                                    </Badge>
                                </div>
                                <div className="mt-0.5 flex items-baseline gap-2">
                                    <span className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                                        {health.score}
                                    </span>
                                    <span className="text-xs text-slate-500 dark:text-slate-400">
                                        / 100 composite score across 7 PMO dimensions
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <div className="w-40 sm:w-52">
                                <div className="mb-1 flex justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                    <span>Health Index</span>
                                    <span>{health.score}%</span>
                                </div>
                                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                    <div
                                        className={`h-full rounded-full transition-all duration-300 ${healthBarColor}`}
                                        style={{ width: `${health.score}%` }}
                                    />
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() =>
                                    setHealthExpanded((prev) => !prev)
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                                {healthExpanded ? (
                                    <>
                                        Hide Breakdown{' '}
                                        <ChevronUp className="h-3.5 w-3.5" />
                                    </>
                                ) : (
                                    <>
                                        Health Breakdown{' '}
                                        <ChevronDown className="h-3.5 w-3.5" />
                                    </>
                                )}
                            </button>
                            <button
                                type="button"
                                onClick={toggleCollapsed}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                                title="Collapse Project Health Engine & KPI Cards for more workspace room"
                            >
                                <Minimize2 className="h-3.5 w-3.5" />
                                Collapse
                            </button>
                        </div>
                    </div>

                    {healthExpanded && (
                        <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3 sm:grid-cols-4 lg:grid-cols-7 dark:border-slate-800">
                            {health.dimensions.map((dim) => {
                                const barColor =
                                    dim.score >= 90
                                        ? 'bg-emerald-500'
                                        : dim.score >= 75
                                          ? 'bg-sky-500'
                                          : dim.score >= 50
                                            ? 'bg-amber-500'
                                            : 'bg-rose-500';
                                return (
                                    <div
                                        key={dim.key}
                                        className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/40"
                                    >
                                        <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                            <span className="truncate">
                                                {dim.label}
                                            </span>
                                            <span className="font-semibold text-slate-900 dark:text-white">
                                                {dim.score}
                                            </span>
                                        </div>
                                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                                            <div
                                                className={`h-full rounded-full ${barColor}`}
                                                style={{
                                                    width: `${dim.score}%`,
                                                }}
                                            />
                                        </div>
                                        <div className="mt-1 truncate text-[10px] text-slate-500 dark:text-slate-400">
                                            {dim.detail}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* 11 Financial/Delivery KPI Cards + Health makes 12 Summary KPIs */}
                    <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                        {kpis.map((kpi) => {
                            const Icon = kpi.icon;
                            return (
                                <button
                                    key={kpi.id}
                                    type="button"
                                    onClick={() =>
                                        kpi.tab && onSelectKpiTab?.(kpi.tab)
                                    }
                                    className="group flex flex-col justify-between rounded-lg border border-slate-200/70 bg-slate-50/50 p-3 text-left transition hover:border-indigo-300 hover:bg-white dark:border-slate-800 dark:bg-slate-800/30 dark:hover:border-indigo-500/40 dark:hover:bg-slate-800/60"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                            {kpi.label}
                                        </span>
                                        <Icon
                                            className={`h-3.5 w-3.5 shrink-0 ${kpi.accent}`}
                                        />
                                    </div>
                                    <div className="mt-1.5 text-base font-bold tracking-tight text-slate-900 dark:text-white">
                                        {kpi.value}
                                    </div>
                                    <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                                        {kpi.sub}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}
        </section>
    );
}
