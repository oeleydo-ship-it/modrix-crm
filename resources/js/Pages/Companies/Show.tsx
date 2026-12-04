import React, { useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Activity as ActivityIcon,
    ArrowLeft,
    ArrowRight,
    Briefcase,
    Building2,
    Check,
    CheckSquare,
    Copy,
    CreditCard,
    DollarSign,
    Edit2,
    ExternalLink,
    Eye,
    EyeOff,
    FileSpreadsheet,
    FileSignature,
    FileText,
    FolderKanban,
    Globe,
    KeyRound,
    LifeBuoy,
    Lock,
    Mail,
    MapPin,
    Paperclip,
    Phone,
    Plus,
    Printer,
    Receipt,
    RefreshCw,
    ScrollText,
    Trash2,
    User as UserIcon,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge, {
    type BadgeVariant,
    LeadStatusBadge,
    PriorityBadge,
    ProjectStatusBadge,
    ScoreBadge,
    StageBadge,
    TaskStatusBadge,
} from '@/Components/Badge';
import CustomFieldsCard from '@/Components/CustomFieldsCard';
import FilesPanel from '@/Components/FilesPanel';
import {
    formatMoney,
    formatShortDate,
    InvoiceStatusBadge,
    QuoteStatusBadge,
} from '@/Components/Invoicing/BillableHelpers';
import Modal from '@/Components/Modal';
import CompanyHubModals, {
    type ActiveCompanyModal,
} from '@/Components/Companies/CompanyHubModals';
import type {
    Activity,
    Company,
    Contact,
    Deal,
    PageProps,
    Project,
    Task,
    TaskStatus,
    User,
} from '@/types';
import type { Expense } from '@/types/expenses';
import type { Contract } from '@/types/extras';
import type { Invoice, InvoiceStatus, Quote, QuoteStatus } from '@/types/invoicing';
import type {
    CompanyStatement,
    CompanyVaultRecord,
    CreditNoteRecord,
    FileAttachmentRecord,
} from '@/types/perfex';
import type { Subscription } from '@/types/subscriptions';
import type { Ticket } from '@/types/tickets';

type HubTabKey =
    | 'profile'
    | 'contacts'
    | 'deals'
    | 'quotes'
    | 'invoices'
    | 'credit_notes'
    | 'statement'
    | 'subscriptions'
    | 'contracts'
    | 'projects'
    | 'tasks'
    | 'expenses'
    | 'tickets'
    | 'files'
    | 'vault';

interface CompanyShowProps {
    company: Company;
    contacts?: Contact[];
    deals?: Deal[];
    projects?: Project[];
    quotes?: Quote[];
    invoices?: Invoice[];
    creditNotes?: CreditNoteRecord[];
    subscriptions?: Subscription[];
    contracts?: Contract[];
    expenses?: Expense[];
    tickets?: Ticket[];
    tasks?: Task[];
    files?: FileAttachmentRecord[];
    vaultItems?: CompanyVaultRecord[];
    activities?: Activity[];
    members?: User[];
    statement?: CompanyStatement;
}

const VALID_TABS: HubTabKey[] = [
    'profile',
    'contacts',
    'deals',
    'quotes',
    'invoices',
    'credit_notes',
    'statement',
    'subscriptions',
    'contracts',
    'projects',
    'tasks',
    'expenses',
    'tickets',
    'files',
    'vault',
];

function getInitialTab(): HubTabKey {
    if (typeof window === 'undefined') return 'profile';
    const param = new URLSearchParams(window.location.search).get('tab');
    if (param && VALID_TABS.includes(param as HubTabKey)) {
        return param as HubTabKey;
    }
    return 'profile';
}

const TASK_STATUS_OPTIONS: Array<{ value: TaskStatus; label: string }> = [
    { value: 'backlog', label: 'Backlog' },
    { value: 'todo', label: 'To Do' },
    { value: 'in_progress', label: 'In Progress' },
    { value: 'review', label: 'Review' },
    { value: 'done', label: 'Done' },
];

const CREDIT_NOTE_BADGE: Record<string, BadgeVariant> = {
    open: 'sky',
    closed: 'emerald',
    void: 'rose',
};

const SUB_STATUS_BADGE: Record<string, BadgeVariant> = {
    active: 'emerald',
    trialing: 'sky',
    past_due: 'rose',
    canceled: 'neutral',
};

const CONTRACT_STATUS_BADGE: Record<string, BadgeVariant> = {
    draft: 'neutral',
    sent: 'amber',
    signed: 'emerald',
    expired: 'rose',
    cancelled: 'neutral',
};

const EXPENSE_STATUS_BADGE: Record<string, BadgeVariant> = {
    pending: 'amber',
    approved: 'emerald',
    rejected: 'rose',
    reimbursed: 'indigo',
};

const TICKET_STATUS_BADGE: Record<string, BadgeVariant> = {
    open: 'sky',
    in_progress: 'indigo',
    waiting_customer: 'amber',
    resolved: 'emerald',
    closed: 'neutral',
};

function formatLabel(raw: string): string {
    return raw.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDateTime(dateStr: string | null | undefined): string {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass = 'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

export default function CompanyShow({
    company,
    contacts = company.contacts ?? [],
    deals = company.deals ?? [],
    projects = company.projects ?? [],
    quotes = [],
    invoices = [],
    creditNotes = [],
    subscriptions = [],
    contracts = [],
    expenses = [],
    tickets = [],
    tasks = [],
    files = [],
    vaultItems = [],
    activities = [],
    members = [],
    statement = {
        entries: [],
        totalInvoiced: 0,
        totalPaid: 0,
        totalCredited: 0,
        balanceDue: 0,
        activeMrr: 0,
    },
}: CompanyShowProps) {
    const { currentRole, orgSettings } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const defaultCurrency = orgSettings?.default_currency || 'USD';

    const [activeTab, setActiveTab] = useState<HubTabKey>(getInitialTab);
    const [activeModal, setActiveModal] = useState<ActiveCompanyModal>(null);
    const [editOpen, setEditOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);

    // Vault reveal state
    const [revealedSecrets, setRevealedSecrets] = useState<Record<number, string>>({});
    const [revealingId, setRevealingId] = useState<number | null>(null);
    const [copiedVaultId, setCopiedVaultId] = useState<number | null>(null);
    const [vaultError, setVaultError] = useState<string | null>(null);

    // Edit company form
    const editForm = useForm({
        name: company.name ?? '',
        domain: company.domain ?? '',
        website: company.website ?? '',
        phone: company.phone ?? '',
        email: company.email ?? '',
        industry: company.industry ?? '',
        size: company.size ?? '',
        arr:
            company.arr !== null && company.arr !== undefined
                ? String(company.arr)
                : '',
        location: company.location ?? '',
        address: company.address ?? '',
        city: company.city ?? '',
        state: company.state ?? '',
        postal_code: company.postal_code ?? '',
        country: company.country ?? '',
        tax_id: company.tax_id ?? '',
        linkedin_url: company.linkedin_url ?? '',
        founded_year:
            company.founded_year !== null && company.founded_year !== undefined
                ? String(company.founded_year)
                : '',
        description: company.description ?? '',
    });

    const handleTabChange = (tab: HubTabKey) => {
        setActiveTab(tab);
        if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            if (tab === 'profile') {
                url.searchParams.delete('tab');
            } else {
                url.searchParams.set('tab', tab);
            }
            window.history.replaceState({}, '', url.toString());
        }
    };

    const handleUpdateCompany = (e: React.FormEvent) => {
        e.preventDefault();
        editForm.put(`/companies/${company.id}`, {
            preserveScroll: true,
            onSuccess: () => setEditOpen(false),
        });
    };

    const handleDeleteCompany = () => {
        router.delete(`/companies/${company.id}`);
    };

    const handleTaskStatusChange = (taskId: number, status: TaskStatus) => {
        if (!canMutate) return;
        router.patch(
            `/tasks/${taskId}/status`,
            { status },
            { preserveScroll: true },
        );
    };

    const handleGenerateSubscriptionInvoice = (subscriptionId: number) => {
        if (!canMutate) return;
        router.post(
            `/subscriptions/${subscriptionId}/invoice`,
            {},
            { preserveScroll: true },
        );
    };

    const handleRevealVault = async (vaultId: number) => {
        if (!canMutate) return;
        if (revealedSecrets[vaultId] !== undefined) {
            setRevealedSecrets((prev) => {
                const copy = { ...prev };
                delete copy[vaultId];
                return copy;
            });
            return;
        }
        setVaultError(null);
        setRevealingId(vaultId);
        try {
            const res = await axios.get<{ secret: string }>(`/vault/${vaultId}/reveal`);
            setRevealedSecrets((prev) => ({
                ...prev,
                [vaultId]: res.data.secret,
            }));
        } catch {
            setVaultError('Unable to decrypt vault secret.');
        } finally {
            setRevealingId(null);
        }
    };

    const handleCopySecret = async (vaultId: number, secret: string) => {
        try {
            await navigator.clipboard.writeText(secret);
            setCopiedVaultId(vaultId);
            setTimeout(() => setCopiedVaultId(null), 2000);
        } catch {
            // Clipboard unavailable
        }
    };

    const handleDeleteVault = (vaultId: number) => {
        if (!canMutate) return;
        router.delete(`/vault/${vaultId}`, { preserveScroll: true });
    };

    const navItems: Array<{
        key: HubTabKey;
        label: string;
        icon: React.ComponentType<{ className?: string }>;
        count?: number;
    }> = [
        { key: 'profile', label: 'Profile', icon: Building2 },
        { key: 'contacts', label: 'Contacts', icon: Users, count: contacts.length },
        { key: 'deals', label: 'Deals', icon: Briefcase, count: deals.length },
        { key: 'quotes', label: 'Quotes', icon: FileText, count: quotes.length },
        { key: 'invoices', label: 'Invoices', icon: Receipt, count: invoices.length },
        {
            key: 'credit_notes',
            label: 'Credit Notes',
            icon: CreditCard,
            count: creditNotes.length,
        },
        {
            key: 'statement',
            label: 'Statement',
            icon: FileSpreadsheet,
            count: statement.entries.length,
        },
        {
            key: 'subscriptions',
            label: 'Subscriptions',
            icon: RefreshCw,
            count: subscriptions.length,
        },
        {
            key: 'contracts',
            label: 'Contracts',
            icon: FileSignature,
            count: contracts.length,
        },
        {
            key: 'projects',
            label: 'Projects',
            icon: FolderKanban,
            count: projects.length,
        },
        { key: 'tasks', label: 'Tasks', icon: CheckSquare, count: tasks.length },
        { key: 'expenses', label: 'Expenses', icon: DollarSign, count: expenses.length },
        { key: 'tickets', label: 'Tickets', icon: LifeBuoy, count: tickets.length },
        { key: 'files', label: 'Files', icon: Paperclip, count: files.length },
        { key: 'vault', label: 'Vault', icon: Lock, count: vaultItems.length },
    ];

    return (
        <AppLayout
            title={company.name}
            subtitle="360° Customer Workspace — CRM, Billing, Statement, Delivery, Files & Vault"
            headerIcon={<Building2 className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2 print:hidden">
                    <Link
                        href="/companies"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        Back
                    </Link>
                    {canMutate && (
                        <>
                            <button
                                type="button"
                                onClick={() => setEditOpen(true)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Edit2 className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                Edit
                            </button>
                            <button
                                type="button"
                                onClick={() => setDeleteOpen(true)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-3 py-1.5 text-[13px] font-medium text-[#8E1F0B] hover:opacity-90 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                            </button>
                        </>
                    )}
                </div>
            }
        >
            <div className="space-y-4">
                {/* Financial & Account Summary Strip (17px KPIs) */}
                <div className="polaris-card grid grid-cols-2 divide-y divide-[var(--crm-border)] sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
                    <div className="col-span-2 flex items-center gap-3 p-4 sm:col-span-3 lg:col-span-1">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]">
                            <Building2 className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                            <div className="truncate text-[14px] font-semibold text-[var(--crm-text)]">
                                {company.name}
                            </div>
                            <div className="mt-0.5 truncate text-[12px] text-[var(--crm-text-muted)]">
                                {company.industry || company.domain || 'Customer Account'}
                            </div>
                        </div>
                    </div>

                    <div className="p-4">
                        <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                            Active MRR
                        </div>
                        <div className="mt-1 text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-400">
                            {formatMoney(statement.activeMrr, defaultCurrency)}
                        </div>
                    </div>

                    <div className="p-4">
                        <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                            Total Invoiced
                        </div>
                        <div className="mt-1 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {formatMoney(statement.totalInvoiced, defaultCurrency)}
                        </div>
                    </div>

                    <div className="p-4">
                        <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                            Total Paid
                        </div>
                        <div className="mt-1 text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-400">
                            {formatMoney(statement.totalPaid, defaultCurrency)}
                        </div>
                    </div>

                    <div className="p-4">
                        <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                            Credited
                        </div>
                        <div className="mt-1 text-[17px] font-semibold tabular-nums text-[#1E40AF] dark:text-sky-300">
                            {formatMoney(statement.totalCredited, defaultCurrency)}
                        </div>
                    </div>

                    <div className="p-4">
                        <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                            Balance Due
                        </div>
                        <div
                            className={`mt-1 text-[17px] font-semibold tabular-nums ${
                                statement.balanceDue > 0
                                    ? 'text-[#8E1F0B] dark:text-rose-400'
                                    : 'text-[#0C5132] dark:text-emerald-400'
                            }`}
                        >
                            {formatMoney(statement.balanceDue, defaultCurrency)}
                        </div>
                    </div>
                </div>

                {/* Mobile Horizontal Scrollable Sub-Navigation */}
                <div className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden print:hidden">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const active = activeTab === item.key;
                        return (
                            <button
                                key={item.key}
                                type="button"
                                onClick={() => handleTabChange(item.key)}
                                className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-[13px] font-medium transition ${
                                    active
                                        ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                        : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                }`}
                            >
                                <Icon className="h-3.5 w-3.5" />
                                <span>{item.label}</span>
                                {item.count !== undefined && (
                                    <span
                                        className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                                            active
                                                ? 'bg-white/20 text-[var(--crm-primary-fg)]'
                                                : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                        }`}
                                    >
                                        {item.count}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* Workspace Grid: Left Vertical Rail (Desktop) + Main Tab Content */}
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
                    <aside className="polaris-card hidden w-60 shrink-0 p-2 lg:block print:hidden">
                        <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Customer Workspace
                        </div>
                        <nav className="mt-1 space-y-0.5" aria-label="Company sections">
                            {navItems.map((item) => {
                                const Icon = item.icon;
                                const active = activeTab === item.key;
                                return (
                                    <button
                                        key={item.key}
                                        type="button"
                                        onClick={() => handleTabChange(item.key)}
                                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[14px] font-medium transition ${
                                            active
                                                ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                        }`}
                                    >
                                        <span className="flex min-w-0 items-center gap-2.5">
                                            <Icon
                                                className={`h-4 w-4 shrink-0 ${
                                                    active
                                                        ? 'text-[var(--crm-primary-fg)]'
                                                        : 'text-[var(--crm-text-muted)]'
                                                }`}
                                            />
                                            <span className="truncate">{item.label}</span>
                                        </span>
                                        {item.count !== undefined && (
                                            <span
                                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                                    active
                                                        ? 'bg-white/20 text-[var(--crm-primary-fg)]'
                                                        : 'border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                                }`}
                                            >
                                                {item.count}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </nav>
                    </aside>

                    <div className="min-w-0 flex-1 space-y-4">
                        {/* 1. PROFILE */}
                        {activeTab === 'profile' && (
                            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                                <div className="space-y-4 xl:col-span-2">
                                    {/* Account Card */}
                                    <div className="polaris-card p-5">
                                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                                                        {company.name}
                                                    </h2>
                                                    {company.industry && (
                                                        <Badge variant="indigo">
                                                            {company.industry}
                                                        </Badge>
                                                    )}
                                                </div>
                                                <div className="mt-1.5 flex flex-wrap items-center gap-4 text-[13px] text-[var(--crm-text-muted)]">
                                                    {(company.website || company.domain) && (
                                                        <a
                                                            href={
                                                                company.website
                                                                    ? company.website.startsWith('http')
                                                                        ? company.website
                                                                        : `https://${company.website}`
                                                                    : `https://${company.domain}`
                                                            }
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="inline-flex items-center gap-1.5 hover:text-[var(--crm-accent)]"
                                                        >
                                                            <Globe className="h-3.5 w-3.5" />
                                                            {company.website || company.domain}
                                                            <ExternalLink className="h-3 w-3" />
                                                        </a>
                                                    )}
                                                    {company.phone && (
                                                        <a
                                                            href={`tel:${company.phone}`}
                                                            className="inline-flex items-center gap-1.5 hover:text-[var(--crm-accent)]"
                                                        >
                                                            <Phone className="h-3.5 w-3.5" />
                                                            {company.phone}
                                                        </a>
                                                    )}
                                                    {company.email && (
                                                        <a
                                                            href={`mailto:${company.email}`}
                                                            className="inline-flex items-center gap-1.5 hover:text-[var(--crm-accent)]"
                                                        >
                                                            <Mail className="h-3.5 w-3.5" />
                                                            {company.email}
                                                        </a>
                                                    )}
                                                    {(company.location || company.city || company.country) && (
                                                        <span className="inline-flex items-center gap-1.5">
                                                            <MapPin className="h-3.5 w-3.5" />
                                                            {company.location ||
                                                                [company.city, company.state, company.country]
                                                                    .filter(Boolean)
                                                                    .join(', ')}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                    Account ARR
                                                </div>
                                                <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-400">
                                                    {formatMoney(company.arr, defaultCurrency)}
                                                </div>
                                            </div>
                                        </div>

                                        {company.description && (
                                            <p className="mt-3.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 px-3.5 py-2.5 text-[13px] text-[var(--crm-text)]">
                                                {company.description}
                                            </p>
                                        )}

                                        <dl className="mt-4 grid grid-cols-2 gap-4 text-[14px] sm:grid-cols-4">
                                            <div>
                                                <dt className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                    Company Size
                                                </dt>
                                                <dd className="mt-1 font-medium text-[var(--crm-text)]">
                                                    {company.size || '—'}
                                                </dd>
                                            </div>
                                            <div>
                                                <dt className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                    Contacts
                                                </dt>
                                                <dd className="mt-1 font-medium tabular-nums text-[var(--crm-text)]">
                                                    {contacts.length}
                                                </dd>
                                            </div>
                                            <div>
                                                <dt className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                    Active Deals
                                                </dt>
                                                <dd className="mt-1 font-medium tabular-nums text-[var(--crm-text)]">
                                                    {
                                                        deals.filter(
                                                            (d) =>
                                                                d.stage !== 'won' &&
                                                                d.stage !== 'lost',
                                                        ).length
                                                    }
                                                </dd>
                                            </div>
                                            <div>
                                                <dt className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                    Open Tickets
                                                </dt>
                                                <dd className="mt-1 font-medium tabular-nums text-[var(--crm-text)]">
                                                    {
                                                        tickets.filter(
                                                            (t) =>
                                                                t.status !== 'resolved' &&
                                                                t.status !== 'closed',
                                                        ).length
                                                    }
                                                </dd>
                                            </div>
                                        </dl>

                                        {/* Extended Company Info & Office Address Grid */}
                                        <div className="mt-5 border-t border-[var(--crm-border)] pt-4">
                                            <div className="mb-3 flex items-center justify-between">
                                                <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                                    Company Details &amp; Office Address
                                                </h3>
                                                {canMutate && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditOpen(true)}
                                                        className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--crm-accent)] hover:underline"
                                                    >
                                                        <Edit2 className="h-3 w-3" />
                                                        Edit Info
                                                    </button>
                                                )}
                                            </div>
                                            <dl className="grid grid-cols-1 gap-3.5 text-[13px] sm:grid-cols-2 lg:grid-cols-3">
                                                <div>
                                                    <dt className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                        Office / Street Address
                                                    </dt>
                                                    <dd className="mt-0.5 font-medium text-[var(--crm-text)]">
                                                        {company.address || '—'}
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                        City / State / Postal Code
                                                    </dt>
                                                    <dd className="mt-0.5 font-medium text-[var(--crm-text)]">
                                                        {[company.city, company.state, company.postal_code]
                                                            .filter(Boolean)
                                                            .join(', ') ||
                                                            company.location ||
                                                            '—'}
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                        Country
                                                    </dt>
                                                    <dd className="mt-0.5 font-medium text-[var(--crm-text)]">
                                                        {company.country || '—'}
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                        Website / Site
                                                    </dt>
                                                    <dd className="mt-0.5 font-medium text-[var(--crm-text)]">
                                                        {company.website || company.domain ? (
                                                            <a
                                                                href={
                                                                    company.website
                                                                        ? company.website.startsWith('http')
                                                                            ? company.website
                                                                            : `https://${company.website}`
                                                                        : `https://${company.domain}`
                                                                }
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="inline-flex items-center gap-1 text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                {company.website || company.domain}
                                                                <ExternalLink className="h-3 w-3" />
                                                            </a>
                                                        ) : (
                                                            '—'
                                                        )}
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                        Office Phone
                                                    </dt>
                                                    <dd className="mt-0.5 font-medium text-[var(--crm-text)]">
                                                        {company.phone || '—'}
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                        Billing / General Email
                                                    </dt>
                                                    <dd className="mt-0.5 font-medium text-[var(--crm-text)]">
                                                        {company.email || '—'}
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                        Tax ID / VAT / TRN
                                                    </dt>
                                                    <dd className="mt-0.5 font-mono text-[12px] font-medium text-[var(--crm-text)]">
                                                        {company.tax_id || '—'}
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                        Founded Year
                                                    </dt>
                                                    <dd className="mt-0.5 font-medium text-[var(--crm-text)]">
                                                        {company.founded_year || '—'}
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                        LinkedIn Page
                                                    </dt>
                                                    <dd className="mt-0.5 font-medium text-[var(--crm-text)]">
                                                        {company.linkedin_url ? (
                                                            <a
                                                                href={
                                                                    company.linkedin_url.startsWith('http')
                                                                        ? company.linkedin_url
                                                                        : `https://${company.linkedin_url}`
                                                                }
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="inline-flex items-center gap-1 text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                LinkedIn Profile
                                                                <ExternalLink className="h-3 w-3" />
                                                            </a>
                                                        ) : (
                                                            '—'
                                                        )}
                                                    </dd>
                                                </div>
                                            </dl>
                                        </div>
                                    </div>

                                    {/* Recent Activity */}
                                    <div className="polaris-card overflow-hidden">
                                        <div className="flex items-center justify-between border-b border-[var(--crm-border)] px-5 py-3.5">
                                            <div className="flex items-center gap-2">
                                                <ActivityIcon className="h-4 w-4 text-[var(--crm-accent)]" />
                                                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                                    Recent Activity
                                                </h3>
                                            </div>
                                            <span className="text-[12px] text-[var(--crm-text-muted)]">
                                                Across contacts, deals &amp; projects
                                            </span>
                                        </div>

                                        {activities.length === 0 ? (
                                            <div className="px-5 py-10 text-center text-[14px] text-[var(--crm-text-muted)]">
                                                No activity recorded across linked contacts, deals, or
                                                projects yet.
                                            </div>
                                        ) : (
                                            <div className="divide-y divide-[var(--crm-border)]">
                                                {activities.map((act) => (
                                                    <div key={act.id} className="px-5 py-3.5">
                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <Badge variant="neutral" size="sm">
                                                                    {formatLabel(act.type)}
                                                                </Badge>
                                                                <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                                                                    {act.subject}
                                                                </span>
                                                            </div>
                                                            <span className="text-[12px] text-[var(--crm-text-muted)]">
                                                                {formatDateTime(act.created_at)}
                                                            </span>
                                                        </div>
                                                        {act.body && (
                                                            <p className="mt-1 text-[14px] text-[var(--crm-text-muted)]">
                                                                {act.body}
                                                            </p>
                                                        )}
                                                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-[var(--crm-text-muted)]">
                                                            <span>
                                                                By {act.actor?.name ?? 'System'}
                                                            </span>
                                                            {act.contact && (
                                                                <Badge variant="sky" size="sm">
                                                                    Contact: {act.contact.name}
                                                                </Badge>
                                                            )}
                                                            {act.deal && (
                                                                <Badge variant="indigo" size="sm">
                                                                    Deal: {act.deal.title}
                                                                </Badge>
                                                            )}
                                                            {act.project && (
                                                                <Badge variant="emerald" size="sm">
                                                                    Project: {act.project.name}
                                                                </Badge>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <CustomFieldsCard
                                        entityType="company"
                                        entityId={company.id}
                                        canEdit={canMutate}
                                    />
                                </div>
                            </div>
                        )}

                        {/* 2. CONTACTS */}
                        {activeTab === 'contacts' && (
                            <div className="polaris-card overflow-hidden">
                                <SectionHeader
                                    icon={<Users className="h-4 w-4 text-[var(--crm-accent)]" />}
                                    title="Contacts"
                                    count={contacts.length}
                                    action={
                                        canMutate && (
                                            <button
                                                type="button"
                                                onClick={() => setActiveModal('contact')}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                Add Contact
                                            </button>
                                        )
                                    }
                                />
                                {contacts.length === 0 ? (
                                    <EmptyPanel
                                        message="No contacts linked to this company yet."
                                        hint="Add stakeholders, buyers, or technical leads."
                                    />
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-[14px]">
                                            <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                                <tr>
                                                    <th className="px-4 py-2.5">Name</th>
                                                    <th className="px-4 py-2.5">Role</th>
                                                    <th className="px-4 py-2.5">Email / Phone</th>
                                                    <th className="px-4 py-2.5">Status</th>
                                                    <th className="px-4 py-2.5">Score</th>
                                                    <th className="px-4 py-2.5">Owner</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[var(--crm-border)]">
                                                {contacts.map((contact) => (
                                                    <tr
                                                        key={contact.id}
                                                        className="transition hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <td className="px-4 py-3 font-medium">
                                                            <Link
                                                                href={`/contacts/${contact.id}`}
                                                                className="text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                {contact.name}
                                                            </Link>
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {contact.role_title || '—'}
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text)]">
                                                            <div>{contact.email || '—'}</div>
                                                            {contact.phone && (
                                                                <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                                    {contact.phone}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <LeadStatusBadge
                                                                status={contact.lead_status}
                                                            />
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <ScoreBadge
                                                                score={contact.lead_score}
                                                            />
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {contact.owner?.name || '—'}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 3. DEALS */}
                        {activeTab === 'deals' && (
                            <div className="polaris-card overflow-hidden">
                                <SectionHeader
                                    icon={
                                        <Briefcase className="h-4 w-4 text-[var(--crm-accent)]" />
                                    }
                                    title="Deals & Opportunities"
                                    count={deals.length}
                                    action={
                                        <Link
                                            href="/deals"
                                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            Open Pipeline
                                            <ArrowRight className="h-3.5 w-3.5" />
                                        </Link>
                                    }
                                />
                                {deals.length === 0 ? (
                                    <EmptyPanel
                                        message="No deals linked to this company."
                                        hint="Opportunities associated with this account will appear here."
                                    />
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-[14px]">
                                            <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                                <tr>
                                                    <th className="px-4 py-2.5">Deal</th>
                                                    <th className="px-4 py-2.5">Stage</th>
                                                    <th className="px-4 py-2.5">Contact</th>
                                                    <th className="px-4 py-2.5 text-right">Value</th>
                                                    <th className="px-4 py-2.5 text-right">
                                                        Probability
                                                    </th>
                                                    <th className="px-4 py-2.5">Expected Close</th>
                                                    <th className="px-4 py-2.5">Owner</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[var(--crm-border)]">
                                                {deals.map((deal) => (
                                                    <tr
                                                        key={deal.id}
                                                        className="transition hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <td className="px-4 py-3 font-medium text-[var(--crm-text)]">
                                                            {deal.title}
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <StageBadge stage={deal.stage} />
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {deal.contact?.name || '—'}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0C5132] dark:text-emerald-400">
                                                            {formatMoney(deal.value, defaultCurrency)}
                                                        </td>
                                                        <td className="px-4 py-3 text-right tabular-nums text-[var(--crm-text)]">
                                                            {deal.probability}%
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {formatShortDate(
                                                                deal.expected_close_date,
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {deal.owner?.name || '—'}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 4. QUOTES */}
                        {activeTab === 'quotes' && (
                            <div className="polaris-card overflow-hidden">
                                <SectionHeader
                                    icon={<FileText className="h-4 w-4 text-[var(--crm-accent)]" />}
                                    title="Quotes"
                                    count={quotes.length}
                                    action={
                                        canMutate && (
                                            <button
                                                type="button"
                                                onClick={() => setActiveModal('quote')}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                New Quote
                                            </button>
                                        )
                                    }
                                />
                                {quotes.length === 0 ? (
                                    <EmptyPanel
                                        message="No quotes created for this customer yet."
                                        hint="Build a line-item proposal directly from this workspace."
                                    />
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-[14px]">
                                            <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                                <tr>
                                                    <th className="px-4 py-2.5">Number</th>
                                                    <th className="px-4 py-2.5">Deal</th>
                                                    <th className="px-4 py-2.5">Contact</th>
                                                    <th className="px-4 py-2.5">Status</th>
                                                    <th className="px-4 py-2.5">Issue Date</th>
                                                    <th className="px-4 py-2.5">Valid Until</th>
                                                    <th className="px-4 py-2.5 text-right">Total</th>
                                                    <th className="px-4 py-2.5 text-right">Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[var(--crm-border)]">
                                                {quotes.map((quote) => (
                                                    <tr
                                                        key={quote.id}
                                                        className="transition hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <td className="px-4 py-3 font-semibold">
                                                            <Link
                                                                href={`/quotes/${quote.id}`}
                                                                className="text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                {quote.number}
                                                            </Link>
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text)]">
                                                            {quote.deal?.title || '—'}
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {quote.contact?.name || '—'}
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <QuoteStatusBadge
                                                                status={quote.status as QuoteStatus}
                                                            />
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text)]">
                                                            {formatShortDate(quote.issue_date)}
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {formatShortDate(quote.valid_until)}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                            {formatMoney(
                                                                quote.total,
                                                                quote.currency,
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-right">
                                                            <Link
                                                                href={`/quotes/${quote.id}`}
                                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                            >
                                                                Open
                                                                <ArrowRight className="h-3 w-3" />
                                                            </Link>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 5. INVOICES */}
                        {activeTab === 'invoices' && (
                            <div className="polaris-card overflow-hidden">
                                <SectionHeader
                                    icon={<Receipt className="h-4 w-4 text-[var(--crm-accent)]" />}
                                    title="Invoices"
                                    count={invoices.length}
                                    action={
                                        canMutate && (
                                            <button
                                                type="button"
                                                onClick={() => setActiveModal('invoice')}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                New Invoice
                                            </button>
                                        )
                                    }
                                />
                                {invoices.length === 0 ? (
                                    <EmptyPanel
                                        message="No invoices issued for this company yet."
                                        hint="Create an invoice directly or convert an accepted quote."
                                    />
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-[14px]">
                                            <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                                <tr>
                                                    <th className="px-4 py-2.5">Number</th>
                                                    <th className="px-4 py-2.5">Project / Quote</th>
                                                    <th className="px-4 py-2.5">Status</th>
                                                    <th className="px-4 py-2.5">Issued</th>
                                                    <th className="px-4 py-2.5">Due Date</th>
                                                    <th className="px-4 py-2.5 text-right">Total</th>
                                                    <th className="px-4 py-2.5 text-right">
                                                        Balance
                                                    </th>
                                                    <th className="px-4 py-2.5 text-right">
                                                        Actions
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[var(--crm-border)]">
                                                {invoices.map((inv) => {
                                                    const balance = Math.max(
                                                        0,
                                                        Number(inv.total || 0) -
                                                            Number(inv.amount_paid || 0),
                                                    );
                                                    return (
                                                        <tr
                                                            key={inv.id}
                                                            className="transition hover:bg-[var(--crm-surface-muted)]"
                                                        >
                                                            <td className="px-4 py-3 font-semibold">
                                                                <Link
                                                                    href={`/invoices/${inv.id}`}
                                                                    className="text-[var(--crm-accent)] hover:underline"
                                                                >
                                                                    {inv.number}
                                                                </Link>
                                                            </td>
                                                            <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                                {inv.project?.name ||
                                                                    (inv.quote
                                                                        ? `Quote ${inv.quote.number}`
                                                                        : '—')}
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                <InvoiceStatusBadge
                                                                    status={
                                                                        inv.status as InvoiceStatus
                                                                    }
                                                                />
                                                            </td>
                                                            <td className="px-4 py-3 text-[var(--crm-text)]">
                                                                {formatShortDate(inv.issue_date)}
                                                            </td>
                                                            <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                                {formatShortDate(inv.due_date)}
                                                            </td>
                                                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                                {formatMoney(
                                                                    inv.total,
                                                                    inv.currency,
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-3 text-right font-medium tabular-nums text-[var(--crm-text)]">
                                                                {formatMoney(balance, inv.currency)}
                                                            </td>
                                                            <td className="px-4 py-3 text-right">
                                                                <div className="inline-flex items-center gap-1.5">
                                                                    <Link
                                                                        href={`/invoices/${inv.id}/print`}
                                                                        title="Print Invoice"
                                                                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                    >
                                                                        <Printer className="h-3.5 w-3.5" />
                                                                    </Link>
                                                                    <Link
                                                                        href={`/invoices/${inv.id}`}
                                                                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                                    >
                                                                        Open
                                                                        <ArrowRight className="h-3 w-3" />
                                                                    </Link>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 6. CREDIT NOTES */}
                        {activeTab === 'credit_notes' && (
                            <div className="polaris-card overflow-hidden">
                                <SectionHeader
                                    icon={
                                        <CreditCard className="h-4 w-4 text-[var(--crm-accent)]" />
                                    }
                                    title="Credit Notes"
                                    count={creditNotes.length}
                                    action={
                                        <Link
                                            href="/credit-notes"
                                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            Manage Credit Notes
                                            <ArrowRight className="h-3.5 w-3.5" />
                                        </Link>
                                    }
                                />
                                {creditNotes.length === 0 ? (
                                    <EmptyPanel
                                        message="No credit notes issued for this company."
                                        hint="Issue or apply customer credits from the Credit Notes module."
                                    />
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-[14px]">
                                            <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                                <tr>
                                                    <th className="px-4 py-2.5">Number</th>
                                                    <th className="px-4 py-2.5">Status</th>
                                                    <th className="px-4 py-2.5">Linked Invoice</th>
                                                    <th className="px-4 py-2.5">Issue Date</th>
                                                    <th className="px-4 py-2.5">Reference</th>
                                                    <th className="px-4 py-2.5 text-right">Total</th>
                                                    <th className="px-4 py-2.5 text-right">
                                                        Applied
                                                    </th>
                                                    <th className="px-4 py-2.5 text-right">
                                                        Remaining
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[var(--crm-border)]">
                                                {creditNotes.map((cn) => {
                                                    const remaining =
                                                        cn.remaining_credits ??
                                                        Math.max(
                                                            0,
                                                            Number(cn.total || 0) -
                                                                Number(cn.amount_applied || 0),
                                                        );
                                                    return (
                                                        <tr
                                                            key={cn.id}
                                                            className="transition hover:bg-[var(--crm-surface-muted)]"
                                                        >
                                                            <td className="px-4 py-3 font-semibold text-[var(--crm-text)]">
                                                                {cn.number}
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                <Badge
                                                                    variant={
                                                                        CREDIT_NOTE_BADGE[
                                                                            cn.status
                                                                        ] ?? 'neutral'
                                                                    }
                                                                    dot
                                                                >
                                                                    {formatLabel(cn.status)}
                                                                </Badge>
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                {cn.invoice ? (
                                                                    <Link
                                                                        href={`/invoices/${cn.invoice.id}`}
                                                                        className="font-medium text-[var(--crm-accent)] hover:underline"
                                                                    >
                                                                        {cn.invoice.number}
                                                                    </Link>
                                                                ) : (
                                                                    <span className="text-[var(--crm-text-muted)]">
                                                                        Unassigned
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-3 text-[var(--crm-text)]">
                                                                {formatShortDate(cn.issue_date)}
                                                            </td>
                                                            <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                                {cn.reference || '—'}
                                                            </td>
                                                            <td className="px-4 py-3 text-right font-medium tabular-nums text-[var(--crm-text)]">
                                                                {formatMoney(
                                                                    cn.total,
                                                                    cn.currency,
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-3 text-right tabular-nums text-[var(--crm-text-muted)]">
                                                                {formatMoney(
                                                                    cn.amount_applied,
                                                                    cn.currency,
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0C5132] dark:text-emerald-400">
                                                                {formatMoney(
                                                                    remaining,
                                                                    cn.currency,
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 7. STATEMENT */}
                        {activeTab === 'statement' && (
                            <div className="polaris-card overflow-hidden">
                                <SectionHeader
                                    icon={
                                        <FileSpreadsheet className="h-4 w-4 text-[var(--crm-accent)]" />
                                    }
                                    title="Customer Statement of Account"
                                    count={statement.entries.length}
                                    action={
                                        <button
                                            type="button"
                                            onClick={() => window.print()}
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] print:hidden"
                                        >
                                            <Printer className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                            Print Statement
                                        </button>
                                    }
                                />

                                <div className="grid grid-cols-2 divide-y divide-[var(--crm-border)] border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                                    <div className="px-4 py-3">
                                        <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            Invoiced (+)
                                        </div>
                                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                                            {formatMoney(statement.totalInvoiced, defaultCurrency)}
                                        </div>
                                    </div>
                                    <div className="px-4 py-3">
                                        <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            Payments (-)
                                        </div>
                                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-400">
                                            {formatMoney(statement.totalPaid, defaultCurrency)}
                                        </div>
                                    </div>
                                    <div className="px-4 py-3">
                                        <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            Credits (-)
                                        </div>
                                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#1E40AF] dark:text-sky-300">
                                            {formatMoney(statement.totalCredited, defaultCurrency)}
                                        </div>
                                    </div>
                                    <div className="px-4 py-3">
                                        <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            Ending Balance Due
                                        </div>
                                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                                            {formatMoney(statement.balanceDue, defaultCurrency)}
                                        </div>
                                    </div>
                                </div>

                                {statement.entries.length === 0 ? (
                                    <EmptyPanel
                                        message="No financial ledger entries yet."
                                        hint="Invoices, payments, and credit notes will appear chronologically here."
                                    />
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-[14px]">
                                            <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                                <tr>
                                                    <th className="px-4 py-2.5">Date</th>
                                                    <th className="px-4 py-2.5">Type</th>
                                                    <th className="px-4 py-2.5">Reference</th>
                                                    <th className="px-4 py-2.5">Description</th>
                                                    <th className="px-4 py-2.5 text-right">
                                                        Debit
                                                    </th>
                                                    <th className="px-4 py-2.5 text-right">
                                                        Credit
                                                    </th>
                                                    <th className="px-4 py-2.5 text-right">
                                                        Running Balance
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[var(--crm-border)]">
                                                {statement.entries.map((entry) => (
                                                    <tr
                                                        key={entry.id}
                                                        className="transition hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <td className="px-4 py-3 whitespace-nowrap text-[var(--crm-text)]">
                                                            {formatShortDate(entry.date)}
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <Badge
                                                                variant={
                                                                    entry.type === 'invoice'
                                                                        ? 'indigo'
                                                                        : entry.type === 'payment'
                                                                          ? 'emerald'
                                                                          : 'sky'
                                                                }
                                                            >
                                                                {entry.type === 'invoice'
                                                                    ? 'Invoice'
                                                                    : entry.type === 'payment'
                                                                      ? 'Payment'
                                                                      : 'Credit Note'}
                                                            </Badge>
                                                        </td>
                                                        <td className="px-4 py-3 font-medium">
                                                            {entry.link ? (
                                                                <Link
                                                                    href={entry.link}
                                                                    className="text-[var(--crm-accent)] hover:underline"
                                                                >
                                                                    {entry.reference}
                                                                </Link>
                                                            ) : (
                                                                entry.reference
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {entry.description}
                                                        </td>
                                                        <td className="px-4 py-3 text-right tabular-nums text-[var(--crm-text)]">
                                                            {entry.debit > 0
                                                                ? formatMoney(
                                                                      entry.debit,
                                                                      defaultCurrency,
                                                                  )
                                                                : '—'}
                                                        </td>
                                                        <td className="px-4 py-3 text-right tabular-nums text-[#0C5132] dark:text-emerald-400">
                                                            {entry.credit > 0
                                                                ? formatMoney(
                                                                      entry.credit,
                                                                      defaultCurrency,
                                                                  )
                                                                : '—'}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                            {formatMoney(
                                                                entry.balance,
                                                                defaultCurrency,
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                            <tfoot>
                                                <tr className="border-t border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] font-semibold text-[var(--crm-text)]">
                                                    <td colSpan={4} className="px-4 py-3 text-right">
                                                        Statement Totals
                                                    </td>
                                                    <td className="px-4 py-3 text-right tabular-nums">
                                                        {formatMoney(
                                                            statement.totalInvoiced,
                                                            defaultCurrency,
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-right tabular-nums text-[#0C5132] dark:text-emerald-400">
                                                        {formatMoney(
                                                            statement.totalPaid +
                                                                statement.totalCredited,
                                                            defaultCurrency,
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-right tabular-nums">
                                                        {formatMoney(
                                                            statement.balanceDue,
                                                            defaultCurrency,
                                                        )}
                                                    </td>
                                                </tr>
                                            </tfoot>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 8. SUBSCRIPTIONS */}
                        {activeTab === 'subscriptions' && (
                            <div className="polaris-card overflow-hidden">
                                <SectionHeader
                                    icon={
                                        <RefreshCw className="h-4 w-4 text-[var(--crm-accent)]" />
                                    }
                                    title="Subscriptions & Recurring Plans"
                                    count={subscriptions.length}
                                    action={
                                        <div className="flex items-center gap-3">
                                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                                Active MRR:{' '}
                                                <strong className="text-[#0C5132] tabular-nums dark:text-emerald-400">
                                                    {formatMoney(
                                                        statement.activeMrr,
                                                        defaultCurrency,
                                                    )}
                                                </strong>
                                            </span>
                                            <Link
                                                href="/subscriptions"
                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                All Subscriptions
                                                <ArrowRight className="h-3.5 w-3.5" />
                                            </Link>
                                        </div>
                                    }
                                />
                                {subscriptions.length === 0 ? (
                                    <EmptyPanel
                                        message="No recurring subscriptions for this customer."
                                        hint="Recurring plans and renewal schedules will appear here."
                                    />
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-[14px]">
                                            <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                                <tr>
                                                    <th className="px-4 py-2.5">Plan</th>
                                                    <th className="px-4 py-2.5">Cycle</th>
                                                    <th className="px-4 py-2.5">Status</th>
                                                    <th className="px-4 py-2.5 text-right">Seats</th>
                                                    <th className="px-4 py-2.5 text-right">
                                                        Amount
                                                    </th>
                                                    <th className="px-4 py-2.5 text-right">MRR</th>
                                                    <th className="px-4 py-2.5">Period End</th>
                                                    {canMutate && (
                                                        <th className="px-4 py-2.5 text-right">
                                                            Billing
                                                        </th>
                                                    )}
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[var(--crm-border)]">
                                                {subscriptions.map((sub) => {
                                                    const subMrr =
                                                        sub.mrr ??
                                                        (sub.billing_cycle === 'annual'
                                                            ? Number(sub.amount || 0) / 12
                                                            : Number(sub.amount || 0));
                                                    return (
                                                        <tr
                                                            key={sub.id}
                                                            className="transition hover:bg-[var(--crm-surface-muted)]"
                                                        >
                                                            <td className="px-4 py-3">
                                                                <div className="font-semibold text-[var(--crm-text)]">
                                                                    {sub.plan_name}
                                                                </div>
                                                                {sub.product && (
                                                                    <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                                        {sub.product.name} (
                                                                        {sub.product.sku})
                                                                    </div>
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-3 capitalize text-[var(--crm-text)]">
                                                                {sub.billing_cycle}
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                <Badge
                                                                    variant={
                                                                        SUB_STATUS_BADGE[
                                                                            sub.status
                                                                        ] ?? 'neutral'
                                                                    }
                                                                    dot
                                                                >
                                                                    {formatLabel(sub.status)}
                                                                </Badge>
                                                            </td>
                                                            <td className="px-4 py-3 text-right tabular-nums text-[var(--crm-text)]">
                                                                {sub.seats}
                                                            </td>
                                                            <td className="px-4 py-3 text-right tabular-nums text-[var(--crm-text)]">
                                                                {formatMoney(
                                                                    sub.amount,
                                                                    sub.product?.currency ||
                                                                        defaultCurrency,
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0C5132] dark:text-emerald-400">
                                                                {formatMoney(
                                                                    subMrr,
                                                                    sub.product?.currency ||
                                                                        defaultCurrency,
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                                {formatShortDate(
                                                                    sub.current_period_end,
                                                                )}
                                                            </td>
                                                            {canMutate && (
                                                                <td className="px-4 py-3 text-right">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            handleGenerateSubscriptionInvoice(
                                                                                sub.id,
                                                                            )
                                                                        }
                                                                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                                    >
                                                                        <Receipt className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                                        Generate Invoice
                                                                    </button>
                                                                </td>
                                                            )}
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 9. CONTRACTS */}
                        {activeTab === 'contracts' && (
                            <div className="polaris-card overflow-hidden">
                                <SectionHeader
                                    icon={
                                        <FileSignature className="h-4 w-4 text-[var(--crm-accent)]" />
                                    }
                                    title="Contracts & Agreements"
                                    count={contracts.length}
                                    action={
                                        <Link
                                            href="/contracts"
                                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            All Contracts
                                            <ArrowRight className="h-3.5 w-3.5" />
                                        </Link>
                                    }
                                />
                                {contracts.length === 0 ? (
                                    <EmptyPanel
                                        message="No contracts linked to this customer."
                                        hint="Send MSAs, SOWs, and renewals for e-signature."
                                    />
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-[14px]">
                                            <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                                <tr>
                                                    <th className="px-4 py-2.5">Contract</th>
                                                    <th className="px-4 py-2.5">E-Sign Status</th>
                                                    <th className="px-4 py-2.5">Contact</th>
                                                    <th className="px-4 py-2.5">Term</th>
                                                    <th className="px-4 py-2.5 text-right">Value</th>
                                                    <th className="px-4 py-2.5 text-right">
                                                        Actions
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[var(--crm-border)]">
                                                {contracts.map((contract) => (
                                                    <tr
                                                        key={contract.id}
                                                        className="transition hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <td className="px-4 py-3">
                                                            <Link
                                                                href={`/contracts/${contract.id}`}
                                                                className="font-semibold text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                {contract.title}
                                                            </Link>
                                                            <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                                {contract.number}
                                                                {contract.owner
                                                                    ? ` · Owner: ${contract.owner.name}`
                                                                    : ''}
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <Badge
                                                                variant={
                                                                    CONTRACT_STATUS_BADGE[
                                                                        contract.status
                                                                    ] ?? 'neutral'
                                                                }
                                                                dot
                                                            >
                                                                {formatLabel(contract.status)}
                                                            </Badge>
                                                            {contract.signed_at && (
                                                                <div className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                                                                    Signed{' '}
                                                                    {formatShortDate(
                                                                        contract.signed_at,
                                                                    )}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {contract.contact?.name || '—'}
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {formatShortDate(contract.start_date)} –{' '}
                                                            {formatShortDate(contract.end_date)}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                            {formatMoney(
                                                                contract.value,
                                                                defaultCurrency,
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-right">
                                                            <div className="inline-flex items-center gap-1.5">
                                                                {contract.sign_token && (
                                                                    <a
                                                                        href={`/sign/${contract.sign_token}`}
                                                                        target="_blank"
                                                                        rel="noreferrer"
                                                                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                                    >
                                                                        Public Sign
                                                                        <ExternalLink className="h-3 w-3" />
                                                                    </a>
                                                                )}
                                                                <Link
                                                                    href={`/contracts/${contract.id}`}
                                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                                >
                                                                    Open
                                                                    <ArrowRight className="h-3 w-3" />
                                                                </Link>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 10. PROJECTS */}
                        {activeTab === 'projects' && (
                            <div className="polaris-card overflow-hidden">
                                <SectionHeader
                                    icon={
                                        <FolderKanban className="h-4 w-4 text-[var(--crm-accent)]" />
                                    }
                                    title="Projects"
                                    count={projects.length}
                                    action={
                                        canMutate && (
                                            <button
                                                type="button"
                                                onClick={() => setActiveModal('project')}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                New Project
                                            </button>
                                        )
                                    }
                                />
                                {projects.length === 0 ? (
                                    <EmptyPanel
                                        message="No projects created for this company yet."
                                        hint="Kick off onboarding or implementation delivery here."
                                    />
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-[14px]">
                                            <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                                <tr>
                                                    <th className="px-4 py-2.5">Project</th>
                                                    <th className="px-4 py-2.5">Status</th>
                                                    <th className="px-4 py-2.5">Priority</th>
                                                    <th className="px-4 py-2.5">Tasks</th>
                                                    <th className="px-4 py-2.5 text-right">
                                                        Budget
                                                    </th>
                                                    <th className="px-4 py-2.5">Due Date</th>
                                                    <th className="px-4 py-2.5">Owner</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[var(--crm-border)]">
                                                {projects.map((project) => (
                                                    <tr
                                                        key={project.id}
                                                        className="transition hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <td className="px-4 py-3">
                                                            <Link
                                                                href={`/projects/${project.id}`}
                                                                className="font-semibold text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                {project.name}
                                                            </Link>
                                                            {project.deal && (
                                                                <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                                    Deal: {project.deal.title}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <ProjectStatusBadge
                                                                status={project.status}
                                                            />
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <PriorityBadge
                                                                priority={project.priority}
                                                            />
                                                        </td>
                                                        <td className="px-4 py-3 tabular-nums text-[var(--crm-text)]">
                                                            {project.completed_tasks_count ?? 0} /{' '}
                                                            {project.tasks_count ?? 0}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-medium tabular-nums text-[var(--crm-text)]">
                                                            {formatMoney(
                                                                project.budget,
                                                                defaultCurrency,
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {formatShortDate(project.due_date)}
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {project.owner?.name || '—'}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 11. TASKS */}
                        {activeTab === 'tasks' && (
                            <div className="polaris-card overflow-hidden">
                                <SectionHeader
                                    icon={
                                        <CheckSquare className="h-4 w-4 text-[var(--crm-accent)]" />
                                    }
                                    title="Tasks Across Company Projects"
                                    count={tasks.length}
                                />
                                {tasks.length === 0 ? (
                                    <EmptyPanel
                                        message="No tasks across this company's projects."
                                        hint="Tasks added to any project for this company will show here."
                                    />
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-[14px]">
                                            <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                                <tr>
                                                    <th className="px-4 py-2.5">Task</th>
                                                    <th className="px-4 py-2.5">Project</th>
                                                    <th className="px-4 py-2.5">Priority</th>
                                                    <th className="px-4 py-2.5">Status</th>
                                                    <th className="px-4 py-2.5">Assignee</th>
                                                    <th className="px-4 py-2.5">Due Date</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[var(--crm-border)]">
                                                {tasks.map((task) => (
                                                    <tr
                                                        key={task.id}
                                                        className="transition hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <td className="px-4 py-3">
                                                            <div className="font-medium text-[var(--crm-text)]">
                                                                {task.title}
                                                            </div>
                                                            {task.milestone && (
                                                                <div className="text-[12px] text-[var(--crm-accent)]">
                                                                    {task.milestone.title}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            {task.project ? (
                                                                <Link
                                                                    href={`/projects/${task.project.id}`}
                                                                    className="font-medium text-[var(--crm-accent)] hover:underline"
                                                                >
                                                                    {task.project.name}
                                                                </Link>
                                                            ) : (
                                                                '—'
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <PriorityBadge
                                                                priority={task.priority}
                                                            />
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            {canMutate ? (
                                                                <select
                                                                    aria-label={`Status for ${task.title}`}
                                                                    value={task.status}
                                                                    onChange={(e) =>
                                                                        handleTaskStatusChange(
                                                                            task.id,
                                                                            e.target
                                                                                .value as TaskStatus,
                                                                        )
                                                                    }
                                                                    className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                                                >
                                                                    {TASK_STATUS_OPTIONS.map(
                                                                        (opt) => (
                                                                            <option
                                                                                key={opt.value}
                                                                                value={opt.value}
                                                                            >
                                                                                {opt.label}
                                                                            </option>
                                                                        ),
                                                                    )}
                                                                </select>
                                                            ) : (
                                                                <TaskStatusBadge
                                                                    status={task.status}
                                                                />
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {task.assignee?.name || 'Unassigned'}
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {formatShortDate(task.due_date)}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 12. EXPENSES */}
                        {activeTab === 'expenses' && (
                            <div className="polaris-card overflow-hidden">
                                <SectionHeader
                                    icon={
                                        <DollarSign className="h-4 w-4 text-[var(--crm-accent)]" />
                                    }
                                    title="Expenses"
                                    count={expenses.length}
                                    action={
                                        canMutate && (
                                            <button
                                                type="button"
                                                onClick={() => setActiveModal('expense')}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                Log Expense
                                            </button>
                                        )
                                    }
                                />
                                {expenses.length === 0 ? (
                                    <EmptyPanel
                                        message="No expenses logged for this company."
                                        hint="Log billable or internal project expenses from here."
                                    />
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-[14px]">
                                            <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                                <tr>
                                                    <th className="px-4 py-2.5">Date</th>
                                                    <th className="px-4 py-2.5">Expense</th>
                                                    <th className="px-4 py-2.5">Category</th>
                                                    <th className="px-4 py-2.5">Project</th>
                                                    <th className="px-4 py-2.5">Status</th>
                                                    <th className="px-4 py-2.5">Billable</th>
                                                    <th className="px-4 py-2.5 text-right">
                                                        Amount
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[var(--crm-border)]">
                                                {expenses.map((exp) => (
                                                    <tr
                                                        key={exp.id}
                                                        className="transition hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <td className="px-4 py-3 whitespace-nowrap text-[var(--crm-text)]">
                                                            {formatShortDate(exp.expense_date)}
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <div className="font-medium text-[var(--crm-text)]">
                                                                {exp.title}
                                                            </div>
                                                            {exp.vendor && (
                                                                <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                                    {exp.vendor}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 capitalize text-[var(--crm-text-muted)]">
                                                            {exp.category}
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {exp.project?.name || '—'}
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <Badge
                                                                variant={
                                                                    EXPENSE_STATUS_BADGE[
                                                                        exp.status
                                                                    ] ?? 'neutral'
                                                                }
                                                                dot
                                                            >
                                                                {formatLabel(exp.status)}
                                                            </Badge>
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            {exp.invoice ? (
                                                                <Link
                                                                    href={`/invoices/${exp.invoice.id}`}
                                                                    className="text-[13px] font-medium text-[var(--crm-accent)] hover:underline"
                                                                >
                                                                    {exp.invoice.number}
                                                                </Link>
                                                            ) : exp.billable ? (
                                                                <Badge variant="emerald">
                                                                    Billable
                                                                </Badge>
                                                            ) : (
                                                                <Badge variant="neutral">
                                                                    Internal
                                                                </Badge>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                            {formatMoney(exp.amount, exp.currency)}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 13. TICKETS */}
                        {activeTab === 'tickets' && (
                            <div className="polaris-card overflow-hidden">
                                <SectionHeader
                                    icon={<LifeBuoy className="h-4 w-4 text-[var(--crm-accent)]" />}
                                    title="Support Tickets"
                                    count={tickets.length}
                                    action={
                                        canMutate && (
                                            <button
                                                type="button"
                                                onClick={() => setActiveModal('ticket')}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                New Ticket
                                            </button>
                                        )
                                    }
                                />
                                {tickets.length === 0 ? (
                                    <EmptyPanel
                                        message="No support tickets for this customer."
                                        hint="Customer service requests and escalations appear here."
                                    />
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-[14px]">
                                            <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                                <tr>
                                                    <th className="px-4 py-2.5">Ticket</th>
                                                    <th className="px-4 py-2.5">Subject</th>
                                                    <th className="px-4 py-2.5">Status</th>
                                                    <th className="px-4 py-2.5">Priority</th>
                                                    <th className="px-4 py-2.5">Contact</th>
                                                    <th className="px-4 py-2.5">Assignee</th>
                                                    <th className="px-4 py-2.5 text-right">
                                                        Actions
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[var(--crm-border)]">
                                                {tickets.map((ticket) => (
                                                    <tr
                                                        key={ticket.id}
                                                        className="transition hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <td className="px-4 py-3 font-mono text-[13px] font-semibold">
                                                            <Link
                                                                href={`/tickets/${ticket.id}`}
                                                                className="text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                {ticket.number}
                                                            </Link>
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <div className="font-medium text-[var(--crm-text)]">
                                                                {ticket.subject}
                                                            </div>
                                                            <div className="text-[12px] capitalize text-[var(--crm-text-muted)]">
                                                                {ticket.category}
                                                                {ticket.sla_at_risk && (
                                                                    <span className="ml-2 font-semibold text-[#8E1F0B] dark:text-rose-400">
                                                                        • SLA Risk
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <Badge
                                                                variant={
                                                                    TICKET_STATUS_BADGE[
                                                                        ticket.status
                                                                    ] ?? 'neutral'
                                                                }
                                                                dot
                                                            >
                                                                {formatLabel(ticket.status)}
                                                            </Badge>
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <PriorityBadge
                                                                priority={ticket.priority}
                                                            />
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {ticket.contact?.name || '—'}
                                                        </td>
                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                            {ticket.assignee?.name || 'Unassigned'}
                                                        </td>
                                                        <td className="px-4 py-3 text-right">
                                                            <Link
                                                                href={`/tickets/${ticket.id}`}
                                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                            >
                                                                Open
                                                                <ArrowRight className="h-3 w-3" />
                                                            </Link>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 14. FILES */}
                        {activeTab === 'files' && (
                            <FilesPanel
                                files={files}
                                attachableType="company"
                                attachableId={company.id}
                                canEdit={canMutate}
                            />
                        )}

                        {/* 15. VAULT */}
                        {activeTab === 'vault' && (
                            <div className="polaris-card overflow-hidden">
                                <SectionHeader
                                    icon={<Lock className="h-4 w-4 text-[var(--crm-accent)]" />}
                                    title="Encrypted Customer Vault"
                                    count={vaultItems.length}
                                    action={
                                        canMutate && (
                                            <button
                                                type="button"
                                                onClick={() => setActiveModal('vault')}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                Add Vault Entry
                                            </button>
                                        )
                                    }
                                />

                                {vaultError && (
                                    <div className="border-b border-[#FBC7CE] bg-[#FEE8EB] px-4 py-2.5 text-[13px] text-[#8E1F0B]">
                                        {vaultError}
                                    </div>
                                )}

                                {vaultItems.length === 0 ? (
                                    <EmptyPanel
                                        message="No vault entries stored for this customer."
                                        hint="Store encrypted SSO keys, SFTP logins, and API secrets safely."
                                    />
                                ) : (
                                    <div className="divide-y divide-[var(--crm-border)]">
                                        {vaultItems.map((item) => {
                                            const revealed = revealedSecrets[item.id];
                                            const isRevealed = revealed !== undefined;
                                            const safeUrl =
                                                item.host_url &&
                                                /^https?:\/\//i.test(item.host_url)
                                                    ? item.host_url
                                                    : null;

                                            return (
                                                <div
                                                    key={item.id}
                                                    className="flex flex-wrap items-start justify-between gap-4 px-5 py-4"
                                                >
                                                    <div className="min-w-0 flex-1 space-y-1.5">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <KeyRound className="h-4 w-4 text-[var(--crm-accent)]" />
                                                            <h4 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                                                {item.title}
                                                            </h4>
                                                            {item.creator && (
                                                                <span className="inline-flex items-center gap-1 text-[12px] text-[var(--crm-text-muted)]">
                                                                    <UserIcon className="h-3 w-3" />
                                                                    {item.creator.name}
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-[var(--crm-text-muted)]">
                                                            {item.username && (
                                                                <span>
                                                                    User:{' '}
                                                                    <code className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[var(--crm-text)]">
                                                                        {item.username}
                                                                    </code>
                                                                </span>
                                                            )}
                                                            {item.host_url &&
                                                                (safeUrl ? (
                                                                    <a
                                                                        href={safeUrl}
                                                                        target="_blank"
                                                                        rel="noreferrer"
                                                                        className="inline-flex items-center gap-1 text-[var(--crm-accent)] hover:underline"
                                                                    >
                                                                        {item.host_url}
                                                                        <ExternalLink className="h-3 w-3" />
                                                                    </a>
                                                                ) : (
                                                                    <span>{item.host_url}</span>
                                                                ))}
                                                        </div>

                                                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                                            <span className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                                Secret:
                                                            </span>
                                                            <code className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1 font-mono text-[13px] text-[var(--crm-text)]">
                                                                {isRevealed
                                                                    ? revealed
                                                                    : '••••••••••••'}
                                                            </code>
                                                            {isRevealed && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        handleCopySecret(
                                                                            item.id,
                                                                            revealed,
                                                                        )
                                                                    }
                                                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                                >
                                                                    {copiedVaultId === item.id ? (
                                                                        <>
                                                                            <Check className="h-3 w-3 text-[#0C5132]" />
                                                                            Copied
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <Copy className="h-3 w-3" />
                                                                            Copy
                                                                        </>
                                                                    )}
                                                                </button>
                                                            )}
                                                        </div>

                                                        {item.notes && (
                                                            <p className="flex items-start gap-1.5 text-[13px] text-[var(--crm-text-muted)]">
                                                                <ScrollText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                                                <span>{item.notes}</span>
                                                            </p>
                                                        )}
                                                    </div>

                                                    {canMutate && (
                                                        <div className="flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                disabled={revealingId === item.id}
                                                                onClick={() =>
                                                                    handleRevealVault(item.id)
                                                                }
                                                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                                            >
                                                                {isRevealed ? (
                                                                    <>
                                                                        <EyeOff className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                                        Hide
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <Eye className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                                        {revealingId === item.id
                                                                            ? 'Decrypting...'
                                                                            : 'Reveal'}
                                                                    </>
                                                                )}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleDeleteVault(item.id)
                                                                }
                                                                title="Delete vault entry"
                                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-[#8E1F0B] dark:hover:text-rose-400"
                                                            >
                                                                <Trash2 className="h-4 w-4" />
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Inline Creation Modals */}
            {canMutate && (
                <CompanyHubModals
                    activeModal={activeModal}
                    onClose={() => setActiveModal(null)}
                    companyId={company.id}
                    companyName={company.name}
                    contacts={contacts}
                    deals={deals}
                    projects={projects}
                    members={members}
                    defaultCurrency={defaultCurrency}
                />
            )}

            {/* Edit Company Modal */}
            <Modal
                open={editOpen}
                onClose={() => setEditOpen(false)}
                title="Edit Company"
                subtitle="Update company website, office address, tax ID, and account details."
                maxWidth="xl"
            >
                <form onSubmit={handleUpdateCompany} className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                            <label className={labelClass}>Company Name *</label>
                            <input
                                type="text"
                                required
                                value={editForm.data.name}
                                onChange={(e) => editForm.setData('name', e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Website / Site URL</label>
                            <input
                                type="text"
                                value={editForm.data.website}
                                onChange={(e) =>
                                    editForm.setData('website', e.target.value)
                                }
                                placeholder="https://codearena.dev"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Primary Domain</label>
                            <input
                                type="text"
                                value={editForm.data.domain}
                                onChange={(e) => editForm.setData('domain', e.target.value)}
                                placeholder="codearena.dev"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Office Phone</label>
                            <input
                                type="text"
                                value={editForm.data.phone}
                                onChange={(e) => editForm.setData('phone', e.target.value)}
                                placeholder="+971 4 555 0190"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Billing / General Email</label>
                            <input
                                type="email"
                                value={editForm.data.email}
                                onChange={(e) => editForm.setData('email', e.target.value)}
                                placeholder="billing@codearena.dev"
                                className={inputClass}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className={labelClass}>Industry</label>
                            <input
                                type="text"
                                value={editForm.data.industry}
                                onChange={(e) =>
                                    editForm.setData('industry', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Company Size</label>
                            <input
                                type="text"
                                value={editForm.data.size}
                                onChange={(e) => editForm.setData('size', e.target.value)}
                                placeholder="1-10 / 51-200"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>ARR (USD)</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={editForm.data.arr}
                                onChange={(e) => editForm.setData('arr', e.target.value)}
                                className={inputClass}
                            />
                        </div>
                    </div>

                    {/* Office & Billing Address */}
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3.5 space-y-3">
                        <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Office &amp; Billing Address
                        </div>
                        <div>
                            <label className={labelClass}>Street / Office Address</label>
                            <input
                                type="text"
                                value={editForm.data.address}
                                onChange={(e) =>
                                    editForm.setData('address', e.target.value)
                                }
                                placeholder="Level 24, Boulevard Plaza Tower 1, Downtown"
                                className={inputClass}
                            />
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                            <div>
                                <label className={labelClass}>City</label>
                                <input
                                    type="text"
                                    value={editForm.data.city}
                                    onChange={(e) =>
                                        editForm.setData('city', e.target.value)
                                    }
                                    placeholder="Dubai"
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>State / Emirate</label>
                                <input
                                    type="text"
                                    value={editForm.data.state}
                                    onChange={(e) =>
                                        editForm.setData('state', e.target.value)
                                    }
                                    placeholder="Dubai"
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Postal / ZIP Code</label>
                                <input
                                    type="text"
                                    value={editForm.data.postal_code}
                                    onChange={(e) =>
                                        editForm.setData('postal_code', e.target.value)
                                    }
                                    placeholder="00000"
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Country</label>
                                <input
                                    type="text"
                                    value={editForm.data.country}
                                    onChange={(e) =>
                                        editForm.setData('country', e.target.value)
                                    }
                                    placeholder="United Arab Emirates"
                                    className={inputClass}
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div>
                                <label className={labelClass}>HQ Display Label</label>
                                <input
                                    type="text"
                                    value={editForm.data.location}
                                    onChange={(e) =>
                                        editForm.setData('location', e.target.value)
                                    }
                                    placeholder="Dubai, UAE"
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Tax ID / VAT / TRN</label>
                                <input
                                    type="text"
                                    value={editForm.data.tax_id}
                                    onChange={(e) =>
                                        editForm.setData('tax_id', e.target.value)
                                    }
                                    placeholder="TRN-100293847500003"
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Founded Year</label>
                                <input
                                    type="number"
                                    min="1800"
                                    max="2100"
                                    value={editForm.data.founded_year}
                                    onChange={(e) =>
                                        editForm.setData('founded_year', e.target.value)
                                    }
                                    placeholder="2020"
                                    className={inputClass}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>LinkedIn Page URL</label>
                            <input
                                type="text"
                                value={editForm.data.linkedin_url}
                                onChange={(e) =>
                                    editForm.setData('linkedin_url', e.target.value)
                                }
                                placeholder="https://linkedin.com/company/codearena"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Company Overview / Notes</label>
                            <input
                                type="text"
                                value={editForm.data.description}
                                onChange={(e) =>
                                    editForm.setData('description', e.target.value)
                                }
                                placeholder="Account summary or billing notes..."
                                className={inputClass}
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setEditOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={editForm.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                        >
                            Save Changes
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Delete Company Modal */}
            <Modal
                open={deleteOpen}
                onClose={() => setDeleteOpen(false)}
                title="Delete Company"
                maxWidth="sm"
            >
                <p className="text-[14px] text-[var(--crm-text-muted)]">
                    Delete{' '}
                    <strong className="text-[var(--crm-text)]">{company.name}</strong>?
                    This cannot be undone.
                </p>
                <div className="mt-5 flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={() => setDeleteOpen(false)}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleDeleteCompany}
                        className="rounded-lg bg-[#D72C0D] px-4 py-1.5 text-[13px] font-semibold text-white hover:opacity-90"
                    >
                        Delete
                    </button>
                </div>
            </Modal>
        </AppLayout>
    );
}

function SectionHeader({
    icon,
    title,
    count,
    action,
}: {
    icon: React.ReactNode;
    title: string;
    count: number;
    action?: React.ReactNode;
}) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] px-5 py-3.5">
            <div className="flex items-center gap-2">
                {icon}
                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                    {title}
                </h3>
                <Badge variant="neutral" size="sm">
                    {count}
                </Badge>
            </div>
            {action}
        </div>
    );
}

function EmptyPanel({ message, hint }: { message: string; hint: string }) {
    return (
        <div className="px-6 py-12 text-center">
            <p className="text-[14px] font-medium text-[var(--crm-text)]">{message}</p>
            <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">{hint}</p>
        </div>
    );
}
