import React, { useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    Activity as ActivityIcon,
    AlertTriangle,
    ArrowUpRight,
    Calendar,
    Check,
    CheckCircle2,
    Crown,
    Home,
    Layers,
    Mail,
    MessageSquare,
    Phone,
    Sparkles,
    Users,
    X,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import {
    Badge,
    PriorityBadge,
    ScoreBadge,
    StageBadge,
    TaskStatusBadge,
} from '@/Components/Badge';
import type {
    Activity,
    ActivityType,
    AiInsight,
    Deal,
    DealStage,
    OrganizationPlan,
    PageProps,
    Task,
} from '@/types';

interface PipelineStageRow {
    stage: DealStage;
    count: number;
    value: number;
}

interface DashboardKpis {
    pipelineValue: number;
    weightedForecast: number;
    winRate: number;
    wonRevenue: number;
    activeProjects: number;
    openTasks: number;
    overdueTasks: number;
    contactsCount?: number;
}

interface DashboardPlanItem {
    key: OrganizationPlan;
    id: OrganizationPlan;
    name: string;
    tagline: string;
    price_monthly: number;
    price_yearly: number;
    seats_limit: number;
    ai_credits_limit: number;
    badge?: string;
    highlighted?: boolean;
    is_active?: boolean;
    features: string[];
}

interface DashboardPlanSummary {
    plan: OrganizationPlan;
    name: string;
    tagline: string;
    badge?: string;
    price_monthly: number;
    price_yearly: number;
    seats_used: number;
    seats_limit: number;
    ai_credits_used: number;
    ai_credits_limit: number;
    features: string[];
    is_owner: boolean;
}

interface DashboardProps {
    kpis: DashboardKpis;
    pipelineByStage: PipelineStageRow[];
    upcomingTasks: Task[];
    recentActivities: Activity[];
    insights: AiInsight[];
    recentDeals: Deal[];
    plans?: DashboardPlanItem[];
    billingCurrency?: string;
    planSummary?: DashboardPlanSummary;
}

const formatCurrency = (value: number | string | null | undefined) => {
    const num = Number(value ?? 0);
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(Number.isNaN(num) ? 0 : num);
};

const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
    });
};

const stageColors: Record<DealStage, string> = {
    lead: 'bg-[#8C9196]',
    qualified: 'bg-[#2563EB]',
    proposal: 'bg-[#4F46E5]',
    negotiation: 'bg-[#D97706]',
    won: 'bg-[#008060]',
    lost: 'bg-[#D72C0D]',
};

const stageLabels: Record<DealStage, string> = {
    lead: 'Lead',
    qualified: 'Qualified',
    proposal: 'Proposal',
    negotiation: 'Negotiation',
    won: 'Won',
    lost: 'Lost',
};

const activityIcons: Record<ActivityType, React.ElementType> = {
    call: Phone,
    email: Mail,
    meeting: Users,
    note: MessageSquare,
};

function insightEntityUrl(insight: AiInsight): string | null {
    if (!insight.entity_id) return null;
    switch (insight.entity_type) {
        case 'contact':
            return `/contacts/${insight.entity_id}`;
        case 'company':
            return `/companies/${insight.entity_id}`;
        case 'deal':
            return `/deals`;
        case 'project':
            return `/projects/${insight.entity_id}`;
        default:
            return null;
    }
}

export default function Dashboard({
    kpis,
    pipelineByStage = [],
    upcomingTasks = [],
    recentActivities = [],
    insights = [],
    recentDeals = [],
    plans = [],
    billingCurrency = 'USD',
    planSummary,
}: DashboardProps) {
    const { currentOrg, currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const isOwner = Boolean(planSummary?.is_owner ?? currentRole === 'owner');
    const [selectedStage, setSelectedStage] = useState<DealStage | null>(null);
    const [dismissingId, setDismissingId] = useState<number | null>(null);
    const [planModalOpen, setPlanModalOpen] = useState(false);
    const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
    const [switchingPlan, setSwitchingPlan] = useState<OrganizationPlan | null>(null);

    const activePlans = plans.filter((p) => p.is_active !== false);
    const activePlanKey = (planSummary?.plan ?? currentOrg?.plan ?? 'free') as OrganizationPlan;
    const seatUsed = planSummary?.seats_used ?? 1;
    const seatLimit = Math.max(1, planSummary?.seats_limit ?? currentOrg?.seats_limit ?? 5);
    const seatPct = Math.min(100, Math.round((seatUsed / seatLimit) * 100));
    const aiUsed = planSummary?.ai_credits_used ?? currentOrg?.ai_credits_used ?? 0;
    const aiLimit = Math.max(1, planSummary?.ai_credits_limit ?? currentOrg?.ai_credits_limit ?? 500);
    const aiPct = Math.min(100, Math.round((aiUsed / aiLimit) * 100));

    const formatPlanPrice = (amount: number | string | null | undefined) => {
        const num = Number(amount ?? 0);
        try {
            return new Intl.NumberFormat('en-US', {
                style: 'currency',
                currency: billingCurrency || 'USD',
                maximumFractionDigits: num % 1 === 0 ? 0 : 2,
            }).format(Number.isNaN(num) ? 0 : num);
        } catch {
            return `${billingCurrency || 'USD'} ${num}`;
        }
    };

    const handleSwitchPlan = (planKey: OrganizationPlan) => {
        if (!isOwner || planKey === activePlanKey) return;
        setSwitchingPlan(planKey);
        router.patch(
            '/settings/organization',
            { name: currentOrg?.name ?? 'Workspace', plan: planKey },
            {
                preserveScroll: true,
                onFinish: () => {
                    setSwitchingPlan(null);
                    setPlanModalOpen(false);
                },
            },
        );
    };

    const maxStageValue = Math.max(
        1,
        ...pipelineByStage.map((s) => Number(s.value ?? 0)),
    );

    const selectedStageData = selectedStage
        ? pipelineByStage.find((s) => s.stage === selectedStage)
        : null;

    const handleDismissInsight = (id: number) => {
        if (!canMutate) return;
        setDismissingId(id);
        router.patch(
            `/ai/insights/${id}/dismiss`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setDismissingId(null),
            },
        );
    };

    const summaryMetrics = [
        {
            label: 'Pipeline value',
            value: formatCurrency(kpis?.pipelineValue),
            sub: 'Active open deals',
        },
        {
            label: 'Weighted forecast',
            value: formatCurrency(kpis?.weightedForecast),
            sub: 'Probability-adjusted',
        },
        {
            label: 'Win rate',
            value: `${Number(kpis?.winRate ?? 0).toFixed(1)}%`,
            sub: 'Closed won vs lost',
        },
        {
            label: 'Won revenue',
            value: formatCurrency(kpis?.wonRevenue),
            sub: 'Closed won total',
        },
        {
            label: 'Active projects',
            value: String(kpis?.activeProjects ?? 0),
            sub: 'In delivery',
        },
        {
            label: 'Open tasks',
            value: String(kpis?.openTasks ?? 0),
            sub:
                (kpis?.overdueTasks ?? 0) > 0
                    ? `${kpis.overdueTasks} overdue`
                    : 'All on schedule',
            overdue: (kpis?.overdueTasks ?? 0) > 0,
        },
    ];

    return (
        <AppLayout
            title="Executive Overview"
            subtitle={`Real-time revenue, delivery & AI intelligence for ${currentOrg?.name ?? 'your workspace'}`}
            headerIcon={
                <Home className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                <div className="flex items-center gap-2">
                    <Link
                        href="/deals"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        View Pipeline
                        <ArrowUpRight className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                    </Link>
                    <Link
                        href="/ai/insights"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Sparkles className="h-3.5 w-3.5" />
                        AI Insights
                    </Link>
                </div>
            }
        >
            <div className="space-y-4">
                {/* Polaris Metric Summary Strip */}
                <section className="polaris-card grid grid-cols-2 divide-y divide-[var(--crm-border)] sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
                    {summaryMetrics.map((metric) => (
                        <div key={metric.label} className="px-4 py-3">
                            <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                {metric.label}
                            </div>
                            <div className="mt-1 flex items-baseline gap-2">
                                <span className="text-[17px] font-semibold text-[var(--crm-text)] tabular-nums">
                                    {metric.value}
                                </span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-1 text-[12px]">
                                {metric.overdue && (
                                    <AlertTriangle className="h-3 w-3 text-[#8E1F0B] dark:text-rose-400" />
                                )}
                                <span
                                    className={
                                        metric.overdue
                                            ? 'font-medium text-[#8E1F0B] dark:text-rose-400'
                                            : 'text-[var(--crm-text-muted)]'
                                    }
                                >
                                    {metric.sub}
                                </span>
                            </div>
                        </div>
                    ))}
                </section>

                {/* Subscription Plan & Workspace Quotas (wired to SuperAdmin Plans) */}
                <section className="polaris-card p-4 sm:p-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex items-start gap-3.5">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]">
                                <Crown className="h-5 w-5" />
                            </div>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                                        {planSummary?.name ?? 'Free'} Plan
                                    </span>
                                    <Badge
                                        variant={
                                            activePlanKey === 'enterprise'
                                                ? 'violet'
                                                : activePlanKey === 'pro'
                                                  ? 'indigo'
                                                  : 'emerald'
                                        }
                                        dot
                                    >
                                        Active Subscription
                                    </Badge>
                                    {planSummary?.badge && (
                                        <Badge variant="amber">{planSummary.badge}</Badge>
                                    )}
                                    <span className="text-[13px] font-semibold text-[var(--crm-accent)] tabular-nums">
                                        {formatPlanPrice(planSummary?.price_monthly ?? 0)}/mo
                                    </span>
                                </div>
                                <p className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                                    {planSummary?.tagline ||
                                        'Workspace limits and features are synced directly from Platform Plans.'}
                                </p>
                                {(planSummary?.features?.length ?? 0) > 0 && (
                                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                                        {(planSummary?.features ?? []).slice(0, 3).map((feat) => (
                                            <span
                                                key={feat}
                                                className="inline-flex items-center gap-1 text-[12px] text-[var(--crm-text-muted)]"
                                            >
                                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                                                {feat}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center lg:max-w-xl lg:justify-end">
                            <div className="grid flex-1 grid-cols-2 gap-3">
                                <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2">
                                    <div className="flex items-center justify-between text-[12px]">
                                        <span className="text-[var(--crm-text-muted)]">
                                            Team Seats
                                        </span>
                                        <span className="font-semibold text-[var(--crm-text)] tabular-nums">
                                            {seatUsed} / {seatLimit}
                                        </span>
                                    </div>
                                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--crm-border)]">
                                        <div
                                            className="h-full rounded-full bg-[#2563EB] transition-all dark:bg-sky-500"
                                            style={{ width: `${seatPct}%` }}
                                        />
                                    </div>
                                </div>

                                <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2">
                                    <div className="flex items-center justify-between text-[12px]">
                                        <span className="text-[var(--crm-text-muted)]">
                                            AI Credits
                                        </span>
                                        <span className="font-semibold text-[var(--crm-text)] tabular-nums">
                                            {aiUsed.toLocaleString()} / {aiLimit.toLocaleString()}
                                        </span>
                                    </div>
                                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--crm-border)]">
                                        <div
                                            className={`h-full rounded-full transition-all ${
                                                aiPct >= 90
                                                    ? 'bg-[#D72C0D] dark:bg-rose-500'
                                                    : 'bg-[var(--crm-accent)]'
                                            }`}
                                            style={{ width: `${aiPct}%` }}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                                {activePlans.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setPlanModalOpen(true)}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-2 text-[12px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                    >
                                        <Layers className="h-3.5 w-3.5" />
                                        {isOwner ? 'Upgrade / Plans' : 'View Plans'}
                                    </button>
                                )}
                                <Link
                                    href="/settings?tab=billing"
                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    Billing
                                    <ArrowUpRight className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                </Link>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Pipeline Breakdown + AI Insights */}
                <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                    {/* Interactive Pipeline by Stage */}
                    <div className="polaris-card p-4 sm:p-5 xl:col-span-7">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Pipeline by stage
                                </h2>
                                <p className="text-[13px] text-[var(--crm-text-muted)]">
                                    Click any stage bar to inspect deals in that phase
                                </p>
                            </div>
                            {selectedStageData && (
                                <div className="flex items-center gap-2 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] px-2.5 py-1 text-[13px] text-[var(--crm-text)]">
                                    <span className="font-semibold">
                                        {stageLabels[selectedStageData.stage]}:
                                    </span>
                                    <span className="tabular-nums">
                                        {selectedStageData.count} deal
                                        {selectedStageData.count === 1 ? '' : 's'} (
                                        {formatCurrency(selectedStageData.value)})
                                    </span>
                                    <Link
                                        href={`/deals?stage=${selectedStageData.stage}`}
                                        className="ml-1 font-semibold text-[var(--crm-accent)] hover:underline"
                                    >
                                        Open
                                    </Link>
                                </div>
                            )}
                        </div>

                        <div className="mt-4 space-y-2.5">
                            {pipelineByStage.map((row) => {
                                const pct = Math.max(
                                    row.value > 0 ? 6 : 0,
                                    Math.round(
                                        (Number(row.value) / maxStageValue) * 100,
                                    ),
                                );
                                const isSelected = selectedStage === row.stage;
                                return (
                                    <button
                                        key={row.stage}
                                        type="button"
                                        onClick={() =>
                                            setSelectedStage((prev) =>
                                                prev === row.stage ? null : row.stage,
                                            )
                                        }
                                        className={`block w-full rounded-lg border p-2 text-left transition ${
                                            isSelected
                                                ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)]'
                                                : 'border-transparent hover:border-[var(--crm-border)] hover:bg-[var(--crm-surface-muted)]/60'
                                        }`}
                                    >
                                        <div className="mb-1.5 flex items-center justify-between text-[13px]">
                                            <div className="flex items-center gap-2">
                                                <StageBadge stage={row.stage} />
                                                <span className="text-[var(--crm-text-muted)]">
                                                    {row.count}{' '}
                                                    {row.count === 1 ? 'deal' : 'deals'}
                                                </span>
                                            </div>
                                            <span className="font-semibold text-[var(--crm-text)] tabular-nums">
                                                {formatCurrency(row.value)}
                                            </span>
                                        </div>
                                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                            <div
                                                className={`h-full rounded-full transition-all duration-300 ${
                                                    stageColors[row.stage] ??
                                                    'bg-[var(--crm-accent)]'
                                                }`}
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* AI Insights Cards */}
                    <div className="polaris-card flex flex-col p-4 sm:p-5 xl:col-span-5">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]">
                                    <Sparkles className="h-3.5 w-3.5" />
                                </div>
                                <div>
                                    <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                        AI workspace insights
                                    </h2>
                                    <p className="text-[13px] text-[var(--crm-text-muted)]">
                                        Proactive risks &amp; opportunities
                                    </p>
                                </div>
                            </div>
                            <Link
                                href="/ai/insights"
                                className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--crm-accent)] hover:underline"
                            >
                                Go to Insights
                                <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>
                        </div>

                        <div className="mt-4 flex-1 space-y-2.5">
                            {insights.length === 0 ? (
                                <div className="flex h-44 flex-col items-center justify-center rounded-lg border border-dashed border-[var(--crm-border-strong)] p-5 text-center">
                                    <Sparkles className="mb-2 h-5 w-5 text-[var(--crm-text-muted)]" />
                                    <p className="text-[13px] text-[var(--crm-text-muted)]">
                                        No active insights right now. Run a workspace
                                        scan on the AI Insights page.
                                    </p>
                                    <Link
                                        href="/ai/insights"
                                        className="mt-3 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        Open AI Insights
                                    </Link>
                                </div>
                            ) : (
                                insights.map((insight) => {
                                    const link = insightEntityUrl(insight);
                                    return (
                                        <div
                                            key={insight.id}
                                            className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 transition hover:border-[var(--crm-border-strong)]"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <Badge variant="indigo">
                                                        {insight.category}
                                                    </Badge>
                                                    <ScoreBadge
                                                        score={insight.confidence}
                                                        suffix="% conf"
                                                    />
                                                </div>
                                                {canMutate && (
                                                    <button
                                                        type="button"
                                                        disabled={
                                                            dismissingId === insight.id
                                                        }
                                                        onClick={() =>
                                                            handleDismissInsight(
                                                                insight.id,
                                                            )
                                                        }
                                                        className="rounded-md p-1 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]"
                                                        title="Dismiss insight"
                                                    >
                                                        <X className="h-3.5 w-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                            <h3 className="mt-2 text-[14px] font-semibold text-[var(--crm-text)]">
                                                {insight.title}
                                            </h3>
                                            <p className="mt-0.5 line-clamp-2 text-[13px] text-[var(--crm-text-muted)]">
                                                {insight.summary}
                                            </p>
                                            {link && (
                                                <Link
                                                    href={link}
                                                    className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-medium text-[var(--crm-accent)] hover:underline"
                                                >
                                                    Inspect {insight.entity_type}
                                                    <ArrowUpRight className="h-3 w-3" />
                                                </Link>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </section>

                {/* Recent Deals, Upcoming Tasks, Recent Activity */}
                <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    {/* Recent Deals */}
                    <div className="polaris-card overflow-hidden lg:col-span-5">
                        <div className="flex items-center justify-between border-b border-[var(--crm-border)] px-4 py-3">
                            <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                Recent deals
                            </h2>
                            <Link
                                href="/deals"
                                className="text-[13px] font-medium text-[var(--crm-accent)] hover:underline"
                            >
                                All deals
                            </Link>
                        </div>

                        <div className="overflow-x-auto">
                            {recentDeals.length === 0 ? (
                                <p className="py-8 text-center text-[13px] text-[var(--crm-text-muted)]">
                                    No deals yet.
                                </p>
                            ) : (
                                <table className="w-full text-left text-[14px]">
                                    <thead>
                                        <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                            <th className="px-4 py-2 font-medium">Deal</th>
                                            <th className="px-3 py-2 font-medium">Stage</th>
                                            <th className="px-3 py-2 text-right font-medium">
                                                Value
                                            </th>
                                            <th className="px-4 py-2 text-right font-medium">
                                                AI
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {recentDeals.map((deal) => (
                                            <tr
                                                key={deal.id}
                                                className="hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="px-4 py-2.5">
                                                    <Link
                                                        href="/deals"
                                                        className="font-medium text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                    >
                                                        {deal.title}
                                                    </Link>
                                                    {deal.company && (
                                                        <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                            {deal.company.name}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <StageBadge stage={deal.stage} />
                                                </td>
                                                <td className="px-3 py-2.5 text-right font-semibold text-[var(--crm-text)] tabular-nums">
                                                    {formatCurrency(deal.value)}
                                                </td>
                                                <td className="px-4 py-2.5 text-right">
                                                    <ScoreBadge
                                                        score={deal.ai_win_score}
                                                        suffix="%"
                                                    />
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>

                    {/* Upcoming Tasks */}
                    <div className="polaris-card flex flex-col lg:col-span-4">
                        <div className="flex items-center justify-between border-b border-[var(--crm-border)] px-4 py-3">
                            <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                Upcoming tasks
                            </h2>
                            <Link
                                href="/tasks"
                                className="text-[13px] font-medium text-[var(--crm-accent)] hover:underline"
                            >
                                My Tasks
                            </Link>
                        </div>

                        <div className="divide-y divide-[var(--crm-border)]">
                            {upcomingTasks.length === 0 ? (
                                <p className="py-8 text-center text-[13px] text-[var(--crm-text-muted)]">
                                    No upcoming tasks.
                                </p>
                            ) : (
                                upcomingTasks.map((task) => {
                                    const isOverdue =
                                        task.due_date &&
                                        task.status !== 'done' &&
                                        new Date(task.due_date) <
                                            new Date(new Date().toDateString());
                                    return (
                                        <Link
                                            key={task.id}
                                            href={`/projects/${task.project_id}`}
                                            className="flex items-start justify-between gap-3 px-4 py-2.5 transition hover:bg-[var(--crm-surface-muted)]/60"
                                        >
                                            <div className="min-w-0">
                                                <p className="truncate text-[14px] font-medium text-[var(--crm-text)]">
                                                    {task.title}
                                                </p>
                                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                                    <TaskStatusBadge
                                                        status={task.status}
                                                    />
                                                    <PriorityBadge
                                                        priority={task.priority}
                                                    />
                                                    {task.project && (
                                                        <span className="truncate text-[12px] text-[var(--crm-text-muted)]">
                                                            {task.project.name}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <span
                                                className={`inline-flex shrink-0 items-center gap-1 text-[12px] tabular-nums ${
                                                    isOverdue
                                                        ? 'font-medium text-[#8E1F0B] dark:text-rose-400'
                                                        : 'text-[var(--crm-text-muted)]'
                                                }`}
                                            >
                                                <Calendar className="h-3 w-3" />
                                                {formatDate(task.due_date)}
                                            </span>
                                        </Link>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    {/* Recent Activity Stream */}
                    <div className="polaris-card flex flex-col lg:col-span-3">
                        <div className="flex items-center justify-between border-b border-[var(--crm-border)] px-4 py-3">
                            <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                Activity stream
                            </h2>
                            <ActivityIcon className="h-4 w-4 text-[var(--crm-text-muted)]" />
                        </div>

                        <div className="divide-y divide-[var(--crm-border)] px-4">
                            {recentActivities.length === 0 ? (
                                <p className="py-8 text-center text-[13px] text-[var(--crm-text-muted)]">
                                    No recent activity logged.
                                </p>
                            ) : (
                                recentActivities.map((act) => {
                                    const Icon =
                                        activityIcons[act.type] ?? MessageSquare;
                                    return (
                                        <div
                                            key={act.id}
                                            className="flex items-start gap-2.5 py-2.5"
                                        >
                                            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]">
                                                <Icon className="h-3.5 w-3.5" />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-[13px] font-medium text-[var(--crm-text)]">
                                                    {act.subject}
                                                </p>
                                                <p className="mt-0.5 truncate text-[12px] text-[var(--crm-text-muted)]">
                                                    {act.actor?.name ?? 'System'}
                                                    {act.contact
                                                        ? ` · ${act.contact.name}`
                                                        : act.deal
                                                          ? ` · ${act.deal.title}`
                                                          : act.project
                                                            ? ` · ${act.project.name}`
                                                            : ''}
                                                </p>
                                                <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                    {formatDate(act.created_at)}
                                                </span>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </section>
            </div>

            {/* Plan Comparison & Switch Modal (live from SuperAdmin Plans) */}
            {planModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 shadow-2xl">
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <h3 className="text-lg font-semibold text-[var(--crm-text)]">
                                        Workspace Subscription Plans
                                    </h3>
                                    <Badge variant="indigo">
                                        Current: {planSummary?.name ?? 'Free'}
                                    </Badge>
                                </div>
                                <p className="mt-1 text-xs text-[var(--crm-text-muted)]">
                                    {isOwner
                                        ? 'Compare plans configured by platform administration and upgrade or adjust your workspace tier.'
                                        : 'Compare available plans configured by platform administration. Only workspace owners can switch plans.'}
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="inline-flex rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-0.5 text-xs font-medium">
                                    <button
                                        type="button"
                                        onClick={() => setBillingCycle('monthly')}
                                        className={`rounded-md px-2.5 py-1 transition ${
                                            billingCycle === 'monthly'
                                                ? 'bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-xs'
                                                : 'text-[var(--crm-text-muted)]'
                                        }`}
                                    >
                                        Monthly
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setBillingCycle('yearly')}
                                        className={`rounded-md px-2.5 py-1 transition ${
                                            billingCycle === 'yearly'
                                                ? 'bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-xs'
                                                : 'text-[var(--crm-text-muted)]'
                                        }`}
                                    >
                                        Yearly
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setPlanModalOpen(false)}
                                    className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        </div>

                        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                            {activePlans.map((plan) => {
                                const isCurrent = plan.key === activePlanKey;
                                const price =
                                    billingCycle === 'yearly'
                                        ? plan.price_yearly
                                        : plan.price_monthly;
                                return (
                                    <div
                                        key={plan.key}
                                        className={`polaris-card flex flex-col justify-between p-5 ${
                                            isCurrent
                                                ? 'ring-2 ring-[var(--crm-accent)]'
                                                : plan.highlighted
                                                  ? 'border-[var(--crm-accent)]/60'
                                                  : ''
                                        }`}
                                    >
                                        <div>
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-base font-semibold text-[var(--crm-text)]">
                                                    {plan.name}
                                                </span>
                                                {isCurrent ? (
                                                    <Badge variant="emerald" dot>
                                                        Current
                                                    </Badge>
                                                ) : plan.badge ? (
                                                    <Badge variant="indigo">
                                                        {plan.badge}
                                                    </Badge>
                                                ) : null}
                                            </div>
                                            <div className="mt-2 flex items-baseline gap-1">
                                                <span className="text-2xl font-bold text-[var(--crm-text)] tabular-nums">
                                                    {formatPlanPrice(price)}
                                                </span>
                                                <span className="text-xs text-[var(--crm-text-muted)]">
                                                    / {billingCycle === 'yearly' ? 'yr' : 'mo'}
                                                </span>
                                            </div>
                                            <p className="mt-1.5 text-xs text-[var(--crm-text-muted)]">
                                                {plan.tagline}
                                            </p>

                                            <div className="mt-4 space-y-2 border-t border-[var(--crm-border)] pt-3 text-xs">
                                                <div className="flex items-center gap-2 font-medium text-[var(--crm-text)]">
                                                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                                                    Up to {plan.seats_limit} team seats
                                                </div>
                                                <div className="flex items-center gap-2 font-medium text-[var(--crm-text)]">
                                                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                                                    {plan.ai_credits_limit.toLocaleString()} AI credits / month
                                                </div>
                                                {plan.features.map((feat) => (
                                                    <div
                                                        key={feat}
                                                        className="flex items-start gap-2 text-[var(--crm-text-muted)]"
                                                    >
                                                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                                        <span>{feat}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            disabled={
                                                !isOwner ||
                                                isCurrent ||
                                                switchingPlan === plan.key
                                            }
                                            onClick={() => handleSwitchPlan(plan.key)}
                                            className={`mt-5 w-full rounded-lg px-4 py-2 text-xs font-semibold transition ${
                                                isCurrent
                                                    ? 'border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                                    : isOwner
                                                      ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] hover:opacity-90'
                                                      : 'cursor-not-allowed border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)] opacity-60'
                                            }`}
                                        >
                                            {isCurrent
                                                ? 'Active Plan'
                                                : switchingPlan === plan.key
                                                  ? 'Switching...'
                                                  : `Switch to ${plan.name}`}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
