import React, { useEffect, useMemo, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Briefcase,
    Building2,
    Calendar,
    Check,
    ChevronLeft,
    ChevronRight,
    Download,
    Edit2,
    FileText,
    FolderPlus,
    GripVertical,
    LayoutGrid,
    Plus,
    Search,
    Sparkles,
    Table as TableIcon,
    Trash2,
    User as UserIcon,
    X,
} from 'lucide-react';
import AppLayout, { openAiCopilot } from '@/Layouts/AppLayout';
import { ScoreBadge, StageBadge } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type {
    Company,
    Contact,
    Deal,
    DealStage,
    PageProps,
    User,
} from '@/types';

interface DealsIndexProps {
    deals: Deal[];
    companies?: Company[];
    contacts?: Contact[];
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
    defaultProb: number;
}> = [
    { key: 'lead', label: 'Lead', accent: 'border-t-[#8C9196]', defaultProb: 20 },
    {
        key: 'qualified',
        label: 'Qualified',
        accent: 'border-t-[#2563EB]',
        defaultProb: 40,
    },
    {
        key: 'proposal',
        label: 'Proposal',
        accent: 'border-t-[#4F46E5]',
        defaultProb: 60,
    },
    {
        key: 'negotiation',
        label: 'Negotiation',
        accent: 'border-t-[#D97706]',
        defaultProb: 80,
    },
    { key: 'won', label: 'Won', accent: 'border-t-[#008060]', defaultProb: 100 },
    { key: 'lost', label: 'Lost', accent: 'border-t-[#D72C0D]', defaultProb: 0 },
];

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
    members = [],
    filters = {},
}: DealsIndexProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
    const [search, setSearch] = useState(filters.search ?? '');
    const [stageFilter, setStageFilter] = useState<string>(filters.stage ?? '');
    const [boardDeals, setBoardDeals] = useState<Deal[]>(deals);
    const [ownerFilter, setOwnerFilter] = useState<string>(filters.owner_id ?? '');
    const [companyFilter, setCompanyFilter] = useState<string>(filters.company_id ?? '');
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
    const [companyQuery, setCompanyQuery] = useState('');
    const [companyDropdownOpen, setCompanyDropdownOpen] = useState(false);

    const form = useForm({
        title: '',
        value: '25000',
        stage: 'lead' as DealStage,
        probability: '20',
        company_id: '',
        contact_id: '',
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
        return boardDeals.filter((deal) => {
            if (stageFilter && deal.stage !== stageFilter) return false;
            if (ownerFilter && String(deal.owner_id ?? '') !== ownerFilter) return false;
            if (companyFilter && String(deal.company_id ?? '') !== companyFilter) return false;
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
    }, [boardDeals, search, stageFilter, ownerFilter, companyFilter]);

    const summary = useMemo(() => {
        let openValue = 0;
        let weightedValue = 0;
        let wonValue = 0;
        for (const d of filteredDeals) {
            const val = Number(d.value ?? 0);
            if (d.stage === 'won') {
                wonValue += val;
            } else if (d.stage !== 'lost') {
                openValue += val;
                weightedValue += val * ((d.probability ?? 0) / 100);
            }
        }
        return { openValue, weightedValue, wonValue };
    }, [filteredDeals]);

    const openCreateModal = (defaultStage: DealStage = 'lead') => {
        setEditingDeal(null);
        const stageInfo = STAGES.find((s) => s.key === defaultStage);
        setCompanyQuery('');
        setCompanyDropdownOpen(false);
        form.setData({
            title: '',
            value: '25000',
            stage: defaultStage,
            probability: String(stageInfo?.defaultProb ?? 25),
            company_id: '',
            contact_id: '',
            owner_id: '',
            expected_close_date: '',
            notes: '',
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const openEditModal = (deal: Deal) => {
        setEditingDeal(deal);
        const existingCo = companies.find((c) => c.id === deal.company_id);
        setCompanyQuery(existingCo?.name ?? deal.company?.name ?? '');
        setCompanyDropdownOpen(false);
        form.setData({
            title: deal.title ?? '',
            value: String(deal.value ?? 0),
            stage: deal.stage,
            probability: String(deal.probability ?? 0),
            company_id: deal.company_id ? String(deal.company_id) : '',
            contact_id: deal.contact_id ? String(deal.contact_id) : '',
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
            value: Number(form.data.value || 0),
            stage: form.data.stage,
            probability: Number(form.data.probability || 0),
            company_id: form.data.company_id ? Number(form.data.company_id) : null,
            contact_id: form.data.contact_id ? Number(form.data.contact_id) : null,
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

        const targetIds = stageDealsOf(boardDeals, targetStage)
            .map((d) => d.id)
            .filter((id) => id !== dealId);
        const insertAt =
            beforeId !== null && targetIds.includes(beforeId)
                ? targetIds.indexOf(beforeId)
                : targetIds.length;
        targetIds.splice(insertAt, 0, dealId);

        const stageChanged = deal.stage !== targetStage;
        const currentIds = stageDealsOf(boardDeals, deal.stage).map((d) => d.id);
        if (!stageChanged && currentIds.join(',') === targetIds.join(',')) return;

        const snapshot = boardDeals;
        const prob =
            STAGES.find((s) => s.key === targetStage)?.defaultProb ?? deal.probability;
        setKanbanError(null);
        setBoardDeals((prev) =>
            prev.map((d) => {
                if (d.id === dealId) {
                    return {
                        ...d,
                        stage: targetStage,
                        probability: stageChanged ? prob : d.probability,
                        position: insertAt + 1,
                    };
                }
                const idx = targetIds.indexOf(d.id);
                return idx >= 0 && d.stage === targetStage
                    ? { ...d, position: idx + 1 }
                    : d;
            }),
        );
        setRecentlyMovedId(dealId);
        setTimeout(() => {
            setRecentlyMovedId((cur) => (cur === dealId ? null : cur));
        }, 400);
        setAnnouncement(
            `${deal.title} moved to ${STAGES.find((s) => s.key === targetStage)?.label ?? targetStage}`,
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

    const handleStageChange = (dealId: number, stage: DealStage) => {
        moveDeal(dealId, stage, null);
    };

    const moveDealByOffset = (deal: Deal, offset: number) => {
        const idx = STAGES.findIndex((s) => s.key === deal.stage);
        const next = STAGES[idx + offset];
        if (next) moveDeal(deal.id, next.key, null);
    };

    const handleCardKeyDown = (e: React.KeyboardEvent, deal: Deal) => {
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

    const filterBar = (
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1">
                <button
                    type="button"
                    onClick={() => setStageFilter('')}
                    className={`rounded-lg px-2.5 py-1 text-[13px] font-medium transition ${
                        stageFilter === ''
                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                            : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                    }`}
                >
                    All
                </button>
                {STAGES.map((st) => (
                    <button
                        key={st.key}
                        type="button"
                        onClick={() => setStageFilter(st.key)}
                        className={`rounded-lg px-2.5 py-1 text-[13px] font-medium transition ${
                            stageFilter === st.key
                                ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                        }`}
                    >
                        {st.label}
                    </button>
                ))}
            </div>

            <div className="relative w-full min-w-[220px] sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search deals, companies, contacts..."
                    className="h-8 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-8 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                />
            </div>

            <select
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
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
                className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                aria-label="Filter by company"
            >
                <option value="">All companies</option>
                {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                        {c.name}
                    </option>
                ))}
            </select>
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
            <div className="space-y-4">
                <div aria-live="polite" className="sr-only">
                    {announcement}
                </div>
                {/* Metric Summary Strip */}
                <div className="polaris-card grid grid-cols-2 divide-y divide-[var(--crm-border)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3">
                        <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Deals shown
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold text-[var(--crm-text)] tabular-nums">
                            {filteredDeals.length}
                        </div>
                    </div>
                    <div className="px-4 py-3">
                        <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Open pipeline
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold text-[var(--crm-text)] tabular-nums">
                            {formatCurrency(summary.openValue)}
                        </div>
                    </div>
                    <div className="px-4 py-3">
                        <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Weighted forecast
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold text-[#1E40AF] tabular-nums dark:text-sky-400">
                            {formatCurrency(summary.weightedValue)}
                        </div>
                    </div>
                    <div className="px-4 py-3">
                        <div className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Closed won
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold text-[#0C5132] tabular-nums dark:text-emerald-400">
                            {formatCurrency(summary.wonValue)}
                        </div>
                    </div>
                </div>

                {/* Kanban View */}
                {viewMode === 'kanban' ? (
                    <>
                        <div className="polaris-card">{filterBar}</div>

                        {kanbanError && (
                            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-[13px] font-medium text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                                {kanbanError}
                            </div>
                        )}

                        <div className="flex gap-3.5 overflow-x-auto pb-2">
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
                                const stageWeighted = stageDeals.reduce(
                                    (acc, d) =>
                                        acc +
                                        Number(d.value ?? 0) *
                                            ((d.probability ?? 0) / 100),
                                    0,
                                );
                                const isDragTarget = dragOverStage === stage.key;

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
                                        className={`polaris-card flex min-h-[420px] w-[272px] shrink-0 flex-col border-t-[3px] p-2.5 transition-all duration-200 ease-out ${stage.accent} ${
                                            isDragTarget
                                                ? 'scale-[1.01] ring-2 ring-[var(--crm-accent)] bg-[var(--crm-surface-muted)]/40'
                                                : ''
                                        }`}
                                    >
                                        <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
                                            <div>
                                                <div className="flex items-center gap-1.5">
                                                    <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                        {stage.label}
                                                    </span>
                                                    <span className="rounded-full bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                        {stageDeals.length}
                                                    </span>
                                                </div>
                                                <div className="mt-0.5 text-[12px] font-medium text-[var(--crm-text-muted)] tabular-nums">
                                                    {formatCurrency(stageTotal)}
                                                    {stage.key !== 'won' &&
                                                        stage.key !== 'lost' && (
                                                            <span className="text-[var(--crm-text-muted)]/70">
                                                                {' '}
                                                                · {formatCurrency(stageWeighted)} weighted
                                                            </span>
                                                        )}
                                                </div>
                                            </div>
                                            {canMutate && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        openCreateModal(stage.key)
                                                    }
                                                    className="rounded-md p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                    title={`Add deal to ${stage.label}`}
                                                >
                                                    <Plus className="h-3.5 w-3.5" />
                                                </button>
                                            )}
                                        </div>

                                        <div className="flex-1 space-y-2">
                                            {stageDeals.length === 0 && (
                                                <div className="rounded-lg border border-dashed border-[var(--crm-border-strong)] px-3 py-6 text-center text-[12px] text-[var(--crm-text-muted)]">
                                                    {canMutate
                                                        ? 'Drop deals here'
                                                        : 'No deals in this stage'}
                                                </div>
                                            )}
                                            {stageDeals.map((deal) => (
                                                <div
                                                    key={deal.id}
                                                    data-deal-card={deal.id}
                                                    draggable={canMutate}
                                                    tabIndex={canMutate ? 0 : undefined}
                                                    role={canMutate ? 'button' : undefined}
                                                    aria-label={`${deal.title}. Alt plus arrow keys move this deal.`}
                                                    title={canMutate ? 'Drag to move, or focus and use Alt + arrow keys' : undefined}
                                                    onDragStart={(e) => onDragStartCard(e, deal)}
                                                    onDragOver={(e) => onDragOverCard(e, deal)}
                                                    onDragEnd={() => {
                                                        setDraggedDealId(null);
                                                        setDragOverStage(null);
                                                        setDropBeforeId(null);
                                                    }}
                                                    onKeyDown={(e) => handleCardKeyDown(e, deal)}
                                                    className={`group rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-2.5 transition-all duration-200 ease-out hover:border-[var(--crm-border-strong)] focus:outline-none focus:ring-2 focus:ring-[var(--crm-accent)] ${
                                                        canMutate
                                                            ? 'cursor-grab active:cursor-grabbing'
                                                            : ''
                                                    } ${draggedDealId === deal.id ? 'scale-[0.97] rotate-[1deg] opacity-40 shadow-md' : ''} ${
                                                        recentlyMovedId === deal.id ? 'crm-live-enter ring-2 ring-[var(--crm-accent)]/60' : ''
                                                    } ${
                                                        movingDealId === deal.id ? 'opacity-90' : ''
                                                    } ${
                                                        dropBeforeId === deal.id && draggedDealId !== null && draggedDealId !== deal.id
                                                            ? 'border-t-2 border-t-[var(--crm-accent)] translate-y-0.5'
                                                            : ''
                                                    }`}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <h3 className="flex items-start gap-1 text-[13px] font-semibold leading-snug text-[var(--crm-text)]">
                                                            {canMutate && (
                                                                <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--crm-text-muted)]" />
                                                            )}
                                                            <span>{deal.title}</span>
                                                        </h3>
                                                        {canMutate && (
                                                            <div className="flex shrink-0 items-center gap-0.5 opacity-80 group-hover:opacity-100">
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        openEditModal(
                                                                            deal,
                                                                        )
                                                                    }
                                                                    className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]"
                                                                    title="Edit deal"
                                                                >
                                                                    <Edit2 className="h-3 w-3" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setDeletingDeal(
                                                                            deal,
                                                                        )
                                                                    }
                                                                    className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[#FEE8EB] hover:text-[#8E1F0B] dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                                                                    title="Delete deal"
                                                                >
                                                                    <Trash2 className="h-3 w-3" />
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>

                                                    <div className="mt-1.5 flex items-center justify-between">
                                                        <span className="text-[14px] font-semibold text-[#0C5132] tabular-nums dark:text-emerald-400">
                                                            {formatCurrency(deal.value)}
                                                        </span>
                                                        <ScoreBadge
                                                            score={deal.ai_win_score}
                                                            prefix="AI "
                                                            suffix="%"
                                                        />
                                                    </div>

                                                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-[var(--crm-border)]" title={`Probability ${deal.probability}%`}>
                                                        <div
                                                            className="h-full rounded-full bg-[var(--crm-accent)]"
                                                            style={{ width: `${Math.min(100, Math.max(0, deal.probability ?? 0))}%` }}
                                                        />
                                                    </div>

                                                    <div className="mt-2 space-y-1 text-[12px] text-[var(--crm-text-muted)]">
                                                        {deal.company && (
                                                            <div className="flex items-center gap-1.5 truncate">
                                                                <Building2 className="h-3 w-3 shrink-0" />
                                                                <Link
                                                                    href={`/companies/${deal.company.id}`}
                                                                    className="truncate hover:text-[var(--crm-accent)]"
                                                                >
                                                                    {deal.company.name}
                                                                </Link>
                                                            </div>
                                                        )}
                                                        {deal.contact && (
                                                            <div className="flex items-center gap-1.5 truncate">
                                                                <UserIcon className="h-3 w-3 shrink-0" />
                                                                <Link
                                                                    href={`/contacts/${deal.contact.id}`}
                                                                    className="truncate hover:text-[var(--crm-accent)]"
                                                                >
                                                                    {deal.contact.name}
                                                                </Link>
                                                            </div>
                                                        )}
                                                        {deal.expected_close_date && (
                                                            <div className="flex items-center gap-1.5">
                                                                <Calendar className="h-3 w-3 shrink-0" />
                                                                <span
                                                                    className={
                                                                        deal.expected_close_date.slice(0, 10) <
                                                                            new Date().toISOString().slice(0, 10) &&
                                                                        deal.stage !== 'won' &&
                                                                        deal.stage !== 'lost'
                                                                            ? 'font-medium text-[#B42318] dark:text-rose-400'
                                                                            : undefined
                                                                    }
                                                                >
                                                                    Close{' '}
                                                                    {formatDate(
                                                                        deal.expected_close_date,
                                                                    )}
                                                                    {deal.expected_close_date.slice(0, 10) <
                                                                        new Date().toISOString().slice(0, 10) &&
                                                                        deal.stage !== 'won' &&
                                                                        deal.stage !== 'lost'
                                                                        ? ' · overdue'
                                                                        : ''}
                                                                </span>
                                                            </div>
                                                        )}
                                                        {deal.owner && (
                                                            <div className="flex items-center gap-1.5 truncate">
                                                                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--crm-primary)] text-[9px] font-semibold text-[var(--crm-primary-fg)]">
                                                                    {deal.owner.name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()}
                                                                </span>
                                                                <span className="truncate">{deal.owner.name}</span>
                                                            </div>
                                                        )}
                                                    </div>

                                                    {/* Quick Stage Selector */}
                                                    {canMutate && (
                                                        <div className="mt-2.5 border-t border-[var(--crm-border)] pt-2">
                                                            <div className="mb-1.5 flex items-center gap-1">
                                                                <button
                                                                    type="button"
                                                                    disabled={STAGES.findIndex((s) => s.key === deal.stage) <= 0}
                                                                    onClick={() => moveDealByOffset(deal, -1)}
                                                                    className="inline-flex flex-1 items-center justify-center gap-0.5 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-1.5 py-1 text-[10px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-40"
                                                                    title="Move to previous stage"
                                                                >
                                                                    <ChevronLeft className="h-3 w-3" />
                                                                    Prev stage
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    disabled={STAGES.findIndex((s) => s.key === deal.stage) >= STAGES.length - 1}
                                                                    onClick={() => moveDealByOffset(deal, 1)}
                                                                    className="inline-flex flex-1 items-center justify-center gap-0.5 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-1.5 py-1 text-[10px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-40"
                                                                    title="Move to next stage"
                                                                >
                                                                    Next stage
                                                                    <ChevronRight className="h-3 w-3" />
                                                                </button>
                                                            </div>
                                                            <select
                                                                value={deal.stage}
                                                                onChange={(e) =>
                                                                    handleStageChange(
                                                                        deal.id,
                                                                        e.target
                                                                            .value as DealStage,
                                                                    )
                                                                }
                                                                className="h-7 w-full rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[11px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                                            >
                                                                {STAGES.map((st) => (
                                                                    <option
                                                                        key={st.key}
                                                                        value={st.key}
                                                                    >
                                                                        Move: {st.label}
                                                                    </option>
                                                                ))}
                                                            </select>

                                                            <div className="mt-1.5 flex flex-wrap items-center gap-1">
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
                                                                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-1.5 py-1 text-[10px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                                                    title="Run AI Win Score"
                                                                >
                                                                    <Sparkles className="h-3 w-3 text-[var(--crm-accent)]" />
                                                                    {scoringDealId ===
                                                                    deal.id
                                                                        ? 'Scoring...'
                                                                        : 'AI Score'}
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
                                                                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-1.5 py-1 text-[10px] font-medium text-[#0C5132] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50 dark:text-emerald-400"
                                                                    title="Convert deal into a delivery project"
                                                                >
                                                                    <FolderPlus className="h-3 w-3" />
                                                                    {convertingDealId ===
                                                                    deal.id
                                                                        ? '...'
                                                                        : 'Project'}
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
                                                                    className="inline-flex items-center justify-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-1.5 py-1 text-[10px] font-medium text-[#1E40AF] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50 dark:text-sky-400"
                                                                    title="Create quote from deal"
                                                                >
                                                                    <FileText className="h-3 w-3" />
                                                                    {quotingDealId ===
                                                                    deal.id
                                                                        ? '...'
                                                                        : 'Quote'}
                                                                </button>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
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
                                                className="hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="px-3 py-2.5 pl-4">
                                                    <div className="font-semibold text-[var(--crm-text)]">
                                                        {deal.title}
                                                    </div>
                                                    <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                        Owner:{' '}
                                                        {deal.owner?.name ??
                                                            'Unassigned'}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2.5 text-[13px]">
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
                                                <td className="px-3 py-2.5">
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
                                                    <td className="px-3 py-2.5 pr-4 text-right">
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
        </AppLayout>
    );
}
