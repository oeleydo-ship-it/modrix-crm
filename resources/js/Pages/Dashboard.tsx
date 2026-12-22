import React, { useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import { Check, CheckSquare, Mail, MessageSquare, Phone, Users, X } from 'lucide-react';
import AppLayout, { openAiCopilot } from '@/Layouts/AppLayout';
import ModuleGuideModal from '@/Components/Onboarding/ModuleGuideModal';
import { MODULE_GUIDE_CATALOG } from '@/lib/moduleGuideCatalog';
import { Badge } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import { TableIllustration, type MenuItem } from '@/Components/ListView';
import { RecordIcon, type RecordType } from '@/Components/RecordIcon';
import {
    CardEmpty,
    CardTable,
    DealsIllustration,
    HomeCard,
    HomeCardIllustration,
    ReportFooter,
    pillClass,
} from '@/Components/Home/HomeCard';
import { TicketDonut } from '@/Components/Home/TicketDonut';
import { WelcomePanel, type Suggestion } from '@/Components/Home/WelcomePanel';
import { CARD_LABELS, useHomeSettings, type CardKey } from '@/Components/Home/useHomeSettings';
import type {
    Activity,
    ActivityType,
    AiInsight,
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

interface HomeData {
    as_of: string;
    leads: Record<'mine' | 'open' | 'hot', HomeLead[]> & { any: boolean } | null;
    deals: Record<'mine' | 'open' | 'updated', HomeDeal[]> & { any: boolean } | null;
    contacts: Record<'mine' | 'all' | 'customers', HomeContact[]> | null;
    tickets: Record<'new' | 'open' | 'mine', Record<string, number>> | null;
    recent: Array<{ type: RecordType; id: number; label: string; url: string }>;
}

interface HomeLead {
    id: number;
    name: string;
    company: string | null;
    status: string;
}

interface HomeDeal {
    id: number;
    title: string;
    value: number;
    stage: DealStage;
}

interface HomeContact {
    id: number;
    name: string;
    email: string | null;
}

interface DashboardProps {
    home: HomeData;
    kpis: DashboardKpis;
    pipelineByStage: PipelineStageRow[];
    upcomingTasks: Task[];
    recentActivities: Activity[];
    insights?: AiInsight[];
    aiInsights?: AiInsight[];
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

const LEAD_STATUS_LABELS: Record<string, string> = {
    new: 'New',
    contacted: 'Contacted',
    qualified: 'Qualified',
    customer: 'Customer',
    churned: 'Disqualified',
};

const LEAD_VIEWS = [
    { key: 'mine', label: 'My Leads', href: '/leads?view=my_leads' },
    { key: 'open', label: 'All Open Leads', href: '/leads?view=open' },
    { key: 'hot', label: 'Hot Leads', href: '/leads?view=hot_leads' },
] as const;

const DEAL_VIEWS = [
    { key: 'mine', label: 'My Open Deals' },
    { key: 'open', label: 'All Open Deals' },
    { key: 'updated', label: 'Recently Updated Deals' },
] as const;

const CONTACT_VIEWS = [
    { key: 'mine', label: 'My Contacts', href: '/contacts?view=mine' },
    { key: 'all', label: 'All Contacts', href: '/contacts' },
    { key: 'customers', label: 'Customers', href: '/contacts?view=customers' },
] as const;

const TICKET_VIEWS = [
    { key: 'new', label: 'All New Tickets by Priority', href: '/tickets?status=open' },
    { key: 'open', label: 'All Open Tickets by Priority', href: '/tickets' },
    { key: 'mine', label: 'My Open Tickets by Priority', href: '/tickets?mine=1' },
] as const;

const pickView = <T extends { key: string }>(views: readonly T[], key: string | undefined): T =>
    views.find((view) => view.key === key) ?? views[0];

/** First word, then the rest: contacts are saved with one name field. */
const splitName = (name: string): [string, string] => {
    const [first, ...rest] = name.trim().split(/\s+/);
    return [first ?? '', rest.join(' ')];
};

export default function Dashboard({
    home,
    kpis,
    pipelineByStage = [],
    upcomingTasks = [],
    recentActivities = [],
    insights,
    aiInsights,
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
    const settings = useHomeSettings(currentOrg?.id, auth.user?.id);
    const [changingCard, setChangingCard] = useState<CardKey | null>(null);
    const [allRecentOpen, setAllRecentOpen] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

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

    const cardLink =
        'rounded text-[13px] text-[var(--list-link)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--list-link)]';
    const moduleOn = (key: string) => Boolean(moduleSetup?.modules?.[key] ?? true);
    const reportsOn = moduleOn('reports');

    const refresh = () =>
        router.reload({
            onStart: () => setRefreshing(true),
            onFinish: () => setRefreshing(false),
        });

    const suggestions: Suggestion[] = [
        canMutate &&
            home.leads &&
            !home.leads.any && {
                key: 'lead',
                icon: 'learn' as const,
                title: 'Create your first lead',
                text: 'See how easy it is to turn a lead into a contact, a company and a deal.',
                onOpen: () => router.visit('/leads#new'),
            },
        canMutate &&
            home.deals &&
            !home.deals.any && {
                key: 'deal',
                icon: 'learn' as const,
                title: 'Create your first deal',
                text: 'Add a deal and track its stage as it moves forward.',
                onOpen: () => router.visit('/deals#new'),
            },
        !twoFactorEnabled &&
            !twoFaBannerDismissed && {
                key: 'two-factor',
                icon: 'security' as const,
                title: 'Protect your account',
                text: 'Turn on two-factor sign-in, so a password alone is not enough to get in.',
                onOpen: () => router.visit('/settings?tab=profile#two-factor'),
                onDismiss: dismissTwoFa,
            },
        showGuideBanner && {
            key: 'guides',
            icon: 'learn' as const,
            title: 'Get to know your modules',
            text: `${activeModuleItems.length} modules are turned on. Each has a short getting-started guide.`,
            onOpen: () => setGuideModalModule(activeModuleItems[0]?.key ?? 'contacts'),
            onDismiss: () =>
                router.post('/onboarding/dismiss-guide', { dismissed: true }, { preserveScroll: true }),
        },
        home.contacts && {
            key: 'views',
            icon: 'insight' as const,
            title: 'See what you need, quickly',
            text: 'List views filter your records, such as the contacts you own or your customers.',
            onOpen: () => router.visit('/contacts'),
        },
        canMutate && {
            key: 'activity',
            icon: 'insight' as const,
            title: 'Log an activity',
            text: 'Keep calls, emails and meetings on record, so everyone knows what was agreed.',
            onOpen: () => setActivityModalOpen(true),
        },
    ]
        .filter((item) => Boolean(item))
        .map((item) => item as Omit<Suggestion, 'onDismiss'> & { onDismiss?: () => void })
        .filter((item) => !settings.dismissed.includes(item.key))
        .map((item) => ({ ...item, onDismiss: item.onDismiss ?? (() => settings.dismiss(item.key)) }));

    const available: Record<CardKey, boolean> = {
        leads: home.leads !== null,
        deals: home.deals !== null,
        contacts: home.contacts !== null,
        recent: true,
        tickets: home.tickets !== null,
        customize: true,
        pipeline: home.deals !== null,
        tasks: moduleOn('tasks'),
        insights: moduleOn('ai_insights'),
        activity: true,
    };

    const cardMenu = (card: CardKey, extra: MenuItem[] = []): MenuItem[] => [
        ...extra,
        { label: 'Refresh', onSelect: refresh },
        { label: 'Change Home Card', onSelect: () => setChangingCard(card) },
    ];
    const viewItems = (card: CardKey, views: ReadonlyArray<{ key: string; label: string }>, active: string) =>
        views.map((view) => ({
            label: view.label,
            active: view.key === active,
            onSelect: () => settings.setView(card, view.key),
        }));
    const listFooter = (listHref: string) => (
        <ReportFooter
            href={reportsOn ? '/reports' : listHref}
            label={reportsOn ? 'View Report' : 'View All'}
            asOf={home.as_of}
            refreshing={refreshing}
            onRefresh={refresh}
        />
    );
    const newLink = (href: string) =>
        canMutate ? (
            <Link href={href} className={pillClass}>
                New
            </Link>
        ) : undefined;
    const openList = (href: string): MenuItem => ({ label: 'Open List', onSelect: () => router.visit(href) });

    const recentList = (records: HomeData['recent']) => (
        <ul>
            {records.map((record) => (
                <li key={`${record.type}-${record.id}`} className="flex h-14 items-center gap-3.5">
                    <RecordIcon type={record.type} />
                    <Link
                        href={record.url}
                        className="truncate border-b border-dotted border-[var(--list-link)] text-[13px] leading-[17px] text-[var(--list-link)] hover:border-solid"
                    >
                        {record.label}
                    </Link>
                </li>
            ))}
        </ul>
    );

    const renderCard = (card: CardKey): React.ReactNode => {
        switch (card) {
            case 'leads': {
                if (!home.leads) return null;
                const view = pickView(LEAD_VIEWS, settings.views.leads);
                const rows = home.leads[view.key];
                return (
                    <HomeCard
                        title="Leads"
                        icon="lead"
                        views={viewItems(card, LEAD_VIEWS, view.key)}
                        activeView={view.label}
                        action={newLink('/leads#new')}
                        menu={cardMenu(card, [openList(view.href)])}
                        footer={listFooter(view.href)}
                    >
                        {rows.length === 0 ? (
                            <CardEmpty text="Track progress as you qualify leads.">
                                <TableIllustration color="#8DC8FC" />
                            </CardEmpty>
                        ) : (
                            <CardTable
                                columns={['Name', 'Company', 'Lead Status']}
                                rows={rows.map((lead) => ({
                                    key: lead.id,
                                    href: `/leads/${lead.id}`,
                                    cells: [lead.name, lead.company, LEAD_STATUS_LABELS[lead.status] ?? lead.status],
                                }))}
                            />
                        )}
                    </HomeCard>
                );
            }
            case 'deals': {
                if (!home.deals) return null;
                const view = pickView(DEAL_VIEWS, settings.views.deals);
                const rows = home.deals[view.key];
                const href = view.key === 'mine' && auth.user ? `/deals?owner_id=${auth.user.id}` : '/deals';
                return (
                    <HomeCard
                        title="Deals"
                        icon="deal"
                        views={viewItems(card, DEAL_VIEWS, view.key)}
                        activeView={view.label}
                        action={newLink('/deals#new')}
                        menu={cardMenu(card, [openList(href)])}
                        footer={listFooter(href)}
                    >
                        {rows.length === 0 ? (
                            <CardEmpty text="View your deals to keep them moving.">
                                <DealsIllustration />
                            </CardEmpty>
                        ) : (
                            <CardTable
                                columns={['Deal Name', 'Value', 'Stage']}
                                rows={rows.map((deal) => ({
                                    key: deal.id,
                                    href,
                                    cells: [deal.title, formatCurrency(deal.value), stageLabels[deal.stage] ?? deal.stage],
                                }))}
                            />
                        )}
                    </HomeCard>
                );
            }
            case 'contacts': {
                if (!home.contacts) return null;
                const view = pickView(CONTACT_VIEWS, settings.views.contacts);
                const rows = home.contacts[view.key];
                return (
                    <HomeCard
                        title="Contacts"
                        icon="contact"
                        views={viewItems(card, CONTACT_VIEWS, view.key)}
                        activeView={view.label}
                        action={newLink('/contacts#new')}
                        menu={cardMenu(card, [openList(view.href)])}
                        footer={listFooter(view.href)}
                    >
                        {rows.length === 0 ? (
                            <CardEmpty text="Keep the people you work with in one place.">
                                <TableIllustration color="#D6A3EA" />
                            </CardEmpty>
                        ) : (
                            <CardTable
                                columns={['First Name', 'Last Name', 'Email']}
                                rows={rows.map((contact) => {
                                    const [first, last] = splitName(contact.name);
                                    return {
                                        key: contact.id,
                                        href: `/contacts/${contact.id}`,
                                        cells: [
                                            first,
                                            <Link
                                                key="last"
                                                href={`/contacts/${contact.id}`}
                                                className="text-[var(--list-link)] hover:underline"
                                            >
                                                {last}
                                            </Link>,
                                            contact.email,
                                        ],
                                    };
                                })}
                            />
                        )}
                    </HomeCard>
                );
            }
            case 'tickets': {
                if (!home.tickets) return null;
                const view = pickView(TICKET_VIEWS, settings.views.tickets);
                const counts = home.tickets[view.key];
                const isEmpty = Object.values(counts).every((count) => count === 0);
                return (
                    <HomeCard
                        title="Tickets by Priority"
                        icon="ticket"
                        views={viewItems(card, TICKET_VIEWS, view.key)}
                        activeView={view.label}
                        action={newLink('/tickets#new')}
                        menu={cardMenu(card, [openList(view.href)])}
                        footer={listFooter(view.href)}
                        divider={isEmpty}
                    >
                        {isEmpty ? (
                            <CardEmpty text="No tickets are waiting in this list.">
                                <TableIllustration color="#FFB3CB" />
                            </CardEmpty>
                        ) : (
                            <TicketDonut counts={counts} />
                        )}
                    </HomeCard>
                );
            }
            case 'recent':
                return (
                    <HomeCard
                        title="Recent Records"
                        menu={cardMenu(card)}
                        footer={
                            home.recent.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setAllRecentOpen(true)}
                                    className={`${pillClass} mx-auto`}
                                >
                                    View All
                                </button>
                            )
                        }
                    >
                        {home.recent.length === 0 ? (
                            <CardEmpty text="Contacts, companies, tickets and other records you open appear here." />
                        ) : (
                            <div className="min-h-0 flex-1 overflow-y-auto px-3">
                                {recentList(home.recent.slice(0, 8))}
                            </div>
                        )}
                    </HomeCard>
                );
            case 'customize':
                return (
                    <HomeCard
                        title="Make It Your Home"
                        menu={[
                            { label: 'Change Home Card', onSelect: () => setChangingCard(card) },
                            { label: 'Reset Home Page', onSelect: settings.resetCards },
                        ]}
                    >
                        <div className="flex flex-1 flex-col items-center justify-between px-6 pb-14 pt-11">
                            <p className="text-center text-[13px] leading-5 text-[var(--list-muted)]">
                                To replace a card, click its action menu and select{' '}
                                <strong className="font-bold">Change Home Card.</strong> Use the filters on cards to
                                personalize your view even more.
                            </p>
                            <HomeCardIllustration />
                        </div>
                    </HomeCard>
                );
            case 'pipeline':
                return (
                    <HomeCard
                        title="Open Pipeline"
                        menu={cardMenu(card, [openList('/deals')])}
                        footer={listFooter('/deals')}
                    >
                        <div className="flex flex-1 flex-col justify-between overflow-y-auto px-4 pb-4">
                            <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
                                {[
                                    ['Open pipeline', formatCurrency(openPipelineTotal)],
                                    ['Won revenue', formatCurrency(kpis?.wonRevenue)],
                                    ['Win rate', `${Number(kpis?.winRate ?? 0).toFixed(1)}%`],
                                    ['Overdue tasks', `${overdueCount} of ${kpis?.openTasks ?? 0} open`],
                                ].map(([label, value]) => (
                                    <div key={label}>
                                        <dt className="text-[13px] text-[var(--list-muted)]">{label}</dt>
                                        <dd className="text-[20px] leading-7 text-[var(--list-ink)] tabular-nums">
                                            {value}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                            {openPipelineTotal > 0 && (
                                <div
                                    className="flex h-2.5 w-full overflow-hidden rounded-full"
                                    role="img"
                                    aria-label={openStageRows
                                        .map((row) => `${stageLabels[row.stage]} ${formatCurrency(row.value)}`)
                                        .join(', ')}
                                >
                                    {openStageRows
                                        .filter((row) => Number(row.value) > 0)
                                        .map((row) => (
                                            <div
                                                key={row.stage}
                                                className={`h-full ${stageColors[row.stage]} border-r-2 border-[var(--crm-surface)] last:border-r-0`}
                                                style={{ width: `${(Number(row.value) / openPipelineTotal) * 100}%` }}
                                            />
                                        ))}
                                </div>
                            )}
                            <ul className="space-y-1.5">
                                {openStageRows.map((row) => (
                                    <li key={row.stage}>
                                        <Link
                                            href={`/deals?stage=${row.stage}`}
                                            className="flex items-center gap-2 text-[13px] text-[var(--crm-text)] hover:underline"
                                        >
                                            <span className={`h-2.5 w-2.5 rounded-full ${stageColors[row.stage]}`} />
                                            {stageLabels[row.stage]} ({row.count})
                                            <span className="ml-auto tabular-nums">{formatCurrency(row.value)}</span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </HomeCard>
                );
            case 'tasks':
                return (
                    <HomeCard
                        title="Up Next"
                        menu={cardMenu(card, [openList('/tasks')])}
                        footer={
                            <Link href="/tasks" className={cardLink}>
                                View All Tasks
                            </Link>
                        }
                    >
                        {upcomingTasks.length === 0 ? (
                            <CardEmpty text="You're all caught up." />
                        ) : (
                            <ul className="min-h-0 flex-1 overflow-y-auto px-4">
                                {upcomingTasks.map((task) => {
                                    const overdue = isTaskOverdue(task);
                                    return (
                                        <li key={task.id} className="flex h-10 items-center gap-3">
                                            <CheckSquare className="h-4 w-4 shrink-0 text-[var(--list-muted)]" />
                                            <Link
                                                href={task.project_id ? `/projects/${task.project_id}` : '/tasks'}
                                                className={`${cardLink} min-w-0 flex-1 truncate`}
                                            >
                                                {task.title}
                                            </Link>
                                            <span
                                                className={`shrink-0 text-[12px] tabular-nums ${
                                                    overdue
                                                        ? 'font-semibold text-[#BA0517] dark:text-rose-400'
                                                        : 'text-[var(--list-muted)]'
                                                }`}
                                            >
                                                {overdue ? 'Overdue, ' : ''}
                                                {formatDate(task.due_date)}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </HomeCard>
                );
            case 'insights':
                return (
                    <HomeCard
                        title="AI Insights"
                        action={
                            <button type="button" onClick={() => openAiCopilot()} className={pillClass}>
                                Ask
                            </button>
                        }
                        menu={cardMenu(card, [openList('/ai/insights')])}
                        footer={
                            <Link href="/ai/insights" className={cardLink}>
                                View All Insights
                            </Link>
                        }
                    >
                        {resolvedInsights.length === 0 ? (
                            <CardEmpty text="Nothing needs your attention right now." />
                        ) : (
                            <ul className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-3">
                                {resolvedInsights.map((insight) => {
                                    const link = insightEntityUrl(insight);
                                    return (
                                        <li key={insight.id} className="flex items-start gap-2">
                                            <div className="min-w-0 flex-1">
                                                {link ? (
                                                    <Link href={link} className={`${cardLink} font-semibold`}>
                                                        {insight.title}
                                                    </Link>
                                                ) : (
                                                    <p className="font-semibold">{insight.title}</p>
                                                )}
                                                <p className="mt-0.5 line-clamp-2 text-[12px] text-[var(--list-muted)]">
                                                    {insight.summary}
                                                </p>
                                            </div>
                                            {canMutate && (
                                                <button
                                                    type="button"
                                                    disabled={dismissingId === insight.id}
                                                    onClick={() => handleDismissInsight(insight.id)}
                                                    aria-label={`Dismiss insight: ${insight.title}`}
                                                    className="rounded p-1 text-[var(--list-link)] hover:bg-[var(--list-hover)] disabled:opacity-50"
                                                >
                                                    <X className="h-4 w-4" />
                                                </button>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </HomeCard>
                );
            case 'activity':
                return (
                    <HomeCard
                        title="Recent Activity"
                        action={
                            canMutate && (
                                <button type="button" onClick={() => setActivityModalOpen(true)} className={pillClass}>
                                    New
                                </button>
                            )
                        }
                        menu={cardMenu(card)}
                    >
                        {recentActivities.length === 0 ? (
                            <CardEmpty text="Calls, emails and meetings you log will show up here." />
                        ) : (
                            <ul className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">
                                {recentActivities.map((act) => {
                                    const Icon = activityIcons[act.type] ?? MessageSquare;
                                    const related = act.contact?.name ?? act.deal?.title ?? act.project?.name;
                                    return (
                                        <li key={act.id} className="flex items-start gap-3 py-2">
                                            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--list-muted)]" />
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate">{act.subject}</p>
                                                <p className="truncate text-[12px] text-[var(--list-muted)]">
                                                    {act.actor?.name ?? 'System'}
                                                    {related ? `, ${related}` : ''}
                                                </p>
                                            </div>
                                            <span className="shrink-0 text-[12px] text-[var(--list-muted)] tabular-nums">
                                                {formatDate(act.created_at)}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </HomeCard>
                );
        }
    };

    return (
        <AppLayout title="Home" fullBleed>
            <div className="crm-list-view flex flex-col gap-3.5 px-1 pb-4 pt-[27px] sm:px-[13px]">
                <WelcomePanel
                    name={firstName}
                    suggestions={suggestions}
                    collapsed={settings.collapsed}
                    onCollapse={settings.setCollapsed}
                />

                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                    {settings.cards
                        .filter((card) => available[card])
                        .map((card) => (
                            <React.Fragment key={card}>{renderCard(card)}</React.Fragment>
                        ))}
                </div>

                {/* Plan and usage, kept quiet */}
                <p className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[12.5px] text-[var(--list-muted)]">
                    <span>
                        {resolvedPlanSummary?.name ?? 'Free'} plan: {seatUsed} of {seatLimit} seats,{' '}
                        <span className={aiPct >= 90 ? 'font-semibold text-[#BA0517] dark:text-rose-400' : ''}>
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

            <Modal open={allRecentOpen} onClose={() => setAllRecentOpen(false)} title="Recent Records" maxWidth="md">
                <div className="crm-list-view">{recentList(home.recent)}</div>
            </Modal>

            <Modal
                open={changingCard !== null}
                onClose={() => setChangingCard(null)}
                title="Change Home Card"
                subtitle={changingCard ? `Choose what to show in place of ${CARD_LABELS[changingCard]}.` : undefined}
                maxWidth="md"
            >
                <ul className="crm-list-view divide-y divide-[var(--list-line)] text-[13px]">
                    {(Object.keys(CARD_LABELS) as CardKey[])
                        .filter((card) => available[card] && card !== changingCard)
                        .map((card) => (
                            <li key={card}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (changingCard) settings.replaceCard(changingCard, card);
                                        setChangingCard(null);
                                    }}
                                    className="flex w-full items-center justify-between px-2 py-2.5 text-left text-[var(--list-link)] hover:bg-[var(--list-hover)]"
                                >
                                    {CARD_LABELS[card]}
                                    {settings.cards.includes(card) && (
                                        <span className="text-[12px] text-[var(--list-muted)]">On your page, swaps places</span>
                                    )}
                                </button>
                            </li>
                        ))}
                </ul>
            </Modal>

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
