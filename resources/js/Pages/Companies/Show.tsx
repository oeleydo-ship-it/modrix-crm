import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Activity as ActivityIcon,
    ArrowLeft,
    ArrowRight,
    Briefcase,
    Building2,
    Calendar,
    Check,
    CheckSquare,
    ChevronDown,
    Copy,
    CreditCard,
    DollarSign,
    Download,
    Edit2,
    ExternalLink,
    Eye,
    EyeOff,
    FileSignature,
    FileSpreadsheet,
    FileText,
    FolderKanban,
    Globe,
    Hash,
    KeyRound,
    LifeBuoy,
    Link2,
    Lock,
    Mail,
    MapPin,
    MoreHorizontal,
    Paperclip,
    Phone,
    Plus,
    Printer,
    Receipt,
    RefreshCw,
    ScrollText,
    Send,
    Sparkles,
    StickyNote,
    Tag,
    Trash2,
    Upload,
    User as UserIcon,
    Users,
    X,
} from 'lucide-react';
import AppLayout, { openAiCopilot } from '@/Layouts/AppLayout';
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
} from '@/types/records';
import type { Subscription } from '@/types/subscriptions';
import type { Ticket } from '@/types/tickets';

type WorkspaceTabKey =
    | 'timeline'
    | 'contacts'
    | 'pipelines'
    | 'sales_billing'
    | 'notes'
    | 'projects_tickets'
    | 'files_vault';

type SalesSubTab =
    | 'quotes'
    | 'proposals'
    | 'invoices'
    | 'receipts'
    | 'statement'
    | 'subscriptions'
    | 'contracts'
    | 'credit_notes'
    | 'expenses';

type WorkSubTab = 'projects' | 'tasks' | 'tickets';
type FilesSubTab = 'files' | 'vault';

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

function parseInitialTabState(): {
    tab: WorkspaceTabKey;
    salesSub: SalesSubTab;
    workSub: WorkSubTab;
    filesSub: FilesSubTab;
} {
    const defaults: {
        tab: WorkspaceTabKey;
        salesSub: SalesSubTab;
        workSub: WorkSubTab;
        filesSub: FilesSubTab;
    } = {
        tab: 'timeline',
        salesSub: 'quotes',
        workSub: 'projects',
        filesSub: 'files',
    };

    if (typeof window === 'undefined') return defaults;
    const param = new URLSearchParams(window.location.search).get('tab');
    if (!param) return defaults;

    switch (param) {
        case 'timeline':
        case 'profile':
            return { ...defaults, tab: 'timeline' };
        case 'contacts':
            return { ...defaults, tab: 'contacts' };
        case 'deals':
        case 'pipelines':
            return { ...defaults, tab: 'pipelines' };
        case 'sales_billing':
        case 'quotes':
            return { ...defaults, tab: 'sales_billing', salesSub: 'quotes' };
        case 'proposals':
            return { ...defaults, tab: 'sales_billing', salesSub: 'proposals' };
        case 'invoices':
            return { ...defaults, tab: 'sales_billing', salesSub: 'invoices' };
        case 'receipts':
            return { ...defaults, tab: 'sales_billing', salesSub: 'receipts' };
        case 'statement':
            return { ...defaults, tab: 'sales_billing', salesSub: 'statement' };
        case 'subscriptions':
            return { ...defaults, tab: 'sales_billing', salesSub: 'subscriptions' };
        case 'contracts':
            return { ...defaults, tab: 'sales_billing', salesSub: 'contracts' };
        case 'credit_notes':
            return { ...defaults, tab: 'sales_billing', salesSub: 'credit_notes' };
        case 'expenses':
            return { ...defaults, tab: 'sales_billing', salesSub: 'expenses' };
        case 'notes':
            return { ...defaults, tab: 'notes' };
        case 'projects_tickets':
        case 'projects':
            return { ...defaults, tab: 'projects_tickets', workSub: 'projects' };
        case 'tasks':
            return { ...defaults, tab: 'projects_tickets', workSub: 'tasks' };
        case 'tickets':
            return { ...defaults, tab: 'projects_tickets', workSub: 'tickets' };
        case 'files_vault':
        case 'files':
            return { ...defaults, tab: 'files_vault', filesSub: 'files' };
        case 'vault':
            return { ...defaults, tab: 'files_vault', filesSub: 'vault' };
        default:
            return defaults;
    }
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

function getCompanyInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'CO';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function normalizeUrl(raw: string | null | undefined): string | null {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const inlineInputClass =
    'h-8 w-full rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600';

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
    const { auth, currentRole, orgSettings, moduleSetup } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const defaultCurrency = orgSettings?.default_currency || 'USD';
    const showPropertyEntity = moduleSetup?.modules?.properties !== false;

    const initialTabs = useMemo(() => parseInitialTabState(), []);
    const [activeTab, setActiveTab] = useState<WorkspaceTabKey>(initialTabs.tab);
    const [salesSubTab, setSalesSubTab] = useState<SalesSubTab>(initialTabs.salesSub);
    const [workSubTab, setWorkSubTab] = useState<WorkSubTab>(initialTabs.workSub);
    const [filesSubTab, setFilesSubTab] = useState<FilesSubTab>(initialTabs.filesSub);

    const [timelineFilter, setTimelineFilter] = useState<string>('all');
    const [timelineFilterOpen, setTimelineFilterOpen] = useState(false);
    const timelineFilterRef = useRef<HTMLDivElement>(null);

    const [descriptionExpanded, setDescriptionExpanded] = useState(false);

    const [activeModal, setActiveModal] = useState<ActiveCompanyModal>(null);
    const [editOpen, setEditOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [headerMoreOpen, setHeaderMoreOpen] = useState(false);
    const headerMoreRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleOutside = (e: MouseEvent) => {
            if (headerMoreRef.current && !headerMoreRef.current.contains(e.target as Node)) {
                setHeaderMoreOpen(false);
            }
            if (
                timelineFilterRef.current &&
                !timelineFilterRef.current.contains(e.target as Node)
            ) {
                setTimelineFilterOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, []);

    // Vault reveal state
    const [revealedSecrets, setRevealedSecrets] = useState<Record<number, string>>({});
    const [revealingId, setRevealingId] = useState<number | null>(null);
    const [copiedVaultId, setCopiedVaultId] = useState<number | null>(null);
    const [vaultError, setVaultError] = useState<string | null>(null);

    // Inline editing state for Left Info Sidebar
    const [inlineEditingFields, setInlineEditingFields] = useState<Record<string, boolean>>({});
    const [inlineSaving, setInlineSaving] = useState(false);
    const [accountOwnerId, setAccountOwnerId] = useState<string>(
        auth.user?.id ? String(auth.user.id) : '',
    );

    const getCompanyFormData = () => ({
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

    const editForm = useForm(getCompanyFormData());

    useEffect(() => {
        editForm.setData(getCompanyFormData());
    }, [company]);

    const hasActiveInlineEdits = Object.values(inlineEditingFields).some(Boolean);

    const startInlineEdit = (fieldKey: string) => {
        if (!canMutate) return;
        setInlineEditingFields((prev) => ({ ...prev, [fieldKey]: true }));
    };

    const cancelInlineField = (fieldKey: string) => {
        const defaults = getCompanyFormData();
        if (fieldKey === 'name') {
            editForm.setData('name', defaults.name);
        } else if (fieldKey === 'website') {
            editForm.setData((prev) => ({
                ...prev,
                website: defaults.website,
                domain: defaults.domain,
            }));
        } else if (fieldKey === 'industry') {
            editForm.setData('industry', defaults.industry);
        } else if (fieldKey === 'size') {
            editForm.setData('size', defaults.size);
        } else if (fieldKey === 'description') {
            editForm.setData('description', defaults.description);
        } else if (fieldKey === 'tax_id') {
            editForm.setData('tax_id', defaults.tax_id);
        } else if (fieldKey === 'founded_year') {
            editForm.setData('founded_year', defaults.founded_year);
        } else if (fieldKey === 'linkedin_url') {
            editForm.setData('linkedin_url', defaults.linkedin_url);
        } else if (fieldKey === 'phone') {
            editForm.setData('phone', defaults.phone);
        } else if (fieldKey === 'address') {
            editForm.setData((prev) => ({
                ...prev,
                address: defaults.address,
                city: defaults.city,
                state: defaults.state,
                postal_code: defaults.postal_code,
                country: defaults.country,
                location: defaults.location,
            }));
        } else if (fieldKey === 'email') {
            editForm.setData('email', defaults.email);
        } else if (fieldKey === 'owner') {
            setAccountOwnerId(auth.user?.id ? String(auth.user.id) : '');
        }
        setInlineEditingFields((prev) => {
            const next = { ...prev };
            delete next[fieldKey];
            return next;
        });
    };

    const cancelAllInlineEdits = () => {
        editForm.setData(getCompanyFormData());
        setAccountOwnerId(auth.user?.id ? String(auth.user.id) : '');
        setInlineEditingFields({});
    };

    const handleSaveInlineEdits = () => {
        if (!canMutate || inlineSaving || !editForm.data.name.trim()) return;
        setInlineSaving(true);
        const payload = {
            ...editForm.data,
            name: editForm.data.name.trim(),
        };
        router.put(`/companies/${company.id}`, payload, {
            preserveScroll: true,
            onSuccess: () => {
                setInlineEditingFields({});
            },
            onFinish: () => {
                setInlineSaving(false);
            },
        });
    };

    const handleInlineKeyDown = (
        e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>,
        fieldKey: string,
    ) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleSaveInlineEdits();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            cancelInlineField(fieldKey);
        }
    };

    const activeAccountOwner =
        members.find((m) => String(m.id) === accountOwnerId) ?? auth.user;

    const syncTabToUrl = (tabKey: string) => {
        if (typeof window === 'undefined') return;
        const url = new URL(window.location.href);
        if (tabKey === 'timeline') {
            url.searchParams.delete('tab');
        } else {
            url.searchParams.set('tab', tabKey);
        }
        window.history.replaceState({}, '', url.toString());
    };

    const handleTabChange = (tab: WorkspaceTabKey) => {
        setActiveTab(tab);
        syncTabToUrl(tab);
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
        router.patch(`/tasks/${taskId}/status`, { status }, { preserveScroll: true });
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

    const handleQuickFileUpload = (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) return;
        const formData = new FormData();
        formData.append('attachable_type', 'company');
        formData.append('attachable_id', String(company.id));
        formData.append('file', fileList[0]);
        router.post('/files', formData as any, {
            forceFormData: true,
            preserveScroll: true,
        });
    };

    const fullAddress = [
        company.address,
        company.city,
        company.state,
        company.postal_code,
        company.country,
    ]
        .filter(Boolean)
        .join(', ');
    const displayAddress = fullAddress || company.location || '';
    const websiteHref = normalizeUrl(company.website || company.domain);
    const websiteDisplay = company.website || company.domain || '';
    const linkedinHref = normalizeUrl(company.linkedin_url);

    const [noteSubject, setNoteSubject] = useState('');
    const [noteBody, setNoteBody] = useState('');
    const [savingNote, setSavingNote] = useState(false);

    const handleCreateNote = (e: React.FormEvent) => {
        e.preventDefault();
        if (!canMutate || !noteSubject.trim()) return;
        setSavingNote(true);
        router.post(
            '/activities',
            {
                type: 'note',
                subject: noteSubject.trim(),
                body: noteBody.trim() || null,
                contact_id: contacts[0]?.id ?? null,
                deal_id: deals[0]?.id ?? null,
                project_id: projects[0]?.id ?? null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setNoteSubject('');
                    setNoteBody('');
                },
                onFinish: () => setSavingNote(false),
            },
        );
    };

    const companyNotes = useMemo(
        () => activities.filter((a) => a.type === 'note'),
        [activities],
    );

    const proposalDeals = useMemo(
        () => deals.filter((d) => d.stage === 'proposal'),
        [deals],
    );

    const proposalsCount = quotes.length + proposalDeals.length;

    const receipts = useMemo(
        () =>
            invoices
                .flatMap((inv) =>
                    (inv.payments ?? []).map((payment) => ({
                        ...payment,
                        invoice: inv,
                    })),
                )
                .sort((a, b) =>
                    String(b.paid_at || b.created_at || '').localeCompare(
                        String(a.paid_at || a.created_at || ''),
                    ),
                ),
        [invoices],
    );

    const salesBillingCount =
        quotes.length +
        invoices.length +
        receipts.length +
        subscriptions.length +
        creditNotes.length +
        contracts.length +
        expenses.length;

    const projectsTicketsCount = projects.length + tasks.length + tickets.length;
    const filesVaultCount = files.length + vaultItems.length;

    const availableActivityTypes = useMemo(() => {
        const set = new Set<string>();
        activities.forEach((a) => {
            if (a.type) set.add(a.type);
        });
        return Array.from(set);
    }, [activities]);

    const filteredActivities = useMemo(() => {
        if (timelineFilter === 'all') return activities;
        return activities.filter((a) => a.type === timelineFilter);
    }, [activities, timelineFilter]);

    const workspaceTabs: Array<{
        key: WorkspaceTabKey;
        label: string;
        count?: number;
    }> = [
        { key: 'timeline', label: 'Timeline', count: activities.length },
        { key: 'contacts', label: 'Contacts', count: contacts.length },
        { key: 'pipelines', label: 'Pipelines', count: deals.length },
        { key: 'sales_billing', label: 'Sales & Billing', count: salesBillingCount },
        { key: 'notes', label: 'Notes', count: companyNotes.length },
        { key: 'projects_tickets', label: 'Projects & Tickets', count: projectsTicketsCount },
        { key: 'files_vault', label: 'Files & Vault', count: filesVaultCount },
    ];

    const descriptionText = company.description?.trim() || '';
    const isLongDescription = descriptionText.length > 160;

    return (
        <AppLayout>
            <Head title={company.name} />
            <div className="space-y-4">
                {/* 1. Top Record Header Strip */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-5 py-4 print:hidden">
                    <div className="flex min-w-0 items-center gap-3.5">
                        <Link
                            href="/companies"
                            title="Back to Companies"
                            aria-label="Back to Companies"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:border-[var(--crm-border-strong)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                        >
                            <ArrowLeft className="h-4 w-4" />
                        </Link>

                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-[14px] font-bold text-emerald-700 dark:text-emerald-300">
                            {getCompanyInitials(company.name)}
                        </div>

                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="truncate text-[18px] font-bold tracking-tight text-[var(--crm-text)]">
                                    {company.name}
                                </h1>
                                {Number(company.arr || 0) > 0 && (
                                    <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11.5px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                                        ARR {formatMoney(company.arr, defaultCurrency)}
                                    </span>
                                )}
                            </div>

                            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[var(--crm-text-muted)]">
                                {websiteHref && (
                                    <a
                                        href={websiteHref}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                                    >
                                        <Globe className="h-3.5 w-3.5" />
                                        <span className="max-w-[200px] truncate">
                                            {websiteDisplay}
                                        </span>
                                    </a>
                                )}
                                {company.industry && (
                                    <span className="inline-flex items-center gap-1">
                                        <Building2 className="h-3.5 w-3.5 opacity-70" />
                                        {company.industry}
                                    </span>
                                )}
                                {(company.location || company.city || company.country) && (
                                    <span className="inline-flex items-center gap-1">
                                        <MapPin className="h-3.5 w-3.5 opacity-70" />
                                        {company.location ||
                                            [company.city, company.country]
                                                .filter(Boolean)
                                                .join(', ')}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Right Actions: Send Mail / New Deal + Edit + More (...) */}
                    <div className="flex flex-wrap items-center gap-2">
                        {company.email ? (
                            <a
                                href={`mailto:${company.email}`}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-[13px] font-semibold text-white shadow-2xs transition hover:bg-emerald-700"
                            >
                                <Send className="h-3.5 w-3.5" />
                                Send Mail
                            </a>
                        ) : (
                            <Link
                                href={`/deals?company_id=${company.id}`}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-[13px] font-semibold text-white shadow-2xs transition hover:bg-emerald-700"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                New Deal
                            </Link>
                        )}

                        {company.email && (
                            <Link
                                href={`/deals?company_id=${company.id}`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Briefcase className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                New Deal
                            </Link>
                        )}

                        {canMutate && (
                            <button
                                type="button"
                                onClick={() => setEditOpen(true)}
                                title="Edit Company"
                                aria-label="Edit Company"
                                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                            >
                                <Edit2 className="h-4 w-4" />
                            </button>
                        )}

                        <div className="relative" ref={headerMoreRef}>
                            <button
                                type="button"
                                onClick={() => setHeaderMoreOpen((prev) => !prev)}
                                title="More Actions"
                                aria-label="More Actions"
                                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                            >
                                <MoreHorizontal className="h-4 w-4" />
                            </button>

                            {headerMoreOpen && (
                                <div className="absolute right-0 top-full z-40 mt-1.5 w-52 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5 shadow-xl">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setHeaderMoreOpen(false);
                                            openAiCopilot({
                                                type: 'company',
                                                id: company.id,
                                                label: company.name,
                                                autoSummarize: true,
                                            });
                                        }}
                                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                        AI Account Summary
                                    </button>
                                    {canMutate && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setHeaderMoreOpen(false);
                                                    setActiveModal('contact');
                                                }}
                                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <Users className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                New Contact
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setHeaderMoreOpen(false);
                                                    setActiveModal('quote');
                                                }}
                                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <FileText className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                New Quote
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setHeaderMoreOpen(false);
                                                    setActiveModal('invoice');
                                                }}
                                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <Receipt className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                New Invoice
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setHeaderMoreOpen(false);
                                                    setActiveModal('project');
                                                }}
                                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <FolderKanban className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                New Project
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setHeaderMoreOpen(false);
                                                    setActiveModal('ticket');
                                                }}
                                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <LifeBuoy className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                New Ticket
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setHeaderMoreOpen(false);
                                                    setActiveModal('vault');
                                                }}
                                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <Lock className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                Add Vault Entry
                                            </button>
                                            <div className="my-1 border-t border-[var(--crm-border)]" />
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setHeaderMoreOpen(false);
                                                    setDeleteOpen(true);
                                                }}
                                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-semibold text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                                Delete Company
                                            </button>
                                        </>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* 2. Clean 2-Pane Split Card */}
                <div className="flex flex-col lg:flex-row rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden min-h-[calc(100vh-14rem)]">
                    {/* Left Info Sidebar */}
                    <aside className="w-full lg:w-[320px] xl:w-[350px] shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--crm-border)] p-5 space-y-5 print:hidden">
                        {/* Stats */}
                        <section>
                            <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Stats
                            </h2>
                            <ul className="mt-2.5 space-y-1.5 text-[13px] text-[var(--crm-text)]">
                                <li className="flex items-center gap-2">
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                    <button
                                        type="button"
                                        onClick={() => handleTabChange('pipelines')}
                                        className="hover:text-emerald-600 hover:underline dark:hover:text-emerald-400"
                                    >
                                        Open Pipeline Records ·{' '}
                                        <strong className="tabular-nums">{deals.length}</strong>
                                    </button>
                                </li>
                                <li className="flex items-center gap-2">
                                    <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                                    <button
                                        type="button"
                                        onClick={() => handleTabChange('contacts')}
                                        className="hover:text-emerald-600 hover:underline dark:hover:text-emerald-400"
                                    >
                                        Contacts ·{' '}
                                        <strong className="tabular-nums">{contacts.length}</strong>
                                    </button>
                                </li>
                                <li className="flex items-center gap-2">
                                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setWorkSubTab('projects');
                                            handleTabChange('projects_tickets');
                                        }}
                                        className="hover:text-emerald-600 hover:underline dark:hover:text-emerald-400"
                                    >
                                        Active Projects ·{' '}
                                        <strong className="tabular-nums">{projects.length}</strong>
                                    </button>
                                </li>
                                <li className="flex items-center gap-2">
                                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                    <span>
                                        ARR ·{' '}
                                        <strong className="tabular-nums">
                                            {formatMoney(company.arr, defaultCurrency)}
                                        </strong>
                                    </span>
                                </li>
                            </ul>
                        </section>

                        <div className="border-t border-[var(--crm-border)]" />

                        {/* Basic Info */}
                        <section>
                            <div className="flex items-center justify-between">
                                <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Basic Info
                                </h2>
                                {canMutate && (
                                    <button
                                        type="button"
                                        onClick={() => setEditOpen(true)}
                                        className="text-[11.5px] font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                                    >
                                        Edit all
                                    </button>
                                )}
                            </div>

                            <div className="mt-3 space-y-3 text-[13px]">
                                {/* Email */}
                                <InlineInfoRow
                                    icon={<Mail className="h-4 w-4 text-[var(--crm-text-muted)]" />}
                                    label="Email"
                                    editing={!!inlineEditingFields.email}
                                    canMutate={canMutate}
                                    saving={inlineSaving}
                                    onStartEdit={() => startInlineEdit('email')}
                                    onSave={handleSaveInlineEdits}
                                    onCancel={() => cancelInlineField('email')}
                                    editor={
                                        <input
                                            type="email"
                                            autoFocus
                                            value={editForm.data.email}
                                            onChange={(e) =>
                                                editForm.setData('email', e.target.value)
                                            }
                                            onKeyDown={(e) => handleInlineKeyDown(e, 'email')}
                                            placeholder="billing@company.com"
                                            className={inlineInputClass}
                                        />
                                    }
                                    value={
                                        company.email ? (
                                            <a
                                                href={`mailto:${company.email}`}
                                                className="break-all font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                                            >
                                                {company.email}
                                            </a>
                                        ) : (
                                            <span className="text-[var(--crm-text-muted)]">—</span>
                                        )
                                    }
                                />

                                {/* Phone */}
                                <InlineInfoRow
                                    icon={<Phone className="h-4 w-4 text-[var(--crm-text-muted)]" />}
                                    label="Phone"
                                    editing={!!inlineEditingFields.phone}
                                    canMutate={canMutate}
                                    saving={inlineSaving}
                                    onStartEdit={() => startInlineEdit('phone')}
                                    onSave={handleSaveInlineEdits}
                                    onCancel={() => cancelInlineField('phone')}
                                    editor={
                                        <input
                                            type="text"
                                            autoFocus
                                            value={editForm.data.phone}
                                            onChange={(e) =>
                                                editForm.setData('phone', e.target.value)
                                            }
                                            onKeyDown={(e) => handleInlineKeyDown(e, 'phone')}
                                            placeholder="+1 (555) 000-0000"
                                            className={inlineInputClass}
                                        />
                                    }
                                    value={
                                        company.phone ? (
                                            <a
                                                href={`tel:${company.phone}`}
                                                className="font-medium text-[var(--crm-text)] hover:text-emerald-600 hover:underline dark:hover:text-emerald-400"
                                            >
                                                {company.phone}
                                            </a>
                                        ) : (
                                            <span className="text-[var(--crm-text-muted)]">—</span>
                                        )
                                    }
                                />

                                {/* Website / Domain */}
                                <InlineInfoRow
                                    icon={<Globe className="h-4 w-4 text-[var(--crm-text-muted)]" />}
                                    label="Website"
                                    editing={!!inlineEditingFields.website}
                                    canMutate={canMutate}
                                    saving={inlineSaving}
                                    onStartEdit={() => startInlineEdit('website')}
                                    onSave={handleSaveInlineEdits}
                                    onCancel={() => cancelInlineField('website')}
                                    editor={
                                        <input
                                            type="text"
                                            autoFocus
                                            value={editForm.data.website}
                                            onChange={(e) =>
                                                editForm.setData('website', e.target.value)
                                            }
                                            onKeyDown={(e) => handleInlineKeyDown(e, 'website')}
                                            placeholder="https://example.com"
                                            className={inlineInputClass}
                                        />
                                    }
                                    value={
                                        websiteHref ? (
                                            <a
                                                href={websiteHref}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="break-all font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                                            >
                                                {websiteDisplay}
                                            </a>
                                        ) : (
                                            <span className="text-[var(--crm-text-muted)]">—</span>
                                        )
                                    }
                                />

                                {/* Address / Location */}
                                <InlineInfoRow
                                    icon={<MapPin className="h-4 w-4 text-[var(--crm-text-muted)]" />}
                                    label="Address"
                                    editing={!!inlineEditingFields.address}
                                    canMutate={canMutate}
                                    saving={inlineSaving}
                                    onStartEdit={() => startInlineEdit('address')}
                                    onSave={handleSaveInlineEdits}
                                    onCancel={() => cancelInlineField('address')}
                                    editor={
                                        <div className="grid grid-cols-2 gap-1.5">
                                            <input
                                                type="text"
                                                autoFocus
                                                value={editForm.data.address}
                                                onChange={(e) =>
                                                    editForm.setData('address', e.target.value)
                                                }
                                                onKeyDown={(e) =>
                                                    handleInlineKeyDown(e, 'address')
                                                }
                                                placeholder="Street address"
                                                className={`col-span-2 ${inlineInputClass}`}
                                            />
                                            <input
                                                type="text"
                                                value={editForm.data.city}
                                                onChange={(e) =>
                                                    editForm.setData('city', e.target.value)
                                                }
                                                onKeyDown={(e) =>
                                                    handleInlineKeyDown(e, 'address')
                                                }
                                                placeholder="City"
                                                className={inlineInputClass}
                                            />
                                            <input
                                                type="text"
                                                value={editForm.data.state}
                                                onChange={(e) =>
                                                    editForm.setData('state', e.target.value)
                                                }
                                                onKeyDown={(e) =>
                                                    handleInlineKeyDown(e, 'address')
                                                }
                                                placeholder="State"
                                                className={inlineInputClass}
                                            />
                                            <input
                                                type="text"
                                                value={editForm.data.postal_code}
                                                onChange={(e) =>
                                                    editForm.setData(
                                                        'postal_code',
                                                        e.target.value,
                                                    )
                                                }
                                                onKeyDown={(e) =>
                                                    handleInlineKeyDown(e, 'address')
                                                }
                                                placeholder="Postal"
                                                className={inlineInputClass}
                                            />
                                            <input
                                                type="text"
                                                value={editForm.data.country}
                                                onChange={(e) =>
                                                    editForm.setData('country', e.target.value)
                                                }
                                                onKeyDown={(e) =>
                                                    handleInlineKeyDown(e, 'address')
                                                }
                                                placeholder="Country"
                                                className={inlineInputClass}
                                            />
                                        </div>
                                    }
                                    value={
                                        displayAddress ? (
                                            <span className="text-[var(--crm-text)]">
                                                {displayAddress}
                                            </span>
                                        ) : (
                                            <span className="text-[var(--crm-text-muted)]">—</span>
                                        )
                                    }
                                />

                                {/* Industry */}
                                <InlineInfoRow
                                    icon={
                                        <Building2 className="h-4 w-4 text-[var(--crm-text-muted)]" />
                                    }
                                    label="Industry"
                                    editing={!!inlineEditingFields.industry}
                                    canMutate={canMutate}
                                    saving={inlineSaving}
                                    onStartEdit={() => startInlineEdit('industry')}
                                    onSave={handleSaveInlineEdits}
                                    onCancel={() => cancelInlineField('industry')}
                                    editor={
                                        <input
                                            type="text"
                                            autoFocus
                                            value={editForm.data.industry}
                                            onChange={(e) =>
                                                editForm.setData('industry', e.target.value)
                                            }
                                            onKeyDown={(e) => handleInlineKeyDown(e, 'industry')}
                                            placeholder="Industry"
                                            className={inlineInputClass}
                                        />
                                    }
                                    value={
                                        company.industry ? (
                                            <span className="text-[var(--crm-text)]">
                                                {company.industry}
                                            </span>
                                        ) : (
                                            <span className="text-[var(--crm-text-muted)]">—</span>
                                        )
                                    }
                                />

                                {/* Company Size */}
                                <InlineInfoRow
                                    icon={<Users className="h-4 w-4 text-[var(--crm-text-muted)]" />}
                                    label="Company Size"
                                    editing={!!inlineEditingFields.size}
                                    canMutate={canMutate}
                                    saving={inlineSaving}
                                    onStartEdit={() => startInlineEdit('size')}
                                    onSave={handleSaveInlineEdits}
                                    onCancel={() => cancelInlineField('size')}
                                    editor={
                                        <input
                                            type="text"
                                            autoFocus
                                            value={editForm.data.size}
                                            onChange={(e) =>
                                                editForm.setData('size', e.target.value)
                                            }
                                            onKeyDown={(e) => handleInlineKeyDown(e, 'size')}
                                            placeholder="e.g. 51-200"
                                            className={inlineInputClass}
                                        />
                                    }
                                    value={
                                        company.size ? (
                                            <span className="text-[var(--crm-text)]">
                                                {company.size}
                                            </span>
                                        ) : (
                                            <span className="text-[var(--crm-text-muted)]">—</span>
                                        )
                                    }
                                />

                                {/* Property Entity Type (only when properties module is enabled) */}
                                {showPropertyEntity && (
                                    <div className="flex items-start gap-2.5">
                                        <Tag className="mt-0.5 h-4 w-4 shrink-0 text-[var(--crm-text-muted)]" />
                                        <div className="min-w-0 flex-1">
                                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                Property Entity Type
                                            </div>
                                            <div className="mt-0.5 text-[var(--crm-text)]">
                                                {company.company_type
                                                    ? formatLabel(company.company_type)
                                                    : '—'}
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Account Owner */}
                                <InlineInfoRow
                                    icon={
                                        <UserIcon className="h-4 w-4 text-[var(--crm-text-muted)]" />
                                    }
                                    label="Account Owner"
                                    editing={!!inlineEditingFields.owner}
                                    canMutate={canMutate}
                                    saving={inlineSaving}
                                    onStartEdit={() => startInlineEdit('owner')}
                                    onSave={handleSaveInlineEdits}
                                    onCancel={() => cancelInlineField('owner')}
                                    editor={
                                        <select
                                            autoFocus
                                            value={accountOwnerId}
                                            onChange={(e) => setAccountOwnerId(e.target.value)}
                                            onKeyDown={(e) => handleInlineKeyDown(e, 'owner')}
                                            className={inlineInputClass}
                                        >
                                            {members.length > 0 ? (
                                                members.map((member) => (
                                                    <option
                                                        key={member.id}
                                                        value={String(member.id)}
                                                    >
                                                        {member.name}
                                                    </option>
                                                ))
                                            ) : (
                                                <option
                                                    value={
                                                        auth.user?.id ? String(auth.user.id) : ''
                                                    }
                                                >
                                                    {auth.user?.name || 'Workspace Owner'}
                                                </option>
                                            )}
                                        </select>
                                    }
                                    value={
                                        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--crm-text)]">
                                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
                                                {(activeAccountOwner?.name || 'A')[0]?.toUpperCase()}
                                            </span>
                                            {activeAccountOwner?.name || 'Workspace Owner'}
                                        </span>
                                    }
                                />
                            </div>
                        </section>

                        <div className="border-t border-[var(--crm-border)]" />

                        {/* Description */}
                        <section>
                            <div className="flex items-center justify-between">
                                <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Description
                                </h2>
                                {canMutate && !inlineEditingFields.description && (
                                    <button
                                        type="button"
                                        onClick={() => startInlineEdit('description')}
                                        className="rounded p-1 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                        title="Edit Description"
                                    >
                                        <Edit2 className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>

                            {inlineEditingFields.description ? (
                                <div className="mt-2 space-y-2">
                                    <textarea
                                        rows={4}
                                        autoFocus
                                        value={editForm.data.description}
                                        onChange={(e) =>
                                            editForm.setData('description', e.target.value)
                                        }
                                        onKeyDown={(e) => {
                                            if (e.key === 'Escape') {
                                                e.preventDefault();
                                                cancelInlineField('description');
                                            }
                                        }}
                                        placeholder="Account summary or billing notes..."
                                        className="w-full rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-2 text-[13px] text-[var(--crm-text)] focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                                    />
                                    <div className="flex items-center justify-end gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => cancelInlineField('description')}
                                            disabled={inlineSaving}
                                            className="rounded-md border border-[var(--crm-border-strong)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleSaveInlineEdits}
                                            disabled={inlineSaving}
                                            className="rounded-md bg-emerald-600 px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-emerald-700"
                                        >
                                            Save
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="mt-2 text-[13px] leading-relaxed text-[var(--crm-text)]">
                                    {descriptionText ? (
                                        <>
                                            <p className="whitespace-pre-line">
                                                {isLongDescription && !descriptionExpanded
                                                    ? `${descriptionText.slice(0, 160)}...`
                                                    : descriptionText}
                                            </p>
                                            {isLongDescription && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setDescriptionExpanded((prev) => !prev)
                                                    }
                                                    className="mt-1 text-[12px] font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                                                >
                                                    {descriptionExpanded ? 'Show less' : 'Show more'}
                                                </button>
                                            )}
                                        </>
                                    ) : (
                                        <span className="text-[var(--crm-text-muted)]">
                                            No description added yet.
                                        </span>
                                    )}
                                </div>
                            )}
                        </section>

                        <div className="border-t border-[var(--crm-border)]" />

                        {/* Other Info */}
                        <section>
                            <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Other Info
                            </h2>
                            <div className="mt-3 space-y-3 text-[13px]">
                                {/* Tax ID */}
                                <InlineInfoRow
                                    icon={<Hash className="h-4 w-4 text-[var(--crm-text-muted)]" />}
                                    label="Tax ID / TRN"
                                    editing={!!inlineEditingFields.tax_id}
                                    canMutate={canMutate}
                                    saving={inlineSaving}
                                    onStartEdit={() => startInlineEdit('tax_id')}
                                    onSave={handleSaveInlineEdits}
                                    onCancel={() => cancelInlineField('tax_id')}
                                    editor={
                                        <input
                                            type="text"
                                            autoFocus
                                            value={editForm.data.tax_id}
                                            onChange={(e) =>
                                                editForm.setData('tax_id', e.target.value)
                                            }
                                            onKeyDown={(e) => handleInlineKeyDown(e, 'tax_id')}
                                            placeholder="Tax ID / VAT / TRN"
                                            className={inlineInputClass}
                                        />
                                    }
                                    value={
                                        company.tax_id ? (
                                            <span className="font-mono text-[12.5px] text-[var(--crm-text)]">
                                                {company.tax_id}
                                            </span>
                                        ) : (
                                            <span className="text-[var(--crm-text-muted)]">—</span>
                                        )
                                    }
                                />

                                {/* Founded Year */}
                                <InlineInfoRow
                                    icon={
                                        <Calendar className="h-4 w-4 text-[var(--crm-text-muted)]" />
                                    }
                                    label="Founded Year"
                                    editing={!!inlineEditingFields.founded_year}
                                    canMutate={canMutate}
                                    saving={inlineSaving}
                                    onStartEdit={() => startInlineEdit('founded_year')}
                                    onSave={handleSaveInlineEdits}
                                    onCancel={() => cancelInlineField('founded_year')}
                                    editor={
                                        <input
                                            type="number"
                                            min="1800"
                                            max="2100"
                                            autoFocus
                                            value={editForm.data.founded_year}
                                            onChange={(e) =>
                                                editForm.setData('founded_year', e.target.value)
                                            }
                                            onKeyDown={(e) =>
                                                handleInlineKeyDown(e, 'founded_year')
                                            }
                                            placeholder="2020"
                                            className={inlineInputClass}
                                        />
                                    }
                                    value={
                                        company.founded_year ? (
                                            <span className="tabular-nums text-[var(--crm-text)]">
                                                {company.founded_year}
                                            </span>
                                        ) : (
                                            <span className="text-[var(--crm-text-muted)]">—</span>
                                        )
                                    }
                                />

                                {/* LinkedIn URL */}
                                <InlineInfoRow
                                    icon={<Link2 className="h-4 w-4 text-[var(--crm-text-muted)]" />}
                                    label="LinkedIn"
                                    editing={!!inlineEditingFields.linkedin_url}
                                    canMutate={canMutate}
                                    saving={inlineSaving}
                                    onStartEdit={() => startInlineEdit('linkedin_url')}
                                    onSave={handleSaveInlineEdits}
                                    onCancel={() => cancelInlineField('linkedin_url')}
                                    editor={
                                        <input
                                            type="text"
                                            autoFocus
                                            value={editForm.data.linkedin_url}
                                            onChange={(e) =>
                                                editForm.setData('linkedin_url', e.target.value)
                                            }
                                            onKeyDown={(e) =>
                                                handleInlineKeyDown(e, 'linkedin_url')
                                            }
                                            placeholder="https://linkedin.com/company/..."
                                            className={inlineInputClass}
                                        />
                                    }
                                    value={
                                        linkedinHref ? (
                                            <a
                                                href={linkedinHref}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1 break-all font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                                            >
                                                <span>View Profile</span>
                                                <ExternalLink className="h-3 w-3 shrink-0" />
                                            </a>
                                        ) : (
                                            <span className="text-[var(--crm-text-muted)]">—</span>
                                        )
                                    }
                                />

                                <div className="pt-1 text-[12px] text-[var(--crm-text-muted)]">
                                    <div>
                                        Last Modified on{' '}
                                        <span className="font-medium text-[var(--crm-text)]">
                                            {formatDateTime(company.updated_at)}
                                        </span>
                                    </div>
                                    <div className="mt-0.5">
                                        Created on {formatDateTime(company.created_at)}
                                    </div>
                                </div>
                            </div>
                        </section>

                        {/* Sticky Save/Cancel bar for inline edits */}
                        {hasActiveInlineEdits && (
                            <div className="sticky bottom-0 z-10 -mx-5 -mb-5 flex items-center justify-end gap-2 border-t border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-4 py-3">
                                <button
                                    type="button"
                                    onClick={cancelAllInlineEdits}
                                    disabled={inlineSaving}
                                    className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSaveInlineEdits}
                                    disabled={inlineSaving || !editForm.data.name.trim()}
                                    className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                    {inlineSaving ? 'Saving...' : 'Save Changes'}
                                </button>
                            </div>
                        )}

                        <div className="border-t border-[var(--crm-border)] pt-4">
                            <CustomFieldsCard
                                entityType="company"
                                entityId={company.id}
                                canEdit={canMutate}
                            />
                        </div>
                    </aside>

                    {/* Right Tabbed Workspace */}
                    <div className="min-w-0 flex-1 flex flex-col">
                        {/* Horizontal Underline Tab Bar */}
                        <div className="border-b border-[var(--crm-border)] px-5 flex items-center gap-5 overflow-x-auto print:hidden">
                            {workspaceTabs.map((tab) => {
                                const isActive = activeTab === tab.key;
                                return (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => handleTabChange(tab.key)}
                                        className={`inline-flex shrink-0 items-center gap-2 py-3.5 text-[13.5px] font-semibold transition border-b-2 -mb-px ${
                                            isActive
                                                ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                                                : 'border-transparent text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                        }`}
                                    >
                                        <span>{tab.label}</span>
                                        {tab.count !== undefined && (
                                            <span
                                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                                    isActive
                                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                        : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                                }`}
                                            >
                                                {tab.count}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Tab Body */}
                        <div className="flex-1 p-5 space-y-5">
                            {/* 1. TIMELINE */}
                            {activeTab === 'timeline' && (
                                <div className="space-y-4">
                                    {/* Quick Action & Filter Header */}
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                                History &amp; Timeline
                                            </h3>

                                            {/* Filter: All ▾ Dropdown */}
                                            <div className="relative" ref={timelineFilterRef}>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setTimelineFilterOpen((prev) => !prev)
                                                    }
                                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <span className="text-[var(--crm-text-muted)]">
                                                        Filter:
                                                    </span>
                                                    <span>
                                                        {timelineFilter === 'all'
                                                            ? 'All'
                                                            : formatLabel(timelineFilter)}
                                                    </span>
                                                    <ChevronDown className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                </button>

                                                {timelineFilterOpen && (
                                                    <div className="absolute left-0 top-full z-30 mt-1 w-44 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1 shadow-lg">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setTimelineFilter('all');
                                                                setTimelineFilterOpen(false);
                                                            }}
                                                            className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[12.5px] ${
                                                                timelineFilter === 'all'
                                                                    ? 'bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300'
                                                                    : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                                            }`}
                                                        >
                                                            <span>All Activities</span>
                                                            <span className="tabular-nums text-[11px]">
                                                                {activities.length}
                                                            </span>
                                                        </button>
                                                        {availableActivityTypes.map((type) => (
                                                            <button
                                                                key={type}
                                                                type="button"
                                                                onClick={() => {
                                                                    setTimelineFilter(type);
                                                                    setTimelineFilterOpen(false);
                                                                }}
                                                                className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[12.5px] ${
                                                                    timelineFilter === type
                                                                        ? 'bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300'
                                                                        : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                                                }`}
                                                            >
                                                                <span>{formatLabel(type)}</span>
                                                                <span className="tabular-nums text-[11px]">
                                                                    {
                                                                        activities.filter(
                                                                            (a) => a.type === type,
                                                                        ).length
                                                                    }
                                                                </span>
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                            <Link
                                                href="/calendar"
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <Calendar className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                Schedule Event
                                            </Link>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    openAiCopilot({
                                                        type: 'company',
                                                        id: company.id,
                                                        label: company.name,
                                                        autoSummarize: true,
                                                    })
                                                }
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                                AI Summary
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    router.reload({ only: ['activities'] })
                                                }
                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                title="Refresh Timeline"
                                            >
                                                <RefreshCw className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </div>

                                    {/* Quick Summary Financial Bar */}
                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                        <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3.5 py-2.5">
                                            <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                Total Invoiced
                                            </div>
                                            <div className="mt-0.5 text-[15px] font-semibold tabular-nums text-[var(--crm-text)]">
                                                {formatMoney(
                                                    statement.totalInvoiced,
                                                    defaultCurrency,
                                                )}
                                            </div>
                                        </div>
                                        <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3.5 py-2.5">
                                            <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                Balance Due
                                            </div>
                                            <div
                                                className={`mt-0.5 text-[15px] font-semibold tabular-nums ${
                                                    statement.balanceDue > 0
                                                        ? 'text-rose-600 dark:text-rose-400'
                                                        : 'text-emerald-600 dark:text-emerald-400'
                                                }`}
                                            >
                                                {formatMoney(statement.balanceDue, defaultCurrency)}
                                            </div>
                                        </div>
                                        <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3.5 py-2.5">
                                            <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                Active MRR
                                            </div>
                                            <div className="mt-0.5 text-[15px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                                                {formatMoney(statement.activeMrr, defaultCurrency)}
                                            </div>
                                        </div>
                                        <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3.5 py-2.5">
                                            <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                Open Tickets
                                            </div>
                                            <div className="mt-0.5 text-[15px] font-semibold tabular-nums text-[var(--crm-text)]">
                                                {
                                                    tickets.filter(
                                                        (t) =>
                                                            t.status !== 'closed' &&
                                                            t.status !== 'resolved',
                                                    ).length
                                                }
                                            </div>
                                        </div>
                                    </div>

                                    {/* Timeline Feed */}
                                    {filteredActivities.length === 0 ? (
                                        <EmptyPanel
                                            message="No timeline activities to show."
                                            hint="Emails, calls, meetings, and notes logged against this company or its contacts and deals will appear here."
                                        />
                                    ) : (
                                        <div className="relative space-y-3 pl-5 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-[var(--crm-border)]">
                                            {filteredActivities.map((act) => (
                                                <div
                                                    key={act.id}
                                                    className="relative rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 transition hover:border-[var(--crm-border-strong)]"
                                                >
                                                    <span className="absolute -left-[19px] top-4 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-[var(--crm-surface)] bg-emerald-500" />
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <Badge variant="neutral" size="sm">
                                                                {formatLabel(act.type)}
                                                            </Badge>
                                                            <span className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                                                                {act.subject}
                                                            </span>
                                                        </div>
                                                        <span className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                            {formatDateTime(act.created_at)}
                                                        </span>
                                                    </div>
                                                    {act.body && (
                                                        <p className="mt-2 whitespace-pre-line text-[13px] text-[var(--crm-text-muted)]">
                                                            {act.body}
                                                        </p>
                                                    )}
                                                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--crm-text-muted)]">
                                                        <span className="inline-flex items-center gap-1">
                                                            <ActivityIcon className="h-3 w-3" />
                                                            By {act.actor?.name ?? 'System'}
                                                        </span>
                                                        {act.contact && (
                                                            <Badge variant="sky" size="sm">
                                                                {act.contact.name}
                                                            </Badge>
                                                        )}
                                                        {act.deal && (
                                                            <Badge variant="indigo" size="sm">
                                                                {act.deal.title}
                                                            </Badge>
                                                        )}
                                                        {act.project && (
                                                            <Badge variant="emerald" size="sm">
                                                                {act.project.name}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* 2. CONTACTS */}
                            {activeTab === 'contacts' && (
                                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
                                    <SectionHeader
                                        icon={<Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
                                        title="Contacts"
                                        count={contacts.length}
                                        action={
                                            canMutate && (
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveModal('contact')}
                                                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-emerald-700"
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
                                            <table className="w-full text-left text-[13.5px]">
                                                <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12.5px] font-medium text-[var(--crm-text-muted)]">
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
                                                                    className="text-emerald-600 hover:underline dark:text-emerald-400"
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

                            {/* 3. PIPELINES (DEALS) */}
                            {activeTab === 'pipelines' && (
                                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
                                    <SectionHeader
                                        icon={<Briefcase className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
                                        title="Deals & Pipeline Records"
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
                                            <table className="w-full text-left text-[13.5px]">
                                                <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                                    <tr>
                                                        <th className="px-4 py-2.5">Deal</th>
                                                        <th className="px-4 py-2.5">Stage</th>
                                                        <th className="px-4 py-2.5">Contact</th>
                                                        <th className="px-4 py-2.5 text-right">
                                                            Value
                                                        </th>
                                                        <th className="px-4 py-2.5 text-right">
                                                            Probability
                                                        </th>
                                                        <th className="px-4 py-2.5">
                                                            Expected Close
                                                        </th>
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
                                                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                                                                {formatMoney(
                                                                    deal.value,
                                                                    defaultCurrency,
                                                                )}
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

                            {/* 4. SALES & BILLING */}
                            {activeTab === 'sales_billing' && (
                                <div className="space-y-4">
                                    {/* Sub-tab Pill Selector */}
                                    <div className="flex flex-wrap items-center gap-1.5 print:hidden">
                                        {(
                                            [
                                                {
                                                    key: 'quotes',
                                                    label: 'Quotes',
                                                    count: quotes.length,
                                                },
                                                {
                                                    key: 'proposals',
                                                    label: 'Proposals',
                                                    count: proposalsCount,
                                                },
                                                {
                                                    key: 'invoices',
                                                    label: 'Invoices',
                                                    count: invoices.length,
                                                },
                                                {
                                                    key: 'receipts',
                                                    label: 'Receipts',
                                                    count: receipts.length,
                                                },
                                                {
                                                    key: 'statement',
                                                    label: 'Statement',
                                                    count: statement.entries.length,
                                                },
                                                {
                                                    key: 'subscriptions',
                                                    label: 'Subscriptions',
                                                    count: subscriptions.length,
                                                },
                                                {
                                                    key: 'contracts',
                                                    label: 'Contracts',
                                                    count: contracts.length,
                                                },
                                                {
                                                    key: 'credit_notes',
                                                    label: 'Credit Notes',
                                                    count: creditNotes.length,
                                                },
                                                {
                                                    key: 'expenses',
                                                    label: 'Expenses',
                                                    count: expenses.length,
                                                },
                                            ] as Array<{
                                                key: SalesSubTab;
                                                label: string;
                                                count: number;
                                            }>
                                        ).map((sub) => (
                                            <button
                                                key={sub.key}
                                                type="button"
                                                onClick={() => {
                                                    setSalesSubTab(sub.key);
                                                    syncTabToUrl(sub.key);
                                                }}
                                                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-medium transition ${
                                                    salesSubTab === sub.key
                                                        ? 'bg-emerald-600 text-white'
                                                        : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                                }`}
                                            >
                                                <span>{sub.label}</span>
                                                <span
                                                    className={`rounded-full px-1.5 py-0.2 text-[10.5px] tabular-nums ${
                                                        salesSubTab === sub.key
                                                            ? 'bg-white/20 text-white'
                                                            : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)]'
                                                    }`}
                                                >
                                                    {sub.count}
                                                </span>
                                            </button>
                                        ))}
                                    </div>

                                    {/* QUOTES */}
                                    {salesSubTab === 'quotes' && (
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
                                            <SectionHeader
                                                icon={
                                                    <FileText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                                }
                                                title="Quotes"
                                                count={quotes.length}
                                                action={
                                                    canMutate && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setActiveModal('quote')}
                                                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-emerald-700"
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
                                                    <table className="w-full text-left text-[13.5px]">
                                                        <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                                            <tr>
                                                                <th className="px-4 py-2.5">Number</th>
                                                                <th className="px-4 py-2.5">Deal</th>
                                                                <th className="px-4 py-2.5">Contact</th>
                                                                <th className="px-4 py-2.5">Status</th>
                                                                <th className="px-4 py-2.5">Issue Date</th>
                                                                <th className="px-4 py-2.5">Valid Until</th>
                                                                <th className="px-4 py-2.5 text-right">
                                                                    Total
                                                                </th>
                                                                <th className="px-4 py-2.5 text-right">
                                                                    Actions
                                                                </th>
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
                                                                            className="text-emerald-600 hover:underline dark:text-emerald-400"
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
                                                                            status={
                                                                                quote.status as QuoteStatus
                                                                            }
                                                                        />
                                                                    </td>
                                                                    <td className="px-4 py-3 text-[var(--crm-text)]">
                                                                        {formatShortDate(
                                                                            quote.issue_date,
                                                                        )}
                                                                    </td>
                                                                    <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                                        {formatShortDate(
                                                                            quote.valid_until,
                                                                        )}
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
                                                                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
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

                                    {/* INVOICES */}
                                    {salesSubTab === 'invoices' && (
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
                                            <SectionHeader
                                                icon={
                                                    <Receipt className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                                }
                                                title="Invoices"
                                                count={invoices.length}
                                                action={
                                                    canMutate && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setActiveModal('invoice')
                                                            }
                                                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-emerald-700"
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
                                                    <table className="w-full text-left text-[13.5px]">
                                                        <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                                            <tr>
                                                                <th className="px-4 py-2.5">Number</th>
                                                                <th className="px-4 py-2.5">
                                                                    Project / Quote
                                                                </th>
                                                                <th className="px-4 py-2.5">Status</th>
                                                                <th className="px-4 py-2.5">Issued</th>
                                                                <th className="px-4 py-2.5">Due Date</th>
                                                                <th className="px-4 py-2.5 text-right">
                                                                    Total
                                                                </th>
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
                                                                        Number(
                                                                            inv.amount_paid || 0,
                                                                        ),
                                                                );
                                                                return (
                                                                    <tr
                                                                        key={inv.id}
                                                                        className="transition hover:bg-[var(--crm-surface-muted)]"
                                                                    >
                                                                        <td className="px-4 py-3 font-semibold">
                                                                            <Link
                                                                                href={`/invoices/${inv.id}`}
                                                                                className="text-emerald-600 hover:underline dark:text-emerald-400"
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
                                                                            {formatShortDate(
                                                                                inv.issue_date,
                                                                            )}
                                                                        </td>
                                                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                                            {formatShortDate(
                                                                                inv.due_date,
                                                                            )}
                                                                        </td>
                                                                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                                            {formatMoney(
                                                                                inv.total,
                                                                                inv.currency,
                                                                            )}
                                                                        </td>
                                                                        <td className="px-4 py-3 text-right font-medium tabular-nums text-[var(--crm-text)]">
                                                                            {formatMoney(
                                                                                balance,
                                                                                inv.currency,
                                                                            )}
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
                                                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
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

                                    {/* STATEMENT */}
                                    {salesSubTab === 'statement' && (
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
                                            <SectionHeader
                                                icon={
                                                    <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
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
                                                    <div className="mt-0.5 text-[16px] font-semibold tabular-nums text-[var(--crm-text)]">
                                                        {formatMoney(
                                                            statement.totalInvoiced,
                                                            defaultCurrency,
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="px-4 py-3">
                                                    <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                        Payments (-)
                                                    </div>
                                                    <div className="mt-0.5 text-[16px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                                                        {formatMoney(
                                                            statement.totalPaid,
                                                            defaultCurrency,
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="px-4 py-3">
                                                    <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                        Credits (-)
                                                    </div>
                                                    <div className="mt-0.5 text-[16px] font-semibold tabular-nums text-sky-700 dark:text-sky-300">
                                                        {formatMoney(
                                                            statement.totalCredited,
                                                            defaultCurrency,
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="px-4 py-3">
                                                    <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                        Ending Balance Due
                                                    </div>
                                                    <div className="mt-0.5 text-[16px] font-semibold tabular-nums text-[var(--crm-text)]">
                                                        {formatMoney(
                                                            statement.balanceDue,
                                                            defaultCurrency,
                                                        )}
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
                                                    <table className="w-full text-left text-[13.5px]">
                                                        <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                                            <tr>
                                                                <th className="px-4 py-2.5">Date</th>
                                                                <th className="px-4 py-2.5">Type</th>
                                                                <th className="px-4 py-2.5">
                                                                    Reference
                                                                </th>
                                                                <th className="px-4 py-2.5">
                                                                    Description
                                                                </th>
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
                                                                        {formatShortDate(
                                                                            entry.date,
                                                                        )}
                                                                    </td>
                                                                    <td className="px-4 py-3">
                                                                        <Badge
                                                                            variant={
                                                                                entry.type ===
                                                                                'invoice'
                                                                                    ? 'indigo'
                                                                                    : entry.type ===
                                                                                        'payment'
                                                                                      ? 'emerald'
                                                                                      : 'sky'
                                                                            }
                                                                        >
                                                                            {entry.type ===
                                                                            'invoice'
                                                                                ? 'Invoice'
                                                                                : entry.type ===
                                                                                    'payment'
                                                                                  ? 'Payment'
                                                                                  : 'Credit Note'}
                                                                        </Badge>
                                                                    </td>
                                                                    <td className="px-4 py-3 font-medium">
                                                                        {entry.link ? (
                                                                            <Link
                                                                                href={entry.link}
                                                                                className="text-emerald-600 hover:underline dark:text-emerald-400"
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
                                                                    <td className="px-4 py-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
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
                                                                <td
                                                                    colSpan={4}
                                                                    className="px-4 py-3 text-right"
                                                                >
                                                                    Statement Totals
                                                                </td>
                                                                <td className="px-4 py-3 text-right tabular-nums">
                                                                    {formatMoney(
                                                                        statement.totalInvoiced,
                                                                        defaultCurrency,
                                                                    )}
                                                                </td>
                                                                <td className="px-4 py-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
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

                                    {/* SUBSCRIPTIONS */}
                                    {salesSubTab === 'subscriptions' && (
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
                                            <SectionHeader
                                                icon={
                                                    <RefreshCw className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                                }
                                                title="Subscriptions & Recurring Plans"
                                                count={subscriptions.length}
                                                action={
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                                            Active MRR:{' '}
                                                            <strong className="tabular-nums text-emerald-700 dark:text-emerald-400">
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
                                                    <table className="w-full text-left text-[13.5px]">
                                                        <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                                            <tr>
                                                                <th className="px-4 py-2.5">Plan</th>
                                                                <th className="px-4 py-2.5">Cycle</th>
                                                                <th className="px-4 py-2.5">Status</th>
                                                                <th className="px-4 py-2.5 text-right">
                                                                    Seats
                                                                </th>
                                                                <th className="px-4 py-2.5 text-right">
                                                                    Amount
                                                                </th>
                                                                <th className="px-4 py-2.5 text-right">
                                                                    MRR
                                                                </th>
                                                                <th className="px-4 py-2.5">
                                                                    Period End
                                                                </th>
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
                                                                        ? Number(sub.amount || 0) /
                                                                          12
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
                                                                                    {
                                                                                        sub.product
                                                                                            .name
                                                                                    }{' '}
                                                                                    (
                                                                                    {
                                                                                        sub.product
                                                                                            .sku
                                                                                    }
                                                                                    )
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
                                                                                {formatLabel(
                                                                                    sub.status,
                                                                                )}
                                                                            </Badge>
                                                                        </td>
                                                                        <td className="px-4 py-3 text-right tabular-nums text-[var(--crm-text)]">
                                                                            {sub.seats}
                                                                        </td>
                                                                        <td className="px-4 py-3 text-right tabular-nums text-[var(--crm-text)]">
                                                                            {formatMoney(
                                                                                sub.amount,
                                                                                sub.product
                                                                                    ?.currency ||
                                                                                    defaultCurrency,
                                                                            )}
                                                                        </td>
                                                                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                                                                            {formatMoney(
                                                                                subMrr,
                                                                                sub.product
                                                                                    ?.currency ||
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
                                                                                    <Receipt className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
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

                                    {/* CONTRACTS */}
                                    {salesSubTab === 'contracts' && (
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
                                            <SectionHeader
                                                icon={
                                                    <FileSignature className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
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
                                                    <table className="w-full text-left text-[13.5px]">
                                                        <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                                            <tr>
                                                                <th className="px-4 py-2.5">
                                                                    Contract
                                                                </th>
                                                                <th className="px-4 py-2.5">
                                                                    E-Sign Status
                                                                </th>
                                                                <th className="px-4 py-2.5">
                                                                    Contact
                                                                </th>
                                                                <th className="px-4 py-2.5">Term</th>
                                                                <th className="px-4 py-2.5 text-right">
                                                                    Value
                                                                </th>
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
                                                                            className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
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
                                                                            {formatLabel(
                                                                                contract.status,
                                                                            )}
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
                                                                        {contract.contact?.name ||
                                                                            '—'}
                                                                    </td>
                                                                    <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                                        {formatShortDate(
                                                                            contract.start_date,
                                                                        )}{' '}
                                                                        –{' '}
                                                                        {formatShortDate(
                                                                            contract.end_date,
                                                                        )}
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
                                                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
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

                                    {/* CREDIT NOTES */}
                                    {salesSubTab === 'credit_notes' && (
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
                                            <SectionHeader
                                                icon={
                                                    <CreditCard className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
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
                                                    <table className="w-full text-left text-[13.5px]">
                                                        <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                                            <tr>
                                                                <th className="px-4 py-2.5">Number</th>
                                                                <th className="px-4 py-2.5">Status</th>
                                                                <th className="px-4 py-2.5">
                                                                    Linked Invoice
                                                                </th>
                                                                <th className="px-4 py-2.5">
                                                                    Issue Date
                                                                </th>
                                                                <th className="px-4 py-2.5">
                                                                    Reference
                                                                </th>
                                                                <th className="px-4 py-2.5 text-right">
                                                                    Total
                                                                </th>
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
                                                                            Number(
                                                                                cn.amount_applied ||
                                                                                    0,
                                                                            ),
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
                                                                                {formatLabel(
                                                                                    cn.status,
                                                                                )}
                                                                            </Badge>
                                                                        </td>
                                                                        <td className="px-4 py-3">
                                                                            {cn.invoice ? (
                                                                                <Link
                                                                                    href={`/invoices/${cn.invoice.id}`}
                                                                                    className="font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                                                                                >
                                                                                    {
                                                                                        cn.invoice
                                                                                            .number
                                                                                    }
                                                                                </Link>
                                                                            ) : (
                                                                                <span className="text-[var(--crm-text-muted)]">
                                                                                    Unassigned
                                                                                </span>
                                                                            )}
                                                                        </td>
                                                                        <td className="px-4 py-3 text-[var(--crm-text)]">
                                                                            {formatShortDate(
                                                                                cn.issue_date,
                                                                            )}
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
                                                                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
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

                                    {/* EXPENSES */}
                                    {salesSubTab === 'expenses' && (
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
                                            <SectionHeader
                                                icon={
                                                    <DollarSign className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                                }
                                                title="Expenses"
                                                count={expenses.length}
                                                action={
                                                    canMutate && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setActiveModal('expense')
                                                            }
                                                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-emerald-700"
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
                                                    <table className="w-full text-left text-[13.5px]">
                                                        <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                                            <tr>
                                                                <th className="px-4 py-2.5">Date</th>
                                                                <th className="px-4 py-2.5">
                                                                    Expense
                                                                </th>
                                                                <th className="px-4 py-2.5">
                                                                    Category
                                                                </th>
                                                                <th className="px-4 py-2.5">
                                                                    Project
                                                                </th>
                                                                <th className="px-4 py-2.5">Status</th>
                                                                <th className="px-4 py-2.5">
                                                                    Billable
                                                                </th>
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
                                                                        {formatShortDate(
                                                                            exp.expense_date,
                                                                        )}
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
                                                                            {formatLabel(
                                                                                exp.status,
                                                                            )}
                                                                        </Badge>
                                                                    </td>
                                                                    <td className="px-4 py-3">
                                                                        {exp.invoice ? (
                                                                            <Link
                                                                                href={`/invoices/${exp.invoice.id}`}
                                                                                className="text-[13px] font-medium text-emerald-600 hover:underline dark:text-emerald-400"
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
                                                                        {formatMoney(
                                                                            exp.amount,
                                                                            exp.currency,
                                                                        )}
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* PROPOSALS */}
                                    {salesSubTab === 'proposals' && (
                                        <div className="space-y-4">
                                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
                                                <SectionHeader
                                                    icon={
                                                        <FileText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                                    }
                                                    title="Proposals"
                                                    count={proposalsCount}
                                                    action={
                                                        <Link
                                                            href={`/quotes?company_id=${company.id}`}
                                                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[13px] font-medium text-white hover:bg-emerald-700"
                                                        >
                                                            <Plus className="h-3.5 w-3.5" />
                                                            New Proposal
                                                        </Link>
                                                    }
                                                />
                                                {proposalsCount === 0 ? (
                                                    <EmptyPanel
                                                        message="No proposals or proposal-stage deals for this company."
                                                        hint="Create a quote/proposal or move a deal to the Proposal stage."
                                                    />
                                                ) : (
                                                    <div className="divide-y divide-[var(--crm-border)]">
                                                        {proposalDeals.length > 0 && (
                                                            <div className="overflow-x-auto">
                                                                <div className="bg-[var(--crm-surface-muted)] px-4 py-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                                                    Proposal-Stage Deals ({proposalDeals.length})
                                                                </div>
                                                                <table className="w-full text-left text-[13.5px]">
                                                                    <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                                                        <tr>
                                                                            <th className="px-4 py-2.5">Deal</th>
                                                                            <th className="px-4 py-2.5">Contact</th>
                                                                            <th className="px-4 py-2.5">Value</th>
                                                                            <th className="px-4 py-2.5">Expected Close</th>
                                                                            <th className="px-4 py-2.5">Owner</th>
                                                                        </tr>
                                                                    </thead>
                                                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                                                        {proposalDeals.map((deal) => (
                                                                            <tr
                                                                                key={deal.id}
                                                                                className="transition hover:bg-[var(--crm-surface-muted)]"
                                                                            >
                                                                                <td className="px-4 py-3 font-medium text-[var(--crm-text)]">
                                                                                    <Link
                                                                                        href="/deals"
                                                                                        className="text-emerald-600 hover:underline dark:text-emerald-400"
                                                                                    >
                                                                                        {deal.title}
                                                                                    </Link>
                                                                                </td>
                                                                                <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                                                    {deal.contact?.name || '—'}
                                                                                </td>
                                                                                <td className="px-4 py-3 font-semibold tabular-nums text-[var(--crm-text)]">
                                                                                    {formatMoney(deal.value, defaultCurrency)}
                                                                                </td>
                                                                                <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                                                    {deal.expected_close_date
                                                                                        ? formatShortDate(deal.expected_close_date)
                                                                                        : '—'}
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

                                                        {quotes.length > 0 && (
                                                            <div className="overflow-x-auto">
                                                                <div className="bg-[var(--crm-surface-muted)] px-4 py-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                                                    Customer Proposals / Quotes ({quotes.length})
                                                                </div>
                                                                <table className="w-full text-left text-[13.5px]">
                                                                    <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                                                        <tr>
                                                                            <th className="px-4 py-2.5">Number</th>
                                                                            <th className="px-4 py-2.5">Title</th>
                                                                            <th className="px-4 py-2.5">Status</th>
                                                                            <th className="px-4 py-2.5">Valid Until</th>
                                                                            <th className="px-4 py-2.5 text-right">Total</th>
                                                                        </tr>
                                                                    </thead>
                                                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                                                        {quotes.map((q) => (
                                                                            <tr
                                                                                key={q.id}
                                                                                className="transition hover:bg-[var(--crm-surface-muted)]"
                                                                            >
                                                                                <td className="px-4 py-3 font-semibold">
                                                                                    <Link
                                                                                        href={`/quotes/${q.id}`}
                                                                                        className="text-emerald-600 hover:underline dark:text-emerald-400"
                                                                                    >
                                                                                        {q.number}
                                                                                    </Link>
                                                                                </td>
                                                                                <td className="px-4 py-3 text-[var(--crm-text)]">
                                                                                    {q.title}
                                                                                </td>
                                                                                <td className="px-4 py-3">
                                                                                    <QuoteStatusBadge status={q.status} />
                                                                                </td>
                                                                                <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                                                    {q.valid_until
                                                                                        ? formatShortDate(q.valid_until)
                                                                                        : '—'}
                                                                                </td>
                                                                                <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                                                    {formatMoney(q.total, q.currency)}
                                                                                </td>
                                                                            </tr>
                                                                        ))}
                                                                    </tbody>
                                                                </table>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    {/* RECEIPTS */}
                                    {salesSubTab === 'receipts' && (
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
                                            <SectionHeader
                                                icon={
                                                    <Receipt className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                                }
                                                title="Payment Receipts"
                                                count={receipts.length}
                                            />
                                            {receipts.length === 0 ? (
                                                <EmptyPanel
                                                    message="No payment receipts recorded for this company yet."
                                                    hint="Payments recorded on company invoices will appear here with downloadable PDF receipts."
                                                />
                                            ) : (
                                                <div className="overflow-x-auto">
                                                    <table className="w-full text-left text-[13.5px]">
                                                        <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                                            <tr>
                                                                <th className="px-4 py-2.5">Receipt #</th>
                                                                <th className="px-4 py-2.5">Invoice</th>
                                                                <th className="px-4 py-2.5">Paid Date</th>
                                                                <th className="px-4 py-2.5">Method</th>
                                                                <th className="px-4 py-2.5">Reference</th>
                                                                <th className="px-4 py-2.5 text-right">Amount</th>
                                                                <th className="px-4 py-2.5 text-right">Actions</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-[var(--crm-border)]">
                                                            {receipts.map((rc) => (
                                                                <tr
                                                                    key={rc.id}
                                                                    className="transition hover:bg-[var(--crm-surface-muted)]"
                                                                >
                                                                    <td className="px-4 py-3 font-semibold text-[var(--crm-text)]">
                                                                        {rc.receipt_number || `RCT-${rc.id}`}
                                                                    </td>
                                                                    <td className="px-4 py-3">
                                                                        <Link
                                                                            href={`/invoices/${rc.invoice.id}`}
                                                                            className="font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                                                                        >
                                                                            {rc.invoice.number}
                                                                        </Link>
                                                                    </td>
                                                                    <td className="px-4 py-3 whitespace-nowrap text-[var(--crm-text-muted)]">
                                                                        {formatShortDate(rc.paid_at || rc.created_at)}
                                                                    </td>
                                                                    <td className="px-4 py-3 capitalize text-[var(--crm-text-muted)]">
                                                                        {String(rc.method || '—').replace(/_/g, ' ')}
                                                                    </td>
                                                                    <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                                        {rc.reference || '—'}
                                                                    </td>
                                                                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                                        {formatMoney(rc.amount, rc.invoice.currency)}
                                                                    </td>
                                                                    <td className="px-4 py-3 text-right whitespace-nowrap">
                                                                        <div className="inline-flex items-center gap-2">
                                                                            <a
                                                                                href={`/invoices/${rc.invoice.id}/receipt/${rc.id}/pdf`}
                                                                                className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                                            >
                                                                                <Download className="h-3 w-3" />
                                                                                PDF
                                                                            </a>
                                                                            {rc.invoice.payment_token && (
                                                                                <a
                                                                                    href={`/pay/invoice/${rc.invoice.payment_token}/receipt/${rc.id}`}
                                                                                    target="_blank"
                                                                                    rel="noreferrer"
                                                                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11.5px] font-medium text-emerald-600 hover:bg-[var(--crm-surface-muted)] dark:text-emerald-400"
                                                                                >
                                                                                    <ExternalLink className="h-3 w-3" />
                                                                                    View
                                                                                </a>
                                                                            )}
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
                                </div>
                            )}

                            {/* NOTES (Top-level tab) */}
                            {activeTab === 'notes' && (
                                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
                                    <SectionHeader
                                        icon={
                                            <StickyNote className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                        }
                                        title="Notes"
                                        count={companyNotes.length}
                                    />
                                            <div className="divide-y divide-[var(--crm-border)]">
                                                {canMutate && (contacts.length > 0 || deals.length > 0 || projects.length > 0) && (
                                                    <form
                                                        onSubmit={handleCreateNote}
                                                        className="space-y-2.5 px-5 py-4 bg-[var(--crm-surface)]"
                                                    >
                                                        <input
                                                            type="text"
                                                            required
                                                            value={noteSubject}
                                                            onChange={(e) => setNoteSubject(e.target.value)}
                                                            placeholder="Note title or summary..."
                                                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] text-[var(--crm-text)] focus:border-emerald-600 focus:outline-none"
                                                        />
                                                        <textarea
                                                            rows={2}
                                                            value={noteBody}
                                                            onChange={(e) => setNoteBody(e.target.value)}
                                                            placeholder="Write a sales or billing note..."
                                                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] text-[var(--crm-text)] focus:border-emerald-600 focus:outline-none"
                                                        />
                                                        <div className="flex justify-end">
                                                            <button
                                                                type="submit"
                                                                disabled={savingNote}
                                                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                                            >
                                                                <Plus className="h-3.5 w-3.5" />
                                                                {savingNote ? 'Saving...' : 'Add Note'}
                                                            </button>
                                                        </div>
                                                    </form>
                                                )}

                                                {companyNotes.length === 0 ? (
                                                    <EmptyPanel
                                                        message="No notes logged for this company yet."
                                                        hint="Add a sales or billing note above, or log notes on related contacts and deals."
                                                    />
                                                ) : (
                                                    companyNotes.map((note) => (
                                                        <div key={note.id} className="px-5 py-3.5">
                                                            <div className="flex items-center justify-between gap-2">
                                                                <div className="font-semibold text-[13.5px] text-[var(--crm-text)]">
                                                                    {note.subject}
                                                                </div>
                                                                <span className="text-[12px] text-[var(--crm-text-muted)]">
                                                                    {formatShortDate(note.created_at)}
                                                                </span>
                                                            </div>
                                                            {note.body && (
                                                                <p className="mt-1 whitespace-pre-wrap text-[13px] text-[var(--crm-text-muted)]">
                                                                    {note.body}
                                                                </p>
                                                            )}
                                                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--crm-text-muted)]">
                                                                {note.actor?.name && <span>By {note.actor.name}</span>}
                                                                {note.contact?.name && <span>• Contact: {note.contact.name}</span>}
                                                                {note.deal?.title && <span>• Deal: {note.deal.title}</span>}
                                                            </div>
                                                        </div>
                                                    ))
                                                )}
                                            </div>
                                        </div>
                            )}

                            {/* 5. PROJECTS & TICKETS */}
                            {activeTab === 'projects_tickets' && (
                                <div className="space-y-4">
                                    <div className="flex flex-wrap items-center gap-1.5 print:hidden">
                                        {(
                                            [
                                                {
                                                    key: 'projects',
                                                    label: 'Projects',
                                                    count: projects.length,
                                                },
                                                {
                                                    key: 'tasks',
                                                    label: 'Tasks',
                                                    count: tasks.length,
                                                },
                                                {
                                                    key: 'tickets',
                                                    label: 'Tickets',
                                                    count: tickets.length,
                                                },
                                            ] as Array<{
                                                key: WorkSubTab;
                                                label: string;
                                                count: number;
                                            }>
                                        ).map((sub) => (
                                            <button
                                                key={sub.key}
                                                type="button"
                                                onClick={() => {
                                                    setWorkSubTab(sub.key);
                                                    syncTabToUrl(sub.key);
                                                }}
                                                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-medium transition ${
                                                    workSubTab === sub.key
                                                        ? 'bg-emerald-600 text-white'
                                                        : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                                }`}
                                            >
                                                <span>{sub.label}</span>
                                                <span
                                                    className={`rounded-full px-1.5 py-0.2 text-[10.5px] tabular-nums ${
                                                        workSubTab === sub.key
                                                            ? 'bg-white/20 text-white'
                                                            : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)]'
                                                    }`}
                                                >
                                                    {sub.count}
                                                </span>
                                            </button>
                                        ))}
                                    </div>

                                    {/* PROJECTS */}
                                    {workSubTab === 'projects' && (
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
                                            <SectionHeader
                                                icon={
                                                    <FolderKanban className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                                }
                                                title="Projects"
                                                count={projects.length}
                                                action={
                                                    canMutate && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setActiveModal('project')
                                                            }
                                                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-emerald-700"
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
                                                    <table className="w-full text-left text-[13.5px]">
                                                        <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                                            <tr>
                                                                <th className="px-4 py-2.5">
                                                                    Project
                                                                </th>
                                                                <th className="px-4 py-2.5">Status</th>
                                                                <th className="px-4 py-2.5">
                                                                    Priority
                                                                </th>
                                                                <th className="px-4 py-2.5">Tasks</th>
                                                                <th className="px-4 py-2.5 text-right">
                                                                    Budget
                                                                </th>
                                                                <th className="px-4 py-2.5">
                                                                    Due Date
                                                                </th>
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
                                                                            className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                                                                        >
                                                                            {project.name}
                                                                        </Link>
                                                                        {project.deal && (
                                                                            <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                                                Deal:{' '}
                                                                                {project.deal.title}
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
                                                                            priority={
                                                                                project.priority
                                                                            }
                                                                        />
                                                                    </td>
                                                                    <td className="px-4 py-3 tabular-nums text-[var(--crm-text)]">
                                                                        {project.completed_tasks_count ??
                                                                            0}{' '}
                                                                        /{' '}
                                                                        {project.tasks_count ?? 0}
                                                                    </td>
                                                                    <td className="px-4 py-3 text-right font-medium tabular-nums text-[var(--crm-text)]">
                                                                        {formatMoney(
                                                                            project.budget,
                                                                            defaultCurrency,
                                                                        )}
                                                                    </td>
                                                                    <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                                        {formatShortDate(
                                                                            project.due_date,
                                                                        )}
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

                                    {/* TASKS */}
                                    {workSubTab === 'tasks' && (
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
                                            <SectionHeader
                                                icon={
                                                    <CheckSquare className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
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
                                                    <table className="w-full text-left text-[13.5px]">
                                                        <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                                            <tr>
                                                                <th className="px-4 py-2.5">Task</th>
                                                                <th className="px-4 py-2.5">
                                                                    Project
                                                                </th>
                                                                <th className="px-4 py-2.5">
                                                                    Priority
                                                                </th>
                                                                <th className="px-4 py-2.5">Status</th>
                                                                <th className="px-4 py-2.5">
                                                                    Assignee
                                                                </th>
                                                                <th className="px-4 py-2.5">
                                                                    Due Date
                                                                </th>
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
                                                                            <div className="text-[12px] text-emerald-600 dark:text-emerald-400">
                                                                                {
                                                                                    task.milestone
                                                                                        .title
                                                                                }
                                                                            </div>
                                                                        )}
                                                                    </td>
                                                                    <td className="px-4 py-3">
                                                                        {task.project ? (
                                                                            <Link
                                                                                href={`/projects/${task.project.id}`}
                                                                                className="font-medium text-emerald-600 hover:underline dark:text-emerald-400"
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
                                                                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[13px] text-[var(--crm-text)] focus:border-emerald-600 focus:outline-none"
                                                                            >
                                                                                {TASK_STATUS_OPTIONS.map(
                                                                                    (opt) => (
                                                                                        <option
                                                                                            key={
                                                                                                opt.value
                                                                                            }
                                                                                            value={
                                                                                                opt.value
                                                                                            }
                                                                                        >
                                                                                            {
                                                                                                opt.label
                                                                                            }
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
                                                                        {task.assignee?.name ||
                                                                            'Unassigned'}
                                                                    </td>
                                                                    <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                                        {formatShortDate(
                                                                            task.due_date,
                                                                        )}
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* TICKETS */}
                                    {workSubTab === 'tickets' && (
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
                                            <SectionHeader
                                                icon={
                                                    <LifeBuoy className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                                }
                                                title="Support Tickets"
                                                count={tickets.length}
                                                action={
                                                    canMutate && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setActiveModal('ticket')}
                                                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-emerald-700"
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
                                                    <table className="w-full text-left text-[13.5px]">
                                                        <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                                                            <tr>
                                                                <th className="px-4 py-2.5">Ticket</th>
                                                                <th className="px-4 py-2.5">
                                                                    Subject
                                                                </th>
                                                                <th className="px-4 py-2.5">Status</th>
                                                                <th className="px-4 py-2.5">
                                                                    Priority
                                                                </th>
                                                                <th className="px-4 py-2.5">
                                                                    Contact
                                                                </th>
                                                                <th className="px-4 py-2.5">
                                                                    Assignee
                                                                </th>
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
                                                                            className="text-emerald-600 hover:underline dark:text-emerald-400"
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
                                                                                <span className="ml-2 font-semibold text-rose-600 dark:text-rose-400">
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
                                                                            {formatLabel(
                                                                                ticket.status,
                                                                            )}
                                                                        </Badge>
                                                                    </td>
                                                                    <td className="px-4 py-3">
                                                                        <PriorityBadge
                                                                            priority={
                                                                                ticket.priority
                                                                            }
                                                                        />
                                                                    </td>
                                                                    <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                                        {ticket.contact?.name ||
                                                                            '—'}
                                                                    </td>
                                                                    <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                                        {ticket.assignee?.name ||
                                                                            'Unassigned'}
                                                                    </td>
                                                                    <td className="px-4 py-3 text-right">
                                                                        <Link
                                                                            href={`/tickets/${ticket.id}`}
                                                                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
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

                                </div>
                            )}

                            {/* 6. FILES & VAULT */}
                            {activeTab === 'files_vault' && (
                                <div className="space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                                        <div className="flex items-center gap-1.5">
                                            {(
                                                [
                                                    {
                                                        key: 'files',
                                                        label: 'Files',
                                                        count: files.length,
                                                    },
                                                    {
                                                        key: 'vault',
                                                        label: 'Company Vault',
                                                        count: vaultItems.length,
                                                    },
                                                ] as Array<{
                                                    key: FilesSubTab;
                                                    label: string;
                                                    count: number;
                                                }>
                                            ).map((sub) => (
                                                <button
                                                    key={sub.key}
                                                    type="button"
                                                    onClick={() => {
                                                        setFilesSubTab(sub.key);
                                                        syncTabToUrl(sub.key);
                                                    }}
                                                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-medium transition ${
                                                        filesSubTab === sub.key
                                                            ? 'bg-emerald-600 text-white'
                                                            : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                                    }`}
                                                >
                                                    <span>{sub.label}</span>
                                                    <span
                                                        className={`rounded-full px-1.5 py-0.2 text-[10.5px] tabular-nums ${
                                                            filesSubTab === sub.key
                                                                ? 'bg-white/20 text-white'
                                                                : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)]'
                                                        }`}
                                                    >
                                                        {sub.count}
                                                    </span>
                                                </button>
                                            ))}
                                        </div>

                                        {canMutate && filesSubTab === 'files' && (
                                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]">
                                                <Upload className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                                Quick Upload
                                                <input
                                                    type="file"
                                                    className="hidden"
                                                    onChange={(e) =>
                                                        handleQuickFileUpload(e.target.files)
                                                    }
                                                />
                                            </label>
                                        )}
                                    </div>

                                    {filesSubTab === 'files' && (
                                        <FilesPanel
                                            files={files}
                                            attachableType="company"
                                            attachableId={company.id}
                                            canEdit={canMutate}
                                        />
                                    )}

                                    {filesSubTab === 'vault' && (
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
                                            <SectionHeader
                                                icon={
                                                    <Lock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                                }
                                                title="Encrypted Customer Vault"
                                                count={vaultItems.length}
                                                action={
                                                    canMutate && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setActiveModal('vault')}
                                                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-emerald-700"
                                                        >
                                                            <Plus className="h-3.5 w-3.5" />
                                                            Add Vault Entry
                                                        </button>
                                                    )
                                                }
                                            />

                                            {vaultError && (
                                                <div className="border-b border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-[13px] text-rose-700 dark:text-rose-300">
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
                                                                        <KeyRound className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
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
                                                                                    className="inline-flex items-center gap-1 text-emerald-600 hover:underline dark:text-emerald-400"
                                                                                >
                                                                                    {item.host_url}
                                                                                    <ExternalLink className="h-3 w-3" />
                                                                                </a>
                                                                            ) : (
                                                                                <span>
                                                                                    {item.host_url}
                                                                                </span>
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
                                                                                {copiedVaultId ===
                                                                                item.id ? (
                                                                                    <>
                                                                                        <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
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
                                                                            disabled={
                                                                                revealingId ===
                                                                                item.id
                                                                            }
                                                                            onClick={() =>
                                                                                handleRevealVault(
                                                                                    item.id,
                                                                                )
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
                                                                                    <Eye className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                                                                    {revealingId ===
                                                                                    item.id
                                                                                        ? 'Decrypting...'
                                                                                        : 'Reveal'}
                                                                                </>
                                                                            )}
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                handleDeleteVault(
                                                                                    item.id,
                                                                                )
                                                                            }
                                                                            title="Delete vault entry"
                                                                            className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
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
                            )}
                        </div>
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
                                onChange={(e) => editForm.setData('website', e.target.value)}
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
                                onChange={(e) => editForm.setData('industry', e.target.value)}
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
                                onChange={(e) => editForm.setData('address', e.target.value)}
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
                                    onChange={(e) => editForm.setData('city', e.target.value)}
                                    placeholder="Dubai"
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>State / Emirate</label>
                                <input
                                    type="text"
                                    value={editForm.data.state}
                                    onChange={(e) => editForm.setData('state', e.target.value)}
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
                                    onChange={(e) => editForm.setData('country', e.target.value)}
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
                                    onChange={(e) => editForm.setData('location', e.target.value)}
                                    placeholder="Dubai, UAE"
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Tax ID / VAT / TRN</label>
                                <input
                                    type="text"
                                    value={editForm.data.tax_id}
                                    onChange={(e) => editForm.setData('tax_id', e.target.value)}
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
                                onChange={(e) => editForm.setData('linkedin_url', e.target.value)}
                                placeholder="https://linkedin.com/company/codearena"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Company Overview / Notes</label>
                            <input
                                type="text"
                                value={editForm.data.description}
                                onChange={(e) => editForm.setData('description', e.target.value)}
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
                            className="rounded-lg bg-emerald-600 px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-emerald-700"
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
                    Delete <strong className="text-[var(--crm-text)]">{company.name}</strong>? This
                    cannot be undone.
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
                        className="rounded-lg bg-rose-600 px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-rose-700"
                    >
                        Delete
                    </button>
                </div>
            </Modal>
        </AppLayout>
    );
}

function InlineInfoRow({
    icon,
    label,
    value,
    editor,
    editing,
    canMutate,
    saving,
    onStartEdit,
    onSave,
    onCancel,
}: {
    icon: React.ReactNode;
    label: string;
    value: React.ReactNode;
    editor: React.ReactNode;
    editing: boolean;
    canMutate: boolean;
    saving: boolean;
    onStartEdit: () => void;
    onSave: () => void;
    onCancel: () => void;
}) {
    return (
        <div
            onDoubleClick={onStartEdit}
            className={`group flex items-start gap-2.5 rounded-lg transition ${
                editing ? 'bg-[var(--crm-surface-muted)]/70 p-2 -mx-2' : ''
            }`}
        >
            <span className="mt-0.5 shrink-0">{icon}</span>
            <div className="min-w-0 flex-1">
                <div className="text-[11px] text-[var(--crm-text-muted)]">{label}</div>
                <div className="mt-0.5">{editing ? editor : value}</div>
            </div>
            {canMutate &&
                (editing ? (
                    <div className="mt-4 flex shrink-0 items-center gap-0.5">
                        <button
                            type="button"
                            onClick={onSave}
                            disabled={saving}
                            className="rounded p-1 text-emerald-600 hover:bg-[var(--crm-surface)] dark:text-emerald-400"
                            title="Save"
                        >
                            <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={onCancel}
                            disabled={saving}
                            className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] hover:text-rose-600"
                            title="Cancel"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={onStartEdit}
                        className="rounded p-1 text-[var(--crm-text-muted)] opacity-0 transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] group-hover:opacity-100 focus:opacity-100"
                        title={`Edit ${label}`}
                    >
                        <Edit2 className="h-3 w-3" />
                    </button>
                ))}
        </div>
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
                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">{title}</h3>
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
