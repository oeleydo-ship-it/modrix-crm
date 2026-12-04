import React, { useEffect, useMemo, useState } from 'react';
import { router, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertTriangle,
    Building2,
    Calendar,
    CheckCircle2,
    DollarSign,
    Edit2,
    Loader2,
    Plus,
    RefreshCw,
    Search,
    Sparkles,
    Target,
    Trash2,
    TrendingUp,
    Users,
    X,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { PageProps, User } from '@/types';
import type {
    Goal,
    GoalAiCoachResponse,
    GoalFilters,
    GoalKpis,
    GoalMetric,
    GoalPaceStatus,
    GoalStatus,
} from '@/types/goals';

interface GoalsIndexProps {
    goals: Goal[];
    kpis: GoalKpis;
    members: Array<Pick<User, 'id' | 'name' | 'email' | 'avatar_color' | 'title'>>;
    filters?: GoalFilters;
}

const METRIC_META: Record<
    GoalMetric,
    { label: string; shortLabel: string; isCurrency: boolean; variant: BadgeVariant }
> = {
    revenue_won: {
        label: 'Revenue Won ($)',
        shortLabel: 'Revenue Won',
        isCurrency: true,
        variant: 'emerald',
    },
    deals_won: {
        label: 'Deals Won (#)',
        shortLabel: 'Deals Won',
        isCurrency: false,
        variant: 'indigo',
    },
    contacts_created: {
        label: 'Contacts Created (#)',
        shortLabel: 'Contacts Created',
        isCurrency: false,
        variant: 'sky',
    },
    tasks_completed: {
        label: 'Tasks Completed (#)',
        shortLabel: 'Tasks Completed',
        isCurrency: false,
        variant: 'violet',
    },
    invoices_paid: {
        label: 'Invoices Paid ($)',
        shortLabel: 'Invoices Paid',
        isCurrency: true,
        variant: 'amber',
    },
};

const STATUS_META: Record<GoalStatus, { label: string; variant: BadgeVariant }> = {
    active: { label: 'Active', variant: 'sky' },
    completed: { label: 'Completed', variant: 'emerald' },
    missed: { label: 'Missed', variant: 'rose' },
};

const PACE_META: Record<GoalPaceStatus, { label: string; variant: BadgeVariant; barColor: string }> = {
    achieved: { label: 'Achieved', variant: 'emerald', barColor: '#008060' },
    on_track: { label: 'On Track', variant: 'indigo', barColor: 'var(--crm-accent)' },
    at_risk: { label: 'At Risk', variant: 'amber', barColor: '#D97706' },
};

const METRIC_OPTIONS: GoalMetric[] = [
    'revenue_won',
    'deals_won',
    'contacts_created',
    'tasks_completed',
    'invoices_paid',
];

const STATUS_OPTIONS: GoalStatus[] = ['active', 'completed', 'missed'];

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass = 'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

function formatCurrency(value: number | string | null | undefined): string {
    const num = Number(value ?? 0);
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(Number.isNaN(num) ? 0 : num);
}

function formatMetricValue(metric: GoalMetric, value: number | string): string {
    if (METRIC_META[metric]?.isCurrency) {
        return formatCurrency(value);
    }
    const num = Number(value ?? 0);
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(
        Number.isNaN(num) ? 0 : num,
    );
}

function formatDateRange(startStr: string, endStr: string): string {
    const fmt = (raw: string) => {
        if (!raw) return '—';
        const d = new Date(`${raw.slice(0, 10)}T00:00:00`);
        if (Number.isNaN(d.getTime())) return raw;
        return d.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    };
    return `${fmt(startStr)} – ${fmt(endStr)}`;
}

function initials(name?: string | null): string {
    if (!name) return '?';
    return name
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
}

function defaultPeriodStart(): string {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}-01`;
}

function defaultPeriodEnd(): string {
    const d = new Date();
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    const y = last.getFullYear();
    const m = String(last.getMonth() + 1).padStart(2, '0');
    const day = String(last.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function renderFormattedAdvice(text: string): React.ReactNode {
    const lines = text.split('\n');
    return (
        <div className="space-y-2 text-[14px] leading-relaxed text-[var(--crm-text)]">
            {lines.map((line, idx) => {
                const trimmed = line.trim();
                if (!trimmed) {
                    return <div key={idx} className="h-1" />;
                }
                if (trimmed.startsWith('**') && trimmed.endsWith('**')) {
                    return (
                        <h4
                            key={idx}
                            className="pt-1 text-[13px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]"
                        >
                            {trimmed.slice(2, -2)}
                        </h4>
                    );
                }
                const parts = trimmed.split(/(\*\*[^*]+\*\*)/g);
                return (
                    <p key={idx} className="text-[14px] text-[var(--crm-text)]">
                        {parts.map((part, pIdx) =>
                            part.startsWith('**') && part.endsWith('**') ? (
                                <strong key={pIdx} className="font-semibold">
                                    {part.slice(2, -2)}
                                </strong>
                            ) : (
                                <React.Fragment key={pIdx}>{part}</React.Fragment>
                            ),
                        )}
                    </p>
                );
            })}
        </div>
    );
}

export default function GoalsIndex({
    goals = [],
    kpis,
    members = [],
    filters = {},
}: GoalsIndexProps) {
    const { currentRole, aiQuota: sharedAiQuota } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [search, setSearch] = useState(filters.search ?? '');
    const [scopeFilter, setScopeFilter] = useState(filters.scope ?? '');
    const [ownerFilter, setOwnerFilter] = useState(filters.owner_id ?? '');
    const [metricFilter, setMetricFilter] = useState(filters.metric ?? '');
    const [statusFilter, setStatusFilter] = useState(filters.status ?? '');

    const [modalOpen, setModalOpen] = useState(false);
    const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
    const [deletingGoal, setDeletingGoal] = useState<Goal | null>(null);
    const [deleting, setDeleting] = useState(false);

    // AI Coach Drawer state
    const [coachGoal, setCoachGoal] = useState<Goal | null>(null);
    const [coachLoading, setCoachLoading] = useState(false);
    const [coachAdvice, setCoachAdvice] = useState<string | null>(null);
    const [coachError, setCoachError] = useState<string | null>(null);
    const [coachQuota, setCoachQuota] = useState(sharedAiQuota);

    const form = useForm({
        title: '',
        metric: 'revenue_won' as GoalMetric,
        owner_id: '',
        target_value: '100000',
        period_start: defaultPeriodStart(),
        period_end: defaultPeriodEnd(),
        status: 'active' as GoalStatus,
    });

    useEffect(() => {
        if (!coachGoal) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setCoachGoal(null);
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [coachGoal]);

    const applyServerFilters = (next: {
        search?: string;
        scope?: string;
        owner_id?: string;
        metric?: string;
        status?: string;
    }) => {
        const params: Record<string, string> = {};
        if (next.search?.trim()) params.search = next.search.trim();
        if (next.scope) params.scope = next.scope;
        if (next.owner_id) params.owner_id = next.owner_id;
        if (next.metric) params.metric = next.metric;
        if (next.status) params.status = next.status;

        router.get('/goals', params, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const filteredGoals = useMemo(() => {
        const q = search.trim().toLowerCase();
        return goals.filter((goal) => {
            if (scopeFilter === 'workspace' && goal.owner_id !== null) return false;
            if (scopeFilter === 'owner' && goal.owner_id === null) return false;
            if (ownerFilter === 'workspace' && goal.owner_id !== null) return false;
            if (
                ownerFilter &&
                ownerFilter !== 'workspace' &&
                String(goal.owner_id ?? '') !== ownerFilter
            ) {
                return false;
            }
            if (metricFilter && goal.metric !== metricFilter) return false;
            if (statusFilter && goal.status !== statusFilter) return false;
            if (q) {
                const hay = [
                    goal.title,
                    METRIC_META[goal.metric]?.shortLabel ?? goal.metric,
                    goal.owner?.name ?? 'workspace',
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [goals, search, scopeFilter, ownerFilter, metricFilter, statusFilter]);

    const openCreateModal = () => {
        setEditingGoal(null);
        form.setData({
            title: '',
            metric: 'revenue_won',
            owner_id: '',
            target_value: '100000',
            period_start: defaultPeriodStart(),
            period_end: defaultPeriodEnd(),
            status: 'active',
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const openEditModal = (goal: Goal) => {
        setEditingGoal(goal);
        form.setData({
            title: goal.title,
            metric: goal.metric,
            owner_id: goal.owner_id ? String(goal.owner_id) : '',
            target_value: String(goal.target_value),
            period_start: goal.period_start.slice(0, 10),
            period_end: goal.period_end.slice(0, 10),
            status: goal.status,
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const payload = {
            title: form.data.title,
            metric: form.data.metric,
            owner_id: form.data.owner_id ? Number(form.data.owner_id) : null,
            target_value: Number(form.data.target_value || 0),
            period_start: form.data.period_start,
            period_end: form.data.period_end,
            status: form.data.status,
        };

        if (editingGoal) {
            form.transform(() => payload);
            form.put(`/goals/${editingGoal.id}`, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        } else {
            form.transform(() => payload);
            form.post('/goals', {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        }
    };

    const handleDelete = () => {
        if (!deletingGoal) return;
        setDeleting(true);
        router.delete(`/goals/${deletingGoal.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeletingGoal(null),
            onFinish: () => setDeleting(false),
        });
    };

    const fetchAiCoach = async (goal: Goal) => {
        setCoachGoal(goal);
        setCoachLoading(true);
        setCoachAdvice(null);
        setCoachError(null);

        try {
            const { data } = await axios.post<GoalAiCoachResponse>(
                `/goals/${goal.id}/ai-coach`,
            );
            setCoachAdvice(data.advice);
            if (data.aiQuota) {
                setCoachQuota(data.aiQuota);
            }
        } catch (err) {
            if (axios.isAxiosError(err)) {
                const msg =
                    (err.response?.data as { message?: string } | undefined)
                        ?.message ?? 'Unable to generate coaching tips right now.';
                setCoachError(msg);
            } else {
                setCoachError('Unable to generate coaching tips right now.');
            }
        } finally {
            setCoachLoading(false);
        }
    };

    const handleScopeClick = (nextScope: '' | 'workspace' | 'owner') => {
        setScopeFilter(nextScope);
        const nextOwner = nextScope === 'workspace' ? '' : ownerFilter;
        if (nextScope === 'workspace') {
            setOwnerFilter('');
        }
        applyServerFilters({
            search,
            scope: nextScope,
            owner_id: nextOwner,
            metric: metricFilter,
            status: statusFilter,
        });
    };

    return (
        <AppLayout
            title="Sales Goals & Team Quotas"
            subtitle="Set workspace and rep quotas with live CRM progress tracking and AI coaching."
            headerIcon={
                <Target className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                canMutate ? (
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        New Goal
                    </button>
                ) : null
            }
        >
            <div className="space-y-4 text-[14px]">
                {/* Metric Summary Strip */}
                <div className="grid grid-cols-2 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Active Goals
                            </span>
                            <Target className="h-3.5 w-3.5 text-[#1E40AF] dark:text-sky-400" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.activeGoals}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Currently tracked quotas
                        </p>
                    </div>

                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Achieved Goals
                            </span>
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#0C5132] dark:text-emerald-400" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-300">
                            {kpis.achievedGoals}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Targets reached or completed
                        </p>
                    </div>

                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Avg Completion
                            </span>
                            <TrendingUp className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.avgCompletion}%
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Mean attainment across goals
                        </p>
                    </div>

                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Team Revenue Target
                            </span>
                            <DollarSign className="h-3.5 w-3.5 text-[#66460D] dark:text-amber-400" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {formatCurrency(kpis.teamRevenueTarget)}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Active closed-won revenue goals
                        </p>
                    </div>
                </div>

                {/* Filter Toolbar */}
                <div className="polaris-card flex flex-col gap-3 p-3.5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] p-0.5">
                            {(
                                [
                                    { key: '', label: 'All Goals' },
                                    { key: 'workspace', label: 'Workspace' },
                                    { key: 'owner', label: 'Individual' },
                                ] as const
                            ).map((tab) => (
                                <button
                                    key={tab.key || 'all'}
                                    type="button"
                                    onClick={() => handleScopeClick(tab.key)}
                                    className={`rounded-md px-3 py-1 text-[13px] font-medium transition ${
                                        scopeFilter === tab.key
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>

                        <select
                            aria-label="Filter by owner"
                            value={ownerFilter}
                            onChange={(e) => {
                                const val = e.target.value;
                                setOwnerFilter(val);
                                applyServerFilters({
                                    search,
                                    scope: scopeFilter,
                                    owner_id: val,
                                    metric: metricFilter,
                                    status: statusFilter,
                                });
                            }}
                            className="h-9 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        >
                            <option value="">All Owners</option>
                            <option value="workspace">Workspace-wide only</option>
                            {members.map((m) => (
                                <option key={m.id} value={String(m.id)}>
                                    {m.name}
                                </option>
                            ))}
                        </select>

                        <select
                            aria-label="Filter by metric"
                            value={metricFilter}
                            onChange={(e) => {
                                const val = e.target.value;
                                setMetricFilter(val);
                                applyServerFilters({
                                    search,
                                    scope: scopeFilter,
                                    owner_id: ownerFilter,
                                    metric: val,
                                    status: statusFilter,
                                });
                            }}
                            className="h-9 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        >
                            <option value="">All Metrics</option>
                            {METRIC_OPTIONS.map((m) => (
                                <option key={m} value={m}>
                                    {METRIC_META[m].shortLabel}
                                </option>
                            ))}
                        </select>

                        <select
                            aria-label="Filter by status"
                            value={statusFilter}
                            onChange={(e) => {
                                const val = e.target.value;
                                setStatusFilter(val);
                                applyServerFilters({
                                    search,
                                    scope: scopeFilter,
                                    owner_id: ownerFilter,
                                    metric: metricFilter,
                                    status: val,
                                });
                            }}
                            className="h-9 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        >
                            <option value="">All Statuses</option>
                            {STATUS_OPTIONS.map((s) => (
                                <option key={s} value={s}>
                                    {STATUS_META[s].label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="relative w-full lg:w-64">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search goals or owners..."
                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>
                </div>

                {/* Goals Grid */}
                {filteredGoals.length === 0 ? (
                    <div className="polaris-card flex flex-col items-center justify-center px-6 py-12 text-center">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]">
                            <Target className="h-5 w-5" />
                        </div>
                        <h3 className="mt-3 text-[14px] font-semibold text-[var(--crm-text)]">
                            No goals match your filters
                        </h3>
                        <p className="mt-1 max-w-sm text-[13px] text-[var(--crm-text-muted)]">
                            Create a workspace revenue goal or individual quota to track real-time performance across deals, contacts, tasks, and invoices.
                        </p>
                        {canMutate && (
                            <button
                                type="button"
                                onClick={openCreateModal}
                                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Create Goal
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        {filteredGoals.map((goal) => {
                            const metricMeta = METRIC_META[goal.metric];
                            const statusMeta = STATUS_META[goal.status];
                            const paceMeta = PACE_META[goal.progress.paceStatus];
                            const pct = Math.max(0, Math.min(100, goal.progress.percentage));

                            return (
                                <div
                                    key={goal.id}
                                    className="polaris-card flex flex-col justify-between p-4 transition hover:border-[var(--crm-border-strong)]"
                                >
                                    <div>
                                        {/* Card Header */}
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0 flex-1">
                                                <h3 className="truncate text-[14px] font-semibold text-[var(--crm-text)]">
                                                    {goal.title}
                                                </h3>
                                                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                                    <Badge
                                                        variant={metricMeta.variant}
                                                        className="text-[12px]"
                                                    >
                                                        {metricMeta.shortLabel}
                                                    </Badge>
                                                    <Badge
                                                        variant={paceMeta.variant}
                                                        dot
                                                        className="text-[12px]"
                                                    >
                                                        {paceMeta.label}
                                                    </Badge>
                                                    {goal.status !== 'active' && (
                                                        <Badge
                                                            variant={statusMeta.variant}
                                                            className="text-[12px]"
                                                        >
                                                            {statusMeta.label}
                                                        </Badge>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Scope / Owner Pill */}
                                            <div className="shrink-0">
                                                {goal.owner ? (
                                                    <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)]">
                                                        <span
                                                            className="flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-white"
                                                            style={{
                                                                backgroundColor:
                                                                    goal.owner.avatar_color ||
                                                                    '#6366f1',
                                                            }}
                                                        >
                                                            {initials(goal.owner.name)}
                                                        </span>
                                                        <span className="max-w-[120px] truncate">
                                                            {goal.owner.name}
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <div className="inline-flex items-center gap-1 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                        <Building2 className="h-3.5 w-3.5" />
                                                        Workspace
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* Progress numbers + bar */}
                                        <div className="mt-4">
                                            <div className="flex items-baseline justify-between gap-2">
                                                <div className="text-[14px] text-[var(--crm-text)]">
                                                    <span className="font-semibold tabular-nums">
                                                        {formatMetricValue(
                                                            goal.metric,
                                                            goal.progress.current,
                                                        )}
                                                    </span>
                                                    <span className="mx-1 text-[var(--crm-text-muted)]">
                                                        /
                                                    </span>
                                                    <span className="tabular-nums text-[var(--crm-text-muted)]">
                                                        {formatMetricValue(
                                                            goal.metric,
                                                            goal.progress.target,
                                                        )}
                                                    </span>
                                                </div>
                                                <span className="text-[14px] font-semibold tabular-nums text-[var(--crm-text)]">
                                                    {pct}%
                                                </span>
                                            </div>

                                            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                                <div
                                                    className="h-full rounded-full transition-all duration-300"
                                                    style={{
                                                        width: `${pct}%`,
                                                        backgroundColor: paceMeta.barColor,
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* Card Footer */}
                                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--crm-border)] pt-3">
                                        <div className="inline-flex items-center gap-1.5 text-[12px] text-[var(--crm-text-muted)]">
                                            <Calendar className="h-3.5 w-3.5" />
                                            <span>
                                                {formatDateRange(
                                                    goal.period_start,
                                                    goal.period_end,
                                                )}
                                            </span>
                                        </div>

                                        {canMutate && (
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => fetchAiCoach(goal)}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <Sparkles className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                    AI Coach
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => openEditModal(goal)}
                                                    aria-label={`Edit ${goal.title}`}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-1 text-[13px] font-medium text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                >
                                                    <Edit2 className="h-3.5 w-3.5" />
                                                    Edit
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setDeletingGoal(goal)}
                                                    aria-label={`Delete ${goal.title}`}
                                                    className="inline-flex items-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] transition hover:border-[#FBC7CE] hover:bg-[#FEE8EB] hover:text-[#8E1F0B]"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Create / Edit Goal Modal */}
            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editingGoal ? 'Edit Goal' : 'Create Sales Goal'}
                subtitle={
                    editingGoal
                        ? 'Update quota target, period dates, or owner assignment.'
                        : 'Set a workspace-wide or individual quota tracked automatically from CRM activity.'
                }
                maxWidth="lg"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="goal-form"
                            disabled={form.processing}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-60"
                        >
                            {form.processing && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            )}
                            {editingGoal ? 'Save Changes' : 'Create Goal'}
                        </button>
                    </>
                }
            >
                <form id="goal-form" onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label htmlFor="goal-title" className={labelClass}>
                            Goal Title
                        </label>
                        <input
                            id="goal-title"
                            type="text"
                            required
                            value={form.data.title}
                            onChange={(e) => form.setData('title', e.target.value)}
                            placeholder="e.g., Q4 Enterprise Closed-Won Revenue"
                            className={inputClass}
                        />
                        {form.errors.title && (
                            <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                {form.errors.title}
                            </p>
                        )}
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label htmlFor="goal-metric" className={labelClass}>
                                Tracked Metric
                            </label>
                            <select
                                id="goal-metric"
                                value={form.data.metric}
                                onChange={(e) =>
                                    form.setData('metric', e.target.value as GoalMetric)
                                }
                                className={inputClass}
                            >
                                {METRIC_OPTIONS.map((m) => (
                                    <option key={m} value={m}>
                                        {METRIC_META[m].label}
                                    </option>
                                ))}
                            </select>
                            {form.errors.metric && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {form.errors.metric}
                                </p>
                            )}
                        </div>

                        <div>
                            <label htmlFor="goal-target" className={labelClass}>
                                Target Value
                            </label>
                            <input
                                id="goal-target"
                                type="number"
                                min="1"
                                step="any"
                                required
                                value={form.data.target_value}
                                onChange={(e) =>
                                    form.setData('target_value', e.target.value)
                                }
                                className={inputClass}
                            />
                            {form.errors.target_value && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {form.errors.target_value}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label htmlFor="goal-owner" className={labelClass}>
                                Owner Scope
                            </label>
                            <select
                                id="goal-owner"
                                value={form.data.owner_id}
                                onChange={(e) =>
                                    form.setData('owner_id', e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="">Workspace-wide (All Team)</option>
                                {members.map((m) => (
                                    <option key={m.id} value={String(m.id)}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                            {form.errors.owner_id && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {form.errors.owner_id}
                                </p>
                            )}
                        </div>

                        <div>
                            <label htmlFor="goal-status" className={labelClass}>
                                Status
                            </label>
                            <select
                                id="goal-status"
                                value={form.data.status}
                                onChange={(e) =>
                                    form.setData('status', e.target.value as GoalStatus)
                                }
                                className={inputClass}
                            >
                                {STATUS_OPTIONS.map((s) => (
                                    <option key={s} value={s}>
                                        {STATUS_META[s].label}
                                    </option>
                                ))}
                            </select>
                            {form.errors.status && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {form.errors.status}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label htmlFor="goal-start" className={labelClass}>
                                Period Start
                            </label>
                            <input
                                id="goal-start"
                                type="date"
                                required
                                value={form.data.period_start}
                                onChange={(e) =>
                                    form.setData('period_start', e.target.value)
                                }
                                className={inputClass}
                            />
                            {form.errors.period_start && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {form.errors.period_start}
                                </p>
                            )}
                        </div>

                        <div>
                            <label htmlFor="goal-end" className={labelClass}>
                                Period End
                            </label>
                            <input
                                id="goal-end"
                                type="date"
                                required
                                value={form.data.period_end}
                                onChange={(e) =>
                                    form.setData('period_end', e.target.value)
                                }
                                className={inputClass}
                            />
                            {form.errors.period_end && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {form.errors.period_end}
                                </p>
                            )}
                        </div>
                    </div>
                </form>
            </Modal>

            {/* Delete Confirmation Modal */}
            <Modal
                open={Boolean(deletingGoal)}
                onClose={() => setDeletingGoal(null)}
                title="Delete Goal"
                subtitle="This removes the quota target permanently. Underlying deals, contacts, tasks, and invoices are unaffected."
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setDeletingGoal(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={deleting}
                            onClick={handleDelete}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D72C0D] px-3.5 py-1.5 text-[13px] font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
                        >
                            {deleting && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            )}
                            Delete Goal
                        </button>
                    </>
                }
            >
                <p className="text-[14px] text-[var(--crm-text)]">
                    Are you sure you want to delete{' '}
                    <span className="font-semibold">{deletingGoal?.title}</span>?
                </p>
            </Modal>

            {/* AI Coach Drawer */}
            {coachGoal && (
                <div
                    className="fixed inset-0 z-50 flex justify-end"
                    role="dialog"
                    aria-modal="true"
                    aria-label="AI Goal Coach"
                >
                    <div
                        className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
                        onClick={() => setCoachGoal(null)}
                        aria-hidden="true"
                    />
                    <div className="crm-main-canvas relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-2xl">
                        {/* Drawer Header */}
                        <div className="flex items-start justify-between gap-3 border-b border-[var(--crm-border)] px-5 py-4">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <Sparkles className="h-4 w-4 text-[var(--crm-accent)]" />
                                    <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                        AI Quota Coach
                                    </h2>
                                </div>
                                <p className="mt-0.5 truncate text-[13px] text-[var(--crm-text-muted)]">
                                    {coachGoal.title}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setCoachGoal(null)}
                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                aria-label="Close AI Coach drawer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {/* Goal Snapshot */}
                        <div className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-5 py-3.5">
                            <div className="flex items-center justify-between gap-2 text-[13px]">
                                <span className="font-medium text-[var(--crm-text-muted)]">
                                    {METRIC_META[coachGoal.metric].shortLabel}
                                </span>
                                <Badge
                                    variant={
                                        PACE_META[coachGoal.progress.paceStatus].variant
                                    }
                                    dot
                                    className="text-[12px]"
                                >
                                    {PACE_META[coachGoal.progress.paceStatus].label}
                                </Badge>
                            </div>
                            <div className="mt-1.5 flex items-baseline justify-between text-[14px]">
                                <span className="font-semibold tabular-nums text-[var(--crm-text)]">
                                    {formatMetricValue(
                                        coachGoal.metric,
                                        coachGoal.progress.current,
                                    )}{' '}
                                    /{' '}
                                    {formatMetricValue(
                                        coachGoal.metric,
                                        coachGoal.progress.target,
                                    )}
                                </span>
                                <span className="font-semibold tabular-nums text-[var(--crm-text)]">
                                    {coachGoal.progress.percentage}%
                                </span>
                            </div>
                            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--crm-surface)]">
                                <div
                                    className="h-full rounded-full"
                                    style={{
                                        width: `${Math.min(100, coachGoal.progress.percentage)}%`,
                                        backgroundColor:
                                            PACE_META[coachGoal.progress.paceStatus]
                                                .barColor,
                                    }}
                                />
                            </div>
                            <div className="mt-2 flex items-center justify-between text-[12px] text-[var(--crm-text-muted)]">
                                <span className="inline-flex items-center gap-1">
                                    <Users className="h-3 w-3" />
                                    {coachGoal.owner?.name ?? 'Workspace-wide'}
                                </span>
                                <span>
                                    AI Credits: {coachQuota.remaining}/{coachQuota.limit}
                                </span>
                            </div>
                        </div>

                        {/* Drawer Body */}
                        <div className="flex-1 overflow-y-auto px-5 py-4">
                            {coachLoading ? (
                                <div className="flex flex-col items-center justify-center py-12 text-center">
                                    <Loader2 className="h-6 w-6 animate-spin text-[var(--crm-accent)]" />
                                    <p className="mt-3 text-[14px] font-medium text-[var(--crm-text)]">
                                        Analyzing live CRM pipeline &amp; pacing...
                                    </p>
                                    <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                                        Generating tailored recommendations (1 AI credit)
                                    </p>
                                </div>
                            ) : coachError ? (
                                <div className="rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] p-4 text-[14px] text-[#8E1F0B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                                    <div className="flex items-start gap-2.5">
                                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                                        <div>
                                            <p className="font-semibold">
                                                AI Coach Unavailable
                                            </p>
                                            <p className="mt-1 text-[13px]">
                                                {coachError}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            ) : coachAdvice ? (
                                <div className="polaris-card p-4">
                                    {renderFormattedAdvice(coachAdvice)}
                                </div>
                            ) : null}
                        </div>

                        {/* Drawer Footer */}
                        <div className="flex items-center justify-between gap-3 border-t border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-5 py-3.5">
                            <button
                                type="button"
                                disabled={coachLoading}
                                onClick={() => fetchAiCoach(coachGoal)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface)] disabled:opacity-60"
                            >
                                <RefreshCw
                                    className={`h-3.5 w-3.5 ${coachLoading ? 'animate-spin' : ''}`}
                                />
                                Refresh Advice
                            </button>
                            <button
                                type="button"
                                onClick={() => setCoachGoal(null)}
                                className="rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                            >
                                Done
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
