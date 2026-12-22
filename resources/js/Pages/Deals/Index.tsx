import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertTriangle,
    ArrowDownRight,
    ArrowUpRight,
    Bookmark,
    Briefcase,
    Building2,
    Calendar,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Clock,
    Download,
    Edit2,
    FileText,
    FolderPlus,
    GripVertical,
    History,
    Home,
    LayoutGrid,
    MoreHorizontal,
    PanelRightClose,
    PanelRightOpen,
    Plus,
    Search,
    SlidersHorizontal,
    Sparkles,
    Table as TableIcon,
    Trash2,
    TrendingUp,
    X,
} from 'lucide-react';
import AppLayout, { openAiCopilot } from '@/Layouts/AppLayout';
import { useCreateFromLink } from '@/lib/createFromLink';
import { ScoreBadge, StageBadge } from '@/Components/Badge';
import DealWorkspaceModal from '@/Components/Deals/DealWorkspaceModal';
import Modal from '@/Components/Modal';
import CustomFieldsCard from '@/Components/CustomFieldsCard';
import type {
    ActivityType,
    Company,
    Contact,
    Deal,
    DealStage,
    PageProps,
    Property,
    User,
} from '@/types';

interface DealsIndexProps {
    deals: Deal[];
    companies?: Company[];
    contacts?: Contact[];
    properties?: Array<Pick<Property, 'id' | 'code' | 'name' | 'status' | 'property_type' | 'city' | 'monthly_rent' | 'asking_price'>>;
    members?: User[];
    filters?: {
        search?: string;
        stage?: string;
        owner_id?: string;
        company_id?: string;
    };
}

const STAGES: Array<{
    key: DealStage;
    label: string;
    accent: string;
    dotColor: string;
    headerBg: string;
    badgeCls: string;
    defaultProb: number;
}> = [
    {
        key: 'lead',
        label: 'Lead',
        accent: 'border-t-slate-400 dark:border-t-slate-500',
        dotColor: 'bg-slate-400',
        headerBg: 'bg-slate-50/90 dark:bg-slate-800/40',
        badgeCls: 'bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200',
        defaultProb: 20,
    },
    {
        key: 'qualified',
        label: 'Qualified',
        accent: 'border-t-blue-500',
        dotColor: 'bg-blue-500',
        headerBg: 'bg-blue-50/80 dark:bg-blue-950/30',
        badgeCls: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
        defaultProb: 40,
    },
    {
        key: 'proposal',
        label: 'Proposal',
        accent: 'border-t-purple-500',
        dotColor: 'bg-purple-500',
        headerBg: 'bg-purple-50/80 dark:bg-purple-950/30',
        badgeCls: 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300',
        defaultProb: 60,
    },
    {
        key: 'negotiation',
        label: 'Negotiation',
        accent: 'border-t-orange-500',
        dotColor: 'bg-orange-500',
        headerBg: 'bg-orange-50/80 dark:bg-orange-950/30',
        badgeCls: 'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300',
        defaultProb: 80,
    },
    {
        key: 'won',
        label: 'Won',
        accent: 'border-t-emerald-500',
        dotColor: 'bg-emerald-500',
        headerBg: 'bg-emerald-50/80 dark:bg-emerald-950/30',
        badgeCls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
        defaultProb: 100,
    },
    {
        key: 'lost',
        label: 'Lost',
        accent: 'border-t-rose-500',
        dotColor: 'bg-rose-500',
        headerBg: 'bg-rose-50/80 dark:bg-rose-950/30',
        badgeCls: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
        defaultProb: 0,
    },
];

interface SavedDealFilter {
    id: string;
    name: string;
    search: string;
    stage: string;
    owner: string;
    company: string;
    valueRange: string;
    closeDate: string;
    aiScore: string;
    probability: string;
    quickFilter: string;
}

const SAVED_FILTERS_KEY = 'modrix_deals_saved_filters_v1';
const RECENT_FILTERS_KEY = 'modrix_deals_recent_filters_v1';

function Sparkline({ data, color }: { data: number[]; color: string }) {
    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const width = 64;
    const height = 22;
    const points = data
        .map((v, idx) => {
            const x = (idx / Math.max(1, data.length - 1)) * width;
            const y = height - ((v - min) / range) * (height - 4) - 2;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
    return (
        <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            className="shrink-0 overflow-visible"
            aria-hidden="true"
        >
            <polyline
                fill="none"
                stroke={color}
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={points}
            />
        </svg>
    );
}

function AiScoreRing({ score }: { score: number | null | undefined }) {
    if (score === null || score === undefined) {
        return (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--crm-text-muted)]">
                AI —
            </span>
        );
    }
    const clamped = Math.max(0, Math.min(100, Math.round(score)));
    const strokeColor =
        clamped >= 90
            ? '#10B981'
            : clamped >= 70
              ? '#3B82F6'
              : clamped >= 50
                ? '#F59E0B'
                : '#EF4444';
    const textCls =
        clamped >= 90
            ? 'text-emerald-700 dark:text-emerald-400'
            : clamped >= 70
              ? 'text-blue-700 dark:text-blue-400'
              : clamped >= 50
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-rose-700 dark:text-rose-400';

    const radius = 8;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (clamped / 100) * circumference;

    return (
        <span
            className={`inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums ${textCls}`}
            title={`AI Score: ${clamped}%`}
        >
            <svg width="20" height="20" viewBox="0 0 20 20" className="-rotate-90">
                <circle
                    cx="10"
                    cy="10"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.16"
                    strokeWidth="2.5"
                />
                <circle
                    cx="10"
                    cy="10"
                    r={radius}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth="2.5"
                    strokeDasharray={circumference}
                    strokeDashoffset={offset}
                    strokeLinecap="round"
                />
            </svg>
            <span>AI {clamped}%</span>
        </span>
    );
}

function getDealPriorityBadge(deal: Deal): {
    label: string;
    emoji: string;
    cls: string;
} | null {
    const isClosed = deal.stage === 'won' || deal.stage === 'lost';
    if (isClosed) return null;

    const now = Date.now();
    const todayStr = new Date().toISOString().slice(0, 10);
    const isOverdue =
        Boolean(deal.expected_close_date) &&
        deal.expected_close_date!.slice(0, 10) < todayStr;
    const score = deal.ai_win_score;
    const val = Number(deal.value ?? 0);
    const updatedMs = deal.updated_at ? new Date(deal.updated_at).getTime() : null;
    const createdMs = deal.created_at ? new Date(deal.created_at).getTime() : null;
    const stalledDays =
        updatedMs && !Number.isNaN(updatedMs)
            ? (now - updatedMs) / (1000 * 60 * 60 * 24)
            : 0;
    const ageDays =
        createdMs && !Number.isNaN(createdMs)
            ? (now - createdMs) / (1000 * 60 * 60 * 24)
            : 999;

    if (isOverdue || (score !== null && score !== undefined && score < 50)) {
        return {
            emoji: '⚠',
            label: 'At Risk',
            cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
        };
    }
    if (stalledDays > 14) {
        return {
            emoji: '⏳',
            label: 'Stalled',
            cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
        };
    }
    if (deal.stage === 'negotiation' && (deal.probability ?? 0) >= 75) {
        return {
            emoji: '✅',
            label: 'Ready To Close',
            cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
        };
    }
    if ((score !== null && score !== undefined && score >= 85) || (deal.probability ?? 0) >= 80) {
        return {
            emoji: '🔥',
            label: 'Hot Opportunity',
            cls: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
        };
    }
    if (val >= 100000) {
        return {
            emoji: '⭐',
            label: 'High Value',
            cls: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
        };
    }
    if (ageDays <= 7) {
        return {
            emoji: '🆕',
            label: 'New Deal',
            cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
        };
    }
    return null;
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

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass =
    'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

export default function DealsIndex({
    deals = [],
    companies = [],
    contacts = [],
    properties = [],
    members = [],
    filters = {},
}: DealsIndexProps) {
    const { currentRole, moduleSetup } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const propertiesEnabled = moduleSetup?.modules?.properties !== false;

    const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
    const [search, setSearch] = useState(filters.search ?? '');
    const [stageFilter, setStageFilter] = useState<string>(filters.stage ?? '');
    const [boardDeals, setBoardDeals] = useState<Deal[]>(deals);
    const [ownerFilter, setOwnerFilter] = useState<string>(filters.owner_id ?? '');
    const [companyFilter, setCompanyFilter] = useState<string>(filters.company_id ?? '');
    const [valueRangeFilter, setValueRangeFilter] = useState<string>('');
    const [closeDateFilter, setCloseDateFilter] = useState<string>('');
    const [aiScoreFilter, setAiScoreFilter] = useState<string>('');
    const [probFilter, setProbFilter] = useState<string>('');
    const [quickFilter, setQuickFilter] = useState<string>('');
    const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
    const [insightsOpen, setInsightsOpen] = useState(false);
    const [collapsedStages, setCollapsedStages] = useState<Record<string, boolean>>({});
    const [selectedDealIds, setSelectedDealIds] = useState<number[]>([]);
    const [openCardMenuId, setOpenCardMenuId] = useState<number | null>(null);
    const [contextMenu, setContextMenu] = useState<{
        deal: Deal;
        x: number;
        y: number;
    } | null>(null);
    const [dropToast, setDropToast] = useState<string | null>(null);
    const [savedFilters, setSavedFilters] = useState<SavedDealFilter[]>(() => {
        try {
            const raw = localStorage.getItem(SAVED_FILTERS_KEY);
            return raw ? (JSON.parse(raw) as SavedDealFilter[]) : [];
        } catch {
            return [];
        }
    });
    const [recentFilters, setRecentFilters] = useState<SavedDealFilter[]>(() => {
        try {
            const raw = localStorage.getItem(RECENT_FILTERS_KEY);
            return raw ? (JSON.parse(raw) as SavedDealFilter[]) : [];
        } catch {
            return [];
        }
    });
    const boardScrollRef = useRef<HTMLDivElement | null>(null);
    const [draggedDealId, setDraggedDealId] = useState<number | null>(null);
    const [dragOverStage, setDragOverStage] = useState<DealStage | null>(null);
    const [dropBeforeId, setDropBeforeId] = useState<number | null>(null);
    const [movingDealId, setMovingDealId] = useState<number | null>(null);
    const [recentlyMovedId, setRecentlyMovedId] = useState<number | null>(null);
    const [kanbanError, setKanbanError] = useState<string | null>(null);
    const [announcement, setAnnouncement] = useState('');

    useEffect(() => {
        setBoardDeals(deals);
    }, [deals]);
    const [scoringDealId, setScoringDealId] = useState<number | null>(null);
    const [convertingDealId, setConvertingDealId] = useState<number | null>(
        null,
    );
    const [quotingDealId, setQuotingDealId] = useState<number | null>(null);

    const [modalOpen, setModalOpen] = useState(false);
    const [editingDeal, setEditingDeal] = useState<Deal | null>(null);
    const [deletingDeal, setDeletingDeal] = useState<Deal | null>(null);
    const [workspaceDealId, setWorkspaceDealId] = useState<number | null>(null);
    const [pendingStageMove, setPendingStageMove] = useState<{
        targetStage: DealStage;
        beforeId: number | null;
    } | null>(null);
    const [bulkMoveTargetStage, setBulkMoveTargetStage] = useState<DealStage | null>(null);
    const [bulkActivityType, setBulkActivityType] = useState<ActivityType>('note');
    const [bulkActivitySubject, setBulkActivitySubject] = useState('');
    const [bulkMoveReason, setBulkMoveReason] = useState('');
    const [bulkMoveError, setBulkMoveError] = useState<string | null>(null);
    const [bulkMoving, setBulkMoving] = useState(false);
    const [companyQuery, setCompanyQuery] = useState('');
    const [companyDropdownOpen, setCompanyDropdownOpen] = useState(false);

    const activeWorkspaceDeal = useMemo(
        () => boardDeals.find((d) => d.id === workspaceDealId) ?? null,
        [boardDeals, workspaceDealId],
    );

    const openWorkspaceModal = (
        deal: Deal,
        stageTransition: { targetStage: DealStage; beforeId: number | null } | null = null,
    ) => {
        setOpenCardMenuId(null);
        setContextMenu(null);
        setWorkspaceDealId(deal.id);
        setPendingStageMove(stageTransition);
    };

    const handleWorkspaceDealUpdated = (updatedDeal: Deal) => {
        setBoardDeals((prev) =>
            prev.map((d) => (d.id === updatedDeal.id ? { ...d, ...updatedDeal } : d)),
        );
        setRecentlyMovedId(updatedDeal.id);
        setTimeout(() => {
            setRecentlyMovedId((cur) => (cur === updatedDeal.id ? null : cur));
        }, 500);
    };

    const form = useForm({
        title: '',
        deal_type: '',
        value: '25000',
        stage: 'lead' as DealStage,
        probability: '20',
        company_id: '',
        contact_id: '',
        property_id: '',
        owner_id: '',
        expected_close_date: '',
        notes: '',
    });

    const companySuggestions = useMemo(() => {
        const q = companyQuery.trim().toLowerCase();
        if (!q) return companies.slice(0, 8);
        return companies
            .filter(
                (c) =>
                    c.name.toLowerCase().includes(q) ||
                    (c.domain ?? '').toLowerCase().includes(q) ||
                    (c.industry ?? '').toLowerCase().includes(q) ||
                    (c.location ?? '').toLowerCase().includes(q),
            )
            .slice(0, 8);
    }, [companies, companyQuery]);

    const companyContacts = useMemo(() => {
        if (!form.data.company_id) return [];
        return contacts.filter(
            (c) => String(c.company_id ?? '') === String(form.data.company_id),
        );
    }, [contacts, form.data.company_id]);

    const handleSelectCompany = (company: Company | null) => {
        if (!company) {
            setCompanyQuery('');
            setCompanyDropdownOpen(false);
            form.setData((prev) => ({
                ...prev,
                company_id: '',
                contact_id: '',
            }));
            return;
        }

        const linkedContacts = contacts.filter(
            (c) => String(c.company_id ?? '') === String(company.id),
        );
        const primaryContact = linkedContacts[0] ?? null;

        setCompanyQuery(company.name);
        setCompanyDropdownOpen(false);
        form.setData((prev) => ({
            ...prev,
            company_id: String(company.id),
            contact_id: primaryContact ? String(primaryContact.id) : '',
        }));
    };

    const filteredDeals = useMemo(() => {
        const now = Date.now();
        const todayStr = new Date().toISOString().slice(0, 10);
        const weekAheadStr = new Date(now + 7 * 86400000).toISOString().slice(0, 10);
        const monthPrefix = todayStr.slice(0, 7);

        return boardDeals.filter((deal) => {
            if (stageFilter && deal.stage !== stageFilter) return false;
            if (ownerFilter && String(deal.owner_id ?? '') !== ownerFilter) return false;
            if (companyFilter && String(deal.company_id ?? '') !== companyFilter) return false;

            const val = Number(deal.value ?? 0);
            if (valueRangeFilter === 'under_25k' && val >= 25000) return false;
            if (valueRangeFilter === '25k_100k' && (val < 25000 || val > 100000)) return false;
            if (valueRangeFilter === 'over_100k' && val <= 100000) return false;

            const closeStr = deal.expected_close_date?.slice(0, 10) ?? '';
            if (closeDateFilter === 'overdue') {
                if (!closeStr || closeStr >= todayStr || deal.stage === 'won' || deal.stage === 'lost') return false;
            } else if (closeDateFilter === 'this_week') {
                if (!closeStr || closeStr < todayStr || closeStr > weekAheadStr) return false;
            } else if (closeDateFilter === 'this_month') {
                if (!closeStr || !closeStr.startsWith(monthPrefix)) return false;
            }

            const score = deal.ai_win_score;
            if (aiScoreFilter === '90_plus' && (score === null || score === undefined || score < 90)) return false;
            if (aiScoreFilter === '70_plus' && (score === null || score === undefined || score < 70)) return false;
            if (aiScoreFilter === 'under_50' && (score === null || score === undefined || score >= 50)) return false;

            const prob = deal.probability ?? 0;
            if (probFilter === '75_plus' && prob < 75) return false;
            if (probFilter === '50_plus' && prob < 50) return false;
            if (probFilter === 'under_50' && prob >= 50) return false;

            if (quickFilter === 'closing_week') {
                if (!closeStr || closeStr < todayStr || closeStr > weekAheadStr || deal.stage === 'won' || deal.stage === 'lost') return false;
            } else if (quickFilter === 'hot') {
                if ((score ?? 0) < 80 && prob < 75) return false;
            } else if (quickFilter === 'at_risk') {
                const isOverdue = Boolean(closeStr && closeStr < todayStr && deal.stage !== 'won' && deal.stage !== 'lost');
                const isLowScore = score !== null && score !== undefined && score < 50;
                if (!isOverdue && !isLowScore) return false;
            } else if (quickFilter === 'high_value') {
                if (val < 50000) return false;
            }

            if (search.trim()) {
                const q = search.toLowerCase();
                const hit =
                    deal.title.toLowerCase().includes(q) ||
                    (deal.company?.name ?? '').toLowerCase().includes(q) ||
                    (deal.contact?.name ?? '').toLowerCase().includes(q);
                if (!hit) return false;
            }
            return true;
        });
    }, [
        boardDeals,
        search,
        stageFilter,
        ownerFilter,
        companyFilter,
        valueRangeFilter,
        closeDateFilter,
        aiScoreFilter,
        probFilter,
        quickFilter,
    ]);

    const summary = useMemo(() => {
        let openValue = 0;
        let weightedValue = 0;
        let wonValue = 0;
        let openCount = 0;
        let wonCount = 0;
        let lostCount = 0;
        for (const d of filteredDeals) {
            const val = Number(d.value ?? 0);
            if (d.stage === 'won') {
                wonValue += val;
                wonCount += 1;
            } else if (d.stage === 'lost') {
                lostCount += 1;
            } else {
                openValue += val;
                openCount += 1;
                weightedValue += val * ((d.probability ?? 0) / 100);
            }
        }
        const totalDeals = filteredDeals.length;
        const avgDealSize =
            totalDeals > 0 ? (openValue + wonValue) / totalDeals : 0;
        const closedCount = wonCount + lostCount;
        const winRate =
            closedCount > 0 ? Math.round((wonCount / closedCount) * 100) : 0;

        return {
            openValue,
            weightedValue,
            wonValue,
            avgDealSize,
            winRate,
            openCount,
            wonCount,
        };
    }, [filteredDeals]);

    const insights = useMemo(() => {
        const now = Date.now();
        const todayStr = new Date().toISOString().slice(0, 10);
        const weekAheadStr = new Date(now + 7 * 86400000).toISOString().slice(0, 10);

        const openDeals = boardDeals.filter(
            (d) => d.stage !== 'won' && d.stage !== 'lost',
        );
        const closingThisWeek = openDeals.filter((d) => {
            const c = d.expected_close_date?.slice(0, 10);
            return Boolean(c && c >= todayStr && c <= weekAheadStr);
        });
        const stalledDeals = openDeals.filter((d) => {
            if (!d.updated_at) return false;
            const days = (now - new Date(d.updated_at).getTime()) / 86400000;
            return !Number.isNaN(days) && days > 14;
        });
        const atRiskDeals = openDeals.filter((d) => {
            const c = d.expected_close_date?.slice(0, 10);
            const overdue = Boolean(c && c < todayStr);
            const lowAi = d.ai_win_score !== null && d.ai_win_score !== undefined && d.ai_win_score < 50;
            return overdue || lowAi;
        });
        const revenueAtRisk = atRiskDeals.reduce(
            (sum, d) => sum + Number(d.value ?? 0),
            0,
        );
        const largestDeals = [...openDeals]
            .sort((a, b) => Number(b.value ?? 0) - Number(a.value ?? 0))
            .slice(0, 3);
        const predictedMonthlyRevenue = Math.round(
            summary.weightedValue * 0.42 + summary.wonValue,
        );

        return {
            closingThisWeek,
            stalledDeals,
            atRiskDeals,
            revenueAtRisk,
            largestDeals,
            predictedMonthlyRevenue,
        };
    }, [boardDeals, summary.weightedValue, summary.wonValue]);

    const openCreateModal = (defaultStage: DealStage = 'lead') => {
        setEditingDeal(null);
        const stageInfo = STAGES.find((s) => s.key === defaultStage);
        setCompanyQuery('');
        setCompanyDropdownOpen(false);
        form.setData({
            title: '',
            deal_type: '',
            value: '25000',
            stage: defaultStage,
            probability: String(stageInfo?.defaultProb ?? 25),
            company_id: '',
            contact_id: '',
            property_id: '',
            owner_id: '',
            expected_close_date: '',
            notes: '',
        });
        form.clearErrors();
        setModalOpen(true);
    };

    useCreateFromLink(() => openCreateModal('lead'), canMutate);

    const openEditModal = (deal: Deal) => {
        setEditingDeal(deal);
        const existingCo = companies.find((c) => c.id === deal.company_id);
        setCompanyQuery(existingCo?.name ?? deal.company?.name ?? '');
        setCompanyDropdownOpen(false);
        form.setData({
            title: deal.title ?? '',
            deal_type: deal.deal_type ?? '',
            value: String(deal.value ?? 0),
            stage: deal.stage,
            probability: String(deal.probability ?? 0),
            company_id: deal.company_id ? String(deal.company_id) : '',
            contact_id: deal.contact_id ? String(deal.contact_id) : '',
            property_id: deal.property_id ? String(deal.property_id) : '',
            owner_id: deal.owner_id ? String(deal.owner_id) : '',
            expected_close_date: deal.expected_close_date
                ? deal.expected_close_date.slice(0, 10)
                : '',
            notes: deal.notes ?? '',
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const payload = {
            title: form.data.title,
            deal_type: propertiesEnabled ? form.data.deal_type || null : undefined,
            value: Number(form.data.value || 0),
            stage: form.data.stage,
            probability: Number(form.data.probability || 0),
            company_id: form.data.company_id ? Number(form.data.company_id) : null,
            contact_id: form.data.contact_id ? Number(form.data.contact_id) : null,
            property_id: propertiesEnabled && form.data.property_id ? Number(form.data.property_id) : null,
            owner_id: form.data.owner_id ? Number(form.data.owner_id) : null,
            expected_close_date: form.data.expected_close_date || null,
            notes: form.data.notes || null,
        };

        if (editingDeal) {
            router.put(`/deals/${editingDeal.id}`, payload, {
                onSuccess: () => setModalOpen(false),
            });
        } else {
            router.post('/deals', payload, {
                onSuccess: () => setModalOpen(false),
            });
        }
    };

    const handleDelete = () => {
        if (!deletingDeal) return;
        router.delete(`/deals/${deletingDeal.id}`, {
            onSuccess: () => setDeletingDeal(null),
        });
    };

    const stageDealsOf = (list: Deal[], stage: DealStage) =>
        list
            .filter((d) => d.stage === stage)
            .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);

    const moveDeal = (dealId: number, targetStage: DealStage, beforeId: number | null = null) => {
        if (!canMutate) return;
        const deal = boardDeals.find((d) => d.id === dealId);
        if (!deal) return;

        const stageChanged = deal.stage !== targetStage;

        // Require stage-gate activity & reason whenever moving a deal across stages!
        if (stageChanged) {
            openWorkspaceModal(deal, { targetStage, beforeId });
            return;
        }

        const targetIds = stageDealsOf(boardDeals, targetStage)
            .map((d) => d.id)
            .filter((id) => id !== dealId);
        const insertAt =
            beforeId !== null && targetIds.includes(beforeId)
                ? targetIds.indexOf(beforeId)
                : targetIds.length;
        targetIds.splice(insertAt, 0, dealId);

        const currentIds = stageDealsOf(boardDeals, deal.stage).map((d) => d.id);
        if (currentIds.join(',') === targetIds.join(',')) return;

        const snapshot = boardDeals;
        setKanbanError(null);
        setBoardDeals((prev) =>
            prev.map((d) => {
                if (d.id === dealId) {
                    return {
                        ...d,
                        position: insertAt + 1,
                    };
                }
                const idx = targetIds.indexOf(d.id);
                return idx >= 0 && d.stage === targetStage
                    ? { ...d, position: idx + 1 }
                    : d;
            }),
        );
        setMovingDealId(dealId);
        axios
            .patch('/deals/reorder', {
                stage: targetStage,
                deal_ids: targetIds,
            })
            .catch(() => {
                setBoardDeals(snapshot);
                setKanbanError('Unable to save deal position. Changes reverted.');
            })
            .finally(() => {
                setMovingDealId((cur) => (cur === dealId ? null : cur));
            });
    };

    const moveDealsBatch = (_dealIds: number[], targetStage: DealStage) => {
        if (!canMutate || selectedDealIds.length === 0) return;
        setBulkMoveTargetStage(targetStage);
        setBulkActivityType('note');
        setBulkActivitySubject('');
        setBulkMoveReason('');
        setBulkMoveError(null);
    };

    const handleConfirmBulkStageMove = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canMutate || !bulkMoveTargetStage || selectedDealIds.length === 0) return;
        const reason = bulkMoveReason.trim();
        const actSubj = bulkActivitySubject.trim();
        if (!reason || !actSubj) {
            setBulkMoveError(
                'Please enter both an activity summary and a reason for moving the selected deals.',
            );
            return;
        }

        const snapshot = boardDeals;
        const targetStage = bulkMoveTargetStage;
        const prob =
            STAGES.find((s) => s.key === targetStage)?.defaultProb ?? 50;
        const existingIds = stageDealsOf(boardDeals, targetStage)
            .map((d) => d.id)
            .filter((id) => !selectedDealIds.includes(id));
        const mergedIds = [...existingIds, ...selectedDealIds];

        setBulkMoving(true);
        setBulkMoveError(null);
        try {
            await axios.patch('/deals/reorder', {
                stage: targetStage,
                deal_ids: mergedIds,
                activity_type: bulkActivityType,
                activity_subject: actSubj,
                reason,
            });
            setBoardDeals((prev) =>
                prev.map((d) =>
                    selectedDealIds.includes(d.id)
                        ? {
                              ...d,
                              stage: targetStage,
                              probability:
                                  d.stage !== targetStage ? prob : d.probability,
                              position: mergedIds.indexOf(d.id) + 1,
                              activities_count: (d.activities_count ?? 0) + 1,
                          }
                        : d,
                ),
            );
            const stageLabel =
                STAGES.find((s) => s.key === targetStage)?.label ?? targetStage;
            setDropToast(`Moved ${selectedDealIds.length} deals to ${stageLabel}`);
            setTimeout(() => setDropToast(null), 2800);
            setSelectedDealIds([]);
            setBulkMoveTargetStage(null);
        } catch (err: unknown) {
            setBoardDeals(snapshot);
            if (axios.isAxiosError(err)) {
                setBulkMoveError(
                    err.response?.data?.message ||
                        'Unable to move selected deals. Please verify activity details.',
                );
            } else {
                setBulkMoveError('Unable to move selected deals.');
            }
        } finally {
            setBulkMoving(false);
        }
    };

    const toggleDealSelection = (dealId: number) => {
        setSelectedDealIds((prev) =>
            prev.includes(dealId)
                ? prev.filter((id) => id !== dealId)
                : [...prev, dealId],
        );
    };

    const persistSavedFilters = (next: SavedDealFilter[]) => {
        setSavedFilters(next);
        try {
            localStorage.setItem(SAVED_FILTERS_KEY, JSON.stringify(next));
        } catch {
            // ignore storage errors
        }
    };

    const saveCurrentFilter = () => {
        const name = window.prompt('Name this saved filter view:');
        if (!name || !name.trim()) return;
        const preset: SavedDealFilter = {
            id: String(Date.now()),
            name: name.trim(),
            search,
            stage: stageFilter,
            owner: ownerFilter,
            company: companyFilter,
            valueRange: valueRangeFilter,
            closeDate: closeDateFilter,
            aiScore: aiScoreFilter,
            probability: probFilter,
            quickFilter,
        };
        persistSavedFilters([preset, ...savedFilters].slice(0, 8));
    };

    const applyFilterPreset = (preset: SavedDealFilter, recordRecent = true) => {
        setSearch(preset.search);
        setStageFilter(preset.stage);
        setOwnerFilter(preset.owner);
        setCompanyFilter(preset.company);
        setValueRangeFilter(preset.valueRange);
        setCloseDateFilter(preset.closeDate);
        setAiScoreFilter(preset.aiScore);
        setProbFilter(preset.probability);
        setQuickFilter(preset.quickFilter);
        if (recordRecent) {
            const nextRecent = [
                preset,
                ...recentFilters.filter((r) => r.name !== preset.name),
            ].slice(0, 3);
            setRecentFilters(nextRecent);
            try {
                localStorage.setItem(RECENT_FILTERS_KEY, JSON.stringify(nextRecent));
            } catch {
                // ignore
            }
        }
    };

    const clearAllFilters = () => {
        setSearch('');
        setStageFilter('');
        setOwnerFilter('');
        setCompanyFilter('');
        setValueRangeFilter('');
        setCloseDateFilter('');
        setAiScoreFilter('');
        setProbFilter('');
        setQuickFilter('');
    };

    const handleBoardDragOver = (e: React.DragEvent<HTMLDivElement>) => {
        const container = boardScrollRef.current;
        if (!container || draggedDealId === null) return;
        const rect = container.getBoundingClientRect();
        const edge = 72;
        if (e.clientX - rect.left < edge) {
            container.scrollLeft -= 16;
        } else if (rect.right - e.clientX < edge) {
            container.scrollLeft += 16;
        }
    };

    const handleStageChange = (dealId: number, stage: DealStage) => {
        moveDeal(dealId, stage, null);
    };

    const moveDealByOffset = (deal: Deal, offset: number) => {
        const idx = STAGES.findIndex((s) => s.key === deal.stage);
        const next = STAGES[idx + offset];
        if (next) moveDeal(deal.id, next.key, null);
    };

    const handleCardKeyDown = (e: React.KeyboardEvent, deal: Deal) => {
        if (!e.altKey && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            openWorkspaceModal(deal);
            return;
        }
        if (!canMutate || !e.altKey) return;
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            moveDealByOffset(deal, -1);
        } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            moveDealByOffset(deal, 1);
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const col = stageDealsOf(boardDeals, deal.stage);
            const pos = col.findIndex((d) => d.id === deal.id);
            if (e.key === 'ArrowUp' && pos > 0) {
                moveDeal(deal.id, deal.stage, col[pos - 1].id);
            } else if (e.key === 'ArrowDown' && pos < col.length - 1) {
                moveDeal(deal.id, deal.stage, col[pos + 2]?.id ?? null);
            }
        }
    };

    const handleAiScore = (dealId: number) => {
        if (!canMutate) return;
        setScoringDealId(dealId);
        router.post(
            `/ai/deals/${dealId}/score`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setScoringDealId(null),
            },
        );
    };

    const handleConvertToProject = (dealId: number) => {
        if (!canMutate) return;
        setConvertingDealId(dealId);
        router.post(
            `/deals/${dealId}/convert-project`,
            {},
            {
                onFinish: () => setConvertingDealId(null),
            },
        );
    };

    const handleCreateQuote = (dealId: number) => {
        if (!canMutate) return;
        setQuotingDealId(dealId);
        router.post(
            `/deals/${dealId}/quote`,
            {},
            {
                onFinish: () => setQuotingDealId(null),
            },
        );
    };

    const onDropStage = (targetStage: DealStage) => {
        const dealId = draggedDealId;
        const beforeId = dragOverStage === targetStage ? dropBeforeId : null;
        setDragOverStage(null);
        setDropBeforeId(null);
        setDraggedDealId(null);
        if (!canMutate || dealId === null) return;
        moveDeal(dealId, targetStage, beforeId);
    };

    const onDragStartCard = (e: React.DragEvent, deal: Deal) => {
        // dataTransfer payload is required for drag to work in Firefox.
        e.dataTransfer.setData('text/plain', String(deal.id));
        e.dataTransfer.effectAllowed = 'move';
        setDraggedDealId(deal.id);
    };

    const onDragOverCard = (e: React.DragEvent, deal: Deal) => {
        if (!canMutate || draggedDealId === null || draggedDealId === deal.id) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'move';
        const rect = e.currentTarget.getBoundingClientRect();
        const after = e.clientY > rect.top + rect.height / 2;
        const col = stageDealsOf(filteredDeals, deal.stage);
        const pos = col.findIndex((d) => d.id === deal.id);
        setDragOverStage(deal.stage);
        setDropBeforeId(after ? (col[pos + 1]?.id ?? null) : deal.id);
    };

    const activeAdvancedCount = [
        valueRangeFilter,
        closeDateFilter,
        aiScoreFilter,
        probFilter,
        ownerFilter,
        companyFilter,
    ].filter(Boolean).length;

    const filterBar = (
        <div className="space-y-2.5 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Quick Filters */}
                <div className="flex flex-wrap items-center gap-1.5">
                    {[
                        { key: '', label: 'All Deals' },
                        { key: 'closing_week', label: 'Closing This Week' },
                        { key: 'hot', label: '🔥 Hot (AI 80+)' },
                        { key: 'at_risk', label: '⚠ At Risk' },
                        { key: 'high_value', label: '⭐ $50k+' },
                    ].map((q) => (
                        <button
                            key={q.key || 'all'}
                            type="button"
                            onClick={() => setQuickFilter(q.key)}
                            className={`rounded-lg px-2.5 py-1 text-[12px] font-medium transition ${
                                quickFilter === q.key
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] shadow-2xs'
                                    : 'bg-[var(--crm-surface-muted)]/70 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            {q.label}
                        </button>
                    ))}
                </div>

                {/* Search + Filter Controls */}
                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-full min-w-[210px] sm:w-60">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search deals, companies, contacts..."
                            className="h-8 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-8 pr-3 text-[13px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>

                    <select
                        value={stageFilter}
                        onChange={(e) => setStageFilter(e.target.value)}
                        className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[12.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        aria-label="Filter by stage"
                    >
                        <option value="">All stages</option>
                        {STAGES.map((st) => (
                            <option key={st.key} value={st.key}>
                                {st.label}
                            </option>
                        ))}
                    </select>

                    <button
                        type="button"
                        onClick={() => setMoreFiltersOpen((v) => !v)}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition ${
                            moreFiltersOpen || activeAdvancedCount > 0
                                ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/10 text-[var(--crm-accent)]'
                                : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                        }`}
                    >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Filters
                        {activeAdvancedCount > 0 && (
                            <span className="rounded-full bg-[var(--crm-accent)] px-1.5 py-0.2 text-[10px] font-semibold text-white">
                                {activeAdvancedCount}
                            </span>
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={saveCurrentFilter}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12.5px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        title="Save current filter preset"
                    >
                        <Bookmark className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        Save
                    </button>
                </div>
            </div>

            {/* Expandable Advanced Filters + Saved & Recently Used */}
            {moreFiltersOpen && (
                <div className="space-y-3 border-t border-[var(--crm-border)] pt-3">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                        <select
                            value={ownerFilter}
                            onChange={(e) => setOwnerFilter(e.target.value)}
                            className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[12.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            aria-label="Filter by owner"
                        >
                            <option value="">All owners</option>
                            {members.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.name}
                                </option>
                            ))}
                        </select>

                        <select
                            value={companyFilter}
                            onChange={(e) => setCompanyFilter(e.target.value)}
                            className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[12.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            aria-label="Filter by company"
                        >
                            <option value="">All companies</option>
                            {companies.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name}
                                </option>
                            ))}
                        </select>

                        <select
                            value={valueRangeFilter}
                            onChange={(e) => setValueRangeFilter(e.target.value)}
                            className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[12.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            aria-label="Filter by value range"
                        >
                            <option value="">Any value</option>
                            <option value="under_25k">Under $25k</option>
                            <option value="25k_100k">$25k – $100k</option>
                            <option value="over_100k">$100k+</option>
                        </select>

                        <select
                            value={closeDateFilter}
                            onChange={(e) => setCloseDateFilter(e.target.value)}
                            className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[12.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            aria-label="Filter by close date"
                        >
                            <option value="">Any close date</option>
                            <option value="this_week">Closing this week</option>
                            <option value="this_month">Closing this month</option>
                            <option value="overdue">Overdue</option>
                        </select>

                        <select
                            value={aiScoreFilter}
                            onChange={(e) => setAiScoreFilter(e.target.value)}
                            className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[12.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            aria-label="Filter by AI score"
                        >
                            <option value="">Any AI score</option>
                            <option value="90_plus">AI 90–100%</option>
                            <option value="70_plus">AI 70%+</option>
                            <option value="under_50">AI &lt; 50%</option>
                        </select>

                        <select
                            value={probFilter}
                            onChange={(e) => setProbFilter(e.target.value)}
                            className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[12.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            aria-label="Filter by probability"
                        >
                            <option value="">Any probability</option>
                            <option value="75_plus">Prob 75%+</option>
                            <option value="50_plus">Prob 50%+</option>
                            <option value="under_50">Prob &lt; 50%</option>
                        </select>
                    </div>

                    {(savedFilters.length > 0 || recentFilters.length > 0 || activeAdvancedCount > 0 || quickFilter || stageFilter || search) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                            <div className="flex flex-wrap items-center gap-2">
                                {savedFilters.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1">
                                        <span className="inline-flex items-center gap-1 font-medium text-[var(--crm-text-muted)]">
                                            <Bookmark className="h-3 w-3" />
                                            Saved:
                                        </span>
                                        {savedFilters.map((sf) => (
                                            <span
                                                key={sf.id}
                                                className="inline-flex items-center gap-1 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text)]"
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => applyFilterPreset(sf)}
                                                    className="hover:text-[var(--crm-accent)]"
                                                >
                                                    {sf.name}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        persistSavedFilters(
                                                            savedFilters.filter((x) => x.id !== sf.id),
                                                        )
                                                    }
                                                    className="text-[var(--crm-text-muted)] hover:text-rose-500"
                                                    aria-label={`Remove ${sf.name}`}
                                                >
                                                    <X className="h-2.5 w-2.5" />
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                )}
                                {recentFilters.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1">
                                        <span className="inline-flex items-center gap-1 font-medium text-[var(--crm-text-muted)]">
                                            <History className="h-3 w-3" />
                                            Recent:
                                        </span>
                                        {recentFilters.map((rf) => (
                                            <button
                                                key={rf.id}
                                                type="button"
                                                onClick={() => applyFilterPreset(rf, false)}
                                                className="rounded-full border border-[var(--crm-border)] px-2 py-0.5 text-[11px] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                            >
                                                {rf.name}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={clearAllFilters}
                                className="text-[12px] font-medium text-[var(--crm-accent)] hover:underline"
                            >
                                Clear all filters
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );

    const renderDealActionsMenu = (deal: Deal, closeMenu: () => void) => (
        <div
            className="w-48 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] py-1.5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
        >
            <button
                type="button"
                onClick={() => {
                    closeMenu();
                    openWorkspaceModal(deal);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] font-semibold text-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
            >
                <Briefcase className="h-3.5 w-3.5" />
                Open Opportunity Workspace
            </button>
            <button
                type="button"
                onClick={() => {
                    closeMenu();
                    openEditModal(deal);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
            >
                <Edit2 className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                Edit Deal
            </button>
            <button
                type="button"
                disabled={scoringDealId === deal.id}
                onClick={() => {
                    closeMenu();
                    handleAiScore(deal.id);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
            >
                <Sparkles className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                {scoringDealId === deal.id ? 'Scoring...' : 'Run AI Win Score'}
            </button>
            <button
                type="button"
                disabled={convertingDealId === deal.id}
                onClick={() => {
                    closeMenu();
                    handleConvertToProject(deal.id);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] font-medium text-emerald-700 hover:bg-[var(--crm-surface-muted)] disabled:opacity-50 dark:text-emerald-400"
            >
                <FolderPlus className="h-3.5 w-3.5" />
                Convert to Project
            </button>
            <button
                type="button"
                disabled={quotingDealId === deal.id}
                onClick={() => {
                    closeMenu();
                    handleCreateQuote(deal.id);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] font-medium text-blue-700 hover:bg-[var(--crm-surface-muted)] disabled:opacity-50 dark:text-sky-400"
            >
                <FileText className="h-3.5 w-3.5" />
                Create Quote
            </button>
            <div className="my-1 border-t border-[var(--crm-border)]" />
            <div className="px-3 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                Move Stage
            </div>
            <div className="grid grid-cols-2 gap-1 px-2 pb-1">
                {STAGES.map((st) => (
                    <button
                        key={st.key}
                        type="button"
                        disabled={deal.stage === st.key}
                        onClick={() => {
                            closeMenu();
                            handleStageChange(deal.id, st.key);
                        }}
                        className={`rounded-md px-2 py-1 text-left text-[11px] font-medium transition ${
                            deal.stage === st.key
                                ? 'bg-[var(--crm-primary)]/15 text-[var(--crm-primary)]'
                                : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                        }`}
                    >
                        {st.label}
                    </button>
                ))}
            </div>
            <div className="my-1 border-t border-[var(--crm-border)]" />
            <button
                type="button"
                onClick={() => {
                    closeMenu();
                    setDeletingDeal(deal);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
            >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Deal
            </button>
        </div>
    );

    return (
        <AppLayout
            title="Deals Pipeline"
            subtitle="Track revenue stages, AI win probability, and convert closed deals to delivery projects"
            headerIcon={
                <Briefcase className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                        <button
                            type="button"
                            onClick={() => setViewMode('kanban')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                                viewMode === 'kanban'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <LayoutGrid className="h-3.5 w-3.5" />
                            Board
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('table')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                                viewMode === 'table'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <TableIcon className="h-3.5 w-3.5" />
                            Table
                        </button>
                    </div>
                    <button
                        type="button"
                        onClick={() => setInsightsOpen((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium transition ${
                            insightsOpen
                                ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/10 text-[var(--crm-accent)]'
                                : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                        }`}
                    >
                        {insightsOpen ? (
                            <PanelRightClose className="h-3.5 w-3.5" />
                        ) : (
                            <PanelRightOpen className="h-3.5 w-3.5" />
                        )}
                        AI Insights
                    </button>
                    <a
                        href="/deals/export.csv"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Download className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        Export CSV
                    </a>
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => openCreateModal('lead')}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            New Deal
                        </button>
                    )}
                </div>
            }
        >
            <div
                className="space-y-4"
                onClick={() => {
                    if (openCardMenuId !== null) setOpenCardMenuId(null);
                    if (contextMenu !== null) setContextMenu(null);
                }}
            >
                <div aria-live="polite" className="sr-only">
                    {announcement}
                </div>

                {/* 5 KPI Summary Cards with Trend Indicators & Sparklines */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    {[
                        {
                            label: 'Open Pipeline',
                            value: formatCurrency(summary.openValue),
                            trend: '+12.4%',
                            up: true,
                            sub: `${summary.openCount} active deals`,
                            spark: [42, 48, 45, 58, 61, 68, 74],
                            color: '#2563EB',
                        },
                        {
                            label: 'Weighted Forecast',
                            value: formatCurrency(summary.weightedValue),
                            trend: '+8.1%',
                            up: true,
                            sub: 'Probability-adjusted',
                            spark: [28, 31, 35, 34, 41, 46, 52],
                            color: '#7C3AED',
                        },
                        {
                            label: 'Closed Won Revenue',
                            value: formatCurrency(summary.wonValue),
                            trend: '+18.2%',
                            up: true,
                            sub: `${summary.wonCount} deals won`,
                            spark: [15, 22, 19, 29, 34, 42, 49],
                            color: '#059669',
                        },
                        {
                            label: 'Average Deal Size',
                            value: formatCurrency(summary.avgDealSize),
                            trend: '-2.3%',
                            up: false,
                            sub: `${filteredDeals.length} deals shown`,
                            spark: [65, 62, 68, 60, 58, 61, 59],
                            color: '#D97706',
                        },
                        {
                            label: 'Win Rate',
                            value: `${summary.winRate}%`,
                            trend: '+4.5%',
                            up: true,
                            sub: 'Closed won vs lost',
                            spark: [44, 48, 46, 51, 55, 57, 61],
                            color: '#10B981',
                        },
                    ].map((kpi) => (
                        <div
                            key={kpi.label}
                            className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:border-[var(--crm-border-strong)]"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                    {kpi.label}
                                </span>
                                <span
                                    className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                                        kpi.up
                                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                                            : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400'
                                    }`}
                                >
                                    {kpi.up ? (
                                        <ArrowUpRight className="h-3 w-3" />
                                    ) : (
                                        <ArrowDownRight className="h-3 w-3" />
                                    )}
                                    {kpi.trend}
                                </span>
                            </div>
                            <div className="mt-2 flex items-end justify-between gap-2">
                                <div>
                                    <div className="text-[20px] font-bold tracking-tight text-[var(--crm-text)] tabular-nums">
                                        {kpi.value}
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                                        {kpi.sub}
                                    </div>
                                </div>
                                <Sparkline data={kpi.spark} color={kpi.color} />
                            </div>
                        </div>
                    ))}
                </div>

                {/* Kanban View */}
                {viewMode === 'kanban' ? (
                    <>
                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                            {filterBar}
                        </div>

                        {/* Multi-select Bulk Move Bar */}
                        {canMutate && selectedDealIds.length > 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--crm-accent)]/40 bg-[var(--crm-accent)]/10 px-4 py-2.5">
                                <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--crm-text)]">
                                    <CheckCircle2 className="h-4 w-4 text-[var(--crm-accent)]" />
                                    <span>{selectedDealIds.length} deals selected</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[12px] text-[var(--crm-text-muted)]">
                                        Move all to:
                                    </span>
                                    {STAGES.map((st) => (
                                        <button
                                            key={st.key}
                                            type="button"
                                            onClick={() =>
                                                moveDealsBatch(selectedDealIds, st.key)
                                            }
                                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)] hover:text-[var(--crm-accent)]"
                                        >
                                            {st.label}
                                        </button>
                                    ))}
                                    <button
                                        type="button"
                                        onClick={() => setSelectedDealIds([])}
                                        className="ml-1 text-[12px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                    >
                                        Clear
                                    </button>
                                </div>
                            </div>
                        )}

                        {dropToast && (
                            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-[13px] font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                                <CheckCircle2 className="h-4 w-4 shrink-0" />
                                <span>{dropToast}</span>
                            </div>
                        )}

                        {kanbanError && (
                            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-[13px] font-medium text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                                {kanbanError}
                            </div>
                        )}

                        <div className="flex items-start gap-4">
                            <div
                                ref={boardScrollRef}
                                onDragOver={handleBoardDragOver}
                                className="flex min-w-0 flex-1 gap-3.5 overflow-x-auto pb-3"
                            >
                                {STAGES.filter(
                                    (st) => !stageFilter || st.key === stageFilter,
                                ).map((stage) => {
                                    const stageDeals = filteredDeals.filter(
                                        (d) => d.stage === stage.key,
                                    );
                                    const stageTotal = stageDeals.reduce(
                                        (acc, d) => acc + Number(d.value ?? 0),
                                        0,
                                    );
                                    const isDragTarget = dragOverStage === stage.key;
                                    const isCollapsed = !!collapsedStages[stage.key];

                                    if (isCollapsed) {
                                        return (
                                            <div
                                                key={stage.key}
                                                onDragOver={(e) => {
                                                    if (!canMutate) return;
                                                    e.preventDefault();
                                                    setDragOverStage(stage.key);
                                                }}
                                                onDragLeave={() => setDragOverStage(null)}
                                                onDrop={() => onDropStage(stage.key)}
                                                className={`flex min-h-[460px] w-12 shrink-0 flex-col items-center justify-between rounded-xl border border-[var(--crm-border)] border-t-[3px] bg-[var(--crm-surface)] py-3 shadow-2xs transition ${stage.accent} ${
                                                    isDragTarget
                                                        ? 'ring-2 ring-[var(--crm-accent)]'
                                                        : ''
                                                }`}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setCollapsedStages((prev) => ({
                                                            ...prev,
                                                            [stage.key]: false,
                                                        }))
                                                    }
                                                    className="rounded-md p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                    title={`Expand ${stage.label}`}
                                                >
                                                    <ChevronRight className="h-4 w-4" />
                                                </button>
                                                <div className="[writing-mode:vertical-rl] rotate-180 text-[12px] font-semibold tracking-wide text-[var(--crm-text)]">
                                                    {stage.label} ({stageDeals.length})
                                                </div>
                                                <span className={`h-2 w-2 rounded-full ${stage.dotColor}`} />
                                            </div>
                                        );
                                    }

                                    return (
                                        <div
                                            key={stage.key}
                                            onDragOver={(e) => {
                                                if (!canMutate) return;
                                                e.preventDefault();
                                                setDragOverStage(stage.key);
                                                setDropBeforeId(null);
                                            }}
                                            onDragLeave={() => setDragOverStage(null)}
                                            onDrop={() => onDropStage(stage.key)}
                                            className={`flex min-h-[460px] w-[280px] shrink-0 flex-col rounded-xl border border-[var(--crm-border)] border-t-[3px] bg-[var(--crm-surface)] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all duration-200 ${stage.accent} ${
                                                isDragTarget
                                                    ? 'ring-2 ring-[var(--crm-accent)] bg-[var(--crm-accent)]/5'
                                                    : ''
                                            }`}
                                        >
                                            {/* Sticky Distinct Colored Stage Header */}
                                            <div
                                                className={`sticky top-0 z-10 flex items-start justify-between gap-2 rounded-t-[9px] border-b border-[var(--crm-border)] px-3 py-2.5 backdrop-blur-sm ${stage.headerBg}`}
                                            >
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <span
                                                            className={`h-2 w-2 shrink-0 rounded-full ${stage.dotColor}`}
                                                        />
                                                        <span className="truncate text-[13px] font-bold text-[var(--crm-text)]">
                                                            {stage.label}
                                                        </span>
                                                        <span
                                                            className={`rounded-full px-1.5 py-0.2 text-[10.5px] font-semibold tabular-nums ${stage.badgeCls}`}
                                                        >
                                                            {stageDeals.length}{' '}
                                                            {stageDeals.length === 1
                                                                ? 'Deal'
                                                                : 'Deals'}
                                                        </span>
                                                    </div>
                                                    <div className="mt-1 text-[13px] font-semibold text-[var(--crm-text)] tabular-nums">
                                                        {formatCurrency(stageTotal)}
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-0.5">
                                                    {canMutate && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openCreateModal(stage.key)
                                                            }
                                                            className="rounded-md p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]"
                                                            title={`Add deal to ${stage.label}`}
                                                        >
                                                            <Plus className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setCollapsedStages((prev) => ({
                                                                ...prev,
                                                                [stage.key]: true,
                                                            }))
                                                        }
                                                        className="rounded-md p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]"
                                                        title={`Collapse ${stage.label}`}
                                                    >
                                                        <ChevronLeft className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="flex-1 space-y-2 p-2.5">
                                                {stageDeals.length === 0 && (
                                                    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/30 px-4 py-8 text-center">
                                                        <svg
                                                            width="44"
                                                            height="44"
                                                            viewBox="0 0 44 44"
                                                            fill="none"
                                                            className="mb-2.5 text-[var(--crm-text-muted)]/60"
                                                            aria-hidden="true"
                                                        >
                                                            <rect
                                                                x="6"
                                                                y="10"
                                                                width="32"
                                                                height="24"
                                                                rx="5"
                                                                stroke="currentColor"
                                                                strokeWidth="1.5"
                                                                strokeDasharray="3 3"
                                                            />
                                                            <path
                                                                d="M22 17v10M17 22h10"
                                                                stroke="currentColor"
                                                                strokeWidth="1.5"
                                                                strokeLinecap="round"
                                                            />
                                                        </svg>
                                                        <div className="text-[12.5px] font-semibold text-[var(--crm-text)]">
                                                            No deals in this stage
                                                        </div>
                                                        <p className="mt-0.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                            Create a new deal or drag one here
                                                        </p>
                                                        {canMutate && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    openCreateModal(stage.key)
                                                                }
                                                                className="mt-3 inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-3 py-1 text-[11.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                                            >
                                                                <Plus className="h-3 w-3" />
                                                                Create Deal
                                                            </button>
                                                        )}
                                                    </div>
                                                )}

                                                {stageDeals.map((deal) => {
                                                    const priority = getDealPriorityBadge(deal);
                                                    const isSelected = selectedDealIds.includes(deal.id);
                                                    const isMenuOpen = openCardMenuId === deal.id;
                                                    const todayStr = new Date().toISOString().slice(0, 10);
                                                    const isOverdue =
                                                        Boolean(deal.expected_close_date) &&
                                                        deal.expected_close_date!.slice(0, 10) < todayStr &&
                                                        deal.stage !== 'won' &&
                                                        deal.stage !== 'lost';

                                                    return (
                                                        <div
                                                            key={deal.id}
                                                            data-deal-card={deal.id}
                                                            draggable={canMutate}
                                                            tabIndex={0}
                                                            role="button"
                                                            aria-label={`${deal.title}. Click to open opportunity workspace, or drag to move stage.`}
                                                            onClick={() => openWorkspaceModal(deal)}
                                                            onDragStart={(e) => onDragStartCard(e, deal)}
                                                            onDragOver={(e) => onDragOverCard(e, deal)}
                                                            onDragEnd={() => {
                                                                setDraggedDealId(null);
                                                                setDragOverStage(null);
                                                                setDropBeforeId(null);
                                                            }}
                                                            onKeyDown={(e) => handleCardKeyDown(e, deal)}
                                                            onContextMenu={(e) => {
                                                                if (!canMutate) return;
                                                                e.preventDefault();
                                                                e.stopPropagation();
                                                                setOpenCardMenuId(null);
                                                                setContextMenu({
                                                                    deal,
                                                                    x: e.clientX,
                                                                    y: e.clientY,
                                                                });
                                                            }}
                                                            className={`group relative cursor-pointer rounded-xl border bg-[var(--crm-surface)] p-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all duration-150 hover:border-[var(--crm-accent)]/60 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-[var(--crm-accent)] ${
                                                                isSelected
                                                                    ? 'border-[var(--crm-accent)] ring-1 ring-[var(--crm-accent)]'
                                                                    : 'border-[var(--crm-border)]'
                                                            } ${
                                                                canMutate
                                                                    ? 'cursor-grab active:cursor-grabbing'
                                                                    : ''
                                                            } ${
                                                                draggedDealId === deal.id
                                                                    ? 'scale-[0.97] rotate-[1deg] opacity-40 shadow-md'
                                                                    : ''
                                                            } ${
                                                                recentlyMovedId === deal.id
                                                                    ? 'ring-2 ring-emerald-500/60'
                                                                    : ''
                                                            } ${
                                                                movingDealId === deal.id ? 'opacity-90' : ''
                                                            } ${
                                                                dropBeforeId === deal.id &&
                                                                draggedDealId !== null &&
                                                                draggedDealId !== deal.id
                                                                    ? 'border-t-2 border-t-[var(--crm-accent)] translate-y-0.5'
                                                                    : ''
                                                            }`}
                                                        >
                                                            {/* Top Row: Select + Priority Badge + 3-dot Menu */}
                                                            <div className="flex items-center justify-between gap-2">
                                                                <div className="flex items-center gap-1.5">
                                                                    {canMutate && (
                                                                        <input
                                                                            type="checkbox"
                                                                            checked={isSelected}
                                                                            onChange={() =>
                                                                                toggleDealSelection(deal.id)
                                                                            }
                                                                            onClick={(e) =>
                                                                                e.stopPropagation()
                                                                            }
                                                                            aria-label={`Select ${deal.title}`}
                                                                            className={`h-3.5 w-3.5 shrink-0 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)] transition ${
                                                                                isSelected
                                                                                    ? 'opacity-100'
                                                                                    : 'opacity-0 group-hover:opacity-100'
                                                                            }`}
                                                                        />
                                                                    )}
                                                                    {priority && (
                                                                        <span
                                                                            className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.2 text-[10px] font-semibold ${priority.cls}`}
                                                                            title={priority.label}
                                                                        >
                                                                            <span>{priority.emoji}</span>
                                                                            <span>{priority.label}</span>
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                <div
                                                                    className="relative flex shrink-0 items-center gap-1"
                                                                    onClick={(e) => e.stopPropagation()}
                                                                >
                                                                    {canMutate && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                setOpenCardMenuId(
                                                                                    isMenuOpen
                                                                                        ? null
                                                                                        : deal.id,
                                                                                )
                                                                            }
                                                                            className="rounded-md p-1 text-[var(--crm-text-muted)] opacity-75 transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] group-hover:opacity-100"
                                                                            aria-label="Deal actions"
                                                                        >
                                                                            <MoreHorizontal className="h-3.5 w-3.5" />
                                                                        </button>
                                                                    )}
                                                                    {isMenuOpen && (
                                                                        <div className="absolute right-0 top-6 z-30">
                                                                            {renderDealActionsMenu(
                                                                                deal,
                                                                                () => setOpenCardMenuId(null),
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>

                                                            {/* Full Deal Title */}
                                                            <h3 className="mt-1.5 break-words text-[13px] font-semibold leading-snug text-[var(--crm-text)]">
                                                                {deal.title}
                                                            </h3>

                                                            {/* Value + AI Score Ring */}
                                                            <div className="mt-2 flex items-center justify-between gap-2">
                                                                <span className="text-[15px] font-bold text-[var(--crm-text)] tabular-nums">
                                                                    {formatCurrency(deal.value)}
                                                                </span>
                                                                <AiScoreRing score={deal.ai_win_score} />
                                                            </div>

                                                            {/* Company */}
                                                            {deal.company && (
                                                                <div className="mt-1.5 flex items-center gap-1.5 truncate text-[11.5px] text-[var(--crm-text-muted)]">
                                                                    <Building2 className="h-3 w-3 shrink-0" />
                                                                    <Link
                                                                        href={`/companies/${deal.company.id}`}
                                                                        onClick={(e) => e.stopPropagation()}
                                                                        className="truncate hover:text-[var(--crm-accent)]"
                                                                    >
                                                                        {deal.company.name}
                                                                    </Link>
                                                                </div>
                                                            )}

                                                            {/* Linked Property (only when Properties module is enabled) */}
                                                            {propertiesEnabled && deal.property && (
                                                                <div className="mt-1 flex items-center gap-1.5 truncate text-[11px] text-[var(--crm-accent)]">
                                                                    <Home className="h-3 w-3 shrink-0" />
                                                                    <Link
                                                                        href={`/properties/${deal.property.id}`}
                                                                        onClick={(e) => e.stopPropagation()}
                                                                        className="truncate font-medium hover:underline"
                                                                    >
                                                                        {deal.property.code} · {deal.property.name}
                                                                    </Link>
                                                                </div>
                                                            )}

                                                            {/* Footer: Owner + Close Date + Probability */}
                                                            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--crm-border)] pt-2 text-[11px] text-[var(--crm-text-muted)]">
                                                                <div className="flex min-w-0 items-center gap-1.5">
                                                                    {deal.owner ? (
                                                                        <>
                                                                            <span className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-[var(--crm-primary)] text-[9px] font-semibold text-[var(--crm-primary-fg)]">
                                                                                {deal.owner.name
                                                                                    .split(' ')
                                                                                    .map((p) => p[0])
                                                                                    .slice(0, 2)
                                                                                    .join('')
                                                                                    .toUpperCase()}
                                                                            </span>
                                                                            <span className="truncate max-w-[82px]">
                                                                                {deal.owner.name}
                                                                            </span>
                                                                        </>
                                                                    ) : (
                                                                        <span>Unassigned</span>
                                                                    )}
                                                                </div>

                                                                <div className="flex shrink-0 items-center gap-1.5 tabular-nums">
                                                                    <span
                                                                        className={`rounded px-1.5 py-0.2 text-[10px] font-semibold ${
                                                                            (deal.activities_count ?? 0) > 0
                                                                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                                                                : 'bg-amber-500/12 text-amber-700 dark:text-amber-400'
                                                                        }`}
                                                                        title={
                                                                            (deal.activities_count ?? 0) > 0
                                                                                ? `${deal.activities_count} logged activities`
                                                                                : 'No activities logged yet — required before moving stages'
                                                                        }
                                                                    >
                                                                        {deal.activities_count ?? 0} act
                                                                    </span>
                                                                    {deal.expected_close_date && (
                                                                        <span
                                                                            className={`inline-flex items-center gap-1 ${
                                                                                isOverdue
                                                                                    ? 'font-semibold text-rose-600 dark:text-rose-400'
                                                                                    : ''
                                                                            }`}
                                                                        >
                                                                            <Calendar className="h-3 w-3" />
                                                                            {formatDate(
                                                                                deal.expected_close_date,
                                                                            )}
                                                                        </span>
                                                                    )}
                                                                    <span className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.2 font-semibold text-[var(--crm-text)]">
                                                                        {deal.probability}%
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Optional Right Sidebar: AI Deal Insights */}
                            {insightsOpen && (
                                <aside className="w-full shrink-0 space-y-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 shadow-sm xl:w-80">
                                    <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-2.5">
                                        <div className="flex items-center gap-2">
                                            <Sparkles className="h-4 w-4 text-[var(--crm-accent)]" />
                                            <h2 className="text-[14px] font-bold text-[var(--crm-text)]">
                                                AI Deal Insights
                                            </h2>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setInsightsOpen(false)}
                                            className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                            aria-label="Close AI Deal Insights"
                                        >
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2">
                                        <div className="rounded-lg bg-[var(--crm-surface-muted)]/70 p-2.5">
                                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                Predicted Monthly
                                            </div>
                                            <div className="mt-0.5 text-[15px] font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                                                {formatCurrency(insights.predictedMonthlyRevenue)}
                                            </div>
                                        </div>
                                        <div className="rounded-lg bg-[var(--crm-surface-muted)]/70 p-2.5">
                                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                Revenue at Risk
                                            </div>
                                            <div className="mt-0.5 text-[15px] font-bold text-rose-600 tabular-nums dark:text-rose-400">
                                                {formatCurrency(insights.revenueAtRisk)}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-1.5 text-[12.5px]">
                                        <div className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] px-3 py-2">
                                            <span className="flex items-center gap-1.5 text-[var(--crm-text)]">
                                                <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                                                Stalled &gt; 14 days
                                            </span>
                                            <span className="font-bold tabular-nums text-[var(--crm-text)]">
                                                {insights.stalledDeals.length}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] px-3 py-2">
                                            <span className="flex items-center gap-1.5 text-[var(--crm-text)]">
                                                <Clock className="h-3.5 w-3.5 text-blue-500" />
                                                Closing this week
                                            </span>
                                            <span className="font-bold tabular-nums text-[var(--crm-text)]">
                                                {insights.closingThisWeek.length}
                                            </span>
                                        </div>
                                    </div>

                                    {insights.largestDeals.length > 0 && (
                                        <div className="space-y-1.5 pt-1">
                                            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                                Largest Opportunities
                                            </div>
                                            {insights.largestDeals.map((d) => (
                                                <button
                                                    key={d.id}
                                                    type="button"
                                                    onClick={() => openWorkspaceModal(d)}
                                                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] px-2.5 py-2 text-left transition hover:border-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]/50"
                                                >
                                                    <div className="min-w-0">
                                                        <div className="truncate text-[12px] font-semibold text-[var(--crm-text)]">
                                                            🔥 {d.title}
                                                        </div>
                                                        <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                            {d.probability}% prob ·{' '}
                                                            {d.ai_win_score ?? '—'}% AI
                                                        </div>
                                                    </div>
                                                    <span className="shrink-0 text-[12px] font-bold text-[var(--crm-text)] tabular-nums">
                                                        {formatCurrency(d.value)}
                                                    </span>
                                                </button>
                                            ))}
                                        </div>
                                    )}

                                    <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3">
                                        <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--crm-text)]">
                                            <TrendingUp className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                            Recommended Next Actions
                                        </div>
                                        <ul className="mt-1.5 space-y-1 text-[11.5px] text-[var(--crm-text-muted)]">
                                            <li>
                                                • Follow up on {insights.closingThisWeek.length} deal(s) closing this week.
                                            </li>
                                            <li>
                                                • Review {insights.atRiskDeals.length} at-risk deal(s) for blocker removal.
                                            </li>
                                            <li>
                                                • Re-score stalled deals in Proposal/Negotiation.
                                            </li>
                                        </ul>
                                    </div>
                                </aside>
                            )}
                        </div>

                        {/* Right-click Context Menu */}
                        {contextMenu && (
                            <div
                                className="fixed z-50"
                                style={{
                                    left: Math.min(contextMenu.x, window.innerWidth - 210),
                                    top: Math.min(contextMenu.y, window.innerHeight - 320),
                                }}
                            >
                                {renderDealActionsMenu(contextMenu.deal, () =>
                                    setContextMenu(null),
                                )}
                            </div>
                        )}
                    </>
                ) : (
                    /* Single Polaris Table Card */
                    <div className="polaris-card overflow-hidden">
                        <div className="border-b border-[var(--crm-border)]">
                            {filterBar}
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[14px]">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                        <th className="px-3 py-2.5 pl-4 font-medium">
                                            Deal
                                        </th>
                                        <th className="px-3 py-2.5 font-medium">
                                            Company / Contact
                                        </th>
                                        <th className="px-3 py-2.5 font-medium">
                                            Stage
                                        </th>
                                        <th className="px-3 py-2.5 text-right font-medium">
                                            Value
                                        </th>
                                        <th className="px-3 py-2.5 text-center font-medium">
                                            Prob
                                        </th>
                                        <th className="px-3 py-2.5 text-center font-medium">
                                            AI Win Score
                                        </th>
                                        <th className="px-3 py-2.5 font-medium">
                                            Close Date
                                        </th>
                                        {canMutate && (
                                            <th className="px-3 py-2.5 pr-4 text-right font-medium">
                                                Actions
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {filteredDeals.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={canMutate ? 8 : 7}
                                                className="px-4 py-10 text-center text-[14px] text-[var(--crm-text-muted)]"
                                            >
                                                No deals found.
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredDeals.map((deal) => (
                                            <tr
                                                key={deal.id}
                                                onClick={() => openWorkspaceModal(deal)}
                                                className="cursor-pointer hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="px-3 py-2.5 pl-4">
                                                    <div className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]">
                                                        {deal.title}
                                                    </div>
                                                    <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                        Owner:{' '}
                                                        {deal.owner?.name ??
                                                            'Unassigned'}{' '}
                                                        · {deal.activities_count ?? 0}{' '}
                                                        activities
                                                    </div>
                                                </td>
                                                <td
                                                    className="px-3 py-2.5 text-[13px]"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    {deal.company && (
                                                        <Link
                                                            href={`/companies/${deal.company.id}`}
                                                            className="block font-medium text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                        >
                                                            {deal.company.name}
                                                        </Link>
                                                    )}
                                                    {deal.contact && (
                                                        <Link
                                                            href={`/contacts/${deal.contact.id}`}
                                                            className="text-[var(--crm-text-muted)] hover:text-[var(--crm-accent)]"
                                                        >
                                                            {deal.contact.name}
                                                        </Link>
                                                    )}
                                                </td>
                                                <td
                                                    className="px-3 py-2.5"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    {canMutate ? (
                                                        <select
                                                            value={deal.stage}
                                                            onChange={(e) =>
                                                                handleStageChange(
                                                                    deal.id,
                                                                    e.target
                                                                        .value as DealStage,
                                                                )
                                                            }
                                                            className="h-7 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[12px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                                        >
                                                            {STAGES.map((st) => (
                                                                <option
                                                                    key={st.key}
                                                                    value={st.key}
                                                                >
                                                                    {st.label}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    ) : (
                                                        <StageBadge
                                                            stage={deal.stage}
                                                        />
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5 text-right font-semibold text-[#0C5132] tabular-nums dark:text-emerald-400">
                                                    {formatCurrency(deal.value)}
                                                </td>
                                                <td className="px-3 py-2.5 text-center text-[12px] text-[var(--crm-text)] tabular-nums">
                                                    {deal.probability}%
                                                </td>
                                                <td className="px-3 py-2.5 text-center">
                                                    <ScoreBadge
                                                        score={deal.ai_win_score}
                                                        suffix="%"
                                                    />
                                                </td>
                                                <td className="px-3 py-2.5 text-[12px] text-[var(--crm-text-muted)]">
                                                    {formatDate(
                                                        deal.expected_close_date,
                                                    )}
                                                </td>
                                                {canMutate && (
                                                    <td
                                                        className="px-3 py-2.5 pr-4 text-right"
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <div className="inline-flex items-center gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    openAiCopilot({
                                                                        type: 'deal',
                                                                        id: deal.id,
                                                                        label: deal.title,
                                                                    })
                                                                }
                                                                className="rounded-lg p-1.5 text-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                                                                title="Ask AI Copilot about deal"
                                                            >
                                                                <Sparkles className="h-3.5 w-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={
                                                                    scoringDealId ===
                                                                    deal.id
                                                                }
                                                                onClick={() =>
                                                                    handleAiScore(
                                                                        deal.id,
                                                                    )
                                                                }
                                                                className="rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                            >
                                                                Score
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={
                                                                    convertingDealId ===
                                                                    deal.id
                                                                }
                                                                onClick={() =>
                                                                    handleConvertToProject(
                                                                        deal.id,
                                                                    )
                                                                }
                                                                className="rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-medium text-[#0C5132] hover:bg-[var(--crm-surface-muted)] dark:text-emerald-400"
                                                            >
                                                                Convert
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={
                                                                    quotingDealId ===
                                                                    deal.id
                                                                }
                                                                onClick={() =>
                                                                    handleCreateQuote(
                                                                        deal.id,
                                                                    )
                                                                }
                                                                className="rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-medium text-[#1E40AF] hover:bg-[var(--crm-surface-muted)] dark:text-sky-400"
                                                            >
                                                                Create Quote
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    openEditModal(
                                                                        deal,
                                                                    )
                                                                }
                                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                            >
                                                                <Edit2 className="h-3.5 w-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setDeletingDeal(
                                                                        deal,
                                                                    )
                                                                }
                                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[#FEE8EB] hover:text-[#8E1F0B] dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* Wide Deal / Opportunity Workspace Command Modal */}
            <DealWorkspaceModal
                deal={activeWorkspaceDeal}
                pendingStageMove={pendingStageMove}
                onClearPendingStageMove={() => setPendingStageMove(null)}
                onClose={() => {
                    setWorkspaceDealId(null);
                    setPendingStageMove(null);
                }}
                onEditDeal={(d) => {
                    openEditModal(d);
                }}
                onDealUpdated={handleWorkspaceDealUpdated}
                onCreateQuote={handleCreateQuote}
                onConvertToProject={handleConvertToProject}
                onRunAiScore={handleAiScore}
                canMutate={canMutate}
                propertiesEnabled={propertiesEnabled}
            />

            {/* Create / Edit Deal Modal */}
            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editingDeal ? 'Edit Deal' : 'New Deal'}
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className={labelClass}>Deal Title *</label>
                        <input
                            type="text"
                            required
                            value={form.data.title}
                            onChange={(e) => form.setData('title', e.target.value)}
                            placeholder="Acme Corp Enterprise Annual"
                            className={inputClass}
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className={labelClass}>Value (USD) *</label>
                            <input
                                type="number"
                                min="0"
                                required
                                value={form.data.value}
                                onChange={(e) =>
                                    form.setData('value', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Stage</label>
                            {editingDeal ? (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const target = editingDeal;
                                        setModalOpen(false);
                                        openWorkspaceModal(target);
                                    }}
                                    className="flex h-10 w-full items-center justify-between rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/60 px-3 text-[13px] font-semibold text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                    title="Stage changes require an activity & reason in the Opportunity Workspace"
                                >
                                    <span className="capitalize">{editingDeal.stage}</span>
                                    <span className="text-[11px] font-semibold text-[var(--crm-accent)]">
                                        Move Stage →
                                    </span>
                                </button>
                            ) : (
                                <select
                                    value={form.data.stage}
                                    onChange={(e) => {
                                        const st = e.target.value as DealStage;
                                        const info = STAGES.find((s) => s.key === st);
                                        form.setData((prev) => ({
                                            ...prev,
                                            stage: st,
                                            probability: String(
                                                info?.defaultProb ?? prev.probability,
                                            ),
                                        }));
                                    }}
                                    className={inputClass}
                                >
                                    {STAGES.map((st) => (
                                        <option key={st.key} value={st.key}>
                                            {st.label}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </div>
                        <div>
                            <label className={labelClass}>Probability (%)</label>
                            <input
                                type="number"
                                min="0"
                                max="100"
                                value={form.data.probability}
                                onChange={(e) =>
                                    form.setData('probability', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                    </div>

                    {propertiesEnabled && (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className={labelClass}>Linked Property</label>
                                <select
                                    value={form.data.property_id}
                                    onChange={(e) =>
                                        form.setData('property_id', e.target.value)
                                    }
                                    className={inputClass}
                                >
                                    <option value="">None</option>
                                    {properties.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.code} — {p.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className={labelClass}>Property Deal Type</label>
                                <select
                                    value={form.data.deal_type}
                                    onChange={(e) =>
                                        form.setData('deal_type', e.target.value)
                                    }
                                    className={inputClass}
                                >
                                    <option value="">Standard</option>
                                    <option value="lease">Lease</option>
                                    <option value="sale">Sale / Purchase</option>
                                    <option value="renewal">Lease Renewal</option>
                                    <option value="property_management">Property Management</option>
                                </select>
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="relative">
                            <label className={labelClass}>Company</label>
                            <div className="relative">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    type="text"
                                    value={companyQuery}
                                    onFocus={() => setCompanyDropdownOpen(true)}
                                    onBlur={() => {
                                        setTimeout(() => setCompanyDropdownOpen(false), 160);
                                    }}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setCompanyQuery(val);
                                        setCompanyDropdownOpen(true);
                                        if (!val.trim()) {
                                            form.setData((prev) => ({
                                                ...prev,
                                                company_id: '',
                                                contact_id: '',
                                            }));
                                        }
                                    }}
                                    placeholder="Type company name to search..."
                                    className="h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-8 pr-8 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                                {(companyQuery || form.data.company_id) && (
                                    <button
                                        type="button"
                                        onClick={() => handleSelectCompany(null)}
                                        title="Clear selected company"
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>

                            {companyDropdownOpen && (
                                <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-56 overflow-y-auto rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1 shadow-lg">
                                    {companySuggestions.length === 0 ? (
                                        <div className="px-3 py-2 text-[12px] text-[var(--crm-text-muted)]">
                                            No matching companies found.
                                        </div>
                                    ) : (
                                        companySuggestions.map((co) => {
                                            const linkedCount = contacts.filter(
                                                (ct) => String(ct.company_id ?? '') === String(co.id),
                                            ).length;
                                            const isSelected = String(co.id) === String(form.data.company_id);
                                            return (
                                                <button
                                                    key={co.id}
                                                    type="button"
                                                    onMouseDown={(e) => {
                                                        e.preventDefault();
                                                        handleSelectCompany(co);
                                                    }}
                                                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13px] transition hover:bg-[var(--crm-surface-muted)] ${
                                                        isSelected
                                                            ? 'bg-[var(--crm-surface-muted)]/70 font-semibold text-[var(--crm-accent)]'
                                                            : 'text-[var(--crm-text)]'
                                                    }`}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center gap-1.5 truncate font-medium">
                                                            <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--crm-text-muted)]" />
                                                            <span className="truncate">{co.name}</span>
                                                        </div>
                                                        {(co.domain || co.industry || co.location) && (
                                                            <div className="mt-0.5 truncate text-[11px] text-[var(--crm-text-muted)]">
                                                                {[co.domain, co.industry, co.location]
                                                                    .filter(Boolean)
                                                                    .join(' · ')}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="flex shrink-0 items-center gap-1.5">
                                                        <span className="rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[11px] text-[var(--crm-text-muted)]">
                                                            {linkedCount} {linkedCount === 1 ? 'contact' : 'contacts'}
                                                        </span>
                                                        {isSelected && (
                                                            <Check className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                        )}
                                                    </div>
                                                </button>
                                            );
                                        })
                                    )}
                                </div>
                            )}
                        </div>
                        <div>
                            <label className={labelClass}>
                                Primary Contact
                                {form.data.company_id && companyContacts.length > 0 && (
                                    <span className="ml-1.5 text-[11px] font-normal text-[var(--crm-accent)]">
                                        ({companyContacts.length} linked)
                                    </span>
                                )}
                            </label>
                            <select
                                disabled={!form.data.company_id}
                                value={form.data.contact_id}
                                onChange={(e) =>
                                    form.setData('contact_id', e.target.value)
                                }
                                className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-60`}
                            >
                                {!form.data.company_id ? (
                                    <option value="">Select a company first...</option>
                                ) : companyContacts.length === 0 ? (
                                    <option value="">No contacts for this company</option>
                                ) : (
                                    <>
                                        <option value="">None</option>
                                        {companyContacts.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.name}
                                                {c.role_title ? ` — ${c.role_title}` : ''}
                                            </option>
                                        ))}
                                    </>
                                )}
                            </select>
                        </div>
                    </div>

                    {propertiesEnabled && (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className={labelClass}>Linked Property</label>
                                <select
                                    value={form.data.property_id}
                                    onChange={(e) =>
                                        form.setData('property_id', e.target.value)
                                    }
                                    className={inputClass}
                                >
                                    <option value="">None</option>
                                    {properties.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.code} — {p.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className={labelClass}>Property Deal Type</label>
                                <select
                                    value={form.data.deal_type}
                                    onChange={(e) =>
                                        form.setData('deal_type', e.target.value)
                                    }
                                    className={inputClass}
                                >
                                    <option value="">Standard</option>
                                    <option value="lease">Lease</option>
                                    <option value="sale">Sale / Purchase</option>
                                    <option value="renewal">Lease Renewal</option>
                                    <option value="property_management">Property Management</option>
                                </select>
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Deal Owner</label>
                            <select
                                value={form.data.owner_id}
                                onChange={(e) =>
                                    form.setData('owner_id', e.target.value)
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
                            <label className={labelClass}>
                                Expected Close Date
                            </label>
                            <input
                                type="date"
                                value={form.data.expected_close_date}
                                onChange={(e) =>
                                    form.setData(
                                        'expected_close_date',
                                        e.target.value,
                                    )
                                }
                                className={inputClass}
                            />
                        </div>
                    </div>

                    <div>
                        <label className={labelClass}>Notes</label>
                        <textarea
                            rows={3}
                            value={form.data.notes}
                            onChange={(e) => form.setData('notes', e.target.value)}
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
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
                            {editingDeal ? 'Save Changes' : 'Create Deal'}
                        </button>
                    </div>
                </form>
                {editingDeal && (
                    <div className="mt-4 border-t border-[var(--crm-border)] pt-4">
                        <CustomFieldsCard
                            entityType="deal"
                            entityId={editingDeal.id}
                            canEdit={canMutate}
                        />
                    </div>
                )}
            </Modal>

            {/* Delete Confirmation */}
            <Modal
                open={Boolean(deletingDeal)}
                onClose={() => setDeletingDeal(null)}
                title="Delete Deal"
                maxWidth="sm"
            >
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                    Delete deal{' '}
                    <strong className="text-[var(--crm-text)]">
                        {deletingDeal?.title}
                    </strong>
                    ?
                </p>
                <div className="mt-5 flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={() => setDeletingDeal(null)}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleDelete}
                        className="rounded-lg bg-[#D72C0D] px-4 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
                    >
                        Delete
                    </button>
                </div>
            </Modal>

            {/* Bulk Stage Move Activity & Reason Modal */}
            <Modal
                open={Boolean(bulkMoveTargetStage)}
                onClose={() => setBulkMoveTargetStage(null)}
                title={`Move ${selectedDealIds.length} Deals to ${
                    STAGES.find((s) => s.key === bulkMoveTargetStage)?.label ?? ''
                }`}
            >
                <form onSubmit={handleConfirmBulkStageMove} className="space-y-4">
                    <p className="text-[13px] text-[var(--crm-text-muted)]">
                        Moving opportunities to a new stage requires logging an activity and explaining why they are advancing.
                    </p>
                    {bulkMoveError && (
                        <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-[12.5px] font-semibold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300">
                            {bulkMoveError}
                        </div>
                    )}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                            <label className={labelClass}>Activity Type *</label>
                            <select
                                value={bulkActivityType}
                                onChange={(e) =>
                                    setBulkActivityType(e.target.value as ActivityType)
                                }
                                className={inputClass}
                            >
                                <option value="call">Call</option>
                                <option value="meeting">Meeting</option>
                                <option value="email">Email</option>
                                <option value="note">Note</option>
                            </select>
                        </div>
                        <div className="sm:col-span-2">
                            <label className={labelClass}>Activity Summary *</label>
                            <input
                                type="text"
                                required
                                value={bulkActivitySubject}
                                onChange={(e) => setBulkActivitySubject(e.target.value)}
                                placeholder="e.g. Completed stage review & outreach"
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <div>
                        <label className={labelClass}>
                            Comment / Reason for Stage Move *
                        </label>
                        <textarea
                            rows={3}
                            required
                            value={bulkMoveReason}
                            onChange={(e) => setBulkMoveReason(e.target.value)}
                            placeholder="Explain why these opportunities are moving to this stage..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-3 text-[13.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setBulkMoveTargetStage(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={bulkMoving}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {bulkMoving ? 'Saving & Moving...' : 'Log Activity & Move Deals'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
