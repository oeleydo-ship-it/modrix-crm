import React, { useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Activity as ActivityIcon,
    AlertTriangle,
    ArrowUpRight,
    BookOpen,
    Bot,
    Briefcase,
    Calendar,
    Check,
    CheckCircle2,
    CheckSquare,
    Crown,
    FileText,
    FolderKanban,
    Home,
    Layers,
    LayoutGrid,
    Mail,
    MessageSquare,
    Phone,
    Plus,
    Receipt,
    Settings,
    ShieldCheck,
    Smartphone,
    Sparkles,
    TrendingUp,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import AppLayout, { openAiCopilot } from '@/Layouts/AppLayout';
import ModuleGuideModal from '@/Components/Onboarding/ModuleGuideModal';
import { MODULE_GUIDE_CATALOG } from '@/lib/moduleGuideCatalog';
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

const copilotQuickPrompts = [
    'Summarize pipeline risks',
    'Prioritize overdue tasks',
    'Review top open deals',
];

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
    const [show2faGuide, setShow2faGuide] = useState(false);
    const canMutate = currentRole !== 'viewer';
    const resolvedPlanSummary = planSummary ?? plan;
    const resolvedPlans = plans ?? planCatalog ?? [];
    const resolvedInsights = insights ?? aiInsights ?? [];
    const isOwner = Boolean(resolvedPlanSummary?.is_owner ?? currentRole === 'owner');

    const [selectedStage, setSelectedStage] = useState<DealStage | null>(null);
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

    return (
        <AppLayout
            title="Executive Overview"
            subtitle={`Microsoft 365-grade workspace command center for ${currentOrg?.name ?? 'your workspace'}`}
            headerIcon={
                <Home className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                <div className="flex items-center gap-2">
                    <Link
                        href="/deals"
                        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        View Pipeline
                        <ArrowUpRight className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                    </Link>
                    <Link
                        href="/ai/insights"
                        className="inline-flex items-center gap-1.5 rounded-md bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Sparkles className="h-3.5 w-3.5" />
                        AI Insights
                    </Link>
                </div>
            }
        >
            <div className="space-y-4">
                {!twoFactorEnabled && !twoFaBannerDismissed && (
                    <section
                        aria-label="Enable Two-Factor Authentication recommendation"
                        className="polaris-card border-[#0078D4]/30 bg-gradient-to-r from-[#EFF6FC] via-white to-[#F3F8FF] p-4 dark:border-sky-500/30 dark:from-sky-950/40 dark:via-slate-900 dark:to-slate-900"
                    >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-start gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0078D4]/10 text-[#0078D4] dark:bg-sky-500/20 dark:text-sky-300">
                                    <ShieldCheck className="h-5 w-5" />
                                </div>
                                <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h2 className="text-[14px] font-bold text-[var(--crm-text)]">
                                            Protect your account with Two-Factor Authentication (Authenticator App)
                                        </h2>
                                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                                            Security Suggestion
                                        </span>
                                    </div>
                                    <p className="mt-0.5 text-[12.5px] text-[var(--crm-text-muted)]">
                                        Add an extra layer of protection to your CRM login using a 6-digit TOTP authenticator app.
                                    </p>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShow2faGuide((v) => !v)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <Smartphone className="h-3.5 w-3.5 text-[#0078D4]" />
                                    {show2faGuide ? 'Hide Instructions' : 'How to Activate'}
                                </button>
                                <Link
                                    href="/settings?tab=profile#two-factor"
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0078D4] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
                                >
                                    <ShieldCheck className="h-3.5 w-3.5" />
                                    Enable Authenticator
                                </Link>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setTwoFaBannerDismissed(true);
                                        if (typeof window !== 'undefined') {
                                            window.sessionStorage.setItem(
                                                'modrix_dismiss_2fa_banner',
                                                '1',
                                            );
                                        }
                                    }}
                                    aria-label="Dismiss security suggestion"
                                    className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        </div>

                        {show2faGuide && (
                            <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-[#0078D4]/15 pt-3 sm:grid-cols-3">
                                <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-2.5 text-[12px]">
                                    <span className="font-bold text-[#0078D4]">
                                        1. Install an App:
                                    </span>{' '}
                                    Open Google Authenticator, Microsoft Authenticator, Authy, or 1Password on your device.
                                </div>
                                <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-2.5 text-[12px]">
                                    <span className="font-bold text-[#0078D4]">
                                        2. Scan QR Code:
                                    </span>{' '}
                                    Go to <strong>Settings → Profile → Two-Factor Authentication</strong> and click <strong>Enable Authenticator 2FA</strong> to reveal your QR code.
                                </div>
                                <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-2.5 text-[12px]">
                                    <span className="font-bold text-[#0078D4]">
                                        3. Confirm Code:
                                    </span>{' '}
                                    Enter the 6-digit code shown in your app and save your backup recovery codes.
                                </div>
                            </div>
                        )}
                    </section>
                )}

                {/* 1. Top Quick Action Toolbar (M365 Admin Command Bar) */}
                <section
                    role="toolbar"
                    aria-label="Dashboard quick actions"
                    className="polaris-card fluent-compact flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4"
                >
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--crm-surface-muted)] px-2.5 py-1 text-[12px] font-semibold text-[var(--crm-text)]">
                            <LayoutGrid className="h-3.5 w-3.5 text-[#0078D4] dark:text-sky-400" />
                            Dashboard view
                        </span>

                        <span className="mx-1 hidden h-4 w-px bg-[var(--crm-border)] sm:inline-block" />

                        <Link
                            href="/deals"
                            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12.5px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Plus className="h-3.5 w-3.5 text-[#0078D4] dark:text-sky-400" />
                            New Deal
                        </Link>
                        <Link
                            href="/contacts"
                            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12.5px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <UserPlus className="h-3.5 w-3.5 text-[#0078D4] dark:text-sky-400" />
                            New Contact
                        </Link>
                        {canMutate && (
                            <button
                                type="button"
                                onClick={() => setActivityModalOpen(true)}
                                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12.5px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Plus className="h-3.5 w-3.5 text-[#0078D4] dark:text-sky-400" />
                                Log Activity
                            </button>
                        )}
                        <Link
                            href="/chat?mode=team"
                            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12.5px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <MessageSquare className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                            Team Chat
                        </Link>
                        <Link
                            href="/setup"
                            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12.5px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Settings className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                            Module Setup
                        </Link>
                        <button
                            type="button"
                            onClick={() => setGuideModalModule('contacts')}
                            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12.5px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <BookOpen className="h-3.5 w-3.5 text-[#0078D4] dark:text-sky-400" />
                            Module Guide
                        </button>
                        <Link
                            href="/onboarding"
                            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12.5px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Layers className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                            Customize Modules
                        </Link>
                    </div>

                    <div className="flex items-center gap-2 text-[12px] text-[var(--crm-text-muted)]">
                        <span className="hidden sm:inline">Workspace:</span>
                        <span className="font-semibold text-[var(--crm-text)]">
                            {currentOrg?.name ?? 'ModrixCRM'}
                        </span>
                    </div>
                </section>

                {/* Workspace Onboarding & Module Guide Banner */}
                {showGuideBanner && (
                    <section className="polaris-card p-4">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                                        <CheckCircle2 className="h-3 w-3" />
                                        {activeModuleItems.length} Active Modules
                                    </span>
                                    <h3 className="text-[14px] font-bold text-[var(--crm-text)]">
                                        Workspace Module Guide & Tailored Setup
                                    </h3>
                                </div>
                                <p className="mt-0.5 text-[12.5px] text-[var(--crm-text-muted)]">
                                    Click any active module below to view its step-by-step quick-start guide, or open Onboarding to enable/disable modules or display all.
                                </p>
                                <div className="mt-2.5 flex flex-wrap gap-1.5">
                                    {activeModuleItems.slice(0, 9).map((mod) => {
                                        const ModIcon = mod.icon;
                                        return (
                                            <button
                                                key={mod.key}
                                                type="button"
                                                onClick={() => setGuideModalModule(mod.key)}
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <ModIcon className="h-3 w-3 text-[#0078D4] dark:text-sky-400" />
                                                {mod.name}
                                            </button>
                                        );
                                    })}
                                    {activeModuleItems.length > 9 && (
                                        <button
                                            type="button"
                                            onClick={() => setGuideModalModule('contacts')}
                                            className="rounded-lg bg-[var(--crm-surface-muted)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                        >
                                            +{activeModuleItems.length - 9} more guides
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                                <Link
                                    href="/onboarding"
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                >
                                    <Layers className="h-3.5 w-3.5" />
                                    Customize Modules & Features
                                </Link>
                                <button
                                    type="button"
                                    onClick={() =>
                                        router.post(
                                            '/onboarding/dismiss-guide',
                                            { dismissed: true },
                                            { preserveScroll: true },
                                        )
                                    }
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                    title="Dismiss guide banner"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        </div>
                    </section>
                )}

                {/* 2. AI Copilot Hero Banner */}
                <section className="relative overflow-hidden rounded-lg border border-[#C7E0F4] bg-gradient-to-r from-[#F0F6FF] via-[#F7FAFF] to-[#EEF2FF] p-4 shadow-2xs dark:border-sky-500/25 dark:from-[#121D33] dark:via-[#141A29] dark:to-[#1B1833] sm:p-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex items-start gap-3.5">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0078D4] text-white shadow-xs dark:bg-sky-500">
                                <Bot className="h-5 w-5" />
                            </div>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#0078D4]/10 px-2 py-0.5 text-[11px] font-semibold leading-tight text-[#005A9E] dark:bg-sky-400/15 dark:text-sky-300">
                                        <Sparkles className="h-3 w-3" />
                                        Modrix AI Copilot
                                    </span>
                                    <span className="text-[12px] text-[var(--crm-text-muted)] tabular-nums">
                                        {aiUsed.toLocaleString()} / {aiLimit.toLocaleString()} credits used
                                    </span>
                                </div>
                                <h2 className="mt-1 text-[17px] font-bold tracking-tight text-[var(--crm-text)]">
                                    Welcome back, {firstName} — Ask AI ModrixCRM anything about your pipeline
                                </h2>
                                <p className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                                    {resolvedInsights.length > 0
                                        ? `${resolvedInsights.length} proactive AI insight${resolvedInsights.length === 1 ? '' : 's'} ready for review, plus ${kpis?.openTasks ?? 0} open tasks across ${kpis?.activeProjects ?? 0} active projects.`
                                        : `Tracking ${formatCurrency(kpis?.pipelineValue)} in active pipeline with a ${Number(kpis?.winRate ?? 0).toFixed(1)}% win rate.`}
                                </p>

                                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                                    {copilotQuickPrompts.map((prompt) => (
                                        <button
                                            key={prompt}
                                            type="button"
                                            onClick={() => openAiCopilot()}
                                            className="fluent-compact inline-flex items-center gap-1 rounded-full border border-[#C7E0F4] bg-white/85 px-2.5 py-1 text-[12px] font-semibold text-[#005A9E] transition hover:border-[#0078D4] hover:bg-white dark:border-sky-500/30 dark:bg-slate-900/70 dark:text-sky-300 dark:hover:bg-slate-900"
                                        >
                                            <Sparkles className="h-3 w-3" />
                                            {prompt}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                            <button
                                type="button"
                                onClick={() => openAiCopilot()}
                                className="inline-flex items-center gap-2 rounded-md bg-[#0078D4] px-4 py-2 text-[13px] font-semibold text-white shadow-xs transition hover:bg-[#106EBE] dark:bg-sky-500 dark:hover:bg-sky-400"
                            >
                                <Sparkles className="h-4 w-4" />
                                Ask AI ModrixCRM
                            </button>
                        </div>
                    </div>
                </section>

                {/* 3. "Essentials" High-Density 3-Column Grid */}
                <section aria-label="Workspace essentials">
                    <div className="mb-2 flex items-center justify-between">
                        <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                            Essentials
                        </h2>
                        <span className="text-[12px] text-[var(--crm-text-muted)]">
                            Live revenue, delivery &amp; workspace capacity
                        </span>
                    </div>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                        {/* Essentials Card 1: Pipeline & Revenue */}
                        <div className="polaris-card flex flex-col justify-between p-4">
                            <div>
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#EFF6FC] text-[#0078D4] dark:bg-sky-500/15 dark:text-sky-400">
                                            <TrendingUp className="h-4 w-4" />
                                        </div>
                                        <h3 className="fluent-card-title text-[14px] font-semibold text-[var(--crm-text)]">
                                            Pipeline &amp; Revenue
                                        </h3>
                                    </div>
                                    {selectedStageData && (
                                        <button
                                            type="button"
                                            onClick={() => setSelectedStage(null)}
                                            className="fluent-compact rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--crm-text)] hover:border-[var(--crm-border-strong)]"
                                        >
                                            {stageLabels[selectedStageData.stage]} ({selectedStageData.count}) ×
                                        </button>
                                    )}
                                </div>

                                <div className="mt-3 grid grid-cols-2 gap-2.5">
                                    <div className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2">
                                        <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                            Won Revenue
                                        </div>
                                        <div className="mt-0.5 text-[16px] font-bold text-[var(--crm-text)] tabular-nums">
                                            {formatCurrency(kpis?.wonRevenue)}
                                        </div>
                                    </div>
                                    <div className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2">
                                        <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                            Pipeline Value
                                        </div>
                                        <div className="mt-0.5 text-[16px] font-bold text-[var(--crm-text)] tabular-nums">
                                            {formatCurrency(kpis?.pipelineValue)}
                                        </div>
                                    </div>
                                    <div className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2">
                                        <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                            Weighted Forecast
                                        </div>
                                        <div className="mt-0.5 text-[14px] font-semibold text-[var(--crm-text)] tabular-nums">
                                            {formatCurrency(kpis?.weightedForecast)}
                                        </div>
                                    </div>
                                    <div className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2">
                                        <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                            Win Rate
                                        </div>
                                        <div className="mt-0.5 text-[14px] font-semibold text-[#107C10] tabular-nums dark:text-emerald-400">
                                            {Number(kpis?.winRate ?? 0).toFixed(1)}%
                                        </div>
                                    </div>
                                </div>

                                {/* Compact Stage Progress Bars */}
                                <div className="mt-3.5 space-y-1.5">
                                    {pipelineByStage.map((row) => {
                                        const pct = Math.max(
                                            row.value > 0 ? 6 : 0,
                                            Math.round((Number(row.value) / maxStageValue) * 100),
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
                                                className={`block w-full rounded-md px-1.5 py-1 text-left transition ${
                                                    isSelected
                                                        ? 'bg-[#EFF6FC] ring-1 ring-[#0078D4] dark:bg-sky-500/10 dark:ring-sky-500'
                                                        : 'hover:bg-[var(--crm-surface-muted)]'
                                                }`}
                                            >
                                                <div className="mb-1 flex items-center justify-between text-[12px]">
                                                    <span className="font-semibold text-[var(--crm-text)]">
                                                        {stageLabels[row.stage]}
                                                        <span className="ml-1.5 font-normal text-[var(--crm-text-muted)] tabular-nums">
                                                            ({row.count})
                                                        </span>
                                                    </span>
                                                    <span className="font-semibold text-[var(--crm-text)] tabular-nums">
                                                        {formatCurrency(row.value)}
                                                    </span>
                                                </div>
                                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                                    <div
                                                        className={`h-full rounded-full transition-all duration-300 ${
                                                            stageColors[row.stage] ?? 'bg-[var(--crm-accent)]'
                                                        }`}
                                                        style={{ width: `${pct}%` }}
                                                    />
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--crm-border)] pt-3">
                                <Link
                                    href={
                                        selectedStageData
                                            ? `/deals?stage=${selectedStageData.stage}`
                                            : '/deals'
                                    }
                                    className="inline-flex items-center gap-1 rounded-md bg-[var(--crm-primary)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                >
                                    <Briefcase className="h-3.5 w-3.5" />
                                    View Pipeline
                                </Link>
                                <Link
                                    href="/quotes"
                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <FileText className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                    View Quotes
                                </Link>
                            </div>
                        </div>

                        {/* Essentials Card 2: Team & Tasks */}
                        <div className="polaris-card flex flex-col justify-between p-4">
                            <div>
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#F0FDF4] text-[#107C10] dark:bg-emerald-500/15 dark:text-emerald-400">
                                            <CheckSquare className="h-4 w-4" />
                                        </div>
                                        <h3 className="fluent-card-title text-[14px] font-semibold text-[var(--crm-text)]">
                                            Team &amp; Tasks
                                        </h3>
                                    </div>
                                    {(kpis?.overdueTasks ?? 0) > 0 && (
                                        <span className="fluent-compact inline-flex items-center gap-1 rounded-full bg-[#FDE7E9] px-2 py-0.5 text-[11px] font-semibold text-[#A4262C] tabular-nums dark:bg-rose-500/15 dark:text-rose-300">
                                            <AlertTriangle className="h-3 w-3" />
                                            {kpis.overdueTasks} overdue
                                        </span>
                                    )}
                                </div>

                                <div className="mt-3 grid grid-cols-2 gap-2.5">
                                    <div className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2">
                                        <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                            Open Tasks
                                        </div>
                                        <div className="mt-0.5 text-[16px] font-bold text-[var(--crm-text)] tabular-nums">
                                            {kpis?.openTasks ?? 0}
                                        </div>
                                    </div>
                                    <div className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2">
                                        <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                            Overdue Tasks
                                        </div>
                                        <div
                                            className={`mt-0.5 text-[16px] font-bold tabular-nums ${
                                                (kpis?.overdueTasks ?? 0) > 0
                                                    ? 'text-[#D13438] dark:text-rose-400'
                                                    : 'text-[var(--crm-text)]'
                                            }`}
                                        >
                                            {kpis?.overdueTasks ?? 0}
                                        </div>
                                    </div>
                                    <div className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2">
                                        <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                            Active Projects
                                        </div>
                                        <div className="mt-0.5 text-[14px] font-semibold text-[var(--crm-text)] tabular-nums">
                                            {kpis?.activeProjects ?? 0}
                                        </div>
                                    </div>
                                    <div className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2">
                                        <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                            Contacts
                                        </div>
                                        <div className="mt-0.5 text-[14px] font-semibold text-[var(--crm-text)] tabular-nums">
                                            {kpis?.contactsCount ?? 0}
                                        </div>
                                    </div>
                                </div>

                                {/* Upcoming Task Checklist */}
                                <div className="mt-3.5 divide-y divide-[var(--crm-border)] rounded-md border border-[var(--crm-border)]">
                                    {upcomingTasks.length === 0 ? (
                                        <p className="py-6 text-center text-[12.5px] text-[var(--crm-text-muted)]">
                                            All caught up — no upcoming tasks.
                                        </p>
                                    ) : (
                                        upcomingTasks.slice(0, 4).map((task) => {
                                            const isOverdue =
                                                task.due_date &&
                                                task.status !== 'done' &&
                                                new Date(task.due_date) <
                                                    new Date(new Date().toDateString());
                                            return (
                                                <Link
                                                    key={task.id}
                                                    href={`/projects/${task.project_id}`}
                                                    className="flex items-center justify-between gap-2 px-2.5 py-2 transition hover:bg-[var(--crm-surface-muted)]/60"
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <p className="truncate text-[12.5px] font-semibold text-[var(--crm-text)]">
                                                            {task.title}
                                                        </p>
                                                        <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                                            <TaskStatusBadge status={task.status} />
                                                            <PriorityBadge priority={task.priority} />
                                                        </div>
                                                    </div>
                                                    <span
                                                        className={`inline-flex shrink-0 items-center gap-1 text-[11.5px] tabular-nums ${
                                                            isOverdue
                                                                ? 'font-semibold text-[#D13438] dark:text-rose-400'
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

                            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--crm-border)] pt-3">
                                <Link
                                    href="/tasks"
                                    className="inline-flex items-center gap-1 rounded-md bg-[var(--crm-primary)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                >
                                    <CheckSquare className="h-3.5 w-3.5" />
                                    Open My Tasks
                                </Link>
                                <Link
                                    href="/projects"
                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <FolderKanban className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                    View Projects
                                </Link>
                            </div>
                        </div>

                        {/* Essentials Card 3: Workspace & Plan */}
                        <div className="polaris-card flex flex-col justify-between p-4">
                            <div>
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#F5F3FF] text-[#5B5FC7] dark:bg-indigo-500/15 dark:text-indigo-400">
                                            <Crown className="h-4 w-4" />
                                        </div>
                                        <h3 className="fluent-card-title text-[14px] font-semibold text-[var(--crm-text)]">
                                            Workspace &amp; Plan
                                        </h3>
                                    </div>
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
                                        {resolvedPlanSummary?.name ?? 'Free'}
                                    </Badge>
                                </div>

                                <div className="mt-3 flex items-baseline justify-between rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2">
                                    <div>
                                        <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                            Current Subscription
                                        </div>
                                        <div className="mt-0.5 text-[14px] font-semibold text-[var(--crm-text)]">
                                            {resolvedPlanSummary?.name ?? 'Free'} Plan
                                        </div>
                                    </div>
                                    <span className="text-[15px] font-bold text-[var(--crm-accent)] tabular-nums">
                                        {formatPlanPrice(resolvedPlanSummary?.price_monthly ?? 0)}/mo
                                    </span>
                                </div>

                                {/* Usage Meters */}
                                <div className="mt-3 space-y-2.5">
                                    <div className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 px-3 py-2">
                                        <div className="flex items-center justify-between text-[12px]">
                                            <span className="font-medium text-[var(--crm-text-muted)]">
                                                Team Seats
                                            </span>
                                            <span className="font-semibold text-[var(--crm-text)] tabular-nums">
                                                {seatUsed} / {seatLimit}
                                            </span>
                                        </div>
                                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--crm-border)]">
                                            <div
                                                className="h-full rounded-full bg-[#0078D4] transition-all dark:bg-sky-500"
                                                style={{ width: `${seatPct}%` }}
                                            />
                                        </div>
                                    </div>

                                    <div className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 px-3 py-2">
                                        <div className="flex items-center justify-between text-[12px]">
                                            <span className="font-medium text-[var(--crm-text-muted)]">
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
                                                        ? 'bg-[#D13438] dark:bg-rose-500'
                                                        : 'bg-[var(--crm-accent)]'
                                                }`}
                                                style={{ width: `${aiPct}%` }}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {(resolvedPlanSummary?.features?.length ?? 0) > 0 && (
                                    <div className="mt-3 space-y-1">
                                        {(resolvedPlanSummary?.features ?? []).slice(0, 3).map((feat) => (
                                            <div
                                                key={feat}
                                                className="flex items-center gap-1.5 text-[12px] text-[var(--crm-text-muted)]"
                                            >
                                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#107C10] dark:text-emerald-400" />
                                                <span className="truncate">{feat}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--crm-border)] pt-3">
                                <Link
                                    href="/invoices"
                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <Receipt className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                    View Invoices
                                </Link>
                                <Link
                                    href="/setup"
                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <Settings className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                    Module Setup
                                </Link>
                                {activePlans.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setPlanModalOpen(true)}
                                        className="inline-flex items-center gap-1 rounded-md bg-[var(--crm-primary)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                    >
                                        <Layers className="h-3.5 w-3.5" />
                                        {isOwner ? 'Plans' : 'View Plans'}
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </section>

                {/* 4. Bottom 2-Column Operational Grid */}
                <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    {/* Left: Active Deals Table */}
                    <div className="polaris-card overflow-hidden lg:col-span-7">
                        <div className="flex items-center justify-between border-b border-[var(--crm-border)] px-4 py-3">
                            <div>
                                <h2 className="fluent-card-title text-[14px] font-semibold text-[var(--crm-text)]">
                                    Active Deals
                                </h2>
                                <p className="text-[12px] text-[var(--crm-text-muted)]">
                                    Recent opportunities with stage &amp; AI win probability
                                </p>
                            </div>
                            <Link
                                href="/deals"
                                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[var(--crm-accent)] hover:underline"
                            >
                                All deals
                                <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>
                        </div>

                        <div className="overflow-x-auto">
                            {recentDeals.length === 0 ? (
                                <p className="py-10 text-center text-[13px] text-[var(--crm-text-muted)]">
                                    No deals yet. Create your first deal from the toolbar above.
                                </p>
                            ) : (
                                <table className="w-full text-left text-[13.5px]">
                                    <thead>
                                        <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-semibold text-[var(--crm-text-muted)]">
                                            <th className="px-4 py-2.5 font-semibold">Deal</th>
                                            <th className="px-3 py-2.5 font-semibold">Stage</th>
                                            <th className="px-3 py-2.5 text-right font-semibold">
                                                Value
                                            </th>
                                            <th className="px-4 py-2.5 text-right font-semibold">
                                                Win Prob
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {recentDeals.map((deal) => (
                                            <tr
                                                key={deal.id}
                                                className="transition hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="px-4 py-2.5">
                                                    <Link
                                                        href="/deals"
                                                        className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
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
                                                <td className="px-4 py-2.5 text-right tabular-nums">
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

                    {/* Right: AI Insights & Recent Activity Feed */}
                    <div className="flex flex-col gap-4 lg:col-span-5">
                        {/* Actionable AI Alerts */}
                        <div className="polaris-card p-4">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#EFF6FC] text-[#0078D4] dark:bg-sky-500/15 dark:text-sky-400">
                                        <Sparkles className="h-3.5 w-3.5" />
                                    </div>
                                    <div>
                                        <h2 className="fluent-card-title text-[14px] font-semibold text-[var(--crm-text)]">
                                            AI Insights
                                        </h2>
                                        <p className="text-[12px] text-[var(--crm-text-muted)]">
                                            Proactive risks &amp; opportunities
                                        </p>
                                    </div>
                                </div>
                                <Link
                                    href="/ai/insights"
                                    className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[var(--crm-accent)] hover:underline"
                                >
                                    All Insights
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                </Link>
                            </div>

                            <div className="mt-3 space-y-2">
                                {resolvedInsights.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-[var(--crm-border-strong)] p-4 text-center">
                                        <Sparkles className="mb-1.5 h-4 w-4 text-[var(--crm-text-muted)]" />
                                        <p className="text-[12.5px] text-[var(--crm-text-muted)]">
                                            No active AI alerts right now.
                                        </p>
                                    </div>
                                ) : (
                                    resolvedInsights.slice(0, 3).map((insight) => {
                                        const link = insightEntityUrl(insight);
                                        return (
                                            <div
                                                key={insight.id}
                                                className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-2.5 transition hover:border-[var(--crm-border-strong)]"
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
                                                            disabled={dismissingId === insight.id}
                                                            onClick={() => handleDismissInsight(insight.id)}
                                                            className="rounded p-0.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]"
                                                            title="Dismiss insight"
                                                        >
                                                            <X className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                                <h3 className="mt-1.5 text-[13px] font-semibold text-[var(--crm-text)]">
                                                    {insight.title}
                                                </h3>
                                                <p className="mt-0.5 line-clamp-2 text-[12px] text-[var(--crm-text-muted)]">
                                                    {insight.summary}
                                                </p>
                                                {link && (
                                                    <Link
                                                        href={link}
                                                        className="mt-1 inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--crm-accent)] hover:underline"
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

                        {/* Recent Activity Stream */}
                        <div className="polaris-card flex flex-col">
                            <div className="flex items-center justify-between border-b border-[var(--crm-border)] px-4 py-3">
                                <h2 className="fluent-card-title text-[14px] font-semibold text-[var(--crm-text)]">
                                    Recent Activity Feed
                                </h2>
                                <ActivityIcon className="h-4 w-4 text-[var(--crm-text-muted)]" />
                            </div>

                            <div className="divide-y divide-[var(--crm-border)] px-4">
                                {recentActivities.length === 0 ? (
                                    <p className="py-6 text-center text-[12.5px] text-[var(--crm-text-muted)]">
                                        No recent activity logged.
                                    </p>
                                ) : (
                                    recentActivities.slice(0, 5).map((act) => {
                                        const Icon = activityIcons[act.type] ?? MessageSquare;
                                        return (
                                            <div
                                                key={act.id}
                                                className="flex items-start gap-2.5 py-2.5"
                                            >
                                                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]">
                                                    <Icon className="h-3.5 w-3.5" />
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <p className="truncate text-[13px] font-semibold text-[var(--crm-text)]">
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
                                                </div>
                                                <span className="shrink-0 text-[11px] text-[var(--crm-text-muted)] tabular-nums">
                                                    {formatDate(act.created_at)}
                                                </span>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    </div>
                </section>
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
