import React, { useMemo, useState } from 'react';
import {
    AlertOctagon,
    ArrowRight,
    Briefcase,
    Building2,
    Calendar,
    CheckCircle2,
    Clock,
    DollarSign,
    Download,
    FileCheck2,
    FileText,
    Flag,
    GitBranch,
    Globe,
    Layers,
    Link2,
    Plus,
    Printer,
    Receipt,
    ShieldAlert,
    TrendingUp,
    UserCheck,
    Users,
} from 'lucide-react';
import { Badge, type BadgeVariant } from '@/Components/Badge';
import type { Milestone, Project, Task, TimeEntry, User } from '@/types';

export type PmoModuleTab =
    | 'overview'
    | 'finance'
    | 'resources'
    | 'raid'
    | 'risks'
    | 'issues'
    | 'meetings'
    | 'reports';

export type BillingMode =
    | 'Fixed Price'
    | 'Retainer'
    | 'Milestone'
    | 'T&M'
    | 'Subscription';

export type ChangeRequestStatus =
    | 'Draft'
    | 'Pending Review'
    | 'Approved'
    | 'Implemented'
    | 'Rejected';

export interface RaidItem {
    id: string;
    type: 'risk' | 'assumption' | 'issue' | 'dependency';
    title: string;
    description: string;
    likelihood: number; // 1-5
    impact: number; // 1-5
    score: number; // 1-10
    owner: string;
    status: 'Open' | 'Mitigated' | 'Closed';
    mitigation?: string;
}

export interface ChangeRequestItem {
    id: string;
    title: string;
    requestedBy: string;
    budgetImpact: number;
    scheduleImpactDays: number;
    status: ChangeRequestStatus;
    createdAt: string;
}

export interface ProjectMeeting {
    id: string;
    title: string;
    date: string;
    agenda: string;
    attendees: string[];
    notes: string;
    actionItems: { id: string; text: string; done: boolean; owner?: string }[];
    decisions: string[];
}

export interface ProjectPmoModulesProps {
    activeTab: PmoModuleTab;
    project: Project;
    tasks?: Task[];
    milestones?: Milestone[];
    timeEntries?: TimeEntry[];
    members?: User[];
    hourlyRate?: number;
    billingMode?: BillingMode;
    onBillingModeChange?: (mode: BillingMode) => void;
    onConvertToInvoice?: () => void;
    onNavigateTab?: (tab: string) => void;
}

type ReportType =
    | 'Weekly Status'
    | 'Executive'
    | 'Financial'
    | 'Resource'
    | 'Risk'
    | 'Client Progress';

function formatCurrency(value: number | string | null | undefined): string {
    const num = Number(value ?? 0);
    if (Number.isNaN(num)) return '$0';
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(num);
}

function formatDate(dateStr: string | null | undefined): string {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function ProjectOverviewPanel({
    project,
    tasks = [],
    milestones = [],
    onNavigateTab,
}: {
    project: Project;
    tasks?: Task[];
    milestones?: Milestone[];
    onNavigateTab?: (tab: string) => void;
}) {
    const topTasks = useMemo(() => tasks.filter((t) => !t.parent_task_id), [tasks]);
    const doneTasks = topTasks.filter((t) => t.status === 'done').length;
    const doneMilestones = milestones.filter((m) => m.completed).length;
    const progressPct = topTasks.length > 0 ? Math.round((doneTasks / topTasks.length) * 100) : 0;

    const lifecycleStages: {
        key: string;
        label: string;
        sub: string;
        state: 'completed' | 'active' | 'pending';
        icon: React.ComponentType<{ className?: string }>;
    }[] = [
        {
            key: 'lead',
            label: 'Lead',
            sub: project.company?.name ?? 'Origin Lead',
            state: project.deal || project.company ? 'completed' : 'active',
            icon: Users,
        },
        {
            key: 'deal',
            label: 'Deal',
            sub: project.deal ? project.deal.title : 'Direct Project',
            state: project.deal ? 'completed' : 'active',
            icon: Briefcase,
        },
        {
            key: 'quote',
            label: 'Quote',
            sub: project.budget ? formatCurrency(project.budget) : 'Scoped',
            state: Number(project.budget || 0) > 0 ? 'completed' : 'pending',
            icon: FileText,
        },
        {
            key: 'contract',
            label: 'Contract',
            sub: project.status === 'planning' ? 'Pending Sign-off' : 'Executed',
            state: project.status === 'planning' ? 'active' : 'completed',
            icon: FileCheck2,
        },
        {
            key: 'project',
            label: 'Project',
            sub: project.status.replace('_', ' '),
            state: project.status === 'completed' ? 'completed' : 'active',
            icon: Layers,
        },
        {
            key: 'tasks',
            label: 'Tasks',
            sub: `${doneTasks}/${topTasks.length} done`,
            state:
                topTasks.length > 0 && doneTasks === topTasks.length
                    ? 'completed'
                    : topTasks.length > 0
                      ? 'active'
                      : 'pending',
            icon: CheckCircle2,
        },
        {
            key: 'invoice',
            label: 'Invoice',
            sub: doneMilestones > 0 ? 'Ready to Bill' : 'Scheduled',
            state: doneMilestones > 0 ? 'active' : 'pending',
            icon: Receipt,
        },
        {
            key: 'payment',
            label: 'Payment',
            sub: project.status === 'completed' ? 'Settled' : 'Awaiting',
            state: project.status === 'completed' ? 'completed' : 'pending',
            icon: DollarSign,
        },
        {
            key: 'portal',
            label: 'Client Portal',
            sub: 'Live Visibility',
            state: 'active',
            icon: Globe,
        },
    ];

    return (
        <div className="space-y-4">
            {/* Full Modrix Lifecycle Chain */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            Modrix End-to-End Lifecycle Chain
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Connected CRM-to-Delivery-to-Cash traceability
                        </p>
                    </div>
                    <Badge variant="indigo" size="sm">
                        Unified Pipeline
                    </Badge>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-2">
                    {lifecycleStages.map((stage, idx) => {
                        const Icon = stage.icon;
                        const cardStyle =
                            stage.state === 'completed'
                                ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                                : stage.state === 'active'
                                  ? 'border-indigo-300 bg-indigo-50/70 dark:border-indigo-500/40 dark:bg-indigo-500/10'
                                  : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40';
                        const iconColor =
                            stage.state === 'completed'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : stage.state === 'active'
                                  ? 'text-indigo-600 dark:text-indigo-400'
                                  : 'text-slate-400 dark:text-slate-500';

                        return (
                            <React.Fragment key={stage.key}>
                                <div
                                    className={`min-w-[126px] shrink-0 rounded-lg border p-2.5 ${cardStyle}`}
                                >
                                    <div className="flex items-center justify-between gap-1.5">
                                        <Icon className={`h-4 w-4 ${iconColor}`} />
                                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                            {stage.state}
                                        </span>
                                    </div>
                                    <div className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                                        {stage.label}
                                    </div>
                                    <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                        {stage.sub}
                                    </div>
                                </div>
                                {idx < lifecycleStages.length - 1 && (
                                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600" />
                                )}
                            </React.Fragment>
                        );
                    })}
                </div>
            </div>

            {/* Project Charter & Delivery Snapshot */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Project Charter & Scope
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        {project.description ||
                            'No formal charter description recorded yet. Update project details to document executive scope, deliverables, and acceptance criteria.'}
                    </p>

                    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4 dark:border-slate-800">
                        <div>
                            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Client
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                                {project.company?.name ?? 'Internal'}
                            </div>
                        </div>
                        <div>
                            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Project Manager
                            </div>
                            <div className="mt-0.5 text-xs font-semibold text-slate-900 dark:text-white">
                                {project.owner?.name ?? 'Unassigned'}
                            </div>
                        </div>
                        <div>
                            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Start Date
                            </div>
                            <div className="mt-0.5 text-xs font-semibold text-slate-900 dark:text-white">
                                {formatDate(project.start_date)}
                            </div>
                        </div>
                        <div>
                            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Target Due
                            </div>
                            <div className="mt-0.5 text-xs font-semibold text-slate-900 dark:text-white">
                                {formatDate(project.due_date)}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Delivery Progress
                    </h3>
                    <div className="mt-3">
                        <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                            <span>Overall Completion</span>
                            <span className="font-bold text-slate-900 dark:text-white">
                                {progressPct}%
                            </span>
                        </div>
                        <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                                className="h-full rounded-full bg-indigo-600 transition-all"
                                style={{ width: `${progressPct}%` }}
                            />
                        </div>
                    </div>

                    <div className="mt-4 space-y-2">
                        <button
                            type="button"
                            onClick={() => onNavigateTab?.('tasks')}
                            className="flex w-full items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-200"
                        >
                            <span>Tasks Completed</span>
                            <span className="font-semibold">
                                {doneTasks} / {topTasks.length}
                            </span>
                        </button>
                        <button
                            type="button"
                            onClick={() => onNavigateTab?.('milestones')}
                            className="flex w-full items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-200"
                        >
                            <span>Milestones Met</span>
                            <span className="font-semibold">
                                {doneMilestones} / {milestones.length}
                            </span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

export function ProjectFinancePanel({
    project,
    tasks = [],
    milestones = [],
    timeEntries = [],
    hourlyRate = 150,
    billingMode: controlledMode,
    onBillingModeChange,
    onConvertToInvoice,
}: {
    project: Project;
    tasks?: Task[];
    milestones?: Milestone[];
    timeEntries?: TimeEntry[];
    hourlyRate?: number;
    billingMode?: BillingMode;
    onBillingModeChange?: (mode: BillingMode) => void;
    onConvertToInvoice?: () => void;
}) {
    const [internalMode, setInternalMode] = useState<BillingMode>(
        controlledMode ?? 'Fixed Price',
    );
    const activeMode = controlledMode ?? internalMode;

    const handleModeSelect = (mode: BillingMode) => {
        setInternalMode(mode);
        onBillingModeChange?.(mode);
    };

    const totalHours = useMemo(() => {
        if (timeEntries.length > 0) {
            return timeEntries.reduce((s, te) => s + Number(te.hours || 0), 0);
        }
        return tasks.reduce((s, t) => s + Number(t.logged_hours || 0), 0);
    }, [timeEntries, tasks]);

    const billableEntries = timeEntries.filter(
        (te) => te.is_billable !== false && te.task?.is_billable !== false,
    );
    const unbilledBillableEntries = billableEntries.filter((te) => !te.invoice_id);
    const unbilledBillableHours = unbilledBillableEntries.reduce(
        (s, te) => s + Number(te.hours || 0),
        0,
    );
    const unbilledTimeValue = unbilledBillableEntries.reduce(
        (s, te) =>
            s +
            Number(te.hours || 0) *
                Number(te.hourly_rate || te.task?.hourly_rate || hourlyRate),
        0,
    );

    const projectExpenses = ((project as unknown as { expenses?: Array<{ id: number; amount: number | string; billable?: boolean; invoice_id?: number | null }> }).expenses ?? []);
    const unbilledExpenses = projectExpenses.filter((e) => e.billable !== false && !e.invoice_id);
    const unbilledExpensesValue = unbilledExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);

    const budget = Number(project.budget || 0);
    const actualCost = Math.round(
        billableEntries.reduce(
            (s, te) =>
                s +
                Number(te.hours || 0) *
                    Number(te.hourly_rate || te.task?.hourly_rate || hourlyRate),
            0,
        ),
    );
    const contractValue = Number(project.deal?.value || 0) || Math.max(budget, Math.round(actualCost * 1.25));

    const defaultMilestoneSlice =
        milestones.length > 0 ? Math.round(contractValue / milestones.length) : contractValue;
    const unbilledMilestones = milestones.filter((m) => m.completed && !m.invoice_id);
    const unbilledMilestonesValue = unbilledMilestones.reduce(
        (s, m) => s + Number(m.amount ?? defaultMilestoneSlice),
        0,
    );

    const unbilledFixedTasks = tasks.filter(
        (t) => t.is_billable !== false && !t.invoice_id && Number(t.fixed_amount || 0) > 0,
    );
    const unbilledTasksValue = unbilledFixedTasks.reduce(
        (s, t) => s + Number(t.fixed_amount || 0),
        0,
    );

    const projectInvoices = ((project as unknown as { invoices?: Array<{ status?: string; total?: number | string; amount_paid?: number | string }> }).invoices ?? []);
    const invoiced =
        projectInvoices.length > 0
            ? Math.round(
                  projectInvoices
                      .filter((inv) => inv.status !== 'void')
                      .reduce((s, inv) => s + Number(inv.total || 0), 0),
              )
            : 0;
    const collected =
        projectInvoices.length > 0
            ? Math.round(
                  projectInvoices
                      .filter((inv) => inv.status !== 'void')
                      .reduce((s, inv) => s + Number(inv.amount_paid || 0), 0),
              )
            : 0;
    const totalReadyToInvoice =
        Math.round(unbilledTimeValue) +
        Math.round(unbilledMilestonesValue) +
        Math.round(unbilledTasksValue) +
        Math.round(unbilledExpensesValue);

    const grossMargin = contractValue > 0 ? Math.round(((contractValue - actualCost) / contractValue) * 100) : 0;
    const netMargin = Math.max(0, grossMargin - 8);

    const billingModes: BillingMode[] = [
        'Fixed Price',
        'Retainer',
        'Milestone',
        'T&M',
        'Subscription',
    ];

    return (
        <div className="space-y-4">
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            Financial Governance & Billing Mode
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Real-time cost burn, invoicing readiness, and margin tracking
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {billingModes.map((mode) => (
                            <button
                                key={mode}
                                type="button"
                                onClick={() => handleModeSelect(mode)}
                                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                                    activeMode === mode
                                        ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-200'
                                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                            >
                                {mode}
                            </button>
                        ))}
                        {onConvertToInvoice && (
                            <button
                                type="button"
                                onClick={onConvertToInvoice}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                            >
                                <Receipt className="h-3.5 w-3.5" />
                                Generate Invoice
                            </button>
                        )}
                    </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Budget</div>
                        <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                            {formatCurrency(budget)}
                        </div>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Actual Cost</div>
                        <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                            {formatCurrency(actualCost)}
                        </div>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Invoiced</div>
                        <div className="mt-1 text-lg font-bold text-indigo-600 dark:text-indigo-400">
                            {formatCurrency(invoiced)}
                        </div>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Collected</div>
                        <div className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
                            {formatCurrency(collected)}
                        </div>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Gross Margin</div>
                        <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                            {grossMargin}%
                        </div>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Net Margin</div>
                        <div className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
                            {netMargin}%
                        </div>
                    </div>
                </div>
            </div>

            {/* Ready to Invoice Summary */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                            Ready to Invoice ({formatCurrency(totalReadyToInvoice)})
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Unbilled billable items eligible for invoicing on this project
                        </p>
                    </div>
                    {onConvertToInvoice && (
                        <button
                            type="button"
                            onClick={onConvertToInvoice}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                            <Receipt className="h-3.5 w-3.5" />
                            Invoice Selected Items
                        </button>
                    )}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Billable Time ({unbilledBillableHours.toFixed(1)}h)
                        </div>
                        <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                            {formatCurrency(Math.round(unbilledTimeValue))}
                        </div>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Milestones ({unbilledMilestones.length})
                        </div>
                        <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                            {formatCurrency(Math.round(unbilledMilestonesValue))}
                        </div>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Fixed Tasks ({unbilledFixedTasks.length})
                        </div>
                        <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                            {formatCurrency(Math.round(unbilledTasksValue))}
                        </div>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Billable Expenses ({unbilledExpenses.length})
                        </div>
                        <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                            {formatCurrency(Math.round(unbilledExpensesValue))}
                        </div>
                    </div>
                </div>
            </div>

            {/* Labor & Milestone Billing Schedule */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Billing & Burn Breakdown ({activeMode})
                </h4>
                <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead>
                            <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                <th className="pb-2 font-medium">Milestone / Phase</th>
                                <th className="pb-2 font-medium">Due Date</th>
                                <th className="pb-2 font-medium">Allocation</th>
                                <th className="pb-2 font-medium">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {milestones.length > 0 ? (
                                milestones.map((m) => {
                                    const slice = Number(m.amount ?? defaultMilestoneSlice);
                                    return (
                                        <tr key={m.id}>
                                            <td className="py-2.5 font-medium text-slate-900 dark:text-white">
                                                {m.title}
                                            </td>
                                            <td className="py-2.5 text-slate-500 dark:text-slate-400">
                                                {formatDate(m.due_date)}
                                            </td>
                                            <td className="py-2.5 font-semibold text-slate-900 dark:text-white">
                                                {formatCurrency(slice)}
                                            </td>
                                            <td className="py-2.5">
                                                {m.invoice_id ? (
                                                    <Badge variant="indigo" size="sm">
                                                        Invoiced
                                                    </Badge>
                                                ) : (
                                                    <Badge
                                                        variant={m.completed ? 'emerald' : 'amber'}
                                                        size="sm"
                                                    >
                                                        {m.completed ? 'Billable / Met' : 'Scheduled'}
                                                    </Badge>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td
                                        colSpan={4}
                                        className="py-4 text-center text-slate-500 dark:text-slate-400"
                                    >
                                        {totalHours.toFixed(1)} billable hours logged ({formatCurrency(actualCost)} at ${hourlyRate}/hr).
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}

export function ProjectResourcesPanel({
    tasks = [],
    timeEntries = [],
    members = [],
}: {
    tasks?: Task[];
    timeEntries?: TimeEntry[];
    members?: User[];
}) {
    const resourceRows = useMemo(() => {
        const userMap = new Map<number, User>();
        members.forEach((m) => userMap.set(m.id, m));
        tasks.forEach((t) => {
            if (t.assignee) userMap.set(t.assignee.id, t.assignee);
        });

        const users = Array.from(userMap.values());
        if (users.length === 0) return [];

        return users.map((u) => {
            const assignedTasks = tasks.filter((t) => t.assignee_id === u.id && !t.parent_task_id);
            const openTasks = assignedTasks.filter((t) => t.status !== 'done');
            const estHours = assignedTasks.reduce((s, t) => s + Number(t.estimated_hours || 0), 0);
            const logged = timeEntries
                .filter((te) => te.user_id === u.id)
                .reduce((s, te) => s + Number(te.hours || 0), 0);

            const weeklyCapacity = 40;
            const loadHours = Math.max(estHours, logged, openTasks.length * 6);
            const utilization = Math.round((loadHours / weeklyCapacity) * 100);

            let status: 'Overallocated' | 'Available' | 'Underutilized' = 'Available';
            let variant: BadgeVariant = 'emerald';
            if (utilization > 100) {
                status = 'Overallocated';
                variant = 'rose';
            } else if (utilization < 55) {
                status = 'Underutilized';
                variant = 'amber';
            }

            return {
                user: u,
                assignedCount: assignedTasks.length,
                openCount: openTasks.length,
                estHours,
                logged,
                utilization,
                status,
                variant,
            };
        });
    }, [members, tasks, timeEntries]);

    return (
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Team Allocation & Workload Heat Map
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        Capacity vs. assigned workload across project members (40h/wk baseline)
                    </p>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                    <Badge variant="rose" size="sm">Overallocated &gt;100%</Badge>
                    <Badge variant="emerald" size="sm">Available 55-100%</Badge>
                    <Badge variant="amber" size="sm">Underutilized &lt;55%</Badge>
                </div>
            </div>

            {resourceRows.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    No team members assigned to this project yet.
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {resourceRows.map((row) => {
                        const barColor =
                            row.status === 'Overallocated'
                                ? 'bg-rose-500'
                                : row.status === 'Underutilized'
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500';
                        return (
                            <div
                                key={row.user.id}
                                className="rounded-lg border border-slate-200/70 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/30"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                            {row.user.name}
                                        </div>
                                        <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                            {row.user.title || row.user.email}
                                        </div>
                                    </div>
                                    <Badge variant={row.variant} size="sm">
                                        {row.status}
                                    </Badge>
                                </div>
                                <div className="mt-3">
                                    <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
                                        <span>Utilization</span>
                                        <span className="font-semibold">{row.utilization}%</span>
                                    </div>
                                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                                        <div
                                            className={`h-full rounded-full ${barColor}`}
                                            style={{ width: `${Math.min(row.utilization, 100)}%` }}
                                        />
                                    </div>
                                </div>
                                <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                                    <span>{row.openCount} open tasks</span>
                                    <span>{row.logged.toFixed(1)}h logged</span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export function ProjectRaidPanel({
    project,
    initialSubTab = 'risk',
}: {
    project: Project;
    initialSubTab?: 'risk' | 'assumption' | 'issue' | 'dependency' | 'cr';
}) {
    const [subTab, setSubTab] = useState<
        'risk' | 'assumption' | 'issue' | 'dependency' | 'cr'
    >(initialSubTab);

    const [raidItems, setRaidItems] = useState<RaidItem[]>([
        {
            id: 'r-1',
            type: 'risk',
            title: 'Third-party API rate limit during migration',
            description: 'Batch sync may throttle if >500 req/min during cutover.',
            likelihood: 3,
            impact: 4,
            score: 7,
            owner: project.owner?.name ?? 'PM Lead',
            status: 'Open',
            mitigation: 'Implement exponential backoff and off-peak batching.',
        },
        {
            id: 'r-2',
            type: 'risk',
            title: 'Stakeholder sign-off delay on UAT',
            description: 'Client review window overlaps holiday schedule.',
            likelihood: 2,
            impact: 4,
            score: 5,
            owner: project.owner?.name ?? 'PM Lead',
            status: 'Open',
            mitigation: 'Pre-schedule UAT sign-off checkpoints 5 days early.',
        },
        {
            id: 'a-1',
            type: 'assumption',
            title: 'Client provides sandbox credentials by Sprint 2',
            description: 'Integration testing depends on staging access.',
            likelihood: 2,
            impact: 3,
            score: 4,
            owner: 'Client Sponsor',
            status: 'Open',
        },
        {
            id: 'i-1',
            type: 'issue',
            title: 'Legacy CSV export encoding mismatch',
            description: 'UTF-8 BOM characters causing parser warnings.',
            likelihood: 4,
            impact: 3,
            score: 7,
            owner: 'Engineering',
            status: 'Open',
        },
        {
            id: 'd-1',
            type: 'dependency',
            title: 'SSO identity provider metadata from IT Security',
            description: 'Required before enabling Client Portal SSO.',
            likelihood: 3,
            impact: 4,
            score: 6,
            owner: 'IT Security',
            status: 'Open',
        },
    ]);

    const [changeRequests, setChangeRequests] = useState<ChangeRequestItem[]>([
        {
            id: 'cr-1',
            title: 'Add custom executive PDF export template',
            requestedBy: project.company?.name ?? 'Client Stakeholder',
            budgetImpact: 2400,
            scheduleImpactDays: 3,
            status: 'Pending Review',
            createdAt: new Date().toISOString().slice(0, 10),
        },
    ]);

    const [newTitle, setNewTitle] = useState('');
    const [newLikelihood, setNewLikelihood] = useState(3);
    const [newImpact, setNewImpact] = useState(3);

    const handleAddRaid = (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTitle.trim() || subTab === 'cr') return;
        const score = Math.min(10, Math.max(1, Math.round((newLikelihood * newImpact * 10) / 25)));
        setRaidItems((prev) => [
            {
                id: `${subTab}-${Date.now()}`,
                type: subTab,
                title: newTitle.trim(),
                description: 'Added via PMO RAID Register',
                likelihood: newLikelihood,
                impact: newImpact,
                score,
                owner: project.owner?.name ?? 'PM Lead',
                status: 'Open',
            },
            ...prev,
        ]);
        setNewTitle('');
    };

    const handleAddCr = (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTitle.trim()) return;
        setChangeRequests((prev) => [
            {
                id: `cr-${Date.now()}`,
                title: newTitle.trim(),
                requestedBy: project.owner?.name ?? 'Project Manager',
                budgetImpact: 1500,
                scheduleImpactDays: 2,
                status: 'Draft',
                createdAt: new Date().toISOString().slice(0, 10),
            },
            ...prev,
        ]);
        setNewTitle('');
    };

    const filteredRaid = raidItems.filter((item) => item.type === subTab);

    return (
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        RAID Register & Change Requests
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        Risks (1-10 scoring), Assumptions, Issues, Dependencies, and Scope Governance
                    </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                    {(
                        [
                            { id: 'risk', label: 'Risks' },
                            { id: 'assumption', label: 'Assumptions' },
                            { id: 'issue', label: 'Issues' },
                            { id: 'dependency', label: 'Dependencies' },
                            { id: 'cr', label: 'Change Requests' },
                        ] as const
                    ).map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setSubTab(t.id)}
                            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                                subTab === t.id
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
            </div>

            <form
                onSubmit={subTab === 'cr' ? handleAddCr : handleAddRaid}
                className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/40"
            >
                <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder={
                        subTab === 'cr'
                            ? 'New change request title...'
                            : `Add new ${subTab} item...`
                    }
                    className="min-w-[200px] flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                {subTab !== 'cr' && (
                    <>
                        <label className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                            L:
                            <select
                                value={newLikelihood}
                                onChange={(e) => setNewLikelihood(Number(e.target.value))}
                                className="rounded border border-slate-200 bg-white px-1.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                            >
                                {[1, 2, 3, 4, 5].map((n) => (
                                    <option key={n} value={n}>
                                        {n}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                            I:
                            <select
                                value={newImpact}
                                onChange={(e) => setNewImpact(Number(e.target.value))}
                                className="rounded border border-slate-200 bg-white px-1.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                            >
                                {[1, 2, 3, 4, 5].map((n) => (
                                    <option key={n} value={n}>
                                        {n}
                                    </option>
                                ))}
                            </select>
                        </label>
                    </>
                )}
                <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                    <Plus className="h-3.5 w-3.5" /> Add
                </button>
            </form>

            {subTab === 'cr' ? (
                <div className="mt-4 space-y-2.5">
                    {changeRequests.map((cr) => (
                        <div
                            key={cr.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200/70 p-3 dark:border-slate-800"
                        >
                            <div>
                                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                    {cr.title}
                                </div>
                                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                    Requested by {cr.requestedBy} · +{formatCurrency(cr.budgetImpact)} · +{cr.scheduleImpactDays}d schedule
                                </div>
                            </div>
                            <select
                                value={cr.status}
                                onChange={(e) =>
                                    setChangeRequests((prev) =>
                                        prev.map((item) =>
                                            item.id === cr.id
                                                ? { ...item, status: e.target.value as ChangeRequestStatus }
                                                : item,
                                        ),
                                    )
                                }
                                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                                {(['Draft', 'Pending Review', 'Approved', 'Implemented', 'Rejected'] as const).map(
                                    (s) => (
                                        <option key={s} value={s}>
                                            {s}
                                        </option>
                                    ),
                                )}
                            </select>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="mt-4 space-y-2.5">
                    {filteredRaid.map((item) => {
                        const scoreVariant: BadgeVariant =
                            item.score >= 7 ? 'rose' : item.score >= 4 ? 'amber' : 'emerald';
                        return (
                            <div
                                key={item.id}
                                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200/70 p-3 dark:border-slate-800"
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                            {item.title}
                                        </span>
                                        <Badge variant={scoreVariant} size="sm">
                                            Score {item.score}/10 (L{item.likelihood}×I{item.impact})
                                        </Badge>
                                    </div>
                                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                        {item.description}
                                    </p>
                                    {item.mitigation && (
                                        <p className="mt-1 text-[11px] text-indigo-600 dark:text-indigo-400">
                                            Mitigation: {item.mitigation}
                                        </p>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setRaidItems((prev) =>
                                            prev.map((r) =>
                                                r.id === item.id
                                                    ? {
                                                          ...r,
                                                          status:
                                                              r.status === 'Open' ? 'Mitigated' : 'Open',
                                                      }
                                                    : r,
                                            ),
                                        )
                                    }
                                    className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    {item.status}
                                </button>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export function ProjectMeetingsPanel({
    project,
    members = [],
}: {
    project: Project;
    members?: User[];
}) {
    const [meetings, setMeetings] = useState<ProjectMeeting[]>([
        {
            id: 'm-1',
            title: 'Weekly Steering & Sprint Sync',
            date: new Date().toISOString().slice(0, 10),
            agenda: '1. Milestone burn review  2. Blocker triage  3. Client UAT readiness',
            attendees:
                members.length > 0
                    ? members.slice(0, 4).map((m) => m.name)
                    : [project.owner?.name ?? 'Project Manager', 'Delivery Lead'],
            notes: 'Sprint velocity is tracking within 5% of plan. Client requested weekly progress digest.',
            actionItems: [
                { id: 'ai-1', text: 'Share UAT test plan with client sponsor', done: true },
                { id: 'ai-2', text: 'Finalize API rate-limit mitigation', done: false },
            ],
            decisions: ['Approved bi-weekly executive status cadence'],
        },
    ]);
    const [title, setTitle] = useState('');
    const [agenda, setAgenda] = useState('');

    const handleAddMeeting = (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim()) return;
        setMeetings((prev) => [
            {
                id: `m-${Date.now()}`,
                title: title.trim(),
                date: new Date().toISOString().slice(0, 10),
                agenda: agenda.trim() || 'Status review & next steps',
                attendees: members.slice(0, 3).map((m) => m.name),
                notes: 'Meeting logged.',
                actionItems: [],
                decisions: [],
            },
            ...prev,
        ]);
        setTitle('');
        setAgenda('');
    };

    const toggleActionItem = (meetingId: string, actionId: string) => {
        setMeetings((prev) =>
            prev.map((m) =>
                m.id === meetingId
                    ? {
                          ...m,
                          actionItems: m.actionItems.map((ai) =>
                              ai.id === actionId ? { ...ai, done: !ai.done } : ai,
                          ),
                      }
                    : m,
            ),
        );
    };

    return (
        <div className="space-y-4">
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    PMO Meetings, Decisions & Action Items
                </h3>
                <form onSubmit={handleAddMeeting} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Meeting title..."
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <input
                        type="text"
                        value={agenda}
                        onChange={(e) => setAgenda(e.target.value)}
                        placeholder="Agenda summary..."
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <button
                        type="submit"
                        className="inline-flex items-center justify-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                        <Plus className="h-3.5 w-3.5" /> Log Meeting
                    </button>
                </form>
            </div>

            {meetings.map((m) => (
                <div
                    key={m.id}
                    className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-indigo-500" />
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">
                                {m.title}
                            </span>
                        </div>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                            {formatDate(m.date)}
                        </span>
                    </div>

                    <div className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                        <span className="font-semibold">Agenda:</span> {m.agenda}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold">Attendees:</span>{' '}
                        {m.attendees.length > 0 ? m.attendees.join(', ') : 'Project Team'}
                    </div>
                    <div className="mt-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700 dark:bg-slate-800/50 dark:text-slate-300">
                        {m.notes}
                    </div>

                    {m.actionItems.length > 0 && (
                        <div className="mt-3">
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                Action Items
                            </div>
                            <div className="mt-1.5 space-y-1">
                                {m.actionItems.map((ai) => (
                                    <label
                                        key={ai.id}
                                        className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-200"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={ai.done}
                                            onChange={() => toggleActionItem(m.id, ai.id)}
                                            className="rounded border-slate-300 text-indigo-600"
                                        />
                                        <span className={ai.done ? 'line-through opacity-60' : ''}>
                                            {ai.text}
                                        </span>
                                    </label>
                                ))}
                            </div>
                        </div>
                    )}

                    {m.decisions.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                            {m.decisions.map((d, i) => (
                                <Badge key={i} variant="emerald" size="sm">
                                    Decision: {d}
                                </Badge>
                            ))}
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}

export function ProjectReportsPanel({
    project,
    tasks = [],
    milestones = [],
    timeEntries = [],
    hourlyRate = 150,
}: {
    project: Project;
    tasks?: Task[];
    milestones?: Milestone[];
    timeEntries?: TimeEntry[];
    hourlyRate?: number;
}) {
    const [selectedReport, setSelectedReport] = useState<ReportType>('Weekly Status');

    const reportTypes: ReportType[] = [
        'Weekly Status',
        'Executive',
        'Financial',
        'Resource',
        'Risk',
        'Client Progress',
    ];

    const topTasks = tasks.filter((t) => !t.parent_task_id);
    const doneTasks = topTasks.filter((t) => t.status === 'done').length;
    const totalHours =
        timeEntries.length > 0
            ? timeEntries.reduce((s, te) => s + Number(te.hours || 0), 0)
            : topTasks.reduce((s, t) => s + Number(t.logged_hours || 0), 0);
    const budget = Number(project.budget || 0);
    const actualCost = Math.round(totalHours * hourlyRate);

    const handleExportMarkdown = () => {
        const content = [
            `# ${project.name} — ${selectedReport} Report`,
            `Generated: ${new Date().toLocaleString()}`,
            `Status: ${project.status} | Priority: ${project.priority}`,
            `Client: ${project.company?.name ?? 'Internal'}`,
            `Budget: ${formatCurrency(budget)} | Spent: ${formatCurrency(actualCost)} | Hours: ${totalHours.toFixed(1)}h`,
            `Tasks Completed: ${doneTasks}/${topTasks.length}`,
            `Milestones Completed: ${milestones.filter((m) => m.completed).length}/${milestones.length}`,
        ].join('\n');

        const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${project.name.toLowerCase().replace(/\s+/g, '-')}-${selectedReport.toLowerCase().replace(/\s+/g, '-')}.md`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Automated PMO Reports
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        Instant executive, financial, and client-ready progress briefings
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        <Printer className="h-3.5 w-3.5" /> Print
                    </button>
                    <button
                        type="button"
                        onClick={handleExportMarkdown}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                        <Download className="h-3.5 w-3.5" /> Export Report
                    </button>
                </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
                {reportTypes.map((rt) => (
                    <button
                        key={rt}
                        type="button"
                        onClick={() => setSelectedReport(rt)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                            selectedReport === rt
                                ? 'bg-indigo-600 text-white'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                    >
                        {rt}
                    </button>
                ))}
            </div>

            <div className="mt-4 rounded-lg border border-slate-200/70 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/30">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-700">
                    <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                            {project.name} — {selectedReport} Report
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                            Client: {project.company?.name ?? 'Internal'} · PM:{' '}
                            {project.owner?.name ?? 'Unassigned'}
                        </div>
                    </div>
                    <Badge variant="indigo" size="sm">
                        Auto-Generated
                    </Badge>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Task Progress
                        </div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                            {doneTasks}/{topTasks.length} completed
                        </div>
                    </div>
                    <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Milestones
                        </div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                            {milestones.filter((m) => m.completed).length}/{milestones.length} met
                        </div>
                    </div>
                    <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Budget Burn
                        </div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                            {formatCurrency(actualCost)} / {formatCurrency(budget)}
                        </div>
                    </div>
                    <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Hours Logged
                        </div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                            {totalHours.toFixed(1)}h
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function ProjectPmoModules({
    activeTab,
    project,
    tasks = project.tasks ?? [],
    milestones = project.milestones ?? [],
    timeEntries = project.time_entries ?? [],
    members = [],
    hourlyRate = 150,
    billingMode,
    onBillingModeChange,
    onConvertToInvoice,
    onNavigateTab,
}: ProjectPmoModulesProps) {
    switch (activeTab) {
        case 'overview':
            return (
                <ProjectOverviewPanel
                    project={project}
                    tasks={tasks}
                    milestones={milestones}
                    onNavigateTab={onNavigateTab}
                />
            );
        case 'finance':
            return (
                <ProjectFinancePanel
                    project={project}
                    tasks={tasks}
                    milestones={milestones}
                    timeEntries={timeEntries}
                    hourlyRate={hourlyRate}
                    billingMode={billingMode}
                    onBillingModeChange={onBillingModeChange}
                    onConvertToInvoice={onConvertToInvoice}
                />
            );
        case 'resources':
            return (
                <ProjectResourcesPanel
                    tasks={tasks}
                    timeEntries={timeEntries}
                    members={members}
                />
            );
        case 'raid':
        case 'risks':
            return <ProjectRaidPanel project={project} initialSubTab="risk" />;
        case 'issues':
            return <ProjectRaidPanel project={project} initialSubTab="issue" />;
        case 'meetings':
            return <ProjectMeetingsPanel project={project} members={members} />;
        case 'reports':
            return (
                <ProjectReportsPanel
                    project={project}
                    tasks={tasks}
                    milestones={milestones}
                    timeEntries={timeEntries}
                    hourlyRate={hourlyRate}
                />
            );
        default:
            return null;
    }
}
