import React, { useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    BookOpen,
    Check,
    CheckSquare,
    Home,
    Mail,
    MessageSquare,
    Phone,
    Plus,
    ShieldCheck,
    Sparkles,
    Users,
    X,
} from 'lucide-react';
import AppLayout, { openAiCopilot } from '@/Layouts/AppLayout';
import ModuleGuideModal from '@/Components/Onboarding/ModuleGuideModal';
import { MODULE_GUIDE_CATALOG } from '@/lib/moduleGuideCatalog';
import { Badge, StageBadge } from '@/Components/Badge';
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
    insights?: AiInsight[];
    aiInsights?: AiInsight[];
    recentDeals: Deal[];
    plans?: DashboardPlanItem[];
    planCatalog?: DashboardPlanItem[];
    billingCurrency?: string;
    planSummary?: DashboardPlanSummary;
    plan?: DashboardPlanSummary;
    twoFactorEnabled?: boolean;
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
    qualified: 'bg-[#0078D4]',
    proposal: 'bg-[#4F46E5]',
    negotiation: 'bg-[#D97706]',
    won: 'bg-[#107C10]',
    lost: 'bg-[#D13438]',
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
    insights,
    aiInsights,
    recentDeals = [],
    plans,
    planCatalog,
    billingCurrency = 'USD',
    planSummary,
    plan,
    twoFactorEnabled = true,
}: DashboardProps) {
    const { auth, currentOrg, currentRole, moduleSetup, orgSettings, planGates, hiddenModules } =
        usePage<PageProps>().props;
    const [twoFaBannerDismissed, setTwoFaBannerDismissed] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        return window.sessionStorage.getItem('modrix_dismiss_2fa_banner') === '1';
    });
    const canMutate = currentRole !== 'viewer';
    const resolvedPlanSummary = planSummary ?? plan;
    const resolvedPlans = plans ?? planCatalog ?? [];
    const resolvedInsights = insights ?? aiInsights ?? [];
    const isOwner = Boolean(resolvedPlanSummary?.is_owner ?? currentRole === 'owner');

    const [dismissingId, setDismissingId] = useState<number | null>(null);
    const [planModalOpen, setPlanModalOpen] = useState(false);
    const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
    const [switchingPlan, setSwitchingPlan] = useState<OrganizationPlan | null>(null);
    const [activityModalOpen, setActivityModalOpen] = useState(false);
    const [guideModalModule, setGuideModalModule] = useState<string | null>(null);

    const activeModuleItems = MODULE_GUIDE_CATALOG.filter(
        (m) =>
            !(Array.isArray(hiddenModules) && hiddenModules.includes(m.key)) &&
            Boolean(moduleSetup?.modules?.[m.key] ?? true),
    );
    const showGuideBanner = !orgSettings?.onboarding_guide_dismissed;

    const activityForm = useForm<{
        type: ActivityType;
        subject: string;
        body: string;
    }>({
        type: 'call',
        subject: '',
        body: '',
    });

    const activePlans = resolvedPlans.filter((p) => p.is_active !== false);
    const activePlanKey = (resolvedPlanSummary?.plan ?? currentOrg?.plan ?? 'free') as OrganizationPlan;
    const seatUsed = resolvedPlanSummary?.seats_used ?? 1;
    const seatLimit = Math.max(1, resolvedPlanSummary?.seats_limit ?? currentOrg?.seats_limit ?? 5);
    const seatPct = Math.min(100, Math.round((seatUsed / seatLimit) * 100));
    const aiUsed = resolvedPlanSummary?.ai_credits_used ?? currentOrg?.ai_credits_used ?? 0;
    const aiLimit = Math.max(1, resolvedPlanSummary?.ai_credits_limit ?? currentOrg?.ai_credits_limit ?? 500);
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

    const handleQuickActivitySubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!canMutate || !activityForm.data.subject.trim()) return;
        activityForm.post('/activities', {
            preserveScroll: true,
            onSuccess: () => {
                activityForm.reset();
                setActivityModalOpen(false);
            },
        });
    };

    const firstName = auth.user?.name?.split(' ')[0] ?? 'there';
    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

    const openStages: DealStage[] = ['lead', 'qualified', 'proposal', 'negotiation'];
    const openStageRows = openStages.map(
        (stage) =>
            pipelineByStage.find((s) => s.stage === stage) ?? { stage, count: 0, value: 0 },
    );
    const openPipelineTotal = openStageRows.reduce((sum, row) => sum + Number(row.value ?? 0), 0);
    const overdueCount = kpis?.overdueTasks ?? 0;
    const showTwoFaNotice = !twoFactorEnabled && !twoFaBannerDismissed;

    const dismissTwoFa = () => {
        setTwoFaBannerDismissed(true);
        if (typeof window !== 'undefined') {
            window.sessionStorage.setItem('modrix_dismiss_2fa_banner', '1');
        }
    };

    const isTaskOverdue = (task: Task) =>
        Boolean(
            task.due_date &&
                task.status !== 'done' &&
                new Date(task.due_date) < new Date(new Date().toDateString()),
        );

    const cardTitle = 'text-[14px] font-semibold text-[var(--crm-text)]';
    const cardLink =
        'inline-flex items-center gap-1 rounded text-[12.5px] font-semibold text-[var(--crm-accent)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--crm-accent)]';

    return (
        <AppLayout
            title={`${greeting}, ${firstName}`}
            subtitle={`Here's where ${currentOrg?.name ?? 'your workspace'} stands today.`}
            headerIcon={<Home className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex items-center gap-2">
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => setActivityModalOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Phone className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                            Log activity
                        </button>
                    )}
                    <Link
                        href="/deals"
                        className="inline-flex items-center gap-1.5 rounded-md bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        New deal
                    </Link>
                </div>
            }
        >
            <div className="mx-auto max-w-[1280px] space-y-4">
                {/* Notices: short, dismissible */}
                {(showTwoFaNotice || showGuideBanner) && (
                    <div className="space-y-2">
                        {showTwoFaNotice && (
                            <div
                                role="note"
                                className="flex items-start gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3.5 py-2 text-[13px]"
                            >
                                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--crm-accent)]" />
                                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
                                    <p className="text-[var(--crm-text)]">
                                        Turn on two-factor sign-in to protect your account.
                                    </p>
                                    <Link href="/settings?tab=profile#two-factor" className={cardLink}>
                                        Set up two-factor
                                    </Link>
                                </div>
                                <button
                                    type="button"
                                    onClick={dismissTwoFa}
                                    aria-label="Dismiss two-factor notice"
                                    className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        )}
                        {showGuideBanner && (
                            <div
                                role="note"
                                className="flex items-start gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3.5 py-2 text-[13px]"
                            >
                                <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[var(--crm-accent)]" />
                                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
                                    <p className="text-[var(--crm-text)]">
                                        {activeModuleItems.length} modules are turned on. Each has a short
                                        getting-started guide.
                                    </p>
                                    <span className="flex gap-4">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setGuideModalModule(activeModuleItems[0]?.key ?? 'contacts')
                                            }
                                            className={cardLink}
                                        >
                                            Open guides
                                        </button>
                                        <Link href="/onboarding" className={cardLink}>
                                            Choose modules
                                        </Link>
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() =>
                                        router.post(
                                            '/onboarding/dismiss-guide',
                                            { dismissed: true },
                                            { preserveScroll: true },
                                        )
                                    }
                                    aria-label="Dismiss module guide notice"
                                    className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {/* Headline numbers + pipeline by stage */}
                <section aria-label="Key numbers" className="polaris-card p-4 sm:p-5">
                    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
                        <div>
                            <dt className="text-[12.5px] text-[var(--crm-text-muted)]">Open pipeline</dt>
                            <dd className="mt-1 text-[24px] font-bold leading-none tracking-tight text-[var(--crm-text)] tabular-nums">
                                {formatCurrency(openPipelineTotal)}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-[12.5px] text-[var(--crm-text-muted)]">Won revenue</dt>
                            <dd className="mt-1 text-[24px] font-bold leading-none tracking-tight text-[var(--crm-text)] tabular-nums">
                                {formatCurrency(kpis?.wonRevenue)}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-[12.5px] text-[var(--crm-text-muted)]">Win rate</dt>
                            <dd className="mt-1 text-[24px] font-bold leading-none tracking-tight text-[var(--crm-text)] tabular-nums">
                                {Number(kpis?.winRate ?? 0).toFixed(1)}%
                            </dd>
                        </div>
                        <div>
                            <dt className="text-[12.5px] text-[var(--crm-text-muted)]">Overdue tasks</dt>
                            <dd
                                className={`mt-1 text-[24px] font-bold leading-none tracking-tight tabular-nums ${
                                    overdueCount > 0
                                        ? 'text-[#C4262E] dark:text-rose-400'
                                        : 'text-[var(--crm-text)]'
                                }`}
                            >
                                {overdueCount}
                                <span className="ml-1.5 text-[13px] font-medium text-[var(--crm-text-muted)]">
                                    of {kpis?.openTasks ?? 0} open
                                </span>
                            </dd>
                        </div>
                    </dl>

                    <div className="mt-5 border-t border-[var(--crm-border)] pt-4">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-[13px] font-semibold text-[var(--crm-text)]">
                                Open pipeline by stage
                            </h2>
                            <Link href="/deals" className={cardLink}>
                                View pipeline
                            </Link>
                        </div>

                        {openPipelineTotal > 0 ? (
                            <div
                                className="mt-2.5 flex h-3 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]"
                                role="img"
                                aria-label={openStageRows
                                    .map((r) => `${stageLabels[r.stage]} ${formatCurrency(r.value)}`)
                                    .join(', ')}
                            >
                                {openStageRows
                                    .filter((r) => Number(r.value) > 0)
                                    .map((row) => (
                                        <div
                                            key={row.stage}
                                            className={`h-full ${stageColors[row.stage]} border-r-2 border-[var(--crm-surface)] last:border-r-0`}
                                            style={{
                                                width: `${(Number(row.value) / openPipelineTotal) * 100}%`,
                                            }}
                                        />
                                    ))}
                            </div>
                        ) : (
                            <p className="mt-2 text-[12.5px] text-[var(--crm-text-muted)]">
                                No open deals yet. Add one to see your pipeline here.
                            </p>
                        )}

                        <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
                            {openStageRows.map((row) => (
                                <li key={row.stage}>
                                    <Link
                                        href={`/deals?stage=${row.stage}`}
                                        className="group block rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--crm-accent)]"
                                    >
                                        <span className="flex items-center gap-1.5 text-[12.5px] text-[var(--crm-text-muted)] group-hover:text-[var(--crm-text)]">
                                            <span
                                                className={`inline-block h-2 w-2 rounded-full ${stageColors[row.stage]}`}
                                            />
                                            {stageLabels[row.stage]}
                                            <span className="tabular-nums">({row.count})</span>
                                        </span>
                                        <span className="mt-0.5 block text-[13.5px] font-semibold text-[var(--crm-text)] tabular-nums">
                                            {formatCurrency(row.value)}
                                        </span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    {/* Left column */}
                    <div className="flex flex-col gap-4 lg:col-span-7">
                        <section className="polaris-card overflow-hidden" aria-labelledby="dash-deals">
                            <div className="flex items-center justify-between px-4 pb-2 pt-3.5">
                                <h2 id="dash-deals" className={cardTitle}>
                                    Recent deals
                                </h2>
                                <Link href="/deals" className={cardLink}>
                                    All deals
                                </Link>
                            </div>
                            {recentDeals.length === 0 ? (
                                <p className="px-4 pb-5 pt-2 text-[13px] text-[var(--crm-text-muted)]">
                                    No deals yet. Use New deal to add your first one.
                                </p>
                            ) : (
                                <ul className="divide-y divide-[var(--crm-border)] border-t border-[var(--crm-border)]">
                                    {recentDeals.slice(0, 5).map((deal) => (
                                        <li key={deal.id}>
                                            <Link
                                                href="/deals"
                                                className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <div className="min-w-0 flex-1">
                                                    <p className="truncate text-[13px] font-semibold text-[var(--crm-text)]">
                                                        {deal.title}
                                                    </p>
                                                    {deal.company && (
                                                        <p className="truncate text-[12px] text-[var(--crm-text-muted)]">
                                                            {deal.company.name}
                                                        </p>
                                                    )}
                                                </div>
                                                <span className="hidden sm:block">
                                                    <StageBadge stage={deal.stage} />
                                                </span>
                                                <span className="w-24 shrink-0 text-right text-[13px] font-semibold text-[var(--crm-text)] tabular-nums">
                                                    {formatCurrency(deal.value)}
                                                </span>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>

                        <section className="polaris-card overflow-hidden" aria-labelledby="dash-activity">
                            <div className="px-4 pb-2 pt-3.5">
                                <h2 id="dash-activity" className={cardTitle}>
                                    Recent activity
                                </h2>
                            </div>
                            {recentActivities.length === 0 ? (
                                <p className="px-4 pb-5 pt-2 text-[13px] text-[var(--crm-text-muted)]">
                                    Calls, emails and meetings you log will show up here.
                                </p>
                            ) : (
                                <ul className="divide-y divide-[var(--crm-border)] border-t border-[var(--crm-border)]">
                                    {recentActivities.slice(0, 4).map((act) => {
                                        const Icon = activityIcons[act.type] ?? MessageSquare;
                                        const related =
                                            act.contact?.name ?? act.deal?.title ?? act.project?.name;
                                        return (
                                            <li key={act.id} className="flex items-start gap-3 px-4 py-2.5">
                                                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--crm-text-muted)]" />
                                                <div className="min-w-0 flex-1">
                                                    <p className="truncate text-[13px] text-[var(--crm-text)]">
                                                        {act.subject}
                                                    </p>
                                                    <p className="truncate text-[12px] text-[var(--crm-text-muted)]">
                                                        {act.actor?.name ?? 'System'}
                                                        {related ? `, ${related}` : ''}
                                                    </p>
                                                </div>
                                                <span className="shrink-0 text-[12px] text-[var(--crm-text-muted)] tabular-nums">
                                                    {formatDate(act.created_at)}
                                                </span>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </section>
                    </div>

                    {/* Right column */}
                    <div className="flex flex-col gap-4 lg:col-span-5">
                        <section className="polaris-card overflow-hidden" aria-labelledby="dash-tasks">
                            <div className="flex items-center justify-between px-4 pb-2 pt-3.5">
                                <h2 id="dash-tasks" className={cardTitle}>
                                    Up next
                                </h2>
                                <Link href="/tasks" className={cardLink}>
                                    My tasks
                                </Link>
                            </div>
                            {upcomingTasks.length === 0 ? (
                                <p className="px-4 pb-5 pt-2 text-[13px] text-[var(--crm-text-muted)]">
                                    You're all caught up.
                                </p>
                            ) : (
                                <ul className="divide-y divide-[var(--crm-border)] border-t border-[var(--crm-border)]">
                                    {upcomingTasks.slice(0, 5).map((task) => {
                                        const overdue = isTaskOverdue(task);
                                        return (
                                            <li key={task.id}>
                                                <Link
                                                    href={task.project_id ? `/projects/${task.project_id}` : '/tasks'}
                                                    className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-[var(--crm-surface-muted)]/60"
                                                >
                                                    <CheckSquare className="h-4 w-4 shrink-0 text-[var(--crm-text-muted)]" />
                                                    <p className="min-w-0 flex-1 truncate text-[13px] text-[var(--crm-text)]">
                                                        {task.title}
                                                    </p>
                                                    <span
                                                        className={`shrink-0 text-[12px] tabular-nums ${
                                                            overdue
                                                                ? 'font-semibold text-[#C4262E] dark:text-rose-400'
                                                                : 'text-[var(--crm-text-muted)]'
                                                        }`}
                                                    >
                                                        {overdue ? 'Overdue, ' : ''}
                                                        {formatDate(task.due_date)}
                                                    </span>
                                                </Link>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </section>

                        <section className="polaris-card overflow-hidden" aria-labelledby="dash-ai">
                            <div className="flex items-center justify-between px-4 pb-2 pt-3.5">
                                <h2 id="dash-ai" className={cardTitle}>
                                    AI insights
                                </h2>
                                <button
                                    type="button"
                                    onClick={() => openAiCopilot()}
                                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--crm-border-strong)] px-2.5 py-1 text-[12.5px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <Sparkles className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                    Ask AI
                                </button>
                            </div>
                            {resolvedInsights.length === 0 ? (
                                <p className="px-4 pb-5 pt-2 text-[13px] text-[var(--crm-text-muted)]">
                                    Nothing needs your attention right now.
                                </p>
                            ) : (
                                <>
                                    <ul className="divide-y divide-[var(--crm-border)] border-t border-[var(--crm-border)]">
                                        {resolvedInsights.slice(0, 2).map((insight) => {
                                            const link = insightEntityUrl(insight);
                                            return (
                                                <li key={insight.id} className="flex items-start gap-2 px-4 py-2.5">
                                                    <div className="min-w-0 flex-1">
                                                        {link ? (
                                                            <Link
                                                                href={link}
                                                                className="text-[13px] font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                            >
                                                                {insight.title}
                                                            </Link>
                                                        ) : (
                                                            <p className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                                {insight.title}
                                                            </p>
                                                        )}
                                                        <p className="mt-0.5 line-clamp-2 text-[12px] text-[var(--crm-text-muted)]">
                                                            {insight.summary}
                                                        </p>
                                                    </div>
                                                    {canMutate && (
                                                        <button
                                                            type="button"
                                                            disabled={dismissingId === insight.id}
                                                            onClick={() => handleDismissInsight(insight.id)}
                                                            aria-label={`Dismiss insight: ${insight.title}`}
                                                            className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] disabled:opacity-50"
                                                        >
                                                            <X className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                    {resolvedInsights.length > 2 && (
                                        <div className="border-t border-[var(--crm-border)] px-4 py-2">
                                            <Link href="/ai/insights" className={cardLink}>
                                                See all {resolvedInsights.length} insights
                                            </Link>
                                        </div>
                                    )}
                                </>
                            )}
                        </section>
                    </div>
                </div>

                {/* Plan and usage, kept quiet */}
                <p className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 pb-2 text-[12.5px] text-[var(--crm-text-muted)]">
                    <span>
                        {resolvedPlanSummary?.name ?? 'Free'} plan: {seatUsed} of {seatLimit} seats,{' '}
                        <span className={aiPct >= 90 ? 'font-semibold text-[#C4262E] dark:text-rose-400' : ''}>
                            {aiUsed.toLocaleString()} of {aiLimit.toLocaleString()} AI credits
                        </span>{' '}
                        used
                    </span>
                    {activePlans.length > 0 && (
                        <button type="button" onClick={() => setPlanModalOpen(true)} className={cardLink}>
                            {isOwner ? 'Change plan' : 'View plans'}
                        </button>
                    )}
                </p>
            </div>

            {/* Quick Log Activity Modal */}
            {activityModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-md rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 shadow-2xl">
                        <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
                            <h2 className="text-[16px] font-bold tracking-tight text-[var(--crm-text)]">
                                Log Activity
                            </h2>
                            <button
                                type="button"
                                onClick={() => setActivityModalOpen(false)}
                                className="rounded-md p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={handleQuickActivitySubmit} className="mt-4 space-y-3">
                            <div>
                                <label className="block text-[12px] font-semibold text-[var(--crm-text)]">
                                    Type
                                </label>
                                <select
                                    value={activityForm.data.type}
                                    onChange={(e) =>
                                        activityForm.setData('type', e.target.value as ActivityType)
                                    }
                                    className="mt-1 w-full rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] text-[var(--crm-text)]"
                                >
                                    <option value="call">Call</option>
                                    <option value="email">Email</option>
                                    <option value="meeting">Meeting</option>
                                    <option value="note">Note</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-[12px] font-semibold text-[var(--crm-text)]">
                                    Subject
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={activityForm.data.subject}
                                    onChange={(e) => activityForm.setData('subject', e.target.value)}
                                    placeholder="e.g., Quarterly check-in with Acme Corp"
                                    className="mt-1 w-full rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] text-[var(--crm-text)]"
                                />
                            </div>

                            <div>
                                <label className="block text-[12px] font-semibold text-[var(--crm-text)]">
                                    Notes
                                </label>
                                <textarea
                                    rows={3}
                                    value={activityForm.data.body}
                                    onChange={(e) => activityForm.setData('body', e.target.value)}
                                    placeholder="Optional summary or next steps..."
                                    className="mt-1 w-full rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] text-[var(--crm-text)]"
                                />
                            </div>

                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setActivityModalOpen(false)}
                                    className="rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={activityForm.processing}
                                    className="rounded-md bg-[var(--crm-primary)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                                >
                                    {activityForm.processing ? 'Saving...' : 'Save Activity'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Plan Comparison & Switch Modal (live from SuperAdmin Plans) */}
            {planModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 shadow-2xl">
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <h2 className="text-lg font-bold tracking-tight text-[var(--crm-text)]">
                                        Workspace Subscription Plans
                                    </h2>
                                    <Badge variant="indigo">
                                        Current: {resolvedPlanSummary?.name ?? 'Free'}
                                    </Badge>
                                </div>
                                <p className="mt-1 text-xs text-[var(--crm-text-muted)]">
                                    {isOwner
                                        ? 'Compare plans configured by platform administration and upgrade or adjust your workspace tier.'
                                        : 'Compare available plans configured by platform administration. Only workspace owners can switch plans.'}
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="inline-flex rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-0.5 text-xs font-semibold">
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
                            {activePlans.map((planItem) => {
                                const isCurrent = planItem.key === activePlanKey;
                                const price =
                                    billingCycle === 'yearly'
                                        ? planItem.price_yearly
                                        : planItem.price_monthly;
                                return (
                                    <div
                                        key={planItem.key}
                                        className={`polaris-card flex flex-col justify-between p-5 ${
                                            isCurrent
                                                ? 'ring-2 ring-[var(--crm-accent)]'
                                                : planItem.highlighted
                                                  ? 'border-[var(--crm-accent)]/60'
                                                  : ''
                                        }`}
                                    >
                                        <div>
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-base font-semibold text-[var(--crm-text)]">
                                                    {planItem.name}
                                                </span>
                                                {isCurrent ? (
                                                    <Badge variant="emerald" dot>
                                                        Current
                                                    </Badge>
                                                ) : planItem.badge ? (
                                                    <Badge variant="indigo">
                                                        {planItem.badge}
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
                                                {planItem.tagline}
                                            </p>

                                            <div className="mt-4 space-y-2 border-t border-[var(--crm-border)] pt-3 text-xs">
                                                <div className="flex items-center gap-2 font-medium text-[var(--crm-text)]">
                                                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                                                    Up to {planItem.seats_limit} team seats
                                                </div>
                                                <div className="flex items-center gap-2 font-medium text-[var(--crm-text)]">
                                                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                                                    {planItem.ai_credits_limit.toLocaleString()} AI credits / month
                                                </div>
                                                {planItem.features.map((feat) => (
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
                                                switchingPlan === planItem.key
                                            }
                                            onClick={() => handleSwitchPlan(planItem.key)}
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
                                                : switchingPlan === planItem.key
                                                  ? 'Switching...'
                                                  : `Switch to ${planItem.name}`}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            <ModuleGuideModal
                show={Boolean(guideModalModule)}
                onClose={() => setGuideModalModule(null)}
                initialModuleKey={guideModalModule}
                enabledModules={moduleSetup?.modules ?? {}}
                planGates={(planGates as Record<string, boolean>) ?? {}}
                hiddenModules={Array.isArray(hiddenModules) ? (hiddenModules as string[]) : []}
            />
        </AppLayout>
    );
}
