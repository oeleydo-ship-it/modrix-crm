import React, { useEffect, useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    Activity,
    ArrowDown,
    ArrowUp,
    BarChart3,
    Briefcase,
    Check,
    CheckCircle2,
    ClipboardList,
    Code2,
    Copy,
    DollarSign,
    Download,
    Edit2,
    ExternalLink,
    FileCode2,
    LayoutGrid,
    List,
    Pause,
    Percent,
    Play,
    Plus,
    Search,
    Sparkles,
    Trash2,
    TrendingUp,
    Upload,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import {
    LeadFormCardThumbnail,
    LeadFormTemplateGallery,
} from '@/Components/LeadForms/LeadFormTemplateThumbnail';
import type { DealStage, LeadStatus, PageProps, User } from '@/types';
import type {
    LeadForm,
    LeadFormField,
    LeadFormFieldType,
    LeadFormHealthStatus,
    LeadFormsSummary,
} from '@/types/forms';

interface LeadFormsIndexProps {
    forms: LeadForm[];
    summary?: LeadFormsSummary;
    members: User[];
}

type ViewMode = 'cards' | 'table' | 'templates';
type SortOption =
    | 'most_submissions'
    | 'highest_conversion'
    | 'most_qualified'
    | 'most_recent'
    | 'alphabetical';

const VIEW_STORAGE_KEY = 'modrix_lead_forms_view_mode';

function formatCurrency(value: number | null | undefined): string {
    const num = Number(value ?? 0);
    if (Number.isNaN(num)) return '$0';
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(num);
}

function formatRelativeTime(isoDate: string | null | undefined): string {
    if (!isoDate) return 'No submissions';
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return '—';
    const diffMs = Date.now() - d.getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const HEALTH_STYLES: Record<LeadFormHealthStatus, { badge: string; dot: string }> = {
    Healthy: {
        badge: 'border-[#A7F3C9] bg-[#CDFEE1] text-[#0C5132] dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
        dot: 'bg-emerald-500',
    },
    'Needs Attention': {
        badge: 'border-[#F6D58E] bg-[#FFF1C2] text-[#7A4B00] dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
        dot: 'bg-amber-500',
    },
    Inactive: {
        badge: 'border-[#FECACA] bg-[#FEE2E2] text-[#8E1F0B] dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300',
        dot: 'bg-rose-500',
    },
};

const defaultFields = (): LeadFormField[] => [
    {
        key: 'name',
        label: 'Full Name',
        type: 'text',
        required: true,
        placeholder: 'Jane Doe',
    },
    {
        key: 'email',
        label: 'Work Email',
        type: 'email',
        required: true,
        placeholder: 'jane@company.com',
    },
    {
        key: 'phone',
        label: 'Phone Number',
        type: 'phone',
        required: false,
        placeholder: '+1 (555) 123-4567',
    },
    {
        key: 'notes',
        label: 'Project Details',
        type: 'textarea',
        required: false,
        placeholder: 'Tell us what you are looking to accomplish...',
    },
];

const fieldTypes: { value: LeadFormFieldType; label: string }[] = [
    { value: 'text', label: 'Text' },
    { value: 'email', label: 'Email' },
    { value: 'phone', label: 'Phone' },
    { value: 'number', label: 'Number' },
    { value: 'textarea', label: 'Textarea' },
    { value: 'select', label: 'Select' },
];

const inputCls =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none';

export default function LeadFormsIndex({
    forms = [],
    summary,
    members = [],
}: LeadFormsIndexProps) {
    const { currentRole, errors: pageErrors = {} } =
        usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [builderOpen, setBuilderOpen] = useState(false);
    const [editingForm, setEditingForm] = useState<LeadForm | null>(null);
    const [embedForm, setEmbedForm] = useState<LeadForm | null>(null);
    const [importOpen, setImportOpen] = useState(false);
    const [importPayload, setImportPayload] = useState('');
    const [importing, setImporting] = useState(false);
    const [guideOpen, setGuideOpen] = useState(false);
    const [copiedKey, setCopiedKey] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    // Dashboard filters & view mode
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all');
    const [leadStatusFilter, setLeadStatusFilter] = useState<'all' | LeadStatus>('all');
    const [ownerFilter, setOwnerFilter] = useState<string>('all');
    const [sortBy, setSortBy] = useState<SortOption>('most_submissions');
    const [viewMode, setViewMode] = useState<ViewMode>(() => {
        if (typeof window === 'undefined') return 'table';
        const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
        return saved === 'table' || saved === 'cards' || saved === 'templates'
            ? saved
            : 'table';
    });

    useEffect(() => {
        if (typeof window !== 'undefined') {
            window.localStorage.setItem(VIEW_STORAGE_KEY, viewMode);
        }
    }, [viewMode]);

    const filteredForms = useMemo(() => {
        const q = search.trim().toLowerCase();
        const filtered = forms.filter((form) => {
            if (statusFilter === 'active' && !form.active) return false;
            if (statusFilter === 'paused' && form.active) return false;
            if (leadStatusFilter !== 'all' && form.default_lead_status !== leadStatusFilter) {
                return false;
            }
            if (ownerFilter !== 'all') {
                if (ownerFilter === 'unassigned') {
                    if (form.assign_to_id) return false;
                } else if (String(form.assign_to_id ?? '') !== ownerFilter) {
                    return false;
                }
            }
            if (q) {
                const hay = [
                    form.name,
                    form.headline,
                    form.description ?? '',
                    form.slug,
                    form.assignee?.name ?? '',
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        return [...filtered].sort((a, b) => {
            const aa = a.analytics;
            const ba = b.analytics;
            switch (sortBy) {
                case 'highest_conversion':
                    return (ba?.conversion_rate ?? 0) - (aa?.conversion_rate ?? 0);
                case 'most_qualified':
                    return (ba?.qualified_leads ?? 0) - (aa?.qualified_leads ?? 0);
                case 'most_recent': {
                    const ad = aa?.last_submitted_at ? new Date(aa.last_submitted_at).getTime() : 0;
                    const bd = ba?.last_submitted_at ? new Date(ba.last_submitted_at).getTime() : 0;
                    return bd - ad;
                }
                case 'alphabetical':
                    return a.name.localeCompare(b.name);
                case 'most_submissions':
                default:
                    return (ba?.submissions ?? b.submissions_count) - (aa?.submissions ?? a.submissions_count);
            }
        });
    }, [forms, search, statusFilter, leadStatusFilter, ownerFilter, sortBy]);

    const computedSummary: LeadFormsSummary = useMemo(() => {
        if (summary) return summary;
        const total = forms.length;
        const subs = forms.reduce((s, f) => s + (f.analytics?.submissions_30d ?? f.submissions_count), 0);
        const qual = forms.reduce((s, f) => s + (f.analytics?.qualified_leads ?? 0), 0);
        const deals = forms.reduce((s, f) => s + (f.analytics?.deals_created ?? 0), 0);
        const pipe = forms.reduce((s, f) => s + (f.analytics?.pipeline_value ?? 0), 0);
        const avgConv =
            total > 0
                ? Math.round(
                      (forms.reduce((s, f) => s + (f.analytics?.conversion_rate ?? 0), 0) / total) *
                          10,
                  ) / 10
                : 0;
        return {
            total_forms: total,
            submissions_30d: subs,
            qualified_leads: qual,
            deals_created: deals,
            pipeline_value: pipe,
            avg_conversion_rate: avgConv,
            top_performing_form: forms[0]?.name ?? null,
            highest_conversion: forms[0]?.analytics?.conversion_rate ?? 0,
            most_recent_lead_at: forms[0]?.analytics?.last_submitted_at ?? null,
            inactive_forms_count: forms.filter((f) => f.analytics?.health_status === 'Inactive').length,
        };
    }, [summary, forms]);

    const topFormForAnalytics = useMemo(() => {
        if (forms.length === 0) return null;
        return [...forms].sort(
            (a, b) =>
                (b.analytics?.submissions ?? b.submissions_count) -
                (a.analytics?.submissions ?? a.submissions_count),
        )[0];
    }, [forms]);

    const handleImportSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!importPayload.trim() || importing) return;
        setImporting(true);
        router.post(
            '/lead-forms/import',
            { payload: importPayload },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setImportOpen(false);
                    setImportPayload('');
                },
                onFinish: () => setImporting(false),
            },
        );
    };

    // Builder form state
    const [name, setName] = useState('');
    const [slug, setSlug] = useState('');
    const [headline, setHeadline] = useState('');
    const [description, setDescription] = useState('');
    const [defaultLeadStatus, setDefaultLeadStatus] =
        useState<LeadStatus>('new');
    const [createDeal, setCreateDeal] = useState(false);
    const [defaultDealStage, setDefaultDealStage] =
        useState<DealStage>('lead');
    const [assignToId, setAssignToId] = useState('');
    const [active, setActive] = useState(true);
    const [fields, setFields] = useState<LeadFormField[]>(defaultFields());

    const getPublicUrl = (formSlug: string) => {
        if (typeof window !== 'undefined') {
            return `${window.location.origin}/f/${formSlug}`;
        }
        return `/f/${formSlug}`;
    };

    const getEmbedSnippet = (form: LeadForm) =>
        `<iframe src="${getPublicUrl(form.slug)}" title="${form.name}" width="100%" height="640" style="border:0;border-radius:16px;overflow:hidden;"></iframe>`;

    const copyText = async (text: string, key: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedKey(key);
            setTimeout(() => setCopiedKey(null), 2000);
        } catch {
            // Clipboard unavailable
        }
    };

    const openCreate = () => {
        setEditingForm(null);
        setName('');
        setSlug('');
        setHeadline('');
        setDescription('');
        setDefaultLeadStatus('new');
        setCreateDeal(false);
        setDefaultDealStage('lead');
        setAssignToId('');
        setActive(true);
        setFields(defaultFields());
        setBuilderOpen(true);
    };

    const openEdit = (form: LeadForm) => {
        setEditingForm(form);
        setName(form.name);
        setSlug(form.slug);
        setHeadline(form.headline);
        setDescription(form.description ?? '');
        setDefaultLeadStatus(form.default_lead_status ?? 'new');
        setCreateDeal(Boolean(form.create_deal));
        setDefaultDealStage(form.default_deal_stage ?? 'lead');
        setAssignToId(form.assign_to_id ? String(form.assign_to_id) : '');
        setActive(Boolean(form.active));
        setFields(
            form.fields && form.fields.length > 0
                ? form.fields.map((f) => ({ ...f }))
                : defaultFields(),
        );
        setBuilderOpen(true);
    };

    const addField = () => {
        const nextIdx = fields.length + 1;
        setFields((prev) => [
            ...prev,
            {
                key: `custom_field_${nextIdx}`,
                label: `Field ${nextIdx}`,
                type: 'text',
                required: false,
                placeholder: '',
            },
        ]);
    };

    const updateField = (
        index: number,
        patch: Partial<LeadFormField>,
    ) => {
        setFields((prev) =>
            prev.map((f, idx) => (idx === index ? { ...f, ...patch } : f)),
        );
    };

    const removeField = (index: number) => {
        if (fields.length <= 1) return;
        setFields((prev) => prev.filter((_, idx) => idx !== index));
    };

    const moveField = (index: number, dir: -1 | 1) => {
        const target = index + dir;
        if (target < 0 || target >= fields.length) return;
        setFields((prev) => {
            const next = [...prev];
            [next[index], next[target]] = [next[target], next[index]];
            return next;
        });
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);

        const payload = {
            name,
            slug: slug.trim() || null,
            headline,
            description: description.trim() || null,
            fields: fields.map((f) => ({
                key: f.key.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
                label: f.label,
                type: f.type,
                required: Boolean(f.required),
                placeholder: f.placeholder || null,
                options:
                    f.type === 'select'
                        ? (f.options ?? []).filter((o) => o.trim() !== '')
                        : null,
            })),
            default_lead_status: defaultLeadStatus,
            create_deal: createDeal,
            default_deal_stage: defaultDealStage,
            assign_to_id: assignToId ? Number(assignToId) : null,
            active,
        };

        const options = {
            preserveScroll: true,
            onSuccess: () => setBuilderOpen(false),
            onFinish: () => setSubmitting(false),
        };

        if (editingForm) {
            router.put(`/lead-forms/${editingForm.id}`, payload, options);
        } else {
            router.post('/lead-forms', payload, options);
        }
    };

    const handleToggle = (form: LeadForm) => {
        router.patch(
            `/lead-forms/${form.id}/toggle`,
            {},
            { preserveScroll: true },
        );
    };

    const handleDelete = (form: LeadForm) => {
        if (!confirm(`Delete lead form "${form.name}"?`)) return;
        router.delete(`/lead-forms/${form.id}`, { preserveScroll: true });
    };

    return (
        <AppLayout
            title="Lead Capture Forms"
            subtitle="Build forms that automatically create leads, contacts, companies, deals, and custom CRM records."
            headerIcon={
                <ClipboardList className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => setImportOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Upload className="h-3.5 w-3.5" />
                            Import Form
                        </button>
                    )}
                    {topFormForAnalytics && (
                        <Link
                            href={`/lead-forms/${topFormForAnalytics.id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <BarChart3 className="h-3.5 w-3.5 text-[#102D84]" />
                            View Analytics
                        </Link>
                    )}
                    <a
                        href="/lead-forms/export"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Export
                    </a>
                    {canMutate && (
                        <Link
                            href="/lead-forms/create"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                        >
                            <Plus className="h-4 w-4" />
                            New Form
                        </Link>
                    )}
                </div>
            }
        >
            <div className="space-y-3.5">
                {/* 6-Card KPI Dashboard */}
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                    <div className="polaris-card flex items-center gap-3 px-3.5 py-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#102D84]/10 text-[#102D84] dark:bg-[#102D84]/25 dark:text-blue-300">
                            <ClipboardList className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="truncate text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                Total Forms
                            </p>
                            <p className="text-[19px] font-bold leading-tight tabular-nums text-[var(--crm-text)]">
                                {computedSummary.total_forms}
                            </p>
                        </div>
                    </div>

                    <div className="polaris-card flex items-center gap-3 px-3.5 py-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/12 text-[#1E40AF] dark:text-sky-300">
                            <TrendingUp className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="truncate text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                Submissions (30d)
                            </p>
                            <p className="text-[19px] font-bold leading-tight tabular-nums text-[var(--crm-text)]">
                                {computedSummary.submissions_30d}
                            </p>
                        </div>
                    </div>

                    <div className="polaris-card flex items-center gap-3 px-3.5 py-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-[#0C5132] dark:text-emerald-300">
                            <CheckCircle2 className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="truncate text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                Qualified Leads
                            </p>
                            <p className="text-[19px] font-bold leading-tight tabular-nums text-[#0C5132] dark:text-emerald-300">
                                {computedSummary.qualified_leads}
                            </p>
                        </div>
                    </div>

                    <div className="polaris-card flex items-center gap-3 px-3.5 py-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/12 text-[#6B21A8] dark:text-violet-300">
                            <Briefcase className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="truncate text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                Deals Created
                            </p>
                            <p className="text-[19px] font-bold leading-tight tabular-nums text-[var(--crm-text)]">
                                {computedSummary.deals_created}
                            </p>
                        </div>
                    </div>

                    <div className="polaris-card flex items-center gap-3 px-3.5 py-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/12 text-[#7A4B00] dark:text-amber-300">
                            <DollarSign className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="truncate text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                Est. Pipeline Value
                            </p>
                            <p className="text-[19px] font-bold leading-tight tabular-nums text-[var(--crm-text)]">
                                {formatCurrency(computedSummary.pipeline_value)}
                            </p>
                        </div>
                    </div>

                    <div className="polaris-card flex items-center gap-3 px-3.5 py-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#102D84]/10 text-[#102D84] dark:text-blue-300">
                            <Percent className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="truncate text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                Avg. Conversion
                            </p>
                            <p className="text-[19px] font-bold leading-tight tabular-nums text-[#102D84] dark:text-blue-300">
                                {computedSummary.avg_conversion_rate}%
                            </p>
                        </div>
                    </div>
                </div>

                {/* Analytics Summary Row */}
                {forms.length > 0 && (
                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-2.5 text-[12.5px] shadow-[0_1px_0_rgba(0,0,0,0.03)] lg:grid-cols-4">
                        <div className="flex items-center gap-2">
                            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#102D84]" />
                            <span className="text-[var(--crm-text-muted)]">Top Performing:</span>
                            <span className="truncate font-semibold text-[var(--crm-text)]">
                                {computedSummary.top_performing_form || '—'}
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Activity className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span className="text-[var(--crm-text-muted)]">Highest Conversion:</span>
                            <span className="font-semibold tabular-nums text-[#0C5132] dark:text-emerald-300">
                                {computedSummary.highest_conversion}%
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Users className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                            <span className="text-[var(--crm-text-muted)]">Most Recent Lead:</span>
                            <span className="font-semibold text-[var(--crm-text)]">
                                {formatRelativeTime(computedSummary.most_recent_lead_at)}
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Pause className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                            <span className="text-[var(--crm-text-muted)]">Forms With No Activity:</span>
                            <span className="font-semibold tabular-nums text-[var(--crm-text)]">
                                {computedSummary.inactive_forms_count}
                            </span>
                        </div>
                    </div>
                )}

                {/* Search, Filters & View Mode Toolbar */}
                <div className="polaris-card flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search forms..."
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-3 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>

                        <select
                            value={statusFilter}
                            onChange={(e) =>
                                setStatusFilter(e.target.value as 'all' | 'active' | 'paused')
                            }
                            aria-label="Filter by status"
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        >
                            <option value="all">All Statuses</option>
                            <option value="active">Active</option>
                            <option value="paused">Paused</option>
                        </select>

                        <select
                            value={leadStatusFilter}
                            onChange={(e) =>
                                setLeadStatusFilter(e.target.value as 'all' | LeadStatus)
                            }
                            aria-label="Filter by lead status"
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        >
                            <option value="all">All Lead Statuses</option>
                            <option value="new">New</option>
                            <option value="qualified">Qualified</option>
                            <option value="contacted">Nurturing (Contacted)</option>
                            <option value="customer">Customer</option>
                        </select>

                        <select
                            value={ownerFilter}
                            onChange={(e) => setOwnerFilter(e.target.value)}
                            aria-label="Filter by owner"
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        >
                            <option value="all">All Owners</option>
                            <option value="unassigned">Unassigned</option>
                            {members.map((m) => (
                                <option key={m.id} value={String(m.id)}>
                                    {m.name}
                                </option>
                            ))}
                        </select>

                        <select
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value as SortOption)}
                            aria-label="Sort forms"
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        >
                            <option value="most_submissions">Sort: Most Submissions</option>
                            <option value="highest_conversion">Sort: Highest Conversion</option>
                            <option value="most_qualified">Sort: Most Qualified Leads</option>
                            <option value="most_recent">Sort: Most Recent Activity</option>
                            <option value="alphabetical">Sort: Alphabetical</option>
                        </select>
                    </div>

                    <div className="inline-flex shrink-0 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                        <button
                            type="button"
                            onClick={() => setViewMode('templates')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition ${
                                viewMode === 'templates'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <Sparkles className="h-3.5 w-3.5" />
                            Templates
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('cards')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition ${
                                viewMode === 'cards'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <LayoutGrid className="h-3.5 w-3.5" />
                            Cards
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('table')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition ${
                                viewMode === 'table'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <List className="h-3.5 w-3.5" />
                            Table
                        </button>
                    </div>
                </div>

                {/* Forms Content: Template Gallery, Empty State, Cards View, or Table View */}
                {viewMode === 'templates' ? (
                    <LeadFormTemplateGallery
                        onSelectTemplate={(tpl) =>
                            router.visit(`/lead-forms/create?template=${tpl.key}`)
                        }
                    />
                ) : forms.length === 0 ? (
                    <div className="polaris-card flex flex-col items-center justify-center px-6 py-16 text-center">
                        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#102D84]/20 bg-[#102D84]/10 text-[#102D84]">
                            <ClipboardList className="h-6 w-6" />
                        </div>
                        <h3 className="text-[16px] font-bold text-[var(--crm-text)]">
                            Create Your First Lead Capture Form
                        </h3>
                        <p className="mt-1.5 max-w-md text-[13px] text-[var(--crm-text-muted)]">
                            Capture leads from websites, landing pages, campaigns, and customer portals directly into ModrixCRM.
                        </p>
                        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                            {canMutate && (
                                <Link
                                    href="/lead-forms/create"
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                >
                                    <Plus className="h-4 w-4" />
                                    Create Form
                                </Link>
                            )}
                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={() => setImportOpen(true)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <Upload className="h-3.5 w-3.5" />
                                    Import Existing Form
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setGuideOpen(true)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <FileCode2 className="h-3.5 w-3.5" />
                                Watch Setup Guide
                            </button>
                        </div>
                    </div>
                ) : filteredForms.length === 0 ? (
                    <div className="polaris-card border-dashed px-6 py-12 text-center">
                        <ClipboardList className="mx-auto h-8 w-8 text-[var(--crm-text-muted)] opacity-60" />
                        <h3 className="mt-2.5 text-[14px] font-semibold text-[var(--crm-text)]">
                            No forms match your filters
                        </h3>
                        <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                            Try clearing your search or adjusting the status and owner filters.
                        </p>
                    </div>
                ) : viewMode === 'table' ? (
                    <div className="polaris-card overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[13px]">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-medium text-[var(--crm-text-muted)]">
                                        <th className="px-3.5 py-2.5">Form</th>
                                        <th className="px-3.5 py-2.5">Status</th>
                                        <th className="px-3.5 py-2.5">Health</th>
                                        <th className="px-3.5 py-2.5 text-right">Views</th>
                                        <th className="px-3.5 py-2.5 text-right">Submissions</th>
                                        <th className="px-3.5 py-2.5 text-right">Conv. Rate</th>
                                        <th className="px-3.5 py-2.5 text-right">Qualified</th>
                                        <th className="px-3.5 py-2.5 text-right">Deals</th>
                                        <th className="px-3.5 py-2.5 text-right">Pipeline</th>
                                        <th className="px-3.5 py-2.5">Owner</th>
                                        <th className="px-3.5 py-2.5">Last Submission</th>
                                        <th className="px-3.5 py-2.5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {filteredForms.map((form) => {
                                        const a = form.analytics;
                                        const health = a?.health_status ?? 'Inactive';
                                        const hStyle = HEALTH_STYLES[health];
                                        return (
                                            <tr
                                                key={form.id}
                                                className="transition hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="px-3.5 py-2.5">
                                                    <div className="flex items-center gap-3">
                                                        <div className="hidden w-28 shrink-0 sm:block">
                                                            <LeadFormCardThumbnail
                                                                form={form}
                                                                compact
                                                            />
                                                        </div>
                                                        <div>
                                                            <Link
                                                                href={`/lead-forms/${form.id}`}
                                                                className="font-semibold text-[var(--crm-text)] hover:text-[#102D84]"
                                                            >
                                                                {form.name}
                                                            </Link>
                                                            <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                                /f/{form.slug}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-3.5 py-2.5">
                                                    <Badge
                                                        variant={form.active ? 'emerald' : 'neutral'}
                                                        dot
                                                    >
                                                        {form.active ? 'Active' : 'Paused'}
                                                    </Badge>
                                                </td>
                                                <td className="px-3.5 py-2.5">
                                                    <span
                                                        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${hStyle.badge}`}
                                                    >
                                                        <span
                                                            className={`h-1.5 w-1.5 rounded-full ${hStyle.dot}`}
                                                        />
                                                        {health}
                                                    </span>
                                                </td>
                                                <td className="px-3.5 py-2.5 text-right tabular-nums">
                                                    {a?.views ?? 0}
                                                </td>
                                                <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums">
                                                    {a?.submissions ?? form.submissions_count}
                                                </td>
                                                <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums text-[#102D84] dark:text-blue-300">
                                                    {a?.conversion_rate ?? 0}%
                                                </td>
                                                <td className="px-3.5 py-2.5 text-right tabular-nums">
                                                    {a?.qualified_leads ?? 0}
                                                </td>
                                                <td className="px-3.5 py-2.5 text-right tabular-nums">
                                                    {a?.deals_created ?? 0}
                                                </td>
                                                <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums">
                                                    {formatCurrency(a?.pipeline_value ?? 0)}
                                                </td>
                                                <td className="px-3.5 py-2.5 text-[var(--crm-text)]">
                                                    {form.assignee?.name ?? 'Unassigned'}
                                                </td>
                                                <td className="px-3.5 py-2.5 text-[12px] text-[var(--crm-text-muted)]">
                                                    {formatRelativeTime(a?.last_submitted_at)}
                                                </td>
                                                <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                                                    <div className="inline-flex items-center gap-1">
                                                        <Link
                                                            href={`/lead-forms/${form.id}`}
                                                            className="rounded-md p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[#102D84]"
                                                            title="View Analytics"
                                                        >
                                                            <BarChart3 className="h-3.5 w-3.5" />
                                                        </Link>
                                                        <a
                                                            href={`/f/${form.slug}`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="rounded-md p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                            title="Open Form"
                                                        >
                                                            <ExternalLink className="h-3.5 w-3.5" />
                                                        </a>
                                                        {canMutate && (
                                                            <>
                                                                <Link
                                                                    href={`/lead-forms/${form.id}/edit`}
                                                                    className="rounded-md p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                    title="Edit"
                                                                >
                                                                    <Edit2 className="h-3.5 w-3.5" />
                                                                </Link>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDelete(form)}
                                                                    className="rounded-md p-1.5 text-[var(--crm-text-muted)] hover:bg-rose-500/10 hover:text-rose-600"
                                                                    title="Delete"
                                                                >
                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {filteredForms.map((form) => {
                            const publicUrl = `/f/${form.slug}`;
                            const copyId = `url-${form.id}`;
                            const a = form.analytics;
                            const health = a?.health_status ?? 'Inactive';
                            const hStyle = HEALTH_STYLES[health];

                            return (
                                <div
                                    key={form.id}
                                    className="polaris-card flex flex-col justify-between p-4 transition hover:border-[var(--crm-border-strong)]"
                                >
                                    <div>
                                        {/* Visual Form Template Thumbnail Design */}
                                        <div className="mb-3.5">
                                            <LeadFormCardThumbnail form={form} />
                                        </div>

                                        {/* Header: Title, Status & Health */}
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <Link
                                                        href={`/lead-forms/${form.id}`}
                                                        className="text-[16px] font-bold text-[var(--crm-text)] transition hover:text-[#102D84]"
                                                    >
                                                        {form.name}
                                                    </Link>
                                                    <Badge
                                                        variant={form.active ? 'emerald' : 'neutral'}
                                                        dot
                                                    >
                                                        {form.active ? 'Active' : 'Paused'}
                                                    </Badge>
                                                    <span
                                                        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${hStyle.badge}`}
                                                    >
                                                        <span
                                                            className={`h-1.5 w-1.5 rounded-full ${hStyle.dot}`}
                                                        />
                                                        {health}
                                                    </span>
                                                </div>
                                                <p className="mt-1 line-clamp-1 text-[12.5px] text-[var(--crm-text-muted)]">
                                                    {form.headline}
                                                </p>
                                            </div>

                                            <div className="shrink-0 rounded-lg border border-[#102D84]/20 bg-[#102D84]/5 px-2.5 py-1.5 text-right">
                                                <div className="text-[17px] font-bold leading-none tabular-nums text-[#102D84] dark:text-blue-300">
                                                    {a?.conversion_rate ?? 0}%
                                                </div>
                                                <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                                    Conv. Rate
                                                </div>
                                            </div>
                                        </div>

                                        {/* Performance Metrics Grid */}
                                        <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-2.5 sm:grid-cols-6">
                                            <div>
                                                <p className="text-[10.5px] font-medium text-[var(--crm-text-muted)]">
                                                    Views
                                                </p>
                                                <p className="text-[14px] font-bold tabular-nums text-[var(--crm-text)]">
                                                    {a?.views ?? 0}
                                                </p>
                                            </div>
                                            <div>
                                                <p className="text-[10.5px] font-medium text-[var(--crm-text-muted)]">
                                                    Submissions
                                                </p>
                                                <p className="text-[14px] font-bold tabular-nums text-[var(--crm-text)]">
                                                    {a?.submissions ?? form.submissions_count}
                                                </p>
                                            </div>
                                            <div>
                                                <p className="text-[10.5px] font-medium text-[var(--crm-text-muted)]">
                                                    Qualified
                                                </p>
                                                <p className="text-[14px] font-bold tabular-nums text-[#0C5132] dark:text-emerald-300">
                                                    {a?.qualified_leads ?? 0}
                                                </p>
                                            </div>
                                            <div>
                                                <p className="text-[10.5px] font-medium text-[var(--crm-text-muted)]">
                                                    Contacts
                                                </p>
                                                <p className="text-[14px] font-bold tabular-nums text-[var(--crm-text)]">
                                                    {a?.contacts_created ?? 0}
                                                </p>
                                            </div>
                                            <div>
                                                <p className="text-[10.5px] font-medium text-[var(--crm-text-muted)]">
                                                    Deals
                                                </p>
                                                <p className="text-[14px] font-bold tabular-nums text-[var(--crm-text)]">
                                                    {a?.deals_created ?? 0}
                                                </p>
                                            </div>
                                            <div>
                                                <p className="text-[10.5px] font-medium text-[var(--crm-text-muted)]">
                                                    Pipeline
                                                </p>
                                                <p className="text-[14px] font-bold tabular-nums text-[var(--crm-text)]">
                                                    {formatCurrency(a?.pipeline_value ?? 0)}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Form Lifecycle Visibility */}
                                        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                                            <span className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 font-medium text-[var(--crm-text)]">
                                                Creates Lead
                                            </span>
                                            <span className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 font-medium text-[var(--crm-text)]">
                                                Creates Contact
                                            </span>
                                            {form.create_deal && (
                                                <span className="rounded-md border border-[#C7DAFC] bg-[#E8F0FE] px-2 py-0.5 font-semibold text-[#1E40AF] dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300">
                                                    Auto Deal Creation ({form.default_deal_stage})
                                                </span>
                                            )}
                                            <span className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 capitalize text-[var(--crm-text-muted)]">
                                                Lead Status = {form.default_lead_status}
                                            </span>
                                            <span className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[var(--crm-text-muted)]">
                                                Owner: {form.assignee?.name ?? 'Unassigned'}
                                            </span>
                                        </div>

                                        {/* Secondary Meta: Companies & Last Submission */}
                                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--crm-text-muted)]">
                                            <span>
                                                Companies Created:{' '}
                                                <strong className="text-[var(--crm-text)]">
                                                    {a?.companies_created ?? 0}
                                                </strong>{' '}
                                                &middot; Fields:{' '}
                                                <strong className="text-[var(--crm-text)]">
                                                    {(form.fields ?? []).length}
                                                </strong>
                                            </span>
                                            <span>
                                                Last Submission:{' '}
                                                <strong className="text-[var(--crm-text)]">
                                                    {formatRelativeTime(a?.last_submitted_at)}
                                                </strong>
                                            </span>
                                        </div>
                                    </div>

                                    {/* Footer Actions */}
                                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--crm-border)] pt-3">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <a
                                                href={publicUrl}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <ExternalLink className="h-3 w-3" />
                                                Open Form
                                            </a>
                                            <Link
                                                href={`/lead-forms/${form.id}`}
                                                className="inline-flex items-center gap-1 rounded-lg border border-[#102D84]/25 bg-[#102D84]/5 px-2.5 py-1 text-[12px] font-semibold text-[#102D84] transition hover:bg-[#102D84]/10 dark:text-blue-300"
                                            >
                                                <BarChart3 className="h-3 w-3" />
                                                View Analytics
                                            </Link>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    copyText(getPublicUrl(form.slug), copyId)
                                                }
                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                {copiedKey === copyId ? (
                                                    <>
                                                        <Check className="h-3 w-3 text-emerald-600" />
                                                        Copied
                                                    </>
                                                ) : (
                                                    <>
                                                        <Copy className="h-3 w-3" />
                                                        Copy URL
                                                    </>
                                                )}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEmbedForm(form)}
                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <Code2 className="h-3 w-3" />
                                                Embed
                                            </button>
                                        </div>

                                        {canMutate && (
                                            <div className="flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => handleToggle(form)}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    {form.active ? (
                                                        <>
                                                            <Pause className="h-3 w-3 text-amber-600" />
                                                            Pause
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Play className="h-3 w-3 text-emerald-600" />
                                                            Activate
                                                        </>
                                                    )}
                                                </button>
                                                <Link
                                                    href={`/lead-forms/${form.id}/edit`}
                                                    className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                    title="Edit form"
                                                >
                                                    <Edit2 className="h-3.5 w-3.5" />
                                                </Link>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(form)}
                                                    className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-rose-600"
                                                    title="Delete form"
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

            {/* Form Builder Modal */}
            <Modal
                open={builderOpen}
                onClose={() => setBuilderOpen(false)}
                title={editingForm ? `Edit: ${editingForm.name}` : 'Create Lead Capture Form'}
                subtitle="Configure public intake fields, CRM routing, and live preview."
                maxWidth="2xl"
            >
                <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Form Name *
                            </label>
                            <input
                                type="text"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. Enterprise Demo Request"
                                className={inputCls}
                            />
                            {pageErrors.name && (
                                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                                    {pageErrors.name}
                                </p>
                            )}
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Public Slug
                            </label>
                            <input
                                type="text"
                                value={slug}
                                onChange={(e) => setSlug(e.target.value)}
                                placeholder="auto-generated if blank"
                                className={inputCls}
                            />
                            {pageErrors.slug && (
                                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                                    {pageErrors.slug}
                                </p>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                            Public Headline *
                        </label>
                        <input
                            type="text"
                            required
                            value={headline}
                            onChange={(e) => setHeadline(e.target.value)}
                            placeholder="e.g. Book a Tailored Walkthrough"
                            className={inputCls}
                        />
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                            Description
                        </label>
                        <textarea
                            rows={2}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Brief instructions shown on the public form..."
                            className={inputCls}
                        />
                    </div>

                    {/* CRM Routing Settings */}
                    <div className="grid gap-4 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-4 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[var(--crm-text)]">
                                Default Lead Status
                            </label>
                            <select
                                value={defaultLeadStatus}
                                onChange={(e) =>
                                    setDefaultLeadStatus(
                                        e.target.value as LeadStatus,
                                    )
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="new">New</option>
                                <option value="contacted">Contacted</option>
                                <option value="qualified">Qualified</option>
                                <option value="customer">Customer</option>
                            </select>
                        </div>

                        <div>
                            <label className="mb-1 block text-xs font-medium text-[var(--crm-text)]">
                                Assign Leads To
                            </label>
                            <select
                                value={assignToId}
                                onChange={(e) => setAssignToId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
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
                            <label className="mb-1 block text-xs font-medium text-[var(--crm-text)]">
                                Deal Stage (if enabled)
                            </label>
                            <select
                                disabled={!createDeal}
                                value={defaultDealStage}
                                onChange={(e) =>
                                    setDefaultDealStage(
                                        e.target.value as DealStage,
                                    )
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-50"
                            >
                                <option value="lead">Lead</option>
                                <option value="qualified">Qualified</option>
                                <option value="proposal">Proposal</option>
                                <option value="negotiation">Negotiation</option>
                            </select>
                        </div>

                        <label className="flex items-center gap-2 text-xs text-[var(--crm-text)] sm:col-span-2">
                            <input
                                type="checkbox"
                                checked={createDeal}
                                onChange={(e) =>
                                    setCreateDeal(e.target.checked)
                                }
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)] focus:ring-[var(--crm-accent)]"
                            />
                            <span>
                                Automatically create a Deal on submission
                            </span>
                        </label>

                        <label className="flex items-center gap-2 text-xs text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={active}
                                onChange={(e) => setActive(e.target.checked)}
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)] focus:ring-[var(--crm-accent)]"
                            />
                            <span>Form Active</span>
                        </label>
                    </div>

                    {/* Live Field Configurator */}
                    <div>
                        <div className="mb-2 flex items-center justify-between">
                            <label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Form Fields ({fields.length})
                            </label>
                            <button
                                type="button"
                                onClick={addField}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Add Field
                            </button>
                        </div>

                        <div className="space-y-2.5">
                            {fields.map((field, idx) => (
                                <div
                                    key={`${idx}-${field.key}`}
                                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3"
                                >
                                    <div className="grid gap-2.5 sm:grid-cols-12">
                                        <div className="sm:col-span-4">
                                            <input
                                                type="text"
                                                required
                                                value={field.label}
                                                onChange={(e) =>
                                                    updateField(idx, {
                                                        label: e.target.value,
                                                    })
                                                }
                                                placeholder="Label"
                                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                            />
                                        </div>
                                        <div className="sm:col-span-3">
                                            <input
                                                type="text"
                                                required
                                                value={field.key}
                                                onChange={(e) =>
                                                    updateField(idx, {
                                                        key: e.target.value,
                                                    })
                                                }
                                                placeholder="key (snake_case)"
                                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--crm-accent)] focus:border-[var(--crm-accent)] focus:outline-none"
                                            />
                                        </div>
                                        <div className="sm:col-span-3">
                                            <select
                                                value={field.type}
                                                onChange={(e) =>
                                                    updateField(idx, {
                                                        type: e.target
                                                            .value as LeadFormFieldType,
                                                    })
                                                }
                                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                            >
                                                {fieldTypes.map((ft) => (
                                                    <option
                                                        key={ft.value}
                                                        value={ft.value}
                                                    >
                                                        {ft.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="flex items-center justify-end gap-1 sm:col-span-2">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    moveField(idx, -1)
                                                }
                                                disabled={idx === 0}
                                                className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] disabled:opacity-30"
                                                title="Move up"
                                            >
                                                <ArrowUp className="h-3.5 w-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    moveField(idx, 1)
                                                }
                                                disabled={
                                                    idx === fields.length - 1
                                                }
                                                className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] disabled:opacity-30"
                                                title="Move down"
                                            >
                                                <ArrowDown className="h-3.5 w-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => removeField(idx)}
                                                disabled={fields.length <= 1}
                                                className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-30"
                                                title="Remove field"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </div>

                                    <div className="mt-2 flex flex-wrap items-center gap-3">
                                        <input
                                            type="text"
                                            value={field.placeholder ?? ''}
                                            onChange={(e) =>
                                                updateField(idx, {
                                                    placeholder: e.target.value,
                                                })
                                            }
                                            placeholder="Placeholder text (optional)"
                                            className="min-w-[180px] flex-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                        />
                                        {field.type === 'select' && (
                                            <input
                                                type="text"
                                                value={(field.options ?? []).join(
                                                    ', ',
                                                )}
                                                onChange={(e) =>
                                                    updateField(idx, {
                                                        options: e.target.value
                                                            .split(',')
                                                            .map((s) =>
                                                                s.trim(),
                                                            ),
                                                    })
                                                }
                                                placeholder="Options: A, B, C"
                                                className="min-w-[180px] flex-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                            />
                                        )}
                                        <label className="flex items-center gap-1.5 text-xs text-[var(--crm-text)]">
                                            <input
                                                type="checkbox"
                                                checked={field.required}
                                                onChange={(e) =>
                                                    updateField(idx, {
                                                        required:
                                                            e.target.checked,
                                                    })
                                                }
                                                className="h-3.5 w-3.5 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)]"
                                            />
                                            Required
                                        </label>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Live Preview */}
                    <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-4">
                        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Live Public Form Preview
                        </div>
                        <div className="text-sm font-semibold text-[var(--crm-text)]">
                            {headline || 'Your Headline Here'}
                        </div>
                        {description && (
                            <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                {description}
                            </p>
                        )}
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                            {fields.map((f, i) => (
                                <div
                                    key={`preview-${i}-${f.key}`}
                                    className={
                                        f.type === 'textarea'
                                            ? 'sm:col-span-2'
                                            : ''
                                    }
                                >
                                    <div className="mb-1 text-[11px] font-medium text-[var(--crm-text-muted)]">
                                        {f.label}
                                        {f.required && (
                                            <span className="ml-0.5 text-rose-600 dark:text-rose-400">
                                                *
                                            </span>
                                        )}
                                    </div>
                                    <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text-muted)]">
                                        {f.placeholder || f.type}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setBuilderOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {submitting
                                ? 'Saving...'
                                : editingForm
                                  ? 'Update Form'
                                  : 'Create Form'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Embed Iframe Snippet Modal */}
            <Modal
                open={Boolean(embedForm)}
                onClose={() => setEmbedForm(null)}
                title={`Embed: ${embedForm?.name ?? ''}`}
                subtitle="Paste this iframe snippet into your marketing site or landing page."
            >
                {embedForm && (
                    <div className="space-y-4">
                        <pre className="overflow-x-auto rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3.5 text-xs text-[var(--crm-accent)]">
                            {getEmbedSnippet(embedForm)}
                        </pre>
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setEmbedForm(null)}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                onClick={() =>
                                    copyText(
                                        getEmbedSnippet(embedForm),
                                        `embed-${embedForm.id}`,
                                    )
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                            >
                                {copiedKey === `embed-${embedForm.id}` ? (
                                    <>
                                        <Check className="h-3.5 w-3.5" />
                                        Copied!
                                    </>
                                ) : (
                                    <>
                                        <Copy className="h-3.5 w-3.5" />
                                        Copy Snippet
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Import Form Modal */}
            <Modal
                open={importOpen}
                onClose={() => setImportOpen(false)}
                title="Import Lead Capture Form"
                subtitle="Paste a JSON form template to create a new lead capture form."
                maxWidth="lg"
            >
                <form onSubmit={handleImportSubmit} className="space-y-4">
                    <div>
                        <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                            Form JSON Template *
                        </label>
                        <textarea
                            rows={8}
                            required
                            value={importPayload}
                            onChange={(e) => setImportPayload(e.target.value)}
                            placeholder={`{\n  "name": "Partner Inquiry Form",\n  "headline": "Become a ModrixCRM Partner",\n  "default_lead_status": "qualified",\n  "create_deal": true\n}`}
                            className={`${inputCls} font-mono text-xs`}
                        />
                        {pageErrors.payload && (
                            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                                {pageErrors.payload}
                            </p>
                        )}
                    </div>
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setImportOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={importing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {importing ? 'Importing...' : 'Import Form'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Setup Guide Modal */}
            <Modal
                open={guideOpen}
                onClose={() => setGuideOpen(false)}
                title="Lead Capture Setup Guide"
                subtitle="How ModrixCRM turns public form submissions into pipeline revenue."
                maxWidth="lg"
            >
                <div className="space-y-3 text-[13px] text-[var(--crm-text)]">
                    <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3">
                        <p className="font-semibold">1. Configure Fields & CRM Mapping</p>
                        <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                            Define form fields and choose whether submissions create Qualified Leads, auto-assign owners, and open Deals automatically.
                        </p>
                    </div>
                    <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3">
                        <p className="font-semibold">2. Share or Embed Anywhere</p>
                        <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                            Use the hosted public URL (/f/your-slug) or copy the responsive iframe embed snippet into your website or landing pages.
                        </p>
                    </div>
                    <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3">
                        <p className="font-semibold">3. Track Conversion & Pipeline Impact</p>
                        <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                            Open any form&apos;s Analytics page to inspect views, submission trends, conversion funnels, lead sources, and generated deals.
                        </p>
                    </div>
                    <div className="flex justify-end pt-2">
                        <button
                            type="button"
                            onClick={() => setGuideOpen(false)}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                        >
                            Got it
                        </button>
                    </div>
                </div>
            </Modal>
        </AppLayout>
    );
}
