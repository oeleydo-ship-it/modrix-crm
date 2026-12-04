import React, { useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Briefcase,
    Building2,
    CheckCircle2,
    CheckSquare,
    ClipboardList,
    CreditCard,
    FolderKanban,
    Globe,
    Layers,
    LifeBuoy,
    Mail,
    Plus,
    Receipt,
    RotateCcw,
    Save,
    ShieldCheck,
    SlidersHorizontal,
    Trash2,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import IntegrationsSyncPanel from '@/Components/Setup/IntegrationsSyncPanel';
import { CURRENCY_OPTIONS } from '@/lib/currencies';
import type {
    DealStage,
    LeadStatus,
    PageProps,
    PriorityLevel,
    ProjectStatus,
    TaskStatus,
} from '@/types';
import type {
    CalendarConnectionItem,
    DocumentTemplateStyle,
    EmailConnectionItem,
    ModuleSetupConfig,
    PredefinedReplyItem,
    SetupSectionKey,
    TaxPresetItem,
} from '@/types/setup';
import type { TicketCategory } from '@/types/tickets';

interface SetupIndexProps {
    setup: ModuleSetupConfig;
    defaults: ModuleSetupConfig;
    counts: Record<string, number>;
    initialSection?: SetupSectionKey;
    calendarConnections?: CalendarConnectionItem[];
    emailConnections?: EmailConnectionItem[];
    oauthCallbacks?: {
        google: string;
        outlook: string;
    };
    platformOauth?: {
        google_configured: boolean;
        outlook_configured: boolean;
    };
    platformOauthStatus?: {
        google_configured: boolean;
        outlook_configured: boolean;
    };
}

const SECTION_NAV: Array<{
    key: SetupSectionKey;
    label: string;
    group: string;
    icon: React.ComponentType<{ className?: string }>;
    description: string;
}> = [
    {
        key: 'modules',
        label: 'Modules & Menu Setup',
        group: 'Core Setup',
        icon: Layers,
        description:
            'Enable or disable CRM modules in the workspace navigation and control feature availability.',
    },
    {
        key: 'companies',
        label: 'Customers & Companies',
        group: 'CRM & Pipeline',
        icon: Building2,
        description:
            'Configure customer groups, industries, company size tiers, and account requirements.',
    },
    {
        key: 'contacts',
        label: 'Contacts & Leads',
        group: 'CRM & Pipeline',
        icon: Users,
        description:
            'Lead sources, default lead status & score, duplicate email rules, and qualified lead automation.',
    },
    {
        key: 'deals',
        label: 'Deals & Pipeline',
        group: 'CRM & Pipeline',
        icon: Briefcase,
        description:
            'Pipeline stage win probabilities, default deal value, stale deal alerts, and AI scoring controls.',
    },
    {
        key: 'sales',
        label: 'Sales, Finance & Contracts',
        group: 'Finance & Billing',
        icon: Receipt,
        description:
            'Numbering prefixes, tax presets, payment terms, quotes, invoices, expenses, products, and contract types.',
    },
    {
        key: 'projects',
        label: 'Projects & Client Portal',
        group: 'Delivery & Support',
        icon: FolderKanban,
        description:
            'Default project billing model, hourly rate, milestone templates, and client portal visibility rules.',
    },
    {
        key: 'tasks',
        label: 'Tasks & Timesheets',
        group: 'Delivery & Support',
        icon: CheckSquare,
        description:
            'Task defaults, subtask controls, time entry note requirements, and milestone auto-completion.',
    },
    {
        key: 'support',
        label: 'Support & Tickets',
        group: 'Delivery & Support',
        icon: LifeBuoy,
        description:
            'Support departments, predefined replies, SLA target hours by priority, and resolution enforcement.',
    },
    {
        key: 'integrations',
        label: 'Calendar & Email Sync',
        group: 'Platform & Integrations',
        icon: Mail,
        description:
            'Connect Outlook, Google / Gmail, iCal/ICS feeds, and IMAP/SMTP mailboxes for calendar & email sync.',
    },
];

const MODULE_GROUPS: Array<{
    title: string;
    items: Array<{ key: string; label: string; hint: string }>;
}> = [
    {
        title: 'CRM & Pipeline',
        items: [
            { key: 'contacts', label: 'Contacts & Leads', hint: 'Lead scoring, tags, and stakeholder records' },
            { key: 'companies', label: 'Customers / Companies', hint: 'B2B accounts, ARR, and customer groups' },
            { key: 'deals', label: 'Deals Pipeline', hint: 'Kanban pipeline, forecasting, and AI win scores' },
        ],
    },
    {
        title: 'Sales & Billing',
        items: [
            { key: 'products', label: 'Products & Catalog', hint: 'SKUs, recurring items, and pricing catalog' },
            { key: 'quotes', label: 'Quotes & Estimates', hint: 'Customer proposals and one-click invoice conversion' },
            { key: 'invoices', label: 'Invoices & Payments', hint: 'Billing statements, online gateways, and time billing' },
            { key: 'credit_notes', label: 'Credit Notes', hint: 'Customer credits and balance adjustments' },
            { key: 'expenses', label: 'Expenses', hint: 'Vendor spend tracking and billable client expenses' },
            { key: 'subscriptions', label: 'Subscriptions', hint: 'MRR/ARR recurring billing plans' },
            { key: 'contracts', label: 'Contracts & E-Sign', hint: 'Agreements, templates, and public e-signature links' },
            { key: 'goals', label: 'Sales Goals & Quotas', hint: 'Team and revenue target tracking' },
        ],
    },
    {
        title: 'Delivery & Support',
        items: [
            { key: 'projects', label: 'Project Management', hint: 'Project workspaces, budgets, milestones, and files' },
            { key: 'tasks', label: 'Tasks & Kanban', hint: 'Task boards, subtasks, and time logging' },
            { key: 'media', label: 'Media Library', hint: 'Shared workspace document & asset repository' },
            { key: 'calendar', label: 'Calendar & Events', hint: 'Meetings, calls, and due-date schedules' },
            { key: 'tickets', label: 'Support Tickets', hint: 'Helpdesk, SLA tracking, and resolution workflows' },
            { key: 'client_portals', label: 'Client Portals', hint: 'Branded external customer self-service portals' },
        ],
    },
    {
        title: 'Platform & Automation',
        items: [
            { key: 'automations', label: 'Workflow Automations', hint: 'Trigger-based rules and automated actions' },
            { key: 'lead_forms', label: 'Web-to-Lead Forms', hint: 'Embeddable public lead capture forms' },
            { key: 'custom_fields', label: 'Custom Fields', hint: 'Dynamic schema fields across CRM entities' },
            { key: 'reports', label: 'Analytics & Reports', hint: 'Executive revenue, pipeline, and delivery charts' },
            { key: 'email_templates', label: 'Email Templates', hint: 'Reusable merge-variable email templates' },
            { key: 'email_marketing', label: 'Email Marketing & Lists', hint: 'Campaign broadcasts, contact groups, and open/unsubscribe tracking' },
            { key: 'ads', label: 'Ads Manager & Pixels', hint: 'Meta/Facebook Ads, Google Ads, connected websites, and conversion attribution' },
            { key: 'sequences', label: 'Outbound Sequences', hint: 'Multi-step sales outreach cadences' },
            { key: 'segments', label: 'Dynamic Segments', hint: 'Rule-based contact and customer lists' },
            { key: 'import', label: 'CSV Import / Export', hint: 'Bulk data import and export utilities' },
            { key: 'playbooks', label: 'Sales Playbooks', hint: 'Guided SOP checklists for deals and onboarding' },
            { key: 'ai_insights', label: 'AI Insights', hint: 'Proactive AI deal risk and expansion alerts' },
        ],
    },
];

const inputCls =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60';

const labelCls =
    'mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]';

function TagListEditor({
    label,
    hint,
    items,
    onChange,
    disabled,
    placeholder = 'Add item...',
}: {
    label: string;
    hint?: string;
    items: string[];
    onChange: (next: string[]) => void;
    disabled?: boolean;
    placeholder?: string;
}) {
    const [draft, setDraft] = useState('');

    const handleAdd = () => {
        const trimmed = draft.trim();
        if (!trimmed || items.includes(trimmed)) return;
        onChange([...items, trimmed]);
        setDraft('');
    };

    return (
        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-4">
            <div className="font-semibold text-[13px] text-[var(--crm-text)]">
                {label}
            </div>
            {hint && (
                <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                    {hint}
                </p>
            )}
            <div className="mt-3 flex flex-wrap gap-1.5">
                {items.map((item) => (
                    <span
                        key={item}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)]"
                    >
                        {item}
                        {!disabled && (
                            <button
                                type="button"
                                onClick={() =>
                                    onChange(items.filter((i) => i !== item))
                                }
                                className="text-[var(--crm-text-muted)] hover:text-rose-600"
                                title={`Remove ${item}`}
                            >
                                ×
                            </button>
                        )}
                    </span>
                ))}
            </div>
            {!disabled && (
                <div className="mt-3 flex gap-2">
                    <input
                        type="text"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAdd();
                            }
                        }}
                        placeholder={placeholder}
                        className={inputCls}
                    />
                    <button
                        type="button"
                        onClick={handleAdd}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[12px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Add
                    </button>
                </div>
            )}
        </div>
    );
}

export default function SetupIndex({
    setup: initialSetup,
    counts = {},
    initialSection = 'modules',
    calendarConnections = [],
    emailConnections = [],
    oauthCallbacks = {
        google: '/integrations/oauth/google/callback',
        outlook: '/integrations/oauth/outlook/callback',
    },
    platformOauth,
    platformOauthStatus,
}: SetupIndexProps) {
    const { currentRole } = usePage<PageProps>().props;
    const isAdmin = currentRole === 'owner' || currentRole === 'admin';

    const [activeSection, setActiveSection] = useState<SetupSectionKey>(
        SECTION_NAV.some((s) => s.key === initialSection)
            ? initialSection
            : 'modules',
    );
    const [config, setConfig] = useState<ModuleSetupConfig>(initialSetup);
    const [saving, setSaving] = useState(false);
    const [savedToast, setSavedToast] = useState<string | null>(null);

    // New tax preset draft
    const [newTaxName, setNewTaxName] = useState('');
    const [newTaxRate, setNewTaxRate] = useState('');

    // New predefined reply draft
    const [newReplyTitle, setNewReplyTitle] = useState('');
    const [newReplyBody, setNewReplyBody] = useState('');

    const currentSectionMeta =
        SECTION_NAV.find((s) => s.key === activeSection) ?? SECTION_NAV[0];

    const flashToast = (msg: string) => {
        setSavedToast(msg);
        setTimeout(() => {
            setSavedToast((cur) => (cur === msg ? null : cur));
        }, 3000);
    };

    const handleSaveSection = async (e?: React.FormEvent) => {
        e?.preventDefault();
        if (!isAdmin) return;
        setSaving(true);
        try {
            const res = await axios.patch<{
                setup: ModuleSetupConfig;
                message: string;
            }>(`/setup/${activeSection}`, {
                config: config[activeSection],
            });
            setConfig(res.data.setup);
            flashToast(res.data.message || 'Setup saved.');
            router.reload({ only: ['moduleSetup', 'orgSettings'] });
        } finally {
            setSaving(false);
        }
    };

    const handleResetSection = async () => {
        if (!isAdmin) return;
        setSaving(true);
        try {
            const res = await axios.post<{
                setup: ModuleSetupConfig;
                message: string;
            }>('/setup/reset', {
                section: activeSection,
            });
            setConfig(res.data.setup);
            flashToast(`${currentSectionMeta.label} reset to defaults.`);
            router.reload({ only: ['moduleSetup', 'orgSettings'] });
        } finally {
            setSaving(false);
        }
    };

    const addTaxPreset = () => {
        const name = newTaxName.trim();
        const rate = Number(newTaxRate);
        if (!name || Number.isNaN(rate)) return;
        const next: TaxPresetItem[] = [
            ...(config.sales.tax_presets ?? []),
            { name, rate },
        ];
        setConfig((prev) => ({
            ...prev,
            sales: { ...prev.sales, tax_presets: next },
        }));
        setNewTaxName('');
        setNewTaxRate('');
    };

    const addPredefinedReply = () => {
        const title = newReplyTitle.trim();
        const body = newReplyBody.trim();
        if (!title || !body) return;
        const next: PredefinedReplyItem[] = [
            ...(config.support.predefined_replies ?? []),
            { title, body },
        ];
        setConfig((prev) => ({
            ...prev,
            support: { ...prev.support, predefined_replies: next },
        }));
        setNewReplyTitle('');
        setNewReplyBody('');
    };

    return (
        <AppLayout
            title="CRM Module Setup & Controls"
            subtitle="Perfex-style centralized configuration for modules, customers, contacts, deals, sales & billing, projects, tasks, and support."
            headerIcon={
                <SlidersHorizontal className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                isAdmin ? (
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            disabled={saving}
                            onClick={handleResetSection}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reset Section
                        </button>
                        <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleSaveSection()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            <Save className="h-3.5 w-3.5" />
                            {saving ? 'Saving...' : 'Save Setup'}
                        </button>
                    </div>
                ) : null
            }
        >
            {savedToast && (
                <div className="crm-live-enter mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[13px] font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {savedToast}
                </div>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Left Perfex-style Setup Navigation Sidebar */}
                <aside className="space-y-4 lg:col-span-3">
                    <div className="polaris-card overflow-hidden p-2">
                        <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Module Setup
                        </div>
                        <nav className="space-y-0.5">
                            {SECTION_NAV.map((item) => {
                                const Icon = item.icon;
                                const active = activeSection === item.key;
                                return (
                                    <button
                                        key={item.key}
                                        type="button"
                                        onClick={() =>
                                            setActiveSection(item.key)
                                        }
                                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] font-medium transition ${
                                            active
                                                ? 'bg-[var(--crm-primary)] font-semibold text-[var(--crm-primary-fg)]'
                                                : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                        }`}
                                    >
                                        <span className="flex items-center gap-2.5 truncate">
                                            <Icon className="h-4 w-4 shrink-0" />
                                            <span className="truncate">
                                                {item.label}
                                            </span>
                                        </span>
                                    </button>
                                );
                            })}
                        </nav>
                    </div>

                    {/* Related Platform Setup Shortcuts (Perfex Setup menu links) */}
                    <div className="polaris-card p-3">
                        <div className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            System & Access Setup
                        </div>
                        <div className="space-y-1 text-[13px]">
                            <Link
                                href="/settings"
                                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Building2 className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                Workspace Settings
                            </Link>
                            <Link
                                href="/custom-fields"
                                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                Custom Fields
                            </Link>
                            <Link
                                href="/email-templates"
                                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Mail className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                Email Templates
                            </Link>
                            <Link
                                href="/lead-forms"
                                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <ClipboardList className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                Web-to-Lead Forms
                            </Link>
                            <Link
                                href="/roles"
                                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <ShieldCheck className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                Roles & Permissions
                            </Link>
                            <Link
                                href="/settings"
                                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <CreditCard className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                Payment Gateways & Staff
                            </Link>
                            <Link
                                href="/client-portals"
                                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Globe className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                Client Portals
                            </Link>
                        </div>
                    </div>
                </aside>

                {/* Right Active Section Configuration Panel */}
                <form
                    onSubmit={handleSaveSection}
                    className="polaris-card space-y-6 p-6 lg:col-span-9"
                >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                        <div>
                            <h2 className="text-[17px] font-semibold text-[var(--crm-text)]">
                                {currentSectionMeta.label}
                            </h2>
                            <p className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                                {currentSectionMeta.description}
                            </p>
                        </div>
                        <Badge variant="indigo">
                            {currentSectionMeta.group}
                        </Badge>
                    </div>

                    {/* 1. MODULES & MENU SETUP */}
                    {activeSection === 'modules' && (
                        <div className="space-y-6">
                            {MODULE_GROUPS.map((group) => (
                                <div key={group.title} className="space-y-3">
                                    <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        {group.title}
                                    </h3>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        {group.items.map((mod) => {
                                            const enabled =
                                                config.modules[mod.key] ?? true;
                                            return (
                                                <label
                                                    key={mod.key}
                                                    className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3.5 transition hover:border-[var(--crm-border-strong)]"
                                                >
                                                    <div>
                                                        <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                            {mod.label}
                                                        </div>
                                                        <div className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                                            {mod.hint}
                                                        </div>
                                                    </div>
                                                    <input
                                                        type="checkbox"
                                                        disabled={!isAdmin}
                                                        checked={enabled}
                                                        onChange={(e) =>
                                                            setConfig(
                                                                (prev) => ({
                                                                    ...prev,
                                                                    modules: {
                                                                        ...prev.modules,
                                                                        [mod.key]:
                                                                            e
                                                                                .target
                                                                                .checked,
                                                                    },
                                                                }),
                                                            )
                                                        }
                                                        className="mt-0.5 h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                                    />
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* 2. CUSTOMERS & COMPANIES SETUP */}
                    {activeSection === 'companies' && (
                        <div className="space-y-5">
                            <div className="flex items-center justify-between rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 px-4 py-3 text-[13px]">
                                <span className="text-[var(--crm-text-muted)]">
                                    Total Companies in Workspace
                                </span>
                                <span className="font-semibold text-[var(--crm-text)]">
                                    {counts.companies ?? 0}
                                </span>
                            </div>

                            <TagListEditor
                                label="Customer Groups"
                                hint="Segment companies into customer tiers or groups (similar to Perfex Customer Groups)."
                                items={config.companies.customer_groups}
                                disabled={!isAdmin}
                                placeholder="e.g. VIP, Enterprise, Wholesaler..."
                                onChange={(customer_groups) =>
                                    setConfig((prev) => ({
                                        ...prev,
                                        companies: {
                                            ...prev.companies,
                                            customer_groups,
                                        },
                                    }))
                                }
                            />

                            <TagListEditor
                                label="Industries Catalog"
                                hint="Standard industry options available when creating or filtering companies."
                                items={config.companies.industries}
                                disabled={!isAdmin}
                                placeholder="e.g. Healthcare, FinTech, SaaS..."
                                onChange={(industries) =>
                                    setConfig((prev) => ({
                                        ...prev,
                                        companies: {
                                            ...prev.companies,
                                            industries,
                                        },
                                    }))
                                }
                            />

                            <TagListEditor
                                label="Company Headcount / Size Tiers"
                                items={config.companies.company_sizes}
                                disabled={!isAdmin}
                                placeholder="e.g. 50-100, 1000+..."
                                onChange={(company_sizes) =>
                                    setConfig((prev) => ({
                                        ...prev,
                                        companies: {
                                            ...prev.companies,
                                            company_sizes,
                                        },
                                    }))
                                }
                            />

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className={labelCls}>
                                        Default Country / Region
                                    </label>
                                    <input
                                        type="text"
                                        disabled={!isAdmin}
                                        value={
                                            config.companies.default_country
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                companies: {
                                                    ...prev.companies,
                                                    default_country:
                                                        e.target.value,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <label className="flex items-center gap-2.5 self-end rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[13px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        disabled={!isAdmin}
                                        checked={
                                            config.companies.require_domain
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                companies: {
                                                    ...prev.companies,
                                                    require_domain:
                                                        e.target.checked,
                                                },
                                            }))
                                        }
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                    />
                                    Require company website domain on creation
                                </label>
                            </div>
                        </div>
                    )}

                    {/* 3. CONTACTS & LEADS SETUP */}
                    {activeSection === 'contacts' && (
                        <div className="space-y-5">
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className={labelCls}>
                                        Default Lead Status
                                    </label>
                                    <select
                                        disabled={!isAdmin}
                                        value={
                                            config.contacts.default_lead_status
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                contacts: {
                                                    ...prev.contacts,
                                                    default_lead_status: e
                                                        .target
                                                        .value as LeadStatus,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    >
                                        <option value="new">New</option>
                                        <option value="contacted">
                                            Contacted
                                        </option>
                                        <option value="qualified">
                                            Qualified
                                        </option>
                                        <option value="customer">
                                            Customer
                                        </option>
                                        <option value="churned">Churned</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Default Initial Lead Score (0 - 100)
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        max="100"
                                        disabled={!isAdmin}
                                        value={
                                            config.contacts.default_lead_score
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                contacts: {
                                                    ...prev.contacts,
                                                    default_lead_score: Number(
                                                        e.target.value || 0,
                                                    ),
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            <TagListEditor
                                label="Lead Sources"
                                hint="Attribution sources for inbound and outbound contacts."
                                items={config.contacts.lead_sources}
                                disabled={!isAdmin}
                                placeholder="e.g. LinkedIn, Webinar, Partner..."
                                onChange={(lead_sources) =>
                                    setConfig((prev) => ({
                                        ...prev,
                                        contacts: {
                                            ...prev.contacts,
                                            lead_sources,
                                        },
                                    }))
                                }
                            />

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[13px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        disabled={!isAdmin}
                                        checked={
                                            config.contacts.require_company
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                contacts: {
                                                    ...prev.contacts,
                                                    require_company:
                                                        e.target.checked,
                                                },
                                            }))
                                        }
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                    />
                                    Require linked Company
                                </label>
                                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[13px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        disabled={!isAdmin}
                                        checked={
                                            config.contacts
                                                .prevent_duplicate_email
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                contacts: {
                                                    ...prev.contacts,
                                                    prevent_duplicate_email:
                                                        e.target.checked,
                                                },
                                            }))
                                        }
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                    />
                                    Prevent duplicate emails
                                </label>
                                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[13px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        disabled={!isAdmin}
                                        checked={
                                            config.contacts
                                                .auto_create_deal_on_qualified
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                contacts: {
                                                    ...prev.contacts,
                                                    auto_create_deal_on_qualified:
                                                        e.target.checked,
                                                },
                                            }))
                                        }
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                    />
                                    Auto-create Deal when Qualified
                                </label>
                            </div>
                        </div>
                    )}

                    {/* 4. DEALS & PIPELINE SETUP */}
                    {activeSection === 'deals' && (
                        <div className="space-y-5">
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                <div>
                                    <label className={labelCls}>
                                        Default Deal Value
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        disabled={!isAdmin}
                                        value={config.deals.default_deal_value}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                deals: {
                                                    ...prev.deals,
                                                    default_deal_value: Number(
                                                        e.target.value || 0,
                                                    ),
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Default Starting Stage
                                    </label>
                                    <select
                                        disabled={!isAdmin}
                                        value={config.deals.default_stage}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                deals: {
                                                    ...prev.deals,
                                                    default_stage: e.target
                                                        .value as DealStage,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    >
                                        <option value="lead">Lead</option>
                                        <option value="qualified">
                                            Qualified
                                        </option>
                                        <option value="proposal">
                                            Proposal
                                        </option>
                                        <option value="negotiation">
                                            Negotiation
                                        </option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Stale Deal Alert Threshold (Days)
                                    </label>
                                    <input
                                        type="number"
                                        min="1"
                                        disabled={!isAdmin}
                                        value={config.deals.stale_deal_days}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                deals: {
                                                    ...prev.deals,
                                                    stale_deal_days: Number(
                                                        e.target.value || 14,
                                                    ),
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-4">
                                <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                    Pipeline Stage Default Win Probabilities (%)
                                </div>
                                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-6">
                                    {(
                                        [
                                            'lead',
                                            'qualified',
                                            'proposal',
                                            'negotiation',
                                            'won',
                                            'lost',
                                        ] as DealStage[]
                                    ).map((stage) => (
                                        <div key={stage}>
                                            <label className="mb-1 block text-[11px] font-semibold uppercase text-[var(--crm-text-muted)]">
                                                {stage}
                                            </label>
                                            <input
                                                type="number"
                                                min="0"
                                                max="100"
                                                disabled={!isAdmin}
                                                value={
                                                    config.deals
                                                        .stage_probabilities[
                                                        stage
                                                    ] ?? 0
                                                }
                                                onChange={(e) =>
                                                    setConfig((prev) => ({
                                                        ...prev,
                                                        deals: {
                                                            ...prev.deals,
                                                            stage_probabilities:
                                                                {
                                                                    ...prev
                                                                        .deals
                                                                        .stage_probabilities,
                                                                    [stage]:
                                                                        Number(
                                                                            e
                                                                                .target
                                                                                .value ||
                                                                                0,
                                                                        ),
                                                                },
                                                        },
                                                    }))
                                                }
                                                className={inputCls}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[13px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        disabled={!isAdmin}
                                        checked={
                                            config.deals
                                                .require_expected_close_date
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                deals: {
                                                    ...prev.deals,
                                                    require_expected_close_date:
                                                        e.target.checked,
                                                },
                                            }))
                                        }
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                    />
                                    Require Expected Close Date on Deals
                                </label>
                                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[13px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        disabled={!isAdmin}
                                        checked={
                                            config.deals.ai_auto_score_deals
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                deals: {
                                                    ...prev.deals,
                                                    ai_auto_score_deals:
                                                        e.target.checked,
                                                },
                                            }))
                                        }
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                    />
                                    AI Auto-Score Deals on Stage Changes
                                </label>
                            </div>
                        </div>
                    )}

                    {/* 5. SALES, FINANCE & CONTRACTS SETUP */}
                    {activeSection === 'sales' && (
                        <div className="space-y-5">
                            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                                <div>
                                    <label className={labelCls}>
                                        Invoice Prefix
                                    </label>
                                    <input
                                        type="text"
                                        disabled={!isAdmin}
                                        value={config.sales.invoice_prefix}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    invoice_prefix:
                                                        e.target.value,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Quote Prefix
                                    </label>
                                    <input
                                        type="text"
                                        disabled={!isAdmin}
                                        value={config.sales.quote_prefix}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    quote_prefix:
                                                        e.target.value,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Credit Note Prefix
                                    </label>
                                    <input
                                        type="text"
                                        disabled={!isAdmin}
                                        value={config.sales.credit_note_prefix}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    credit_note_prefix:
                                                        e.target.value,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Contract Prefix
                                    </label>
                                    <input
                                        type="text"
                                        disabled={!isAdmin}
                                        value={config.sales.contract_prefix}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    contract_prefix:
                                                        e.target.value,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                                <div>
                                    <label className={labelCls}>
                                        Default Currency
                                    </label>
                                    <select
                                        disabled={!isAdmin}
                                        value={config.sales.default_currency}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    default_currency:
                                                        e.target.value,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    >
                                        {CURRENCY_OPTIONS.map((c) => (
                                            <option key={c.value} value={c.value}>
                                                {c.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Default Tax Rate (%)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        max="100"
                                        disabled={!isAdmin}
                                        value={config.sales.default_tax_rate}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    default_tax_rate: Number(
                                                        e.target.value || 0,
                                                    ),
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Invoice Due Terms (Days)
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        disabled={!isAdmin}
                                        value={
                                            config.sales.invoice_payment_terms
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    invoice_payment_terms:
                                                        Number(
                                                            e.target.value ||
                                                                30,
                                                        ),
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Quote Validity (Days)
                                    </label>
                                    <input
                                        type="number"
                                        min="1"
                                        disabled={!isAdmin}
                                        value={config.sales.quote_validity_days}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    quote_validity_days: Number(
                                                        e.target.value || 30,
                                                    ),
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            {/* Tax Presets */}
                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-4">
                                <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                    Tax Rates Catalog
                                </div>
                                <div className="mt-2.5 flex flex-wrap gap-2">
                                    {(config.sales.tax_presets ?? []).map(
                                        (tp, idx) => (
                                            <span
                                                key={`${tp.name}-${idx}`}
                                                className="inline-flex items-center gap-2 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1 text-[12px]"
                                            >
                                                <strong className="text-[var(--crm-text)]">
                                                    {tp.name}
                                                </strong>
                                                <span className="text-[var(--crm-text-muted)]">
                                                    {tp.rate}%
                                                </span>
                                                {isAdmin && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setConfig(
                                                                (prev) => ({
                                                                    ...prev,
                                                                    sales: {
                                                                        ...prev.sales,
                                                                        tax_presets:
                                                                            prev.sales.tax_presets.filter(
                                                                                (
                                                                                    _,
                                                                                    i,
                                                                                ) =>
                                                                                    i !==
                                                                                    idx,
                                                                            ),
                                                                    },
                                                                }),
                                                            )
                                                        }
                                                        className="text-[var(--crm-text-muted)] hover:text-rose-600"
                                                    >
                                                        ×
                                                    </button>
                                                )}
                                            </span>
                                        ),
                                    )}
                                </div>
                                {isAdmin && (
                                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                                        <input
                                            type="text"
                                            value={newTaxName}
                                            onChange={(e) =>
                                                setNewTaxName(e.target.value)
                                            }
                                            placeholder="Tax name (e.g. EU VAT)"
                                            className={inputCls}
                                        />
                                        <input
                                            type="number"
                                            step="0.01"
                                            value={newTaxRate}
                                            onChange={(e) =>
                                                setNewTaxRate(e.target.value)
                                            }
                                            placeholder="Rate % (e.g. 19)"
                                            className={inputCls}
                                        />
                                        <button
                                            type="button"
                                            onClick={addTaxPreset}
                                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[12px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                            Add Tax Preset
                                        </button>
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className={labelCls}>
                                        Default Invoice Notes / Payment Terms
                                    </label>
                                    <textarea
                                        rows={2}
                                        disabled={!isAdmin}
                                        value={
                                            config.sales.default_invoice_notes
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    default_invoice_notes:
                                                        e.target.value,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Default Quote / Estimate Notes
                                    </label>
                                    <textarea
                                        rows={2}
                                        disabled={!isAdmin}
                                        value={config.sales.default_quote_notes}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    default_quote_notes:
                                                        e.target.value,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            {/* Invoice & Quotation A4 Template Design */}
                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-4 space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <div className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                                            Invoice &amp; Quotation A4 Template Design
                                        </div>
                                        <div className="text-[12px] text-[var(--crm-text-muted)]">
                                            Choose the default A4 layout, accent color, and header/footer options for Invoices and Quotations.
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            Accent Color
                                        </label>
                                        <input
                                            type="color"
                                            disabled={!isAdmin}
                                            value={config.sales.document_accent_color || '#008060'}
                                            onChange={(e) =>
                                                setConfig((prev) => ({
                                                    ...prev,
                                                    sales: {
                                                        ...prev.sales,
                                                        document_accent_color: e.target.value,
                                                    },
                                                }))
                                            }
                                            className="h-8 w-10 cursor-pointer rounded border border-[var(--crm-border-strong)] bg-transparent p-0.5"
                                        />
                                    </div>
                                </div>

                                {(
                                    [
                                        {
                                            field: 'invoice_template_style' as const,
                                            title: 'Default Invoice Template',
                                        },
                                        {
                                            field: 'quote_template_style' as const,
                                            title: 'Default Quotation Template',
                                        },
                                    ] as const
                                ).map((group) => (
                                    <div key={group.field}>
                                        <div className="mb-2 text-[12px] font-semibold text-[var(--crm-text)]">
                                            {group.title}
                                        </div>
                                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                                            {(
                                                [
                                                    {
                                                        id: 'modern_a4' as DocumentTemplateStyle,
                                                        name: 'Modern A4',
                                                        desc: 'Top accent bar & clean table',
                                                    },
                                                    {
                                                        id: 'classic_a4' as DocumentTemplateStyle,
                                                        name: 'Classic A4',
                                                        desc: 'Formal serif & double rules',
                                                    },
                                                    {
                                                        id: 'minimal_a4' as DocumentTemplateStyle,
                                                        name: 'Minimal A4',
                                                        desc: 'Swiss whitespace & hairlines',
                                                    },
                                                    {
                                                        id: 'executive_a4' as DocumentTemplateStyle,
                                                        name: 'Executive A4',
                                                        desc: 'Bold colored header banner',
                                                    },
                                                ] as const
                                            ).map((tpl) => {
                                                const active =
                                                    config.sales[group.field] === tpl.id;
                                                return (
                                                    <button
                                                        key={tpl.id}
                                                        type="button"
                                                        disabled={!isAdmin}
                                                        onClick={() =>
                                                            setConfig((prev) => ({
                                                                ...prev,
                                                                sales: {
                                                                    ...prev.sales,
                                                                    [group.field]: tpl.id,
                                                                },
                                                            }))
                                                        }
                                                        className={`flex flex-col rounded-xl border p-3 text-left transition ${
                                                            active
                                                                ? 'border-[var(--crm-accent)] bg-[var(--crm-surface)] ring-2 ring-[var(--crm-accent)]/25'
                                                                : 'border-[var(--crm-border)] bg-[var(--crm-surface)] hover:border-[var(--crm-border-strong)]'
                                                        }`}
                                                    >
                                                        {/* Mini A4 visual preview */}
                                                        <div className="mb-2.5 h-16 w-full overflow-hidden rounded border border-[#E5E7EB] bg-white p-1.5">
                                                            {tpl.id === 'modern_a4' && (
                                                                <div
                                                                    className="mb-1.5 h-1.5 w-full rounded-xs"
                                                                    style={{
                                                                        backgroundColor:
                                                                            config.sales
                                                                                .document_accent_color ||
                                                                            '#008060',
                                                                    }}
                                                                />
                                                            )}
                                                            {tpl.id === 'executive_a4' && (
                                                                <div
                                                                    className="mb-1.5 h-4 w-full rounded-xs"
                                                                    style={{
                                                                        backgroundColor:
                                                                            config.sales
                                                                                .document_accent_color ||
                                                                            '#008060',
                                                                    }}
                                                                />
                                                            )}
                                                            {tpl.id === 'classic_a4' && (
                                                                <div className="mb-1.5 border-b-2 border-[#111827] pb-1 text-[8px] font-bold text-[#111827]">
                                                                    INVOICE
                                                                </div>
                                                            )}
                                                            <div className="space-y-1">
                                                                <div className="h-1.5 w-2/3 rounded bg-[#E5E7EB]" />
                                                                <div className="h-1 w-full rounded bg-[#F3F4F6]" />
                                                                <div className="h-1 w-5/6 rounded bg-[#F3F4F6]" />
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-[12.5px] font-semibold text-[var(--crm-text)]">
                                                                {tpl.name}
                                                            </span>
                                                            {active && (
                                                                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                            )}
                                                        </div>
                                                        <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                            {tpl.desc}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}

                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                    <label className="flex items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12.5px] text-[var(--crm-text)]">
                                        <input
                                            type="checkbox"
                                            disabled={!isAdmin}
                                            checked={config.sales.document_show_logo ?? true}
                                            onChange={(e) =>
                                                setConfig((prev) => ({
                                                    ...prev,
                                                    sales: {
                                                        ...prev.sales,
                                                        document_show_logo: e.target.checked,
                                                    },
                                                }))
                                            }
                                            className="h-4 w-4 rounded accent-[var(--crm-accent)]"
                                        />
                                        Show Workspace Logo
                                    </label>
                                    <label className="flex items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12.5px] text-[var(--crm-text)]">
                                        <input
                                            type="checkbox"
                                            disabled={!isAdmin}
                                            checked={
                                                config.sales.document_show_po_reference ?? true
                                            }
                                            onChange={(e) =>
                                                setConfig((prev) => ({
                                                    ...prev,
                                                    sales: {
                                                        ...prev.sales,
                                                        document_show_po_reference:
                                                            e.target.checked,
                                                    },
                                                }))
                                            }
                                            className="h-4 w-4 rounded accent-[var(--crm-accent)]"
                                        />
                                        Show PO &amp; Reference
                                    </label>
                                    <input
                                        type="text"
                                        disabled={!isAdmin}
                                        value={config.sales.document_footer_note ?? ''}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    document_footer_note: e.target.value,
                                                },
                                            }))
                                        }
                                        placeholder="Document footer note..."
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            <TagListEditor
                                label="Expense Categories"
                                items={config.sales.expense_categories}
                                disabled={!isAdmin}
                                placeholder="e.g. Cloud Hosting, Legal..."
                                onChange={(expense_categories) =>
                                    setConfig((prev) => ({
                                        ...prev,
                                        sales: {
                                            ...prev.sales,
                                            expense_categories,
                                        },
                                    }))
                                }
                            />

                            <TagListEditor
                                label="Contract Types"
                                items={config.sales.contract_types}
                                disabled={!isAdmin}
                                placeholder="e.g. SLA, DPA, Retainer..."
                                onChange={(contract_types) =>
                                    setConfig((prev) => ({
                                        ...prev,
                                        sales: {
                                            ...prev.sales,
                                            contract_types,
                                        },
                                    }))
                                }
                            />

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[13px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        disabled={!isAdmin}
                                        checked={
                                            config.sales.allow_partial_payments
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    allow_partial_payments:
                                                        e.target.checked,
                                                },
                                            }))
                                        }
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                    />
                                    Allow Partial Invoice Payments
                                </label>
                                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[13px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        disabled={!isAdmin}
                                        checked={
                                            config.sales
                                                .auto_convert_accepted_quote
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    auto_convert_accepted_quote:
                                                        e.target.checked,
                                                },
                                            }))
                                        }
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                    />
                                    Auto-convert Accepted Quote to Invoice
                                </label>
                                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[13px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        disabled={!isAdmin}
                                        checked={
                                            config.sales.lock_paid_invoices
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                sales: {
                                                    ...prev.sales,
                                                    lock_paid_invoices:
                                                        e.target.checked,
                                                },
                                            }))
                                        }
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                    />
                                    Lock Paid Invoices from Editing
                                </label>
                            </div>
                        </div>
                    )}

                    {/* 6. PROJECTS & CLIENT PORTAL SETUP */}
                    {activeSection === 'projects' && (
                        <div className="space-y-5">
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                                <div>
                                    <label className={labelCls}>
                                        Default Billing Method
                                    </label>
                                    <select
                                        disabled={!isAdmin}
                                        value={
                                            config.projects.default_billing_type
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                projects: {
                                                    ...prev.projects,
                                                    default_billing_type: e
                                                        .target.value as
                                                        | 'project_hours'
                                                        | 'task_hours'
                                                        | 'fixed_rate',
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    >
                                        <option value="project_hours">
                                            Project Hours
                                        </option>
                                        <option value="task_hours">
                                            Task Hours
                                        </option>
                                        <option value="fixed_rate">
                                            Fixed Budget
                                        </option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Default Hourly Rate
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        disabled={!isAdmin}
                                        value={
                                            config.projects.default_hourly_rate
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                projects: {
                                                    ...prev.projects,
                                                    default_hourly_rate: Number(
                                                        e.target.value || 0,
                                                    ),
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Default Project Status
                                    </label>
                                    <select
                                        disabled={!isAdmin}
                                        value={config.projects.default_status}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                projects: {
                                                    ...prev.projects,
                                                    default_status: e.target
                                                        .value as ProjectStatus,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    >
                                        <option value="planning">
                                            Planning
                                        </option>
                                        <option value="active">Active</option>
                                        <option value="on_hold">On Hold</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Default Priority
                                    </label>
                                    <select
                                        disabled={!isAdmin}
                                        value={config.projects.default_priority}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                projects: {
                                                    ...prev.projects,
                                                    default_priority: e.target
                                                        .value as PriorityLevel,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    >
                                        <option value="low">Low</option>
                                        <option value="medium">Medium</option>
                                        <option value="high">High</option>
                                        <option value="urgent">Urgent</option>
                                    </select>
                                </div>
                            </div>

                            <TagListEditor
                                label="Default Milestone Templates"
                                hint="Automatically created on new projects when 'Auto-create default milestones' is enabled."
                                items={config.projects.default_milestones}
                                disabled={!isAdmin}
                                placeholder="e.g. Phase 4: Handover & Training"
                                onChange={(default_milestones) =>
                                    setConfig((prev) => ({
                                        ...prev,
                                        projects: {
                                            ...prev.projects,
                                            default_milestones,
                                        },
                                    }))
                                }
                            />

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[13px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        disabled={!isAdmin}
                                        checked={
                                            config.projects
                                                .auto_create_default_milestones
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                projects: {
                                                    ...prev.projects,
                                                    auto_create_default_milestones:
                                                        e.target.checked,
                                                },
                                            }))
                                        }
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                    />
                                    Auto-create Default Milestones on New Projects
                                </label>
                                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[13px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        disabled={!isAdmin}
                                        checked={
                                            config.projects
                                                .portal_show_milestones
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                projects: {
                                                    ...prev.projects,
                                                    portal_show_milestones:
                                                        e.target.checked,
                                                },
                                            }))
                                        }
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                    />
                                    Show Project Milestones in Client Portals
                                </label>
                            </div>
                        </div>
                    )}

                    {/* 7. TASKS & TIMESHEETS SETUP */}
                    {activeSection === 'tasks' && (
                        <div className="space-y-5">
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className={labelCls}>
                                        Default Task Status
                                    </label>
                                    <select
                                        disabled={!isAdmin}
                                        value={config.tasks.default_status}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                tasks: {
                                                    ...prev.tasks,
                                                    default_status: e.target
                                                        .value as TaskStatus,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    >
                                        <option value="backlog">Backlog</option>
                                        <option value="todo">To Do</option>
                                        <option value="in_progress">
                                            In Progress
                                        </option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Default Task Priority
                                    </label>
                                    <select
                                        disabled={!isAdmin}
                                        value={config.tasks.default_priority}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                tasks: {
                                                    ...prev.tasks,
                                                    default_priority: e.target
                                                        .value as PriorityLevel,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    >
                                        <option value="low">Low</option>
                                        <option value="medium">Medium</option>
                                        <option value="high">High</option>
                                        <option value="urgent">Urgent</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[13px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        disabled={!isAdmin}
                                        checked={config.tasks.allow_subtasks}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                tasks: {
                                                    ...prev.tasks,
                                                    allow_subtasks:
                                                        e.target.checked,
                                                },
                                            }))
                                        }
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                    />
                                    Enable Subtasks & Checklist Items
                                </label>
                                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[13px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        disabled={!isAdmin}
                                        checked={
                                            config.tasks.require_time_entry_note
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                tasks: {
                                                    ...prev.tasks,
                                                    require_time_entry_note:
                                                        e.target.checked,
                                                },
                                            }))
                                        }
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                    />
                                    Require Description Note on Time Entries
                                </label>
                            </div>
                        </div>
                    )}

                    {/* 8. SUPPORT & TICKETS SETUP (Departments, Predefined Replies, SLA, Resolution) */}
                    {activeSection === 'support' && (
                        <div className="space-y-5">
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                <div>
                                    <label className={labelCls}>
                                        Ticket Prefix
                                    </label>
                                    <input
                                        type="text"
                                        disabled={!isAdmin}
                                        value={config.support.ticket_prefix}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                support: {
                                                    ...prev.support,
                                                    ticket_prefix:
                                                        e.target.value,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Default Ticket Priority
                                    </label>
                                    <select
                                        disabled={!isAdmin}
                                        value={config.support.default_priority}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                support: {
                                                    ...prev.support,
                                                    default_priority: e.target
                                                        .value as PriorityLevel,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    >
                                        <option value="low">Low</option>
                                        <option value="medium">Medium</option>
                                        <option value="high">High</option>
                                        <option value="urgent">Urgent</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Default Category
                                    </label>
                                    <select
                                        disabled={!isAdmin}
                                        value={config.support.default_category}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                support: {
                                                    ...prev.support,
                                                    default_category: e.target
                                                        .value as TicketCategory,
                                                },
                                            }))
                                        }
                                        className={inputCls}
                                    >
                                        <option value="support">Support</option>
                                        <option value="bug">Bug</option>
                                        <option value="billing">Billing</option>
                                        <option value="onboarding">
                                            Onboarding
                                        </option>
                                        <option value="feature">Feature</option>
                                    </select>
                                </div>
                            </div>

                            <TagListEditor
                                label="Support Departments"
                                hint="Configure support departments (Perfex Support -> Departments)."
                                items={config.support.departments}
                                disabled={!isAdmin}
                                placeholder="e.g. DevOps & Infrastructure..."
                                onChange={(departments) =>
                                    setConfig((prev) => ({
                                        ...prev,
                                        support: {
                                            ...prev.support,
                                            departments,
                                        },
                                    }))
                                }
                            />

                            {/* SLA Target Hours */}
                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-4">
                                <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                    Ticket Priority SLA Target Hours
                                </div>
                                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                                    {(
                                        [
                                            'low',
                                            'medium',
                                            'high',
                                            'urgent',
                                        ] as PriorityLevel[]
                                    ).map((p) => (
                                        <div key={p}>
                                            <label className="mb-1 block text-[11px] font-semibold uppercase text-[var(--crm-text-muted)]">
                                                {p} (Hours)
                                            </label>
                                            <input
                                                type="number"
                                                min="1"
                                                disabled={!isAdmin}
                                                value={
                                                    config.support.sla_hours[
                                                        p
                                                    ] ?? 24
                                                }
                                                onChange={(e) =>
                                                    setConfig((prev) => ({
                                                        ...prev,
                                                        support: {
                                                            ...prev.support,
                                                            sla_hours: {
                                                                ...prev.support
                                                                    .sla_hours,
                                                                [p]: Number(
                                                                    e.target
                                                                        .value ||
                                                                        1,
                                                                ),
                                                            },
                                                        },
                                                    }))
                                                }
                                                className={inputCls}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Predefined Replies */}
                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-4">
                                <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                    Predefined Replies (Canned Support Responses)
                                </div>
                                <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                    Available for 1-click insertion inside the Ticket Reply Composer.
                                </p>

                                <div className="mt-3 space-y-2">
                                    {(
                                        config.support.predefined_replies ?? []
                                    ).map((reply, idx) => (
                                        <div
                                            key={`${reply.title}-${idx}`}
                                            className="flex items-start justify-between gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3"
                                        >
                                            <div>
                                                <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                    {reply.title}
                                                </div>
                                                <p className="mt-1 whitespace-pre-wrap text-[12px] text-[var(--crm-text-muted)]">
                                                    {reply.body}
                                                </p>
                                            </div>
                                            {isAdmin && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setConfig((prev) => ({
                                                            ...prev,
                                                            support: {
                                                                ...prev.support,
                                                                predefined_replies:
                                                                    prev.support.predefined_replies.filter(
                                                                        (
                                                                            _,
                                                                            i,
                                                                        ) =>
                                                                            i !==
                                                                            idx,
                                                                    ),
                                                            },
                                                        }))
                                                    }
                                                    className="rounded p-1 text-[var(--crm-text-muted)] hover:text-rose-600"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>

                                {isAdmin && (
                                    <div className="mt-3 space-y-2 border-t border-[var(--crm-border)] pt-3">
                                        <input
                                            type="text"
                                            value={newReplyTitle}
                                            onChange={(e) =>
                                                setNewReplyTitle(e.target.value)
                                            }
                                            placeholder="Predefined reply title..."
                                            className={inputCls}
                                        />
                                        <textarea
                                            rows={2}
                                            value={newReplyBody}
                                            onChange={(e) =>
                                                setNewReplyBody(e.target.value)
                                            }
                                            placeholder="Reply message body..."
                                            className={inputCls}
                                        />
                                        <button
                                            type="button"
                                            onClick={addPredefinedReply}
                                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                            Add Predefined Reply
                                        </button>
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[13px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        disabled={!isAdmin}
                                        checked={
                                            config.support
                                                .require_resolution_on_resolved
                                        }
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                support: {
                                                    ...prev.support,
                                                    require_resolution_on_resolved:
                                                        e.target.checked,
                                                },
                                            }))
                                        }
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                    />
                                    Require Resolution Summary before Resolving
                                </label>
                                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[13px] text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        disabled={!isAdmin}
                                        checked={config.support.auto_assign_sla}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                support: {
                                                    ...prev.support,
                                                    auto_assign_sla:
                                                        e.target.checked,
                                                },
                                            }))
                                        }
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                    />
                                    Auto-calculate SLA Due Date on New Tickets
                                </label>
                            </div>
                        </div>
                    )}

                    {activeSection === 'integrations' && (
                        <IntegrationsSyncPanel
                            config={config.integrations}
                            onChange={(nextIntegrations) =>
                                setConfig((prev) => ({
                                    ...prev,
                                    integrations: nextIntegrations,
                                }))
                            }
                            initialCalendarConnections={calendarConnections}
                            initialEmailConnections={emailConnections}
                            oauthCallbacks={oauthCallbacks}
                            platformOauth={platformOauth ?? platformOauthStatus}
                            isAdmin={isAdmin}
                        />
                    )}
                </form>
            </div>
        </AppLayout>
    );
}
