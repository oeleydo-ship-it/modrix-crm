import React from 'react';
import { Link } from '@inertiajs/react';
import {
    AlertTriangle,
    Calendar,
    Clock,
    ExternalLink,
    FileText,
    FolderKanban,
    ShieldAlert,
    Sparkles,
    Users,
    X,
} from 'lucide-react';
import type { PriorityLevel, Project, ProjectStatus, User } from '@/types';
import { openAiCopilot } from '@/Layouts/AppLayout';

export interface ProjectListItem extends Project {
    completed_tasks_count?: number;
    overdue_tasks_count?: number;
    logged_hours_sum?: number | string | null;
}

export interface ProjectIntelligence {
    score: number;
    healthLabel: 'Healthy' | 'At Risk' | 'Delayed';
    taskPct: number;
    budget: number;
    spent: number;
    remaining: number;
    budgetUsedPct: number;
    budgetAlert: boolean;
    openRisks: number;
    criticalRisks: number;
    aiInsight: string;
    nextMilestoneTitle: string;
    nextMilestoneDueLabel: string;
    countdownLabel: string;
    countdownTone: 'ok' | 'soon' | 'overdue';
    tags: string[];
}

export function computeProjectIntelligence(project: ProjectListItem): ProjectIntelligence {
    const totalTasks = Number(project.tasks_count ?? 0);
    const completedTasks = Number(project.completed_tasks_count ?? 0);
    const overdueTasks = Number(project.overdue_tasks_count ?? 0);
    const loggedHours = Number(project.logged_hours_sum ?? 0);
    const budget = Number(project.budget ?? 0);
    const spent = loggedHours * 150;
    const remaining = Math.max(0, budget - spent);
    const budgetUsedPct = budget > 0 ? Math.min(150, Math.round((spent / budget) * 100)) : 0;
    const taskPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    const todayStr = new Date().toISOString().slice(0, 10);
    const isPastDue =
        Boolean(project.due_date) &&
        project.due_date!.slice(0, 10) < todayStr &&
        project.status !== 'completed';

    let score = 88;
    if (project.status === 'completed') {
        score = 96;
    } else {
        if (isPastDue) score -= 28;
        score -= overdueTasks * 8;
        if (budget > 0 && budgetUsedPct > taskPct + 20) score -= 14;
        if (project.status === 'on_hold') score -= 16;
        if (totalTasks > 0 && taskPct >= 60) score += 6;
        score = Math.max(32, Math.min(99, score));
    }

    const healthLabel: 'Healthy' | 'At Risk' | 'Delayed' =
        score >= 80 ? 'Healthy' : score >= 60 ? 'At Risk' : 'Delayed';

    const budgetAlert = budget > 0 && budgetUsedPct > Math.max(25, taskPct + 15);
    const openRisks =
        overdueTasks + (isPastDue ? 2 : 0) + (budgetAlert ? 1 : 0);
    const criticalRisks = isPastDue || overdueTasks >= 2 ? 1 : 0;

    let aiInsight = 'Resource capacity is available for additional tasks.';
    if (budgetAlert) {
        aiInsight = `Budget utilization is ${budgetUsedPct}% while completion is ${taskPct}%.`;
    } else if (isPastDue || overdueTasks > 0) {
        aiInsight = `Current velocity predicts a ${Math.max(3, overdueTasks * 3)}-day schedule delay.`;
    } else if (project.status === 'on_hold') {
        aiInsight = 'Project is on hold; schedule stakeholder alignment review.';
    } else if (taskPct >= 75) {
        aiInsight = 'On track for early delivery; prepare final QA & invoice.';
    }

    const dueMs = project.due_date
        ? new Date(`${project.due_date.slice(0, 10)}T00:00:00`).getTime()
        : null;
    const nowMs = new Date().setHours(0, 0, 0, 0);
    const diffDays = dueMs !== null && !Number.isNaN(dueMs)
        ? Math.ceil((dueMs - nowMs) / 86400000)
        : null;

    let countdownLabel = 'No due date';
    let countdownTone: 'ok' | 'soon' | 'overdue' = 'ok';
    if (project.status === 'completed') {
        countdownLabel = 'Delivered';
        countdownTone = 'ok';
    } else if (diffDays !== null) {
        if (diffDays < 0) {
            countdownLabel = `Overdue by ${Math.abs(diffDays)}d`;
            countdownTone = 'overdue';
        } else if (diffDays <= 10) {
            countdownLabel = `${diffDays}d left`;
            countdownTone = 'soon';
        } else {
            countdownLabel = `${diffDays}d left`;
            countdownTone = 'ok';
        }
    }

    const nextMilestoneTitle =
        taskPct < 35
            ? 'Phase 1: Discovery & UI Sign-off'
            : taskPct < 75
              ? 'User Acceptance Testing'
              : 'Production Deployment';

    const nextMilestoneDueLabel = project.due_date
        ? new Date(`${project.due_date.slice(0, 10)}T00:00:00`).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
          })
        : 'TBD';

    const lowerName = project.name.toLowerCase();
    const tags: string[] = [
        lowerName.includes('website') || lowerName.includes('web')
            ? 'Web Development'
            : lowerName.includes('crm') || lowerName.includes('erp')
              ? 'Enterprise System'
              : 'Delivery',
        project.company ? 'Client Project' : 'Internal',
        budget >= 50000 ? 'Enterprise' : 'Standard',
    ];

    return {
        score,
        healthLabel,
        taskPct,
        budget,
        spent,
        remaining,
        budgetUsedPct,
        budgetAlert,
        openRisks,
        criticalRisks,
        aiInsight,
        nextMilestoneTitle,
        nextMilestoneDueLabel,
        countdownLabel,
        countdownTone,
        tags,
    };
}

export function EnterpriseProjectPanel({
    project,
    onClose,
}: {
    project: ProjectListItem;
    onClose: () => void;
}) {
    const intel = computeProjectIntelligence(project);

    return (
        <aside className="w-full shrink-0 space-y-4 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 shadow-sm xl:w-80">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--crm-border)] pb-3">
                <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--crm-accent)]">
                        Project Snapshot
                    </div>
                    <h3 className="mt-0.5 truncate text-[15px] font-bold text-[var(--crm-text)]">
                        {project.name}
                    </h3>
                    <div className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                        {project.company?.name ?? 'Internal'} · {project.owner?.name ?? 'Unassigned'}
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                    aria-label="Close project panel"
                >
                    <X className="h-4 w-4" />
                </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-[12px]">
                <div className="rounded-lg bg-[var(--crm-surface-muted)]/60 p-2.5">
                    <div className="text-[10.5px] text-[var(--crm-text-muted)]">Health Score</div>
                    <div className="mt-0.5 text-[17px] font-bold tabular-nums text-[var(--crm-text)]">
                        {intel.score}/100
                    </div>
                    <div className="text-[11px] text-[var(--crm-text-muted)]">{intel.healthLabel}</div>
                </div>
                <div className="rounded-lg bg-[var(--crm-surface-muted)]/60 p-2.5">
                    <div className="text-[10.5px] text-[var(--crm-text-muted)]">Progress</div>
                    <div className="mt-0.5 text-[17px] font-bold tabular-nums text-[var(--crm-text)]">
                        {intel.taskPct}%
                    </div>
                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                        {project.completed_tasks_count ?? 0}/{project.tasks_count ?? 0} tasks
                    </div>
                </div>
                <div className="rounded-lg bg-[var(--crm-surface-muted)]/60 p-2.5">
                    <div className="text-[10.5px] text-[var(--crm-text-muted)]">Budget Status</div>
                    <div className="mt-0.5 text-[14px] font-bold tabular-nums text-[var(--crm-text)]">
                        ${intel.spent.toLocaleString()}
                    </div>
                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                        of ${intel.budget.toLocaleString()} ({intel.budgetUsedPct}%)
                    </div>
                </div>
                <div className="rounded-lg bg-[var(--crm-surface-muted)]/60 p-2.5">
                    <div className="text-[10.5px] text-[var(--crm-text-muted)]">Open Risks</div>
                    <div className="mt-0.5 text-[17px] font-bold tabular-nums text-amber-600 dark:text-amber-400">
                        {intel.openRisks}
                    </div>
                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                        {intel.criticalRisks} critical
                    </div>
                </div>
            </div>

            <div className="rounded-lg border border-indigo-200/70 bg-indigo-50/50 p-3 text-[12px] dark:border-indigo-500/25 dark:bg-indigo-950/30">
                <div className="flex items-center gap-1.5 font-semibold text-indigo-700 dark:text-indigo-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    AI Delivery Insight
                </div>
                <p className="mt-1 text-[var(--crm-text)]">{intel.aiInsight}</p>
            </div>

            <div className="rounded-lg border border-[var(--crm-border)] p-3 text-[12px]">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                    Upcoming Milestone
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--crm-text)]">
                        {intel.nextMilestoneTitle}
                    </span>
                    <span className="text-[11px] text-[var(--crm-text-muted)]">
                        {intel.nextMilestoneDueLabel}
                    </span>
                </div>
            </div>

            <div className="space-y-1.5 pt-1">
                <Link
                    href={`/projects/${project.id}`}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-2 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Project Workspace
                </Link>
                <div className="grid grid-cols-2 gap-1.5">
                    <button
                        type="button"
                        onClick={() =>
                            openAiCopilot({
                                type: 'project',
                                id: project.id,
                                label: project.name,
                            })
                        }
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Sparkles className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                        AI Summary
                    </button>
                    <Link
                        href={`/projects/${project.id}`}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Calendar className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        Timeline
                    </Link>
                    <Link
                        href={`/projects/${project.id}`}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Users className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        Team
                    </Link>
                    <Link
                        href={`/projects/${project.id}`}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <FileText className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        Reports &amp; Files
                    </Link>
                </div>
            </div>
        </aside>
    );
}
