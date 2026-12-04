import React, { useMemo, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Activity,
    ArrowDownRight,
    ArrowRight,
    BarChart3,
    Briefcase,
    Building2,
    Calendar,
    CheckCircle2,
    CheckSquare,
    ChevronDown,
    ChevronUp,
    DollarSign,
    Download,
    Edit2,
    Filter,
    Flame,
    FolderPlus,
    Kanban,
    KeyRound,
    List,
    Mail,
    MessageSquarePlus,
    Phone,
    Plus,
    Search,
    Send,
    Snowflake,
    Sparkles,
    Sun,
    Target,
    Trash2,
    TrendingUp,
    UserCheck,
    UserPlus,
    Users,
    Archive,
    Eye,
    FileBarChart2,
    Lightbulb,
} from 'lucide-react';
import AppLayout, { openAiCopilot } from '@/Layouts/AppLayout';
import CallDialerModal from '@/Components/CallDialerModal';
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

interface LeadDealSummary {
    id: number;
    contact_id: number | null;
    title: string;
    value: number | string;
    stage: string;
    probability: number;
    owner_id: number | null;
    expected_close_date: string | null;
}

interface EnrichedLead extends Omit<Contact, 'deals'> {
    deals?: LeadDealSummary[];
    deals_count?: number;
    activities_count?: number;
}

interface PaginatedLeads {
    data: EnrichedLead[];
    current_page?: number;
    last_page?: number;
    per_page?: number;
    total?: number;
    links?: Array<{ url: string | null; label: string; active: boolean }>;
}

interface LeadsKpis {
    totalLeads: number;
    newLeads: number;
    qualifiedLeads: number;
    qualifiedRate?: number;
    hotLeads?: number;
    pipelineEstimate: number;
    expectedRevenue?: number;
    convertedCustomers: number;
    conversionRate?: number;
}

interface AiInsightItem {
    id: string;
    type: 'warning' | 'opportunity' | 'metric' | 'info';
    title: string;
    description: string;
    metric: string;
    actionLabel: string;
    filterParams: Record<string, string>;
}

interface LeadsIndexProps {
    leads: EnrichedLead[] | PaginatedLeads;
    kpis: LeadsKpis;
    aiInsights?: AiInsightItem[];
    industries?: string[];
    companies?: Array<Pick<Company, 'id' | 'name' | 'domain' | 'industry'>>;
    members?: User[];
    contactLists?: ContactListRecord[];
    emailTemplates?: EmailTemplateOption[];
    filters?: {
        search?: string;
        lead_status?: string;
        source?: string;
        owner_id?: string | number;
        list_id?: string | number;
        temperature?: string;
        industry?: string;
        view?: string;
    };
}

type SavedViewKey =
    | 'all'
    | 'my_leads'
    | 'hot_leads'
    | 'uncontacted'
    | 'mql'
    | 'sql'
    | 'high_revenue'
    | 'recently_active';

const PRIMARY_SEGMENTS: Array<{ key: SavedViewKey; label: string }> = [
    { key: 'all', label: 'All Leads' },
    { key: 'my_leads', label: 'My Leads' },
    { key: 'hot_leads', label: 'Hot Leads' },
];

const SECONDARY_SEGMENTS: Array<{ key: SavedViewKey; label: string }> = [
    { key: 'uncontacted', label: 'Uncontacted Leads' },
    { key: 'mql', label: 'Marketing Qualified Leads' },
    { key: 'sql', label: 'Sales Qualified Leads' },
    { key: 'high_revenue', label: 'High Revenue Potential' },
    { key: 'recently_active', label: 'Recently Active' },
];

type KanbanStageKey =
    | 'new'
    | 'contacted'
    | 'qualified'
    | 'opportunity'
    | 'proposal'
    | 'negotiation'
    | 'won'
    | 'lost';

const KANBAN_STAGES: Array<{
    key: KanbanStageKey;
    label: string;
    accent: string;
    dot: string;
}> = [
    { key: 'new', label: 'New', accent: 'border-t-sky-500', dot: 'bg-sky-500' },
    { key: 'contacted', label: 'Contacted', accent: 'border-t-indigo-500', dot: 'bg-indigo-500' },
    { key: 'qualified', label: 'Qualified', accent: 'border-t-emerald-500', dot: 'bg-emerald-500' },
    { key: 'opportunity', label: 'Opportunity', accent: 'border-t-blue-600', dot: 'bg-blue-600' },
    { key: 'proposal', label: 'Proposal', accent: 'border-t-amber-500', dot: 'bg-amber-500' },
    { key: 'negotiation', label: 'Negotiation', accent: 'border-t-purple-600', dot: 'bg-purple-600' },
    { key: 'won', label: 'Won', accent: 'border-t-emerald-600', dot: 'bg-emerald-600' },
    { key: 'lost', label: 'Lost', accent: 'border-t-rose-500', dot: 'bg-rose-500' },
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

const formatDateShort = (iso: string | null | undefined) => {
    if (!iso) return '—';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
};

const getTemperature = (score: number): 'hot' | 'warm' | 'cold' => {
    if (score >= 80) return 'hot';
    if (score >= 50) return 'warm';
    return 'cold';
};

const getLeadKanbanStage = (lead: EnrichedLead): KanbanStageKey => {
    const deal = lead.deals?.[0];
    if (lead.lead_status === 'churned' || deal?.stage === 'lost') return 'lost';
    if (lead.lead_status === 'customer' || deal?.stage === 'won') return 'won';
    if (deal?.stage === 'negotiation') return 'negotiation';
    if (deal?.stage === 'proposal') return 'proposal';
    if (deal && (deal.stage === 'qualified' || deal.stage === 'lead')) {
        return 'opportunity';
    }
    if (lead.lead_status === 'qualified') return 'qualified';
    if (lead.lead_status === 'contacted') return 'contacted';
    return 'new';
};

const getLeadProbability = (lead: EnrichedLead): number => {
    const openDeal = lead.deals?.find((d) => d.stage !== 'lost');
    if (openDeal && typeof openDeal.probability === 'number') {
        return Math.max(0, Math.min(100, openDeal.probability));
    }
    const score = Math.max(0, Math.min(100, lead.lead_score ?? 50));
    if (lead.lead_status === 'churned') return 0;
    if (lead.lead_status === 'qualified') return Math.max(60, Math.min(90, score));
    if (lead.lead_status === 'contacted') return Math.max(25, Math.min(70, Math.round(score * 0.75)));
    return Math.max(10, Math.min(50, Math.round(score * 0.5)));
};

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[#102D84] focus:outline-none focus:ring-1 focus:ring-[#102D84]';

const filterSelectClass =
    'h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12.5px] text-[var(--crm-text)] focus:border-[#102D84] focus:outline-none';

const labelClass = 'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

export default function LeadsIndex({
    leads,
    kpis = {
        totalLeads: 0,
        newLeads: 0,
        qualifiedLeads: 0,
        qualifiedRate: 0,
        hotLeads: 0,
        pipelineEstimate: 0,
        expectedRevenue: 0,
        convertedCustomers: 0,
        conversionRate: 0,
    },
    aiInsights = [],
    industries = [],
    companies = [],
    members = [],
    contactLists = [],
    emailTemplates = [],
    filters = {},
}: LeadsIndexProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const leadList: EnrichedLead[] = Array.isArray(leads) ? leads : (leads?.data ?? []);
    const pagination = Array.isArray(leads) ? null : leads;

    const [search, setSearch] = useState(filters.search ?? '');
    const [stageFilter, setStageFilter] = useState(filters.lead_status ?? '');
    const [temperatureFilter, setTemperatureFilter] = useState(filters.temperature ?? '');
    const [sourceFilter, setSourceFilter] = useState(filters.source ?? '');
    const [ownerFilter, setOwnerFilter] = useState(
        filters.owner_id ? String(filters.owner_id) : '',
    );
    const [industryFilter, setIndustryFilter] = useState(filters.industry ?? '');
    const [listFilter, setListFilter] = useState(
        filters.list_id ? String(filters.list_id) : '',
    );
    const [scoreFilter, setScoreFilter] = useState('');
    const [activeView, setActiveView] = useState<SavedViewKey>(
        (filters.view as SavedViewKey) || 'all',
    );
    const [viewMode, setViewMode] = useState<'table' | 'board' | 'funnel'>('table');
    const [showSecondaryMetrics, setShowSecondaryMetrics] = useState(false);
    const [aiInsightsExpanded, setAiInsightsExpanded] = useState(false);
    const [moreSegmentsOpen, setMoreSegmentsOpen] = useState(false);
    const [showMoreFilters, setShowMoreFilters] = useState(false);

    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [emailModalOpen, setEmailModalOpen] = useState(false);
    const [groupModalOpen, setGroupModalOpen] = useState(false);
    const [assigningLeadId, setAssigningLeadId] = useState<number | null>(null);
    const [draggedLeadId, setDraggedLeadId] = useState<number | null>(null);
    const [dragOverStage, setDragOverStage] = useState<KanbanStageKey | null>(null);

    // Create / Edit Lead Modal
    const [modalOpen, setModalOpen] = useState(false);
    const [editingLead, setEditingLead] = useState<EnrichedLead | null>(null);
    const [deletingLead, setDeletingLead] = useState<EnrichedLead | null>(null);
    const [callingLead, setCallingLead] = useState<EnrichedLead | null>(null);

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
    const [convertingLead, setConvertingLead] = useState<EnrichedLead | null>(null);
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

    // Quick Activity Modal
    const [activityLead, setActivityLead] = useState<EnrichedLead | null>(null);
    const [activityType, setActivityType] = useState<'call' | 'note' | 'meeting'>('call');
    const [activitySubject, setActivitySubject] = useState('');
    const [activityBody, setActivityBody] = useState('');
    const [activityScheduledAt, setActivityScheduledAt] = useState('');
    const [activitySaving, setActivitySaving] = useState(false);

    const applyServerFilters = (overrides: Record<string, string | number | undefined>) => {
        const next: Record<string, string> = {};
        const merged = {
            search,
            lead_status: stageFilter,
            temperature: temperatureFilter,
            source: sourceFilter,
            owner_id: ownerFilter,
            industry: industryFilter,
            list_id: listFilter,
            view: activeView,
            ...overrides,
        };

        Object.entries(merged).forEach(([k, v]) => {
            if (v !== undefined && v !== null && String(v).trim() !== '' && !(k === 'view' && v === 'all')) {
                next[k] = String(v);
            }
        });

        router.get('/leads', next, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const handleSavedViewClick = (viewKey: SavedViewKey) => {
        setActiveView(viewKey);
        applyServerFilters({ view: viewKey });
    };

    const handleInsightAction = (params: Record<string, string>) => {
        if (params.view) setActiveView(params.view as SavedViewKey);
        if (params.temperature !== undefined) setTemperatureFilter(params.temperature);
        if (params.lead_status !== undefined) setStageFilter(params.lead_status);
        if (params.source !== undefined) setSourceFilter(params.source);
        router.get('/leads', params, {
            preserveState: true,
            preserveScroll: true,
        });
    };

    const handleClearFilters = () => {
        setSearch('');
        setStageFilter('');
        setTemperatureFilter('');
        setSourceFilter('');
        setOwnerFilter('');
        setIndustryFilter('');
        setListFilter('');
        setScoreFilter('');
        setActiveView('all');
        router.get('/leads', {}, { preserveState: true, preserveScroll: true, replace: true });
    };

    const handleQuickStage = (leadId: number, nextStatus: string) => {
        router.patch(
            `/leads/${leadId}/stage`,
            { lead_status: nextStatus },
            { preserveScroll: true },
        );
    };

    const handleQuickAssignOwner = (leadId: number, newOwnerId: string) => {
        setAssigningLeadId(null);
        router.put(
            `/contacts/${leadId}`,
            { owner_id: newOwnerId ? Number(newOwnerId) : null },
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
                scheduled_at: activityType === 'meeting' && activityScheduledAt ? activityScheduledAt : undefined,
                body: activityBody.trim(),
                advance_to_contacted: true,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setActivityLead(null);
                    setActivitySubject('');
                    setActivityBody('');
                    setActivityScheduledAt('');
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
            if (ownerFilter && String(l.owner_id ?? '') !== ownerFilter) return false;
            if (industryFilter && (l.company?.industry ?? '') !== industryFilter) return false;
            if (listFilter) {
                const lid = Number(listFilter);
                if (!(l.contact_lists ?? []).some((list) => list.id === lid)) {
                    return false;
                }
            }
            const score = l.lead_score ?? 50;
            if (temperatureFilter === 'hot' && score < 80) return false;
            if (temperatureFilter === 'warm' && (score < 50 || score >= 80)) return false;
            if (temperatureFilter === 'cold' && score >= 50) return false;

            if (scoreFilter === '90+' && score < 90) return false;
            if (scoreFilter === '80+' && score < 80) return false;
            if (scoreFilter === '50+' && score < 50) return false;
            if (scoreFilter === '<50' && score >= 50) return false;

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
    }, [
        leadList,
        search,
        stageFilter,
        temperatureFilter,
        sourceFilter,
        ownerFilter,
        industryFilter,
        listFilter,
        scoreFilter,
    ]);

    const funnelStages = useMemo(() => {
        const stageCounts = KANBAN_STAGES.map((stage) => {
            const matching = displayedLeads.filter(
                (l) => getLeadKanbanStage(l) === stage.key,
            );
            const value = matching.reduce(
                (sum, l) => sum + Number(l.estimated_value ?? 0),
                0,
            );
            return {
                ...stage,
                count: matching.length,
                value,
            };
        });
        const maxCount = Math.max(1, ...stageCounts.map((s) => s.count));
        return stageCounts.map((s, idx) => {
            const prevCount = idx > 0 ? stageCounts[idx - 1].count : s.count;
            const dropOff =
                idx > 0 && prevCount > 0
                    ? Math.max(0, Math.round(((prevCount - s.count) / prevCount) * 100))
                    : 0;
            return {
                ...s,
                widthPct: Math.max(12, Math.round((s.count / maxCount) * 100)),
                dropOff,
            };
        });
    }, [displayedLeads]);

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

    const openEditModal = (lead: EnrichedLead) => {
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

    const openConvertModal = (lead: EnrichedLead, initialDealStage = 'qualified') => {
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
        setDealStage(initialDealStage);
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

    const handleKanbanDrop = (targetStage: KanbanStageKey) => {
        setDragOverStage(null);
        if (!draggedLeadId || !canMutate) return;
        const lead = leadList.find((l) => l.id === draggedLeadId);
        setDraggedLeadId(null);
        if (!lead) return;

        if (targetStage === 'new' || targetStage === 'contacted' || targetStage === 'qualified') {
            handleQuickStage(lead.id, targetStage);
            return;
        }
        if (targetStage === 'lost') {
            handleQuickStage(lead.id, 'churned');
            return;
        }
        const mappedDealStage =
            targetStage === 'opportunity' ? 'qualified' : targetStage;
        openConvertModal(lead, mappedDealStage);
    };

    const hasActiveFilters = Boolean(
        search ||
            stageFilter ||
            temperatureFilter ||
            sourceFilter ||
            ownerFilter ||
            industryFilter ||
            listFilter ||
            scoreFilter ||
            activeView !== 'all',
    );

    const qualifiedRate =
        kpis.qualifiedRate ??
        (kpis.totalLeads > 0
            ? Math.round((kpis.qualifiedLeads / kpis.totalLeads) * 1000) / 10
            : 0);
    const hotLeadsCount =
        kpis.hotLeads ?? leadList.filter((l) => (l.lead_score ?? 0) >= 80).length;
    const expectedRevenue = kpis.expectedRevenue ?? Math.round(kpis.pipelineEstimate * 0.45);
    const conversionRate =
        kpis.conversionRate ??
        (kpis.totalLeads + kpis.convertedCustomers > 0
            ? Math.round(
                  (kpis.convertedCustomers /
                      (kpis.totalLeads + kpis.convertedCustomers)) *
                      1000,
              ) / 10
            : 0);

    const advancedFilterCount = [
        temperatureFilter,
        industryFilter,
        scoreFilter,
        listFilter,
    ].filter(Boolean).length;

    const activeSecondarySegment = SECONDARY_SEGMENTS.find(
        (seg) => seg.key === activeView,
    );

    const aiSummaryBullets =
        aiInsights.length > 0
            ? aiInsights.slice(0, 3).map((item) => `${item.title}: ${item.metric}`)
            : [
                  `${hotLeadsCount} Hot leads`,
                  `SQL rate: ${qualifiedRate}%`,
                  `Expected rev: ${formatCurrency(expectedRevenue)}`,
              ];

    return (
        <AppLayout
            title="Lead Management"
            subtitle="Manage, prioritize, and convert prospects into customers."
            headerIcon={<UserPlus className="h-4 w-4 text-white" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href="/reports"
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 text-[12.5px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <FileBarChart2 className="h-3.5 w-3.5 text-[#102D84]" />
                        View Analytics
                    </Link>
                    <a
                        href="/leads/export.csv"
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 text-[12.5px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Export
                    </a>
                    {canMutate && (
                        <SplitActionImportButton
                            entity="leads"
                            primaryLabel="Create Lead"
                            onPrimaryClick={openCreateModal}
                            heightClass="h-8"
                        />
                    )}
                </div>
            }
        >
            <div className="space-y-4">
                {/* 1. Primary 4-Card KPI Row + Expandable Secondary Metrics */}
                <div className="space-y-2.5">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="polaris-card px-4 py-3">
                            <div className="flex items-center justify-between text-[12px] font-medium text-[var(--crm-text-muted)]">
                                <span>Total Leads</span>
                                <Users className="h-3.5 w-3.5 text-[#102D84]" />
                            </div>
                            <div className="mt-1.5 flex items-baseline justify-between gap-2">
                                <span className="text-[20px] font-semibold tabular-nums text-[var(--crm-text)]">
                                    {kpis.totalLeads}
                                </span>
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                                    <TrendingUp className="h-3 w-3" />+{kpis.newLeads} new
                                </span>
                            </div>
                        </div>

                        <div className="polaris-card px-4 py-3">
                            <div className="flex items-center justify-between text-[12px] font-medium text-[var(--crm-text-muted)]">
                                <span>Hot Leads (Score &gt; 80)</span>
                                <Flame className="h-3.5 w-3.5 text-rose-500" />
                            </div>
                            <div className="mt-1.5 flex items-baseline justify-between gap-2">
                                <span className="text-[20px] font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                                    {hotLeadsCount}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => handleSavedViewClick('hot_leads')}
                                    className="text-[11.5px] font-medium text-[#102D84] hover:underline"
                                >
                                    View hot
                                </button>
                            </div>
                        </div>

                        <div className="polaris-card px-4 py-3">
                            <div className="flex items-center justify-between text-[12px] font-medium text-[var(--crm-text-muted)]">
                                <span>Pipeline Value</span>
                                <DollarSign className="h-3.5 w-3.5 text-[#102D84]" />
                            </div>
                            <div className="mt-1.5 text-[20px] font-semibold tabular-nums text-[var(--crm-text)]">
                                {formatCurrency(kpis.pipelineEstimate)}
                            </div>
                        </div>

                        <div className="polaris-card px-4 py-3">
                            <div className="flex items-center justify-between text-[12px] font-medium text-[var(--crm-text-muted)]">
                                <span>Conversion Rate (Lead → Customer)</span>
                                <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                            </div>
                            <div className="mt-1.5 flex items-baseline justify-between gap-2">
                                <span className="text-[20px] font-semibold tabular-nums text-[var(--crm-text)]">
                                    {conversionRate}%
                                </span>
                                <Link
                                    href="/contacts?view=customers"
                                    className="text-[11.5px] font-medium text-[#102D84] hover:underline"
                                >
                                    {kpis.convertedCustomers} won
                                </Link>
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end">
                        <button
                            type="button"
                            onClick={() => setShowSecondaryMetrics((prev) => !prev)}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[#102D84]"
                        >
                            {showSecondaryMetrics ? (
                                <>
                                    Hide Secondary Metrics
                                    <ChevronUp className="h-3.5 w-3.5" />
                                </>
                            ) : (
                                <>
                                    Expand Metrics
                                    <ChevronDown className="h-3.5 w-3.5" />
                                </>
                            )}
                        </button>
                    </div>

                    {showSecondaryMetrics && (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div className="polaris-card px-4 py-3">
                                <div className="flex items-center justify-between text-[12px] font-medium text-[var(--crm-text-muted)]">
                                    <span>Expected Revenue</span>
                                    <Target className="h-3.5 w-3.5 text-indigo-600" />
                                </div>
                                <div className="mt-1.5 text-[18px] font-semibold tabular-nums text-[#102D84] dark:text-indigo-400">
                                    {formatCurrency(expectedRevenue)}
                                </div>
                            </div>

                            <div className="polaris-card px-4 py-3">
                                <div className="flex items-center justify-between text-[12px] font-medium text-[var(--crm-text-muted)]">
                                    <span>Qualified Leads</span>
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                </div>
                                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                                    <span className="text-[18px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-400">
                                        {kpis.qualifiedLeads}
                                    </span>
                                    <span className="text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                        {qualifiedRate}% rate
                                    </span>
                                </div>
                            </div>

                            <div className="polaris-card px-4 py-3">
                                <div className="flex items-center justify-between text-[12px] font-medium text-[var(--crm-text-muted)]">
                                    <span>Won Customers</span>
                                    <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                                </div>
                                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                                    <span className="text-[18px] font-semibold tabular-nums text-[var(--crm-text)]">
                                        {kpis.convertedCustomers}
                                    </span>
                                    <Link
                                        href="/contacts?view=customers"
                                        className="text-[11.5px] font-medium text-[#102D84] hover:underline"
                                    >
                                        View customers
                                    </Link>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* 2. Compact Collapsible AI Insights Strip (Collapsed by default) */}
                <div className="polaris-card overflow-hidden border-[#102D84]/15">
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#102D84]/[0.04] via-transparent to-transparent px-4 py-2.5">
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#102D84] text-white">
                                <Sparkles className="h-3.5 w-3.5" />
                            </span>
                            <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                                AI Insights
                            </span>
                            <span className="hidden text-[var(--crm-border-strong)] sm:inline">
                                |
                            </span>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[var(--crm-text-muted)]">
                                {aiSummaryBullets.map((bullet, idx) => (
                                    <React.Fragment key={idx}>
                                        {idx > 0 && (
                                            <span
                                                aria-hidden="true"
                                                className="text-[var(--crm-text-muted)]/60"
                                            >
                                                ·
                                            </span>
                                        )}
                                        <span className="font-medium text-[var(--crm-text)]">
                                            {bullet}
                                        </span>
                                    </React.Fragment>
                                ))}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setAiInsightsExpanded((prev) => !prev)}
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                {aiInsightsExpanded ? (
                                    <>
                                        Collapse Insights
                                        <ChevronUp className="h-3.5 w-3.5" />
                                    </>
                                ) : (
                                    <>
                                        Expand Insights
                                        <ChevronDown className="h-3.5 w-3.5" />
                                    </>
                                )}
                            </button>
                            <Link
                                href="/ai/insights"
                                className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#102D84]/25 bg-[#EEF4FF] px-2.5 text-[12px] font-semibold text-[#102D84] transition hover:bg-[#DCE7FF]"
                            >
                                <Lightbulb className="h-3.5 w-3.5" />
                                View Full Recommendations
                            </Link>
                        </div>
                    </div>

                    {aiInsightsExpanded && (
                        <div className="border-t border-[var(--crm-border)]">
                            <div className="grid grid-cols-1 divide-y divide-[var(--crm-border)] md:grid-cols-2 lg:grid-cols-4 md:divide-x md:divide-y-0">
                                {aiInsights.length === 0 ? (
                                    <div className="col-span-full px-4 py-4 text-[12.5px] text-[var(--crm-text-muted)]">
                                        Add or qualify leads to unlock real-time AI conversion insights and next-best-action recommendations.
                                    </div>
                                ) : (
                                    aiInsights.map((insight) => {
                                        const badgeTone =
                                            insight.type === 'warning'
                                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                                : insight.type === 'opportunity'
                                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                  : 'bg-[#EEF4FF] text-[#102D84] border-[#102D84]/20';
                                        return (
                                            <div
                                                key={insight.id}
                                                className="flex flex-col justify-between gap-2.5 px-4 py-3"
                                            >
                                                <div>
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-[12.5px] font-semibold text-[var(--crm-text)]">
                                                            {insight.title}
                                                        </span>
                                                        <span
                                                            className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeTone}`}
                                                        >
                                                            {insight.metric}
                                                        </span>
                                                    </div>
                                                    <p className="mt-1 text-[12px] leading-relaxed text-[var(--crm-text-muted)]">
                                                        {insight.description}
                                                    </p>
                                                </div>
                                                <div>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleInsightAction(insight.filterParams)
                                                        }
                                                        className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#102D84] hover:underline"
                                                    >
                                                        {insight.actionLabel}
                                                        <ArrowRight className="h-3 w-3" />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 px-4 py-2">
                                <Link
                                    href="/reports"
                                    className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <FileBarChart2 className="h-3.5 w-3.5 text-[#102D84]" />
                                    Generate Report
                                </Link>
                                <button
                                    type="button"
                                    onClick={() => openAiCopilot(null)}
                                    className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[#102D84] px-2.5 text-[12px] font-semibold text-white hover:bg-[#0B2060]"
                                >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    Ask AI
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* 3. Segment Selector (3 Primary Pills + More Segments Dropdown) */}
                <div className="flex flex-wrap items-center gap-1.5">
                    {PRIMARY_SEGMENTS.map((view) => {
                        const active = activeView === view.key;
                        return (
                            <button
                                key={view.key}
                                type="button"
                                onClick={() => {
                                    setMoreSegmentsOpen(false);
                                    handleSavedViewClick(view.key);
                                }}
                                className={`shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-medium transition ${
                                    active
                                        ? 'border-[#102D84] bg-[#102D84] text-white shadow-2xs'
                                        : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:border-[#102D84]/30 hover:text-[var(--crm-text)]'
                                }`}
                            >
                                {view.label}
                            </button>
                        );
                    })}

                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => setMoreSegmentsOpen((prev) => !prev)}
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-[12px] font-medium transition ${
                                activeSecondarySegment
                                    ? 'border-[#102D84] bg-[#102D84] text-white shadow-2xs'
                                    : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:border-[#102D84]/30 hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <span>
                                {activeSecondarySegment
                                    ? activeSecondarySegment.label
                                    : 'More Segments'}
                            </span>
                            <ChevronDown className="h-3.5 w-3.5" />
                        </button>

                        {moreSegmentsOpen && (
                            <div className="absolute left-0 z-30 mt-1.5 w-56 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1 shadow-lg">
                                {SECONDARY_SEGMENTS.map((seg) => {
                                    const active = activeView === seg.key;
                                    return (
                                        <button
                                            key={seg.key}
                                            type="button"
                                            onClick={() => {
                                                setMoreSegmentsOpen(false);
                                                handleSavedViewClick(seg.key);
                                            }}
                                            className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-[12.5px] font-medium transition ${
                                                active
                                                    ? 'bg-[#EEF4FF] text-[#102D84]'
                                                    : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                            }`}
                                        >
                                            <span>{seg.label}</span>
                                            {active && (
                                                <CheckCircle2 className="h-3.5 w-3.5 text-[#102D84]" />
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* 4. Search & Clean Filters + Main View */}
                <div className="polaris-card overflow-hidden">
                    <div className="flex flex-col gap-3 border-b border-[var(--crm-border)] p-4">
                        {/* Primary Filter Row: Search, Status, Owner, Source, More Filters, View Switch */}
                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                                {/* Search */}
                                <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                    <input
                                        type="text"
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                applyServerFilters({ search });
                                            }
                                        }}
                                        placeholder="Search leads, companies, email..."
                                        className="h-8 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-8 pr-3 text-[12.5px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[#102D84] focus:outline-none"
                                    />
                                </div>

                                {/* Status */}
                                <select
                                    value={stageFilter}
                                    onChange={(e) => {
                                        setStageFilter(e.target.value);
                                        applyServerFilters({ lead_status: e.target.value });
                                    }}
                                    aria-label="Filter by Status"
                                    className={filterSelectClass}
                                >
                                    <option value="">All Statuses</option>
                                    <option value="new">New</option>
                                    <option value="contacted">Contacted</option>
                                    <option value="qualified">Qualified</option>
                                    <option value="churned">Disqualified</option>
                                </select>

                                {/* Owner */}
                                <select
                                    value={ownerFilter}
                                    onChange={(e) => {
                                        setOwnerFilter(e.target.value);
                                        applyServerFilters({ owner_id: e.target.value });
                                    }}
                                    aria-label="Filter by Owner"
                                    className={filterSelectClass}
                                >
                                    <option value="">All Owners</option>
                                    {members.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.name}
                                        </option>
                                    ))}
                                </select>

                                {/* Source */}
                                <select
                                    value={sourceFilter}
                                    onChange={(e) => {
                                        setSourceFilter(e.target.value);
                                        applyServerFilters({ source: e.target.value });
                                    }}
                                    aria-label="Filter by Source"
                                    className={filterSelectClass}
                                >
                                    <option value="">All Sources</option>
                                    {SOURCE_OPTIONS.map((s) => (
                                        <option key={s.value} value={s.value}>
                                            {s.label}
                                        </option>
                                    ))}
                                </select>

                                {/* More Filters Toggle */}
                                <button
                                    type="button"
                                    onClick={() => setShowMoreFilters((prev) => !prev)}
                                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition ${
                                        showMoreFilters || advancedFilterCount > 0
                                            ? 'border-[#102D84]/40 bg-[#EEF4FF] text-[#102D84]'
                                            : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                    }`}
                                >
                                    <Filter className="h-3.5 w-3.5" />
                                    <span>More Filters</span>
                                    {advancedFilterCount > 0 && (
                                        <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#102D84] px-1 text-[10.5px] font-semibold text-white">
                                            {advancedFilterCount}
                                        </span>
                                    )}
                                    {showMoreFilters ? (
                                        <ChevronUp className="h-3.5 w-3.5" />
                                    ) : (
                                        <ChevronDown className="h-3.5 w-3.5" />
                                    )}
                                </button>

                                {hasActiveFilters && (
                                    <button
                                        type="button"
                                        onClick={handleClearFilters}
                                        className="text-[12px] font-medium text-[#102D84] hover:underline"
                                    >
                                        Reset filters
                                    </button>
                                )}
                            </div>

                            {/* View Switch: Table | Kanban | Funnel */}
                            <div className="inline-flex h-8 shrink-0 items-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                                <button
                                    type="button"
                                    onClick={() => setViewMode('table')}
                                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition ${
                                        viewMode === 'table'
                                            ? 'bg-[#102D84] text-white'
                                            : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    <List className="h-3.5 w-3.5" />
                                    Table
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewMode('board')}
                                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition ${
                                        viewMode === 'board'
                                            ? 'bg-[#102D84] text-white'
                                            : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    <Kanban className="h-3.5 w-3.5" />
                                    Kanban
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewMode('funnel')}
                                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition ${
                                        viewMode === 'funnel'
                                            ? 'bg-[#102D84] text-white'
                                            : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    <BarChart3 className="h-3.5 w-3.5" />
                                    Funnel
                                </button>
                            </div>
                        </div>

                        {/* Collapsible Secondary Filters: Temperature, Industry, Score, Lists */}
                        {showMoreFilters && (
                            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--crm-border)] pt-3">
                                <span className="text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                    Advanced:
                                </span>

                                <select
                                    value={temperatureFilter}
                                    onChange={(e) => {
                                        setTemperatureFilter(e.target.value);
                                        applyServerFilters({ temperature: e.target.value });
                                    }}
                                    aria-label="Filter by Temperature"
                                    className={filterSelectClass}
                                >
                                    <option value="">All Temperatures</option>
                                    <option value="hot">Hot (80–100)</option>
                                    <option value="warm">Warm (50–79)</option>
                                    <option value="cold">Cold (0–49)</option>
                                </select>

                                <select
                                    value={industryFilter}
                                    onChange={(e) => {
                                        setIndustryFilter(e.target.value);
                                        applyServerFilters({ industry: e.target.value });
                                    }}
                                    aria-label="Filter by Industry"
                                    className={filterSelectClass}
                                >
                                    <option value="">All Industries</option>
                                    {industries.map((ind) => (
                                        <option key={ind} value={ind}>
                                            {ind}
                                        </option>
                                    ))}
                                </select>

                                <select
                                    value={scoreFilter}
                                    onChange={(e) => setScoreFilter(e.target.value)}
                                    aria-label="Filter by Score"
                                    className={filterSelectClass}
                                >
                                    <option value="">Any Score</option>
                                    <option value="90+">Score 90+</option>
                                    <option value="80+">Score 80+</option>
                                    <option value="50+">Score 50+</option>
                                    <option value="<50">Score &lt; 50</option>
                                </select>

                                {contactLists.length > 0 && (
                                    <select
                                        value={listFilter}
                                        onChange={(e) => {
                                            setListFilter(e.target.value);
                                            applyServerFilters({ list_id: e.target.value });
                                        }}
                                        aria-label="Filter by contact group or list"
                                        className={filterSelectClass}
                                    >
                                        <option value="">All Lists</option>
                                        {contactLists.map((list) => (
                                            <option key={list.id} value={list.id}>
                                                {list.name} ({list.contacts_count ?? 0})
                                            </option>
                                        ))}
                                    </select>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Bulk Actions Bar */}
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
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#102D84] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#0B2060]"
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

                    {/* VIEW 1: KANBAN VIEW (8 Stages) */}
                    {viewMode === 'board' ? (
                        <div className="overflow-x-auto p-4">
                            <div className="flex min-w-max gap-3">
                                {KANBAN_STAGES.map((col) => {
                                    const colLeads = displayedLeads.filter(
                                        (l) => getLeadKanbanStage(l) === col.key,
                                    );
                                    const colValue = colLeads.reduce(
                                        (sum, l) => sum + Number(l.estimated_value ?? 0),
                                        0,
                                    );
                                    const isDragOver = dragOverStage === col.key;

                                    return (
                                        <div
                                            key={col.key}
                                            onDragOver={(e) => {
                                                e.preventDefault();
                                                setDragOverStage(col.key);
                                            }}
                                            onDragLeave={() => setDragOverStage(null)}
                                            onDrop={() => handleKanbanDrop(col.key)}
                                            className={`flex w-72 shrink-0 flex-col rounded-xl border border-t-2 ${col.accent} bg-[var(--crm-surface-muted)]/50 p-3 transition ${
                                                isDragOver
                                                    ? 'border-[#102D84] bg-[#EEF4FF]/40'
                                                    : 'border-[var(--crm-border)]'
                                            }`}
                                        >
                                            <div className="mb-2.5 flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-1.5">
                                                    <span className={`h-2 w-2 rounded-full ${col.dot}`} />
                                                    <span className="text-[12.5px] font-semibold text-[var(--crm-text)]">
                                                        {col.label}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <span className="text-[11px] font-medium tabular-nums text-[var(--crm-text-muted)]">
                                                        {formatCurrency(colValue)}
                                                    </span>
                                                    <Badge variant="neutral" size="sm">
                                                        {colLeads.length}
                                                    </Badge>
                                                </div>
                                            </div>

                                            <div className="space-y-2.5">
                                                {colLeads.length === 0 ? (
                                                    <div className="rounded-lg border border-dashed border-[var(--crm-border)] py-8 text-center text-[12px] text-[var(--crm-text-muted)]">
                                                        Drop lead here
                                                    </div>
                                                ) : (
                                                    colLeads.map((lead) => {
                                                        const score = Math.max(
                                                            0,
                                                            Math.min(100, lead.lead_score ?? 50),
                                                        );
                                                        const temp = getTemperature(score);
                                                        return (
                                                            <div
                                                                key={lead.id}
                                                                draggable={canMutate}
                                                                onDragStart={() =>
                                                                    setDraggedLeadId(lead.id)
                                                                }
                                                                onDragEnd={() => {
                                                                    setDraggedLeadId(null);
                                                                    setDragOverStage(null);
                                                                }}
                                                                className="cursor-grab rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3 shadow-2xs transition hover:border-[#102D84]/40 active:cursor-grabbing"
                                                            >
                                                                <div className="flex items-start justify-between gap-2">
                                                                    <Link
                                                                        href={`/leads/${lead.id}`}
                                                                        className="text-[13px] font-semibold text-[var(--crm-text)] hover:text-[#102D84]"
                                                                    >
                                                                        {lead.name}
                                                                    </Link>
                                                                    <span
                                                                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold ${
                                                                            temp === 'hot'
                                                                                ? 'bg-rose-50 text-rose-700'
                                                                                : temp === 'warm'
                                                                                  ? 'bg-amber-50 text-amber-700'
                                                                                  : 'bg-sky-50 text-sky-700'
                                                                        }`}
                                                                    >
                                                                        {score}
                                                                    </span>
                                                                </div>
                                                                <div className="mt-0.5 truncate text-[12px] text-[var(--crm-text-muted)]">
                                                                    {lead.company?.name ||
                                                                        lead.company_name ||
                                                                        lead.role_title ||
                                                                        '—'}
                                                                </div>
                                                                <div className="mt-2.5 flex items-center justify-between border-t border-[var(--crm-border)] pt-2 text-[11.5px]">
                                                                    <span className="font-semibold tabular-nums text-[var(--crm-text)]">
                                                                        {formatCurrency(
                                                                            lead.estimated_value,
                                                                        )}
                                                                    </span>
                                                                    <span className="text-[var(--crm-text-muted)]">
                                                                        {lead.owner?.name ??
                                                                            'Unassigned'}
                                                                    </span>
                                                                </div>
                                                                <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--crm-text-muted)]">
                                                                    <span>
                                                                        Last:{' '}
                                                                        {formatDateShort(
                                                                            lead.last_contacted_at,
                                                                        )}
                                                                    </span>
                                                                    {canMutate && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                openConvertModal(
                                                                                    lead,
                                                                                )
                                                                            }
                                                                            className="font-semibold text-[#102D84] hover:underline"
                                                                        >
                                                                            Convert
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        );
                                                    })
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ) : viewMode === 'funnel' ? (
                        /* VIEW 2: FUNNEL VIEW */
                        <div className="p-5">
                            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                        Stage Conversion Funnel
                                    </h3>
                                    <p className="text-[12px] text-[var(--crm-text-muted)]">
                                        Lead progression, stage drop-off rates, and pipeline value across all 8 stages
                                    </p>
                                </div>
                                <span className="text-[12.5px] font-semibold text-[var(--crm-text)]">
                                    Total Shown: {displayedLeads.length} leads (
                                    {formatCurrency(
                                        displayedLeads.reduce(
                                            (acc, l) => acc + Number(l.estimated_value ?? 0),
                                            0,
                                        ),
                                    )}
                                    )
                                </span>
                            </div>

                            <div className="space-y-2.5">
                                {funnelStages.map((stage, idx) => (
                                    <div
                                        key={stage.key}
                                        className="grid grid-cols-1 items-center gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/30 px-4 py-3 sm:grid-cols-12"
                                    >
                                        <div className="flex items-center gap-2 sm:col-span-3">
                                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#102D84]/10 text-[11px] font-semibold text-[#102D84]">
                                                {idx + 1}
                                            </span>
                                            <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                {stage.label}
                                            </span>
                                        </div>
                                        <div className="sm:col-span-5">
                                            <div className="h-6 w-full overflow-hidden rounded-lg bg-[var(--crm-surface-muted)]">
                                                <div
                                                    className="flex h-full items-center rounded-lg bg-[#102D84] px-2.5 text-[11px] font-semibold text-white transition-all"
                                                    style={{ width: `${stage.widthPct}%` }}
                                                >
                                                    {stage.count}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center justify-between gap-3 text-[12px] sm:col-span-4 sm:justify-end">
                                            <span className="font-semibold tabular-nums text-[var(--crm-text)]">
                                                {formatCurrency(stage.value)}
                                            </span>
                                            {idx > 0 ? (
                                                <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                                                    <ArrowDownRight className="h-3 w-3" />
                                                    {stage.dropOff}% drop-off
                                                </span>
                                            ) : (
                                                <span className="rounded-full bg-[#EEF4FF] px-2 py-0.5 text-[11px] font-medium text-[#102D84]">
                                                    Top of funnel
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : (
                        /* VIEW 3: TABLE VIEW */
                        <>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-[13px]">
                                    <thead>
                                        <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[11.5px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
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
                                            <th className="px-3 py-2.5">Name</th>
                                            <th className="px-3 py-2.5">Company</th>
                                            <th className="px-3 py-2.5">Job Title</th>
                                            <th className="px-3 py-2.5">Score / Temp</th>
                                            <th className="px-3 py-2.5">Status</th>
                                            <th className="px-3 py-2.5">Owner</th>
                                            <th className="px-3 py-2.5">Source</th>
                                            <th className="px-3 py-2.5 text-right">Pipeline Value</th>
                                            <th className="px-3 py-2.5 text-right">Prob.</th>
                                            <th className="px-3 py-2.5">Last Activity</th>
                                            <th className="px-3 py-2.5">Created</th>
                                            <th className="px-3 py-2.5 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {displayedLeads.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={canMutate ? 13 : 12}
                                                    className="px-4 py-12 text-center text-[13.5px] text-[var(--crm-text-muted)]"
                                                >
                                                    No leads match your current filters.
                                                </td>
                                            </tr>
                                        ) : (
                                            displayedLeads.map((lead) => {
                                                const score = Math.max(
                                                    0,
                                                    Math.min(100, lead.lead_score ?? 50),
                                                );
                                                const temp = getTemperature(score);
                                                const probability = getLeadProbability(lead);

                                                return (
                                                    <tr
                                                        key={lead.id}
                                                        className="group transition hover:bg-[var(--crm-surface-muted)]/60"
                                                    >
                                                        {canMutate && (
                                                            <td className="px-3 py-3 pl-4">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={selectedIds.includes(
                                                                        lead.id,
                                                                    )}
                                                                    onChange={() =>
                                                                        toggleSelectLead(lead.id)
                                                                    }
                                                                    aria-label={`Select ${lead.name}`}
                                                                />
                                                            </td>
                                                        )}

                                                        {/* Name -> /leads/{lead.id} */}
                                                        <td className="px-3 py-3">
                                                            <Link
                                                                href={`/leads/${lead.id}`}
                                                                className="font-semibold text-[var(--crm-text)] hover:text-[#102D84] hover:underline"
                                                            >
                                                                {lead.name}
                                                            </Link>
                                                            {lead.email && (
                                                                <div className="mt-0.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                                    {lead.email}
                                                                </div>
                                                            )}
                                                        </td>

                                                        {/* Company */}
                                                        <td className="px-3 py-3">
                                                            {lead.company ? (
                                                                <Link
                                                                    href={`/companies/${lead.company.id}`}
                                                                    className="inline-flex items-center gap-1 font-medium text-[#102D84] hover:underline"
                                                                >
                                                                    <Building2 className="h-3.5 w-3.5 shrink-0" />
                                                                    <span className="truncate max-w-[140px]">
                                                                        {lead.company.name}
                                                                    </span>
                                                                </Link>
                                                            ) : lead.company_name ? (
                                                                <span className="inline-flex items-center gap-1 text-[var(--crm-text)]">
                                                                    <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--crm-text-muted)]" />
                                                                    <span className="truncate max-w-[140px]">
                                                                        {lead.company_name}
                                                                    </span>
                                                                </span>
                                                            ) : (
                                                                <span className="text-[var(--crm-text-muted)]">
                                                                    —
                                                                </span>
                                                            )}
                                                        </td>

                                                        {/* Job Title */}
                                                        <td className="px-3 py-3 text-[12.5px] text-[var(--crm-text-muted)]">
                                                            {lead.role_title || '—'}
                                                        </td>

                                                        {/* Lead Score + Temperature badge */}
                                                        <td className="px-3 py-3">
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="font-semibold tabular-nums text-[var(--crm-text)]">
                                                                    {score}
                                                                </span>
                                                                {temp === 'hot' ? (
                                                                    <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                                                                        <Flame className="h-3 w-3" />
                                                                        Hot
                                                                    </span>
                                                                ) : temp === 'warm' ? (
                                                                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                                                                        <Sun className="h-3 w-3" />
                                                                        Warm
                                                                    </span>
                                                                ) : (
                                                                    <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                                                                        <Snowflake className="h-3 w-3" />
                                                                        Cold
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>

                                                        {/* Status */}
                                                        <td className="px-3 py-3">
                                                            <LeadStatusBadge
                                                                status={lead.lead_status}
                                                            />
                                                        </td>

                                                        {/* Owner */}
                                                        <td className="px-3 py-3 text-[12.5px] text-[var(--crm-text-muted)]">
                                                            {assigningLeadId === lead.id && canMutate ? (
                                                                <select
                                                                    autoFocus
                                                                    defaultValue={
                                                                        lead.owner_id
                                                                            ? String(lead.owner_id)
                                                                            : ''
                                                                    }
                                                                    onBlur={() =>
                                                                        setAssigningLeadId(null)
                                                                    }
                                                                    onChange={(e) =>
                                                                        handleQuickAssignOwner(
                                                                            lead.id,
                                                                            e.target.value,
                                                                        )
                                                                    }
                                                                    className="h-7 rounded border border-[#102D84] bg-[var(--crm-surface)] px-1.5 text-[12px]"
                                                                >
                                                                    <option value="">Unassigned</option>
                                                                    {members.map((m) => (
                                                                        <option
                                                                            key={m.id}
                                                                            value={m.id}
                                                                        >
                                                                            {m.name}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            ) : (
                                                                <span>{lead.owner?.name ?? '—'}</span>
                                                            )}
                                                        </td>

                                                        {/* Lead Source */}
                                                        <td className="px-3 py-3">
                                                            {lead.source ? (
                                                                <Badge variant="neutral" size="sm">
                                                                    {lead.source.replace(/_/g, ' ')}
                                                                </Badge>
                                                            ) : (
                                                                '—'
                                                            )}
                                                        </td>

                                                        {/* Pipeline Value */}
                                                        <td className="px-3 py-3 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                            {lead.estimated_value
                                                                ? formatCurrency(
                                                                      lead.estimated_value,
                                                                  )
                                                                : '—'}
                                                        </td>

                                                        {/* Probability */}
                                                        <td className="px-3 py-3 text-right tabular-nums text-[12.5px] text-[var(--crm-text-muted)]">
                                                            {probability}%
                                                        </td>

                                                        {/* Last Activity */}
                                                        <td className="px-3 py-3 text-[12px] text-[var(--crm-text-muted)]">
                                                            <div className="flex items-center gap-1">
                                                                <Activity className="h-3 w-3 shrink-0" />
                                                                <span>
                                                                    {formatDateShort(
                                                                        lead.last_contacted_at,
                                                                    )}
                                                                </span>
                                                            </div>
                                                        </td>

                                                        {/* Created Date */}
                                                        <td className="px-3 py-3 text-[12px] text-[var(--crm-text-muted)]">
                                                            {formatDateShort(lead.created_at)}
                                                        </td>

                                                        {/* Hover Quick Actions + Primary Actions */}
                                                        <td className="px-3 py-3 text-right">
                                                            <div className="inline-flex items-center gap-1">
                                                                <Link
                                                                    href={`/leads/${lead.id}`}
                                                                    className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[#102D84]"
                                                                    title="View Profile"
                                                                >
                                                                    <Eye className="h-3.5 w-3.5" />
                                                                </Link>

                                                                {canMutate && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            openConvertModal(lead)
                                                                        }
                                                                        className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#102D84] px-2 text-[11.5px] font-semibold text-white transition hover:bg-[#0B2060]"
                                                                        title="Create Deal / Convert Lead"
                                                                    >
                                                                        <UserCheck className="h-3 w-3" />
                                                                        Convert
                                                                    </button>
                                                                )}

                                                                {canMutate && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            setCallingLead(
                                                                                lead,
                                                                            )
                                                                        }
                                                                        className="rounded p-1 text-emerald-600 hover:bg-emerald-500/10"
                                                                        title={
                                                                            lead.phone
                                                                                ? `Call ${lead.phone}`
                                                                                : 'Call / Log Call'
                                                                        }
                                                                    >
                                                                        <Phone className="h-3.5 w-3.5" />
                                                                    </button>
                                                                )}

                                                                {canMutate && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            openEditModal(lead)
                                                                        }
                                                                        className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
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
                                                                        className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-rose-500/10 hover:text-[#8E1F0B]"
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

                            {pagination && (pagination.last_page ?? 1) > 1 && (
                                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--crm-border)] px-4 py-2.5 text-[12px] text-[var(--crm-text-muted)]">
                                    <span>
                                        Page {pagination.current_page ?? 1} of{' '}
                                        {pagination.last_page ?? 1} ({pagination.total ?? leadList.length}{' '}
                                        leads)
                                    </span>
                                    <div className="flex flex-wrap items-center gap-1">
                                        {(pagination.links ?? []).map((link, idx) => (
                                            <button
                                                key={idx}
                                                type="button"
                                                disabled={!link.url}
                                                onClick={() => {
                                                    if (link.url) {
                                                        router.visit(link.url, {
                                                            preserveState: true,
                                                            preserveScroll: true,
                                                        });
                                                    }
                                                }}
                                                className={`rounded-md border px-2.5 py-1 text-[12px] font-medium transition ${
                                                    link.active
                                                        ? 'border-[#102D84] bg-[#102D84] text-white'
                                                        : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-40'
                                                }`}
                                                dangerouslySetInnerHTML={{ __html: link.label }}
                                            />
                                        ))}
                                    </div>
                                </div>
                            )}
                        </>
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
                                <Building2 className="h-4 w-4 text-[#102D84]" />
                                1. Wire Company Account
                            </span>
                            <div className="inline-flex rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5 text-[12px]">
                                <button
                                    type="button"
                                    onClick={() => setCompanyMode('create')}
                                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                                        companyMode === 'create'
                                            ? 'bg-[#102D84] text-white'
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
                                            ? 'bg-[#102D84] text-white'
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
                                <Briefcase className="h-4 w-4 text-[#102D84]" />
                                2. Open &amp; Wire Deal in Pipeline
                            </span>
                            <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={createDeal}
                                    onChange={(e) => setCreateDeal(e.target.checked)}
                                    className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[#102D84]"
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
                                <KeyRound className="h-4 w-4 text-[#102D84]" />
                                3. Client Portal Login (Optional)
                            </span>
                            <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={enablePortal}
                                    onChange={(e) => setEnablePortal(e.target.checked)}
                                    className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[#102D84]"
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
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#102D84] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#0B2060] disabled:opacity-50"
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
                maxWidth="lg"
            >
                <form onSubmit={handleLeadSubmit} className="space-y-4">
                    <div className="text-right text-[11px] text-[#444444]">
                        <span className="text-[#BA0517]">*</span> = Required Information
                    </div>

                    <div className="rounded bg-[#F3F3F3] px-3 py-1.5 text-[14px] font-normal text-[#181818]">
                        About
                    </div>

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
                    </div>

                    <div className="rounded bg-[#F3F3F3] px-3 py-1.5 text-[14px] font-normal text-[#181818]">
                        Get in Touch
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                                                    ? 'border-[#102D84] bg-[var(--crm-surface)] text-[var(--crm-text)]'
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
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:border-[#102D84] focus:outline-none"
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
                            className="rounded-lg bg-[#102D84] px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-[#0B2060]"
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

            {/* Quick Log Call / Note / Meeting Modal */}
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
                    {activityType === 'meeting' && (
                        <div>
                            <label className="mb-1.5 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                Meeting Date &amp; Time (Added to Calendar)
                            </label>
                            <input
                                type="datetime-local"
                                value={activityScheduledAt}
                                onChange={(e) => setActivityScheduledAt(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                            />
                        </div>
                    )}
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
                            className="rounded-lg bg-[#102D84] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#0B2060] disabled:opacity-50"
                        >
                            {activitySaving ? 'Saving...' : 'Save Activity'}
                        </button>
                    </div>
                </form>
            </Modal>

            <CallDialerModal
                open={Boolean(callingLead)}
                onClose={() => setCallingLead(null)}
                contactId={callingLead?.id ?? 0}
                contactName={callingLead?.name ?? ''}
                contactPhone={callingLead?.phone}
            />
        </AppLayout>
    );
}
