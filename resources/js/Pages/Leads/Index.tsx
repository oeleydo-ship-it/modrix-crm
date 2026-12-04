import React, { useMemo, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    Briefcase,
    Building2,
    CheckCircle2,
    Download,
    Edit2,
    FolderPlus,
    Kanban,
    KeyRound,
    List,
    Mail,
    Megaphone,
    MessageSquarePlus,
    Phone,
    Plus,
    Search,
    Send,
    Sparkles,
    Trash2,
    UserCheck,
    UserPlus,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge, { LeadStatusBadge } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import SplitActionImportButton from '@/Components/SplitActionImportButton';
import {
    AssignContactGroupModal,
    SendMarketingEmailModal,
    type EmailTemplateOption,
} from '@/Components/EmailMarketing/BulkMarketingModals';
import type { ContactListRecord } from '@/types/emailMarketing';
import type {
    Company,
    Contact,
    LeadStatus,
    PageProps,
    User,
} from '@/types';

interface PaginatedLeads {
    data: Contact[];
    current_page?: number;
    last_page?: number;
    total?: number;
    links?: Array<{ url: string | null; label: string; active: boolean }>;
}

interface LeadsKpis {
    totalLeads: number;
    newLeads: number;
    qualifiedLeads: number;
    pipelineEstimate: number;
    convertedCustomers: number;
}

interface LeadsIndexProps {
    leads: Contact[] | PaginatedLeads;
    kpis: LeadsKpis;
    companies?: Array<Pick<Company, 'id' | 'name' | 'domain' | 'industry'>>;
    members?: User[];
    contactLists?: ContactListRecord[];
    emailTemplates?: EmailTemplateOption[];
    filters?: {
        search?: string;
        lead_status?: string;
        source?: string;
        owner_id?: string;
        list_id?: string | number;
    };
}

const LEAD_STAGE_TABS: Array<{ key: string; label: string }> = [
    { key: '', label: 'All Leads' },
    { key: 'new', label: 'New (Unconfirmed)' },
    { key: 'contacted', label: 'Contacted' },
    { key: 'qualified', label: 'Qualified (Ready for Deal)' },
    { key: 'churned', label: 'Disqualified' },
];

const SOURCE_OPTIONS = [
    { value: 'manual', label: 'Manual Entry' },
    { value: 'web_form', label: 'Web Lead Form' },
    { value: 'outbound', label: 'Outbound Prospecting' },
    { value: 'referral', label: 'Customer Referral' },
    { value: 'linkedin', label: 'LinkedIn / Social' },
    { value: 'partner', label: 'Partner Channel' },
    { value: 'import', label: 'CSV Import' },
];

const formatCurrency = (value: number | string | null | undefined) => {
    const num = Number(value ?? 0);
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(Number.isNaN(num) ? 0 : num);
};

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass = 'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

export default function LeadsIndex({
    leads,
    kpis = {
        totalLeads: 0,
        newLeads: 0,
        qualifiedLeads: 0,
        pipelineEstimate: 0,
        convertedCustomers: 0,
    },
    companies = [],
    members = [],
    contactLists = [],
    emailTemplates = [],
    filters = {},
}: LeadsIndexProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const leadList: Contact[] = Array.isArray(leads) ? leads : (leads?.data ?? []);
    const pagination = Array.isArray(leads) ? null : leads;

    const [search, setSearch] = useState(filters.search ?? '');
    const [stageFilter, setStageFilter] = useState(filters.lead_status ?? '');
    const [sourceFilter, setSourceFilter] = useState(filters.source ?? '');
    const [listFilter, setListFilter] = useState(
        filters.list_id ? String(filters.list_id) : '',
    );
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [emailModalOpen, setEmailModalOpen] = useState(false);
    const [groupModalOpen, setGroupModalOpen] = useState(false);

    // Create / Edit Lead Modal
    const [modalOpen, setModalOpen] = useState(false);
    const [editingLead, setEditingLead] = useState<Contact | null>(null);
    const [deletingLead, setDeletingLead] = useState<Contact | null>(null);

    const leadForm = useForm({
        name: '',
        email: '',
        phone: '',
        role_title: '',
        company_name: '',
        company_id: '',
        owner_id: '',
        lead_status: 'new' as LeadStatus,
        lead_score: '60',
        source: 'manual',
        estimated_value: '',
        tags_text: '',
        notes: '',
        contact_list_ids: [] as number[],
    });

    // Convert Lead -> Customer Contact + Company + Deal Modal
    const [convertingLead, setConvertingLead] = useState<Contact | null>(null);
    const [companyMode, setCompanyMode] = useState<'create' | 'existing' | 'none'>('create');
    const [convertCompanyId, setConvertCompanyId] = useState('');
    const [convertCompanyName, setConvertCompanyName] = useState('');
    const [convertCompanyDomain, setConvertCompanyDomain] = useState('');
    const [convertCompanyIndustry, setConvertCompanyIndustry] = useState('');
    const [convertCompanyAddress, setConvertCompanyAddress] = useState('');
    const [convertCompanyCity, setConvertCompanyCity] = useState('');
    const [convertCompanyCountry, setConvertCompanyCountry] = useState('');
    const [createDeal, setCreateDeal] = useState(true);
    const [dealTitle, setDealTitle] = useState('');
    const [dealValue, setDealValue] = useState('25000');
    const [dealStage, setDealStage] = useState('qualified');
    const [expectedCloseDate, setExpectedCloseDate] = useState(
        new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    );
    const [enablePortal, setEnablePortal] = useState(false);
    const [portalPassword, setPortalPassword] = useState('');
    const [converting, setConverting] = useState(false);

    // View mode & Quick Activity Modal
    const [viewMode, setViewMode] = useState<'table' | 'board'>('table');
    const [activityLead, setActivityLead] = useState<Contact | null>(null);
    const [activityType, setActivityType] = useState<'call' | 'note' | 'meeting'>('call');
    const [activitySubject, setActivitySubject] = useState('');
    const [activityBody, setActivityBody] = useState('');
    const [activitySaving, setActivitySaving] = useState(false);

    const handleQuickStage = (leadId: number, nextStatus: string) => {
        router.patch(
            `/leads/${leadId}/stage`,
            { lead_status: nextStatus },
            { preserveScroll: true },
        );
    };

    const handleBulkLeadAction = (
        action: 'stage' | 'assign_owner' | 'delete',
        extra: { lead_status?: string; owner_id?: string | number | null } = {},
    ) => {
        if (selectedIds.length === 0) return;
        router.post(
            '/leads/bulk-action',
            { ids: selectedIds, action, ...extra },
            {
                preserveScroll: true,
                onSuccess: () => setSelectedIds([]),
            },
        );
    };

    const handleQuickActivitySubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!activityLead || !activitySubject.trim()) return;
        setActivitySaving(true);
        router.post(
            `/leads/${activityLead.id}/quick-activity`,
            {
                type: activityType,
                subject: activitySubject.trim(),
                body: activityBody.trim(),
                advance_to_contacted: true,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setActivityLead(null);
                    setActivitySubject('');
                    setActivityBody('');
                },
                onFinish: () => setActivitySaving(false),
            },
        );
    };

    const displayedLeads = useMemo(() => {
        const q = search.trim().toLowerCase();
        return leadList.filter((l) => {
            if (stageFilter && l.lead_status !== stageFilter) return false;
            if (sourceFilter && (l.source ?? 'manual') !== sourceFilter) return false;
            if (listFilter) {
                const lid = Number(listFilter);
                if (!(l.contact_lists ?? []).some((list) => list.id === lid)) {
                    return false;
                }
            }
            if (q) {
                const hay = [
                    l.name,
                    l.email ?? '',
                    l.phone ?? '',
                    l.role_title ?? '',
                    l.company_name ?? '',
                    l.company?.name ?? '',
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [leadList, search, stageFilter, sourceFilter, listFilter]);

    const toggleSelectLead = (id: number) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
        );
    };

    const toggleSelectAllDisplayed = () => {
        const visibleIds = displayedLeads.map((l) => l.id);
        const allSelected =
            visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
        if (allSelected) {
            setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
        } else {
            setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
        }
    };

    const selectedLeadsPreview = useMemo(
        () =>
            leadList
                .filter((l) => selectedIds.includes(l.id))
                .map((l) => ({ id: l.id, name: l.name, email: l.email })),
        [leadList, selectedIds],
    );

    const openCreateModal = () => {
        setEditingLead(null);
        leadForm.setData({
            name: '',
            email: '',
            phone: '',
            role_title: '',
            company_name: '',
            company_id: '',
            owner_id: '',
            lead_status: 'new',
            lead_score: '60',
            source: 'manual',
            estimated_value: '',
            tags_text: '',
            notes: '',
            contact_list_ids: [],
        });
        setModalOpen(true);
    };

    const openEditModal = (lead: Contact) => {
        setEditingLead(lead);
        leadForm.setData({
            name: lead.name ?? '',
            email: lead.email ?? '',
            phone: lead.phone ?? '',
            role_title: lead.role_title ?? '',
            company_name: lead.company_name ?? lead.company?.name ?? '',
            company_id: lead.company_id ? String(lead.company_id) : '',
            owner_id: lead.owner_id ? String(lead.owner_id) : '',
            lead_status: lead.lead_status ?? 'new',
            lead_score: String(lead.lead_score ?? 60),
            source: lead.source ?? 'manual',
            estimated_value:
                lead.estimated_value !== null && lead.estimated_value !== undefined
                    ? String(lead.estimated_value)
                    : '',
            tags_text: (lead.tags ?? []).join(', '),
            notes: lead.notes ?? '',
            contact_list_ids: (lead.contact_lists ?? []).map((list) => list.id),
        });
        setModalOpen(true);
    };

    const openConvertModal = (lead: Contact) => {
        setConvertingLead(lead);
        const inferredDomain =
            lead.email && lead.email.includes('@')
                ? lead.email.split('@')[1].toLowerCase()
                : '';
        const isGenericDomain = [
            'gmail.com',
            'yahoo.com',
            'outlook.com',
            'hotmail.com',
            'icloud.com',
        ].includes(inferredDomain);

        if (lead.company_id) {
            setCompanyMode('existing');
            setConvertCompanyId(String(lead.company_id));
            setConvertCompanyName(lead.company?.name ?? '');
        } else {
            setCompanyMode('create');
            setConvertCompanyId('');
            setConvertCompanyName(
                lead.company_name || `${lead.name} Organization`,
            );
        }

        setConvertCompanyDomain(
            lead.company?.domain || (!isGenericDomain ? inferredDomain : ''),
        );
        setConvertCompanyIndustry(lead.company?.industry ?? 'SaaS / Technology');
        setConvertCompanyAddress('');
        setConvertCompanyCity('');
        setConvertCompanyCountry('');

        setCreateDeal(true);
        const companyLabel =
            lead.company?.name || lead.company_name || lead.name;
        setDealTitle(`${companyLabel} — Commercial Expansion`);
        setDealValue(
            lead.estimated_value && Number(lead.estimated_value) > 0
                ? String(lead.estimated_value)
                : '25000',
        );
        setDealStage('qualified');
        setEnablePortal(false);
        setPortalPassword('');
    };

    const handleLeadSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const tags = leadForm.data.tags_text
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);

        const payload = {
            name: leadForm.data.name,
            email: leadForm.data.email || null,
            phone: leadForm.data.phone || null,
            role_title: leadForm.data.role_title || null,
            company_name: leadForm.data.company_name || null,
            company_id: leadForm.data.company_id
                ? Number(leadForm.data.company_id)
                : null,
            owner_id: leadForm.data.owner_id
                ? Number(leadForm.data.owner_id)
                : null,
            lead_status: leadForm.data.lead_status,
            lead_score: Number(leadForm.data.lead_score || 50),
            source: leadForm.data.source || 'manual',
            estimated_value: leadForm.data.estimated_value
                ? Number(leadForm.data.estimated_value)
                : null,
            tags,
            notes: leadForm.data.notes || null,
            contact_list_ids: leadForm.data.contact_list_ids,
        };

        if (editingLead) {
            router.put(`/contacts/${editingLead.id}`, payload, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        } else {
            router.post('/leads', payload, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        }
    };

    const handleConvertSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!convertingLead) return;
        setConverting(true);

        router.post(
            `/leads/${convertingLead.id}/convert`,
            {
                company_mode: companyMode,
                company_id:
                    companyMode === 'existing' && convertCompanyId
                        ? Number(convertCompanyId)
                        : null,
                company_name:
                    companyMode === 'create' ? convertCompanyName.trim() : null,
                company_domain:
                    companyMode === 'create' ? convertCompanyDomain.trim() || null : null,
                company_industry:
                    companyMode === 'create'
                        ? convertCompanyIndustry.trim() || null
                        : null,
                company_address:
                    companyMode === 'create'
                        ? convertCompanyAddress.trim() || null
                        : null,
                company_city:
                    companyMode === 'create' ? convertCompanyCity.trim() || null : null,
                company_country:
                    companyMode === 'create'
                        ? convertCompanyCountry.trim() || null
                        : null,
                create_deal: createDeal,
                deal_title: createDeal ? dealTitle.trim() : null,
                deal_value: createDeal ? Number(dealValue || 0) : null,
                deal_stage: createDeal ? dealStage : null,
                expected_close_date: createDeal ? expectedCloseDate || null : null,
                enable_portal: enablePortal,
                portal_password: portalPassword.trim() || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => setConvertingLead(null),
                onFinish: () => setConverting(false),
            },
        );
    };

    const handleDeleteLead = () => {
        if (!deletingLead) return;
        router.delete(`/contacts/${deletingLead.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeletingLead(null),
        });
    };

    return (
        <AppLayout
            title="Leads Management"
            subtitle="Qualify inbound prospects before converting them into Customer Contacts wired to Companies & Deals."
            headerIcon={<UserPlus className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href="/email-marketing"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Megaphone className="h-4 w-4 text-[var(--crm-accent)]" />
                        Email Marketing
                    </Link>
                    <Link
                        href="/contacts?view=customers"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Users className="h-4 w-4 text-[var(--crm-accent)]" />
                        Customer Contacts ({kpis.convertedCustomers})
                    </Link>
                    <a
                        href="/leads/export.csv"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Download className="h-4 w-4 text-[var(--crm-text-muted)]" />
                        Export CSV
                    </a>
                    {canMutate && (
                        <SplitActionImportButton
                            entity="leads"
                            primaryLabel="New Lead"
                            onPrimaryClick={openCreateModal}
                            heightClass="h-9"
                        />
                    )}
                </div>
            }
        >
            <div className="space-y-4">
                {/* KPI Strip */}
                <div className="polaris-card grid grid-cols-2 divide-y divide-[var(--crm-border)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3.5">
                        <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Unconfirmed Leads
                        </div>
                        <div className="mt-1 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.totalLeads}
                        </div>
                    </div>

                    <div className="px-4 py-3.5">
                        <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            New / Uncontacted
                        </div>
                        <div className="mt-1 text-[17px] font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                            {kpis.newLeads}
                        </div>
                    </div>

                    <div className="px-4 py-3.5">
                        <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Qualified (Ready for Deal)
                        </div>
                        <div className="mt-1 flex items-baseline gap-2">
                            <span className="text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-400">
                                {kpis.qualifiedLeads}
                            </span>
                            <span className="text-[12px] text-[var(--crm-text-muted)]">
                                ({formatCurrency(kpis.pipelineEstimate)} est.)
                            </span>
                        </div>
                    </div>

                    <div className="px-4 py-3.5">
                        <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Converted Customers
                        </div>
                        <div className="mt-1 flex items-center justify-between">
                            <span className="text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                                {kpis.convertedCustomers}
                            </span>
                            <Link
                                href="/contacts?view=customers"
                                className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--crm-accent)] hover:underline"
                            >
                                View Customers
                                <ArrowRight className="h-3 w-3" />
                            </Link>
                        </div>
                    </div>
                </div>

                {/* Filter Bar & Table */}
                <div className="polaris-card overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--crm-border)] px-3.5 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                            {LEAD_STAGE_TABS.map((tab) => {
                                const active = stageFilter === tab.key;
                                return (
                                    <button
                                        key={tab.key || 'all'}
                                        type="button"
                                        onClick={() => setStageFilter(tab.key)}
                                        className={`rounded-lg px-2.5 py-1 text-[13px] font-medium transition ${
                                            active
                                                ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <select
                                value={listFilter}
                                onChange={(e) => setListFilter(e.target.value)}
                                aria-label="Filter by contact group or list"
                                className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="">All Groups / Lists</option>
                                {contactLists.map((list) => (
                                    <option key={list.id} value={list.id}>
                                        {list.name} ({list.contacts_count ?? 0})
                                    </option>
                                ))}
                            </select>

                            <select
                                value={sourceFilter}
                                onChange={(e) => setSourceFilter(e.target.value)}
                                className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="">All Sources</option>
                                {SOURCE_OPTIONS.map((s) => (
                                    <option key={s.value} value={s.value}>
                                        {s.label}
                                    </option>
                                ))}
                            </select>

                            <div className="relative w-full sm:w-60">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search leads, companies, email..."
                                    className="h-8 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-8 pr-3 text-[13px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                />
                            </div>

                            <div className="inline-flex h-8 items-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                                <button
                                    type="button"
                                    onClick={() => setViewMode('table')}
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium transition ${
                                        viewMode === 'table'
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    <List className="h-3.5 w-3.5" />
                                    Table
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewMode('board')}
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium transition ${
                                        viewMode === 'board'
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    <Kanban className="h-3.5 w-3.5" />
                                    Board
                                </button>
                            </div>
                        </div>
                    </div>

                    {canMutate && selectedIds.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-4 py-2">
                            <span className="text-[13px] font-medium text-[var(--crm-text)]">
                                {selectedIds.length} lead{selectedIds.length === 1 ? '' : 's'} selected
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                                <select
                                    defaultValue=""
                                    onChange={(e) => {
                                        if (e.target.value) {
                                            handleBulkLeadAction('stage', {
                                                lead_status: e.target.value,
                                            });
                                            e.target.value = '';
                                        }
                                    }}
                                    className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] text-[var(--crm-text)]"
                                >
                                    <option value="">Move Stage...</option>
                                    <option value="new">New</option>
                                    <option value="contacted">Contacted</option>
                                    <option value="qualified">Qualified</option>
                                    <option value="churned">Disqualified</option>
                                </select>
                                <select
                                    defaultValue=""
                                    onChange={(e) => {
                                        if (e.target.value) {
                                            handleBulkLeadAction('assign_owner', {
                                                owner_id: Number(e.target.value),
                                            });
                                            e.target.value = '';
                                        }
                                    }}
                                    className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] text-[var(--crm-text)]"
                                >
                                    <option value="">Assign Owner...</option>
                                    {members.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.name}
                                        </option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    onClick={() => setGroupModalOpen(true)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <FolderPlus className="h-3.5 w-3.5" />
                                    Add to Group / List
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setEmailModalOpen(true)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-95"
                                >
                                    <Send className="h-3.5 w-3.5" />
                                    Send Marketing Email
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleBulkLeadAction('delete')}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[12px] font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Delete
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSelectedIds([])}
                                    className="text-[12px] text-[var(--crm-text-muted)] hover:underline"
                                >
                                    Clear
                                </button>
                            </div>
                        </div>
                    )}

                    {viewMode === 'board' ? (
                        <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-4">
                            {[
                                { key: 'new', label: 'New / Uncontacted' },
                                { key: 'contacted', label: 'Contacted' },
                                { key: 'qualified', label: 'Qualified (Ready)' },
                                { key: 'churned', label: 'Disqualified' },
                            ].map((col) => {
                                const colLeads = displayedLeads.filter(
                                    (l) => l.lead_status === col.key,
                                );
                                return (
                                    <div
                                        key={col.key}
                                        className="flex flex-col rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3"
                                    >
                                        <div className="mb-3 flex items-center justify-between">
                                            <span className="text-[12.5px] font-semibold text-[var(--crm-text)]">
                                                {col.label}
                                            </span>
                                            <Badge variant="neutral" size="sm">
                                                {colLeads.length}
                                            </Badge>
                                        </div>
                                        <div className="space-y-2.5">
                                            {colLeads.length === 0 ? (
                                                <div className="rounded-lg border border-dashed border-[var(--crm-border)] py-6 text-center text-[12px] text-[var(--crm-text-muted)]">
                                                    No leads
                                                </div>
                                            ) : (
                                                colLeads.map((lead) => (
                                                    <div
                                                        key={lead.id}
                                                        className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3 shadow-xs"
                                                    >
                                                        <div className="flex items-start justify-between gap-2">
                                                            <Link
                                                                href={`/contacts/${lead.id}`}
                                                                className="text-[13.5px] font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                            >
                                                                {lead.name}
                                                            </Link>
                                                            <span className="text-[12px] font-semibold tabular-nums text-[var(--crm-text)]">
                                                                {formatCurrency(lead.estimated_value)}
                                                            </span>
                                                        </div>
                                                        <div className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                                            {lead.company?.name || lead.company_name || lead.role_title || lead.email || '—'}
                                                        </div>
                                                        <div className="mt-2.5 flex items-center justify-between gap-2">
                                                            <select
                                                                value={lead.lead_status}
                                                                onChange={(e) =>
                                                                    handleQuickStage(
                                                                        lead.id,
                                                                        e.target.value,
                                                                    )
                                                                }
                                                                className="h-7 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[11px] font-medium text-[var(--crm-text)]"
                                                            >
                                                                <option value="new">New</option>
                                                                <option value="contacted">Contacted</option>
                                                                <option value="qualified">Qualified</option>
                                                                <option value="churned">Disqualified</option>
                                                            </select>
                                                            {canMutate && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openConvertModal(lead)}
                                                                    className="inline-flex h-7 items-center gap-1 rounded-md bg-[var(--crm-primary)] px-2 text-[11px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                                                >
                                                                    <UserCheck className="h-3 w-3" />
                                                                    Convert
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-[14px]">
                            <thead>
                                <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                    {canMutate && (
                                        <th className="w-10 px-3 py-2.5 pl-4">
                                            <input
                                                type="checkbox"
                                                checked={
                                                    displayedLeads.length > 0 &&
                                                    displayedLeads.every((l) =>
                                                        selectedIds.includes(l.id),
                                                    )
                                                }
                                                onChange={toggleSelectAllDisplayed}
                                                aria-label="Select all leads"
                                            />
                                        </th>
                                    )}
                                    <th className="px-4 py-2.5">Lead</th>
                                    <th className="px-4 py-2.5">Prospect Company</th>
                                    <th className="px-4 py-2.5">Stage &amp; Source</th>
                                    <th className="px-4 py-2.5 text-right">Est. Value</th>
                                    <th className="px-4 py-2.5">Score</th>
                                    <th className="px-4 py-2.5">Owner</th>
                                    <th className="px-4 py-2.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--crm-border)]">
                                {displayedLeads.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={canMutate ? 8 : 7}
                                            className="px-4 py-12 text-center text-[14px] text-[var(--crm-text-muted)]"
                                        >
                                            No unconfirmed leads match your filters.
                                        </td>
                                    </tr>
                                ) : (
                                    displayedLeads.map((lead) => {
                                        const score = Math.max(
                                            0,
                                            Math.min(100, lead.lead_score ?? 50),
                                        );
                                        return (
                                            <tr
                                                key={lead.id}
                                                className="transition hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                {canMutate && (
                                                    <td className="px-3 py-3 pl-4">
                                                        <input
                                                            type="checkbox"
                                                            checked={selectedIds.includes(lead.id)}
                                                            onChange={() => toggleSelectLead(lead.id)}
                                                            aria-label={`Select ${lead.name}`}
                                                        />
                                                    </td>
                                                )}
                                                <td className="px-4 py-3">
                                                    <Link
                                                        href={`/contacts/${lead.id}`}
                                                        className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                    >
                                                        {lead.name}
                                                    </Link>
                                                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-[var(--crm-text-muted)]">
                                                        {lead.role_title && (
                                                            <span>{lead.role_title}</span>
                                                        )}
                                                        {lead.email && (
                                                            <span className="inline-flex items-center gap-1">
                                                                <Mail className="h-3 w-3" />
                                                                {lead.email}
                                                            </span>
                                                        )}
                                                        {lead.phone && (
                                                            <span className="inline-flex items-center gap-1">
                                                                <Phone className="h-3 w-3" />
                                                                {lead.phone}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {(lead.contact_lists ?? []).length > 0 && (
                                                        <div className="mt-1 flex flex-wrap gap-1">
                                                            {(lead.contact_lists ?? []).map((list) => (
                                                                <span
                                                                    key={`list-${list.id}`}
                                                                    className="inline-flex items-center gap-1 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text)]"
                                                                >
                                                                    <span
                                                                        className="h-1.5 w-1.5 rounded-full"
                                                                        style={{
                                                                            backgroundColor:
                                                                                list.color || '#008060',
                                                                        }}
                                                                    />
                                                                    {list.name}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </td>

                                                <td className="px-4 py-3">
                                                    {lead.company ? (
                                                        <Link
                                                            href={`/companies/${lead.company.id}`}
                                                            className="inline-flex items-center gap-1.5 font-medium text-[var(--crm-accent)] hover:underline"
                                                        >
                                                            <Building2 className="h-3.5 w-3.5" />
                                                            {lead.company.name}
                                                        </Link>
                                                    ) : lead.company_name ? (
                                                        <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--crm-text)]">
                                                            <Building2 className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                            {lead.company_name}
                                                            <Badge variant="amber" size="sm">
                                                                Unlinked
                                                            </Badge>
                                                        </span>
                                                    ) : (
                                                        <span className="text-[13px] text-[var(--crm-text-muted)]">
                                                            —
                                                        </span>
                                                    )}
                                                </td>

                                                <td className="px-4 py-3">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <LeadStatusBadge
                                                            status={lead.lead_status}
                                                        />
                                                        {lead.source && (
                                                            <Badge variant="neutral" size="sm">
                                                                {lead.source.replace(/_/g, ' ')}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </td>

                                                <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                    {lead.estimated_value
                                                        ? formatCurrency(lead.estimated_value)
                                                        : '—'}
                                                </td>

                                                <td className="px-4 py-3">
                                                    <div className="flex items-center gap-2">
                                                        <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                                            <div
                                                                className="h-full rounded-full bg-[var(--crm-accent)]"
                                                                style={{
                                                                    width: `${score}%`,
                                                                }}
                                                            />
                                                        </div>
                                                        <span className="text-[12px] font-semibold tabular-nums text-[var(--crm-text)]">
                                                            {score}
                                                        </span>
                                                    </div>
                                                </td>

                                                <td className="px-4 py-3 text-[13px] text-[var(--crm-text-muted)]">
                                                    {lead.owner?.name ?? '—'}
                                                </td>

                                                <td className="px-4 py-3 text-right">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        {canMutate && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setActivityLead(lead);
                                                                    setActivityType('call');
                                                                    setActivitySubject(`Follow-up call with ${lead.name}`);
                                                                    setActivityBody('');
                                                                }}
                                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-accent)]"
                                                                title="Log Call / Note"
                                                            >
                                                                <MessageSquarePlus className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                        {canMutate && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    openConvertModal(lead)
                                                                }
                                                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-2.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                                                title="Convert Lead to Customer Contact + Wire Company & Deal"
                                                            >
                                                                <UserCheck className="h-3.5 w-3.5" />
                                                                Convert
                                                            </button>
                                                        )}
                                                        {canMutate && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    openEditModal(lead)
                                                                }
                                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                title="Edit lead"
                                                            >
                                                                <Edit2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                        {canMutate && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setDeletingLead(lead)
                                                                }
                                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-rose-500/10 hover:text-[#8E1F0B]"
                                                                title="Delete lead"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                    )}
                </div>
            </div>

            {/* Convert Lead to Customer Contact + Company + Deal Modal */}
            <Modal
                open={Boolean(convertingLead)}
                onClose={() => setConvertingLead(null)}
                title={
                    convertingLead
                        ? `Convert Lead to Customer — ${convertingLead.name}`
                        : 'Convert Lead'
                }
                subtitle="Promote this lead to a confirmed Customer Contact, wire their Company account, and open a Deal."
                maxWidth="xl"
            >
                <form onSubmit={handleConvertSubmit} className="space-y-4">
                    {/* 1. Wire Company */}
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-[var(--crm-text)]">
                                <Building2 className="h-4 w-4 text-[var(--crm-accent)]" />
                                1. Wire Company Account
                            </span>
                            <div className="inline-flex rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5 text-[12px]">
                                <button
                                    type="button"
                                    onClick={() => setCompanyMode('create')}
                                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                                        companyMode === 'create'
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'text-[var(--crm-text-muted)]'
                                    }`}
                                >
                                    Create New Company
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setCompanyMode('existing')}
                                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                                        companyMode === 'existing'
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'text-[var(--crm-text-muted)]'
                                    }`}
                                >
                                    Link Existing Company
                                </button>
                            </div>
                        </div>

                        {companyMode === 'existing' ? (
                            <div>
                                <label className={labelClass}>Select Existing Company *</label>
                                <select
                                    required
                                    value={convertCompanyId}
                                    onChange={(e) => setConvertCompanyId(e.target.value)}
                                    className={inputClass}
                                >
                                    <option value="">Choose company...</option>
                                    {companies.map((co) => (
                                        <option key={co.id} value={co.id}>
                                            {co.name}
                                            {co.domain ? ` (${co.domain})` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <div className="sm:col-span-2">
                                    <label className={labelClass}>New Company Name *</label>
                                    <input
                                        type="text"
                                        required
                                        value={convertCompanyName}
                                        onChange={(e) =>
                                            setConvertCompanyName(e.target.value)
                                        }
                                        placeholder="Acme Cloud Inc."
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>Domain / Website</label>
                                    <input
                                        type="text"
                                        value={convertCompanyDomain}
                                        onChange={(e) =>
                                            setConvertCompanyDomain(e.target.value)
                                        }
                                        placeholder="acmecloud.io"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>Industry</label>
                                    <input
                                        type="text"
                                        value={convertCompanyIndustry}
                                        onChange={(e) =>
                                            setConvertCompanyIndustry(e.target.value)
                                        }
                                        placeholder="SaaS / Technology"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>Office Address</label>
                                    <input
                                        type="text"
                                        value={convertCompanyAddress}
                                        onChange={(e) =>
                                            setConvertCompanyAddress(e.target.value)
                                        }
                                        placeholder="Street / Suite"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>City / Country</label>
                                    <input
                                        type="text"
                                        value={convertCompanyCity}
                                        onChange={(e) =>
                                            setConvertCompanyCity(e.target.value)
                                        }
                                        placeholder="Dubai / San Francisco"
                                        className={inputClass}
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* 2. Create & Wire Deal */}
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-[var(--crm-text)]">
                                <Briefcase className="h-4 w-4 text-[var(--crm-accent)]" />
                                2. Open &amp; Wire Deal in Pipeline
                            </span>
                            <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={createDeal}
                                    onChange={(e) => setCreateDeal(e.target.checked)}
                                    className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                />
                                Create Deal Now
                            </label>
                        </div>

                        {createDeal && (
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <div className="sm:col-span-3">
                                    <label className={labelClass}>Deal Title *</label>
                                    <input
                                        type="text"
                                        required={createDeal}
                                        value={dealTitle}
                                        onChange={(e) => setDealTitle(e.target.value)}
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>Deal Value (USD)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="1"
                                        value={dealValue}
                                        onChange={(e) => setDealValue(e.target.value)}
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>Pipeline Stage</label>
                                    <select
                                        value={dealStage}
                                        onChange={(e) => setDealStage(e.target.value)}
                                        className={inputClass}
                                    >
                                        <option value="qualified">Qualified</option>
                                        <option value="proposal">Proposal</option>
                                        <option value="negotiation">Negotiation</option>
                                        <option value="won">Won (Immediate Customer)</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelClass}>Expected Close</label>
                                    <input
                                        type="date"
                                        value={expectedCloseDate}
                                        onChange={(e) =>
                                            setExpectedCloseDate(e.target.value)
                                        }
                                        className={inputClass}
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* 3. Optional Client Portal Setup */}
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-[var(--crm-text)]">
                                <KeyRound className="h-4 w-4 text-[var(--crm-accent)]" />
                                3. Client Portal Login (Optional)
                            </span>
                            <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={enablePortal}
                                    onChange={(e) => setEnablePortal(e.target.checked)}
                                    className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                />
                                Enable Portal Login
                            </label>
                        </div>

                        {enablePortal && (
                            <div>
                                <label className={labelClass}>
                                    Set Client Portal Password (min 6 characters)
                                </label>
                                <input
                                    type="password"
                                    minLength={6}
                                    value={portalPassword}
                                    onChange={(e) => setPortalPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className={inputClass}
                                />
                            </div>
                        )}
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setConvertingLead(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={converting}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            <CheckCircle2 className="h-4 w-4" />
                            {converting
                                ? 'Converting...'
                                : 'Convert to Customer & Wire Company'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Create / Edit Lead Modal */}
            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editingLead ? 'Edit Lead' : 'New Lead'}
                subtitle="Capture unconfirmed prospect details before converting to a Customer Contact & Company."
                maxWidth="lg"
            >
                <form onSubmit={handleLeadSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Lead Name *</label>
                            <input
                                type="text"
                                required
                                value={leadForm.data.name}
                                onChange={(e) =>
                                    leadForm.setData('name', e.target.value)
                                }
                                placeholder="Jordan Vance"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>
                                Prospect Company Name
                            </label>
                            <input
                                type="text"
                                value={leadForm.data.company_name}
                                onChange={(e) =>
                                    leadForm.setData('company_name', e.target.value)
                                }
                                placeholder="Orbit Cloud Systems"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Email</label>
                            <input
                                type="email"
                                value={leadForm.data.email}
                                onChange={(e) =>
                                    leadForm.setData('email', e.target.value)
                                }
                                placeholder="jordan@orbitcloud.io"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Phone</label>
                            <input
                                type="text"
                                value={leadForm.data.phone}
                                onChange={(e) =>
                                    leadForm.setData('phone', e.target.value)
                                }
                                placeholder="+1 (415) 555-0142"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Role / Title</label>
                            <input
                                type="text"
                                value={leadForm.data.role_title}
                                onChange={(e) =>
                                    leadForm.setData('role_title', e.target.value)
                                }
                                placeholder="VP of Infrastructure"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>
                                Estimated Deal Value (USD)
                            </label>
                            <input
                                type="number"
                                min="0"
                                step="1"
                                value={leadForm.data.estimated_value}
                                onChange={(e) =>
                                    leadForm.setData(
                                        'estimated_value',
                                        e.target.value,
                                    )
                                }
                                placeholder="45000"
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Lead Stage</label>
                            <select
                                value={leadForm.data.lead_status}
                                onChange={(e) =>
                                    leadForm.setData(
                                        'lead_status',
                                        e.target.value as LeadStatus,
                                    )
                                }
                                className={inputClass}
                            >
                                <option value="new">New (Unconfirmed)</option>
                                <option value="contacted">Contacted</option>
                                <option value="qualified">
                                    Qualified (Ready for Deal)
                                </option>
                                <option value="churned">Disqualified</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Lead Source</label>
                            <select
                                value={leadForm.data.source}
                                onChange={(e) =>
                                    leadForm.setData('source', e.target.value)
                                }
                                className={inputClass}
                            >
                                {SOURCE_OPTIONS.map((s) => (
                                    <option key={s.value} value={s.value}>
                                        {s.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Assigned Owner</label>
                            <select
                                value={leadForm.data.owner_id}
                                onChange={(e) =>
                                    leadForm.setData('owner_id', e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="">Unassigned</option>
                                {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Lead Score (0–100)</label>
                            <input
                                type="number"
                                min="0"
                                max="100"
                                value={leadForm.data.lead_score}
                                onChange={(e) =>
                                    leadForm.setData('lead_score', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                    </div>

                    {contactLists.length > 0 && (
                        <div>
                            <label className={labelClass}>
                                Contact Groups / Marketing Lists
                            </label>
                            <div className="flex flex-wrap gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-2.5">
                                {contactLists.map((list) => {
                                    const checked = leadForm.data.contact_list_ids.includes(
                                        list.id,
                                    );
                                    return (
                                        <label
                                            key={list.id}
                                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium transition ${
                                                checked
                                                    ? 'border-[var(--crm-accent)] bg-[var(--crm-surface)] text-[var(--crm-text)]'
                                                    : 'border-[var(--crm-border)] bg-[var(--crm-surface)]/60 text-[var(--crm-text-muted)]'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() =>
                                                    leadForm.setData(
                                                        'contact_list_ids',
                                                        checked
                                                            ? leadForm.data.contact_list_ids.filter(
                                                                  (id) => id !== list.id,
                                                              )
                                                            : [
                                                                  ...leadForm.data.contact_list_ids,
                                                                  list.id,
                                                              ],
                                                    )
                                                }
                                                className="sr-only"
                                            />
                                            <span
                                                className="h-2 w-2 rounded-full"
                                                style={{
                                                    backgroundColor:
                                                        list.color || '#008060',
                                                }}
                                            />
                                            {list.name}
                                        </label>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <div>
                        <label className={labelClass}>Qualification Notes</label>
                        <textarea
                            rows={3}
                            value={leadForm.data.notes}
                            onChange={(e) =>
                                leadForm.setData('notes', e.target.value)
                            }
                            placeholder="Discovery call notes, budget timeline, or pain points..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                        >
                            {editingLead ? 'Save Lead' : 'Create Lead'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Delete Lead Modal */}
            <Modal
                open={Boolean(deletingLead)}
                onClose={() => setDeletingLead(null)}
                title="Delete Lead"
                maxWidth="sm"
            >
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                    Delete lead{' '}
                    <strong className="text-[var(--crm-text)]">
                        {deletingLead?.name}
                    </strong>
                    ?
                </p>
                <div className="mt-5 flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={() => setDeletingLead(null)}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12px] font-medium text-[var(--crm-text)]"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleDeleteLead}
                        className="rounded-lg bg-[#D72C0D] px-4 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
                    >
                        Delete
                    </button>
                </div>
            </Modal>
            <SendMarketingEmailModal
                open={emailModalOpen}
                onClose={() => setEmailModalOpen(false)}
                selectedIds={selectedIds}
                selectedPreview={selectedLeadsPreview}
                contactLists={contactLists}
                emailTemplates={emailTemplates}
                defaultListId={listFilter ? Number(listFilter) : ''}
                entityLabel="leads"
                onSuccess={() => setSelectedIds([])}
            />

            <AssignContactGroupModal
                open={groupModalOpen}
                onClose={() => setGroupModalOpen(false)}
                selectedIds={selectedIds}
                contactLists={contactLists}
                defaultAudienceType="leads"
                onSuccess={() => setSelectedIds([])}
            />

            {/* Quick Log Call / Note Modal */}
            <Modal
                open={Boolean(activityLead)}
                onClose={() => setActivityLead(null)}
                title={activityLead ? `Log Activity — ${activityLead.name}` : 'Log Activity'}
                maxWidth="md"
            >
                <form onSubmit={handleQuickActivitySubmit} className="space-y-4">
                    <div>
                        <label className="mb-1.5 block text-[12.5px] font-medium text-[var(--crm-text)]">
                            Activity Type
                        </label>
                        <select
                            value={activityType}
                            onChange={(e) =>
                                setActivityType(e.target.value as 'call' | 'note' | 'meeting')
                            }
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                        >
                            <option value="call">Phone Call</option>
                            <option value="meeting">Discovery Meeting</option>
                            <option value="note">Internal Note</option>
                        </select>
                    </div>
                    <div>
                        <label className="mb-1.5 block text-[12.5px] font-medium text-[var(--crm-text)]">
                            Summary / Subject *
                        </label>
                        <input
                            type="text"
                            required
                            value={activitySubject}
                            onChange={(e) => setActivitySubject(e.target.value)}
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                        />
                    </div>
                    <div>
                        <label className="mb-1.5 block text-[12.5px] font-medium text-[var(--crm-text)]">
                            Notes
                        </label>
                        <textarea
                            rows={3}
                            value={activityBody}
                            onChange={(e) => setActivityBody(e.target.value)}
                            placeholder="Key takeaways, next steps..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                        />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setActivityLead(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[13px] font-medium text-[var(--crm-text)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={activitySaving}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {activitySaving ? 'Saving...' : 'Save Activity'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
