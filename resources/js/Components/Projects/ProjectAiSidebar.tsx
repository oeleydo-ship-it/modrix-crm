import React, { useMemo, useState } from 'react';
import {
    Activity as ActivityIcon,
    AlertTriangle,
    Bell,
    Bot,
    CheckCircle2,
    Clock,
    DollarSign,
    Flag,
    Send,
    ShieldAlert,
    Sparkles,
    X,
} from 'lucide-react';
import { Badge } from '@/Components/Badge';
import type { Activity, Milestone, Project, Task, TimeEntry, User } from '@/types';

export interface ProjectAiSidebarProps {
    project: Project;
    tasks?: Task[];
    milestones?: Milestone[];
    timeEntries?: TimeEntry[];
    activities?: Activity[];
    members?: User[];
    hourlyRate?: number;
    onAskAiPrompt?: (prompt: string) => void;
    onClose?: () => void;
}

const QUICK_PROMPTS = [
    'What is overdue?',
    'Which milestone is at risk?',
    'Budget forecast?',
    'Overloaded resources?',
    'Profitability forecast?',
] as const;

type QuickPrompt = (typeof QUICK_PROMPTS)[number];

function formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(value);
}

function formatDate(dateStr: string | null | undefined): string {
    if (!dateStr) return 'No date';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default function ProjectAiSidebar({
    project,
    tasks: tasksProp,
    milestones: milestonesProp,
    timeEntries: timeEntriesProp,
    activities: activitiesProp,
    members = [],
    hourlyRate = 150,
    onAskAiPrompt,
    onClose,
}: ProjectAiSidebarProps) {
    const tasks = tasksProp ?? project.tasks ?? [];
    const milestones = milestonesProp ?? project.milestones ?? [];
    const timeEntries = timeEntriesProp ?? project.time_entries ?? [];
    const activities = activitiesProp ?? project.activities ?? [];

    const [selectedPrompt, setSelectedPrompt] = useState<QuickPrompt | null>(null);
    const [clientNotified, setClientNotified] = useState(false);

    const now = Date.now();
    const topTasks = useMemo(() => tasks.filter((t) => !t.parent_task_id), [tasks]);

    const overdueTasks = useMemo(
        () =>
            topTasks.filter(
                (t) => t.status !== 'done' && t.due_date && new Date(t.due_date).getTime() < now,
            ),
        [topTasks, now],
    );

    const upcomingMilestones = useMemo(
        () =>
            [...milestones]
                .filter((m) => !m.completed)
                .sort((a, b) => {
                    const ta = a.due_date ? new Date(a.due_date).getTime() : Number.MAX_SAFE_INTEGER;
                    const tb = b.due_date ? new Date(b.due_date).getTime() : Number.MAX_SAFE_INTEGER;
                    return ta - tb;
                })
                .slice(0, 4),
        [milestones],
    );

    const totalHours = useMemo(() => {
        if (timeEntries.length > 0) {
            return timeEntries.reduce((s, te) => s + Number(te.hours || 0), 0);
        }
        return topTasks.reduce((s, t) => s + Number(t.logged_hours || 0), 0);
    }, [timeEntries, topTasks]);

    const budget = Number(project.budget || 0);
    const spent = Math.round(totalHours * hourlyRate);
    const burnPct = budget > 0 ? Math.round((spent / budget) * 100) : 0;
    const revenue = Number(project.deal?.value || 0) || Math.max(budget, Math.round(spent * 1.25));
    const marginPct = revenue > 0 ? Math.round(((revenue - spent) / revenue) * 100) : 0;

    const overloadedMembers = useMemo(() => {
        return members.filter((m) => {
            const openCount = topTasks.filter(
                (t) => t.assignee_id === m.id && t.status !== 'done',
            ).length;
            return openCount >= 6;
        });
    }, [members, topTasks]);

    const promptAnswer = useMemo(() => {
        if (!selectedPrompt) return null;
        switch (selectedPrompt) {
            case 'What is overdue?':
                return overdueTasks.length > 0
                    ? `${overdueTasks.length} task(s) are past due: ${overdueTasks
                          .slice(0, 3)
                          .map((t) => t.title)
                          .join(', ')}.`
                    : 'All active tasks are currently within their due dates.';
            case 'Which milestone is at risk?': {
                const atRisk = upcomingMilestones.find(
                    (m) => m.due_date && new Date(m.due_date).getTime() < now + 7 * 86400000,
                );
                return atRisk
                    ? `"${atRisk.title}" (due ${formatDate(atRisk.due_date)}) needs immediate attention.`
                    : 'No upcoming milestones are within a 7-day risk window.';
            }
            case 'Budget forecast?':
                return budget > 0
                    ? `${formatCurrency(spent)} spent of ${formatCurrency(budget)} (${burnPct}% burned). Remaining: ${formatCurrency(Math.max(0, budget - spent))}.`
                    : `No budget cap set; ${formatCurrency(spent)} accrued across ${totalHours.toFixed(1)}h.`;
            case 'Overloaded resources?':
                return overloadedMembers.length > 0
                    ? `${overloadedMembers.map((m) => m.name).join(', ')} ha${overloadedMembers.length > 1 ? 've' : 's'} 6+ concurrent open tasks.`
                    : 'Workload is balanced across all assigned team members.';
            case 'Profitability forecast?':
                return `Projected revenue ${formatCurrency(revenue)} vs. ${formatCurrency(spent)} cost yields a ${marginPct}% margin (${formatCurrency(revenue - spent)} net).`;
        }
    }, [
        selectedPrompt,
        overdueTasks,
        upcomingMilestones,
        now,
        budget,
        spent,
        burnPct,
        totalHours,
        overloadedMembers,
        revenue,
        marginPct,
    ]);

    const handlePromptClick = (prompt: QuickPrompt) => {
        setSelectedPrompt(prompt);
        onAskAiPrompt?.(prompt);
    };

    return (
        <aside className="flex w-full flex-col gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                        <Bot className="h-4 w-4" />
                    </div>
                    <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                            AI Project Manager
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Live delivery intelligence
                        </p>
                    </div>
                </div>
                {onClose && (
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                        aria-label="Close AI sidebar"
                    >
                        <X className="h-4 w-4" />
                    </button>
                )}
            </div>

            {/* Quick Prompts */}
            <div>
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                    Quick Prompts
                </div>
                <div className="flex flex-wrap gap-1.5">
                    {QUICK_PROMPTS.map((prompt) => (
                        <button
                            key={prompt}
                            type="button"
                            onClick={() => handlePromptClick(prompt)}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                                selectedPrompt === prompt
                                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-200'
                                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300'
                            }`}
                        >
                            {prompt}
                        </button>
                    ))}
                </div>
                {promptAnswer && (
                    <div className="mt-2.5 rounded-lg border border-indigo-200 bg-indigo-50/70 p-2.5 text-xs text-slate-800 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-slate-200">
                        <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                            {selectedPrompt}
                        </div>
                        {promptAnswer}
                    </div>
                )}
            </div>

            {/* Risk & Budget Alerts */}
            <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Risk & Budget Alerts
                </div>
                {overdueTasks.length > 0 && (
                    <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50/70 p-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                            <strong>{overdueTasks.length} overdue</strong> task(s) impacting schedule.
                        </span>
                    </div>
                )}
                <div
                    className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs ${
                        burnPct >= 90
                            ? 'border-amber-200 bg-amber-50/70 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200'
                            : 'border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'
                    }`}
                >
                    <DollarSign className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                        Budget burn at <strong>{burnPct}%</strong> ({formatCurrency(spent)}).
                    </span>
                </div>
            </div>

            {/* Upcoming Milestones */}
            <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <span>Upcoming Milestones</span>
                    <Flag className="h-3 w-3" />
                </div>
                {upcomingMilestones.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        All milestones completed.
                    </p>
                ) : (
                    <div className="space-y-1.5">
                        {upcomingMilestones.map((m) => {
                            const isLate = m.due_date && new Date(m.due_date).getTime() < now;
                            return (
                                <div
                                    key={m.id}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/60 px-2.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                                >
                                    <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                                        {m.title}
                                    </span>
                                    <Badge variant={isLate ? 'rose' : 'sky'} size="sm">
                                        {formatDate(m.due_date)}
                                    </Badge>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Recent Activity */}
            <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <span>Recent Activity</span>
                    <ActivityIcon className="h-3 w-3" />
                </div>
                {activities.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        No recent activity logged.
                    </p>
                ) : (
                    <div className="space-y-2">
                        {activities.slice(0, 4).map((act) => (
                            <div
                                key={act.id}
                                className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300"
                            >
                                <Clock className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                                <div className="min-w-0">
                                    <div className="truncate font-medium text-slate-800 dark:text-slate-200">
                                        {act.subject}
                                    </div>
                                    <div className="text-[10px] text-slate-400">
                                        {act.actor?.name ?? 'System'} · {formatDate(act.created_at)}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Client Notifications */}
            <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <span>Client Notifications</span>
                    <Bell className="h-3 w-3" />
                </div>
                <div className="rounded-lg border border-slate-200/70 bg-slate-50/70 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="text-slate-700 dark:text-slate-200">
                        {project.company?.name
                            ? `Client Portal sync active for ${project.company.name}.`
                            : 'Client Portal progress digest ready.'}
                    </div>
                    <button
                        type="button"
                        onClick={() => setClientNotified(true)}
                        className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
                    >
                        {clientNotified ? (
                            <>
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                Progress Digest Queued
                            </>
                        ) : (
                            <>
                                <Send className="h-3.5 w-3.5" />
                                Send Client Status Update
                            </>
                        )}
                    </button>
                </div>
            </div>
        </aside>
    );
}
