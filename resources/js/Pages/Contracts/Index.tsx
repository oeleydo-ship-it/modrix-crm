import React, { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowRight,
    CalendarClock,
    CheckCircle2,
    Clock,
    Copy,
    Download,
    FileCheck2,
    FileSignature,
    Loader2,
    Plus,
    RefreshCw,
    Search,
    Send,
    Sparkles,
    Trash2,
    Wand2,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, type BadgeVariant } from '@/Components/Badge';
import ContractRichTextEditor, {
    resolveContractPlaceholders,
} from '@/Components/Contracts/ContractRichTextEditor';
import Modal from '@/Components/Modal';
import type { Company, Contact, Deal, PageProps, User } from '@/types';
import type {
    Contract,
    ContractAiConstructResponse,
    ContractFilters,
    ContractKpis,
    ContractStatus,
    ContractTemplate,
} from '@/types/extras';

interface ContractsIndexProps {
    contracts: Contract[];
    kpis: ContractKpis;
    companies: Array<Pick<Company, 'id' | 'name'>>;
    contacts: Array<Pick<Contact, 'id' | 'company_id' | 'name' | 'email'>>;
    deals: Array<Pick<Deal, 'id' | 'company_id' | 'contact_id' | 'title' | 'value'>>;
    members: Array<Pick<User, 'id' | 'name' | 'email' | 'avatar_color' | 'title'>>;
    templates?: ContractTemplate[];
    orgName?: string;
    filters?: ContractFilters;
}

const STATUS_TABS: Array<{ key: string; label: string }> = [
    { key: '', label: 'All' },
    { key: 'draft', label: 'Draft' },
    { key: 'sent', label: 'Awaiting Signature' },
    { key: 'signed', label: 'Signed' },
    { key: 'expired', label: 'Expired' },
    { key: 'cancelled', label: 'Cancelled' },
];

export const CONTRACT_STATUS_META: Record<
    ContractStatus,
    { label: string; variant: BadgeVariant }
> = {
    draft: { label: 'Draft', variant: 'neutral' },
    sent: { label: 'Sent', variant: 'amber' },
    signed: { label: 'Signed', variant: 'emerald' },
    expired: { label: 'Expired', variant: 'rose' },
    cancelled: { label: 'Cancelled', variant: 'neutral' },
};

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass = 'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

export function formatContractMoney(value: number | string | null | undefined): string {
    const num = Number(value ?? 0);
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(Number.isNaN(num) ? 0 : num);
}

export function formatContractDate(raw: string | null | undefined): string {
    if (!raw) return '—';
    const d = new Date(`${raw.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

export default function ContractsIndex({
    contracts = [],
    kpis = { total: 0, awaitingSignature: 0, signedValue: 0, expiringSoon: 0 },
    companies = [],
    contacts = [],
    deals = [],
    members = [],
    templates = [],
    orgName = 'ModrixCRM',
    filters = {},
}: ContractsIndexProps) {
    const { auth, currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [search, setSearch] = useState(filters.search ?? '');
    const [statusFilter, setStatusFilter] = useState(filters.status ?? '');
    const [createOpen, setCreateOpen] = useState(false);
    const [templatesModalOpen, setTemplatesModalOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [deletingContract, setDeletingContract] = useState<Contract | null>(null);

    // AI Contract Constructor state
    const [aiConstructOpen, setAiConstructOpen] = useState(false);
    const [aiPrompt, setAiPrompt] = useState('');
    const [aiContractType, setAiContractType] = useState<string>('auto');
    const [aiCompanyId, setAiCompanyId] = useState('');
    const [aiDealId, setAiDealId] = useState('');
    const [aiConstructing, setAiConstructing] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);

    const [title, setTitle] = useState('');
    const [companyId, setCompanyId] = useState('');
    const [contactId, setContactId] = useState('');
    const [dealId, setDealId] = useState('');
    const [ownerId, setOwnerId] = useState(auth.user?.id ? String(auth.user.id) : '');
    const [value, setValue] = useState('25000');
    const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
    const [endDate, setEndDate] = useState(
        new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    );
    const [autoRenew, setAutoRenew] = useState(true);
    const [terms, setTerms] = useState(
        '<h2>MASTER SERVICES AGREEMENT</h2><p>This Agreement is entered into between Provider and Customer for the delivery of contracted SaaS subscriptions and implementation services.</p><h3>1. Scope of Services</h3><p>Provider will deliver the contracted SaaS subscription and implementation services as agreed.</p><h3>2. Fees &amp; Payment Terms</h3><p>Fees are invoiced in advance and payable <strong>Net-30</strong> upon invoice.</p><h3>3. Confidentiality &amp; Term</h3><p>Both parties agree to standard mutual confidentiality obligations for the contract term.</p>',
    );

    const selectedCompanyName = useMemo(
        () => companies.find((c) => String(c.id) === companyId)?.name,
        [companies, companyId],
    );
    const selectedContactName = useMemo(
        () => contacts.find((c) => String(c.id) === contactId)?.name,
        [contacts, contactId],
    );

    const filteredContracts = useMemo(() => {
        const q = search.trim().toLowerCase();
        return contracts.filter((c) => {
            if (statusFilter && c.status !== statusFilter) return false;
            if (q) {
                const hay = [
                    c.number,
                    c.title,
                    c.company?.name ?? '',
                    c.contact?.name ?? '',
                    c.deal?.title ?? '',
                    c.owner?.name ?? '',
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [contracts, search, statusFilter]);

    const filteredContacts = useMemo(() => {
        if (!companyId) return contacts;
        return contacts.filter(
            (c) => !c.company_id || String(c.company_id) === companyId,
        );
    }, [contacts, companyId]);

    const filteredDeals = useMemo(() => {
        if (!companyId) return deals;
        return deals.filter(
            (d) => !d.company_id || String(d.company_id) === companyId,
        );
    }, [deals, companyId]);

    const handleDealChange = (nextDealId: string) => {
        setDealId(nextDealId);
        const deal = deals.find((d) => String(d.id) === nextDealId);
        if (deal) {
            if (deal.company_id) setCompanyId(String(deal.company_id));
            if (deal.contact_id) setContactId(String(deal.contact_id));
            if (deal.value !== undefined && deal.value !== null) {
                setValue(String(deal.value));
            }
            if (!title.trim()) {
                setTitle(`${deal.title} — Master Services Agreement`);
            }
        }
    };

    const resetCreateForm = () => {
        setTitle('');
        setCompanyId('');
        setContactId('');
        setDealId('');
        setOwnerId(auth.user?.id ? String(auth.user.id) : '');
        setValue('25000');
        setStartDate(new Date().toISOString().slice(0, 10));
        setEndDate(
            new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
        );
        setAutoRenew(true);
        setTerms(
            '1. SCOPE OF SERVICES\nProvider will deliver the contracted SaaS subscription and implementation services as agreed.\n\n2. FEES & PAYMENT\nFees are payable Net-30 upon invoice.\n\n3. CONFIDENTIALITY & TERM\nBoth parties agree to standard mutual confidentiality obligations for the contract term.',
        );
    };

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        router.post(
            '/contracts',
            {
                title,
                company_id: companyId ? Number(companyId) : null,
                contact_id: contactId ? Number(contactId) : null,
                deal_id: dealId ? Number(dealId) : null,
                owner_id: ownerId ? Number(ownerId) : null,
                value: Number(value || 0),
                start_date: startDate || null,
                end_date: endDate || null,
                auto_renew: autoRenew,
                terms,
            },
            {
                onSuccess: () => {
                    setCreateOpen(false);
                    resetCreateForm();
                },
                onFinish: () => setSubmitting(false),
            },
        );
    };

    const handleDelete = () => {
        if (!deletingContract) return;
        router.delete(`/contracts/${deletingContract.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeletingContract(null),
        });
    };

    const handleAiConstruct = async (saveImmediately: boolean) => {
        if (!aiPrompt.trim()) return;
        setAiConstructing(true);
        setAiError(null);
        try {
            const res = await axios.post<ContractAiConstructResponse>(
                '/contracts/ai-construct',
                {
                    prompt: aiPrompt.trim(),
                    contract_type: aiContractType,
                    company_id: aiCompanyId
                        ? Number(aiCompanyId)
                        : companyId
                          ? Number(companyId)
                          : null,
                    contact_id: contactId ? Number(contactId) : null,
                    deal_id: aiDealId
                        ? Number(aiDealId)
                        : dealId
                          ? Number(dealId)
                          : null,
                    value: value ? Number(value) : null,
                    start_date: startDate || null,
                    end_date: endDate || null,
                    auto_renew: autoRenew,
                    save_immediately: saveImmediately,
                },
            );

            const data = res.data;
            if (saveImmediately && data.redirect_url) {
                setAiConstructOpen(false);
                router.visit(data.redirect_url);
                return;
            }

            setTitle(data.title);
            if (data.company_id) setCompanyId(String(data.company_id));
            if (data.contact_id) setContactId(String(data.contact_id));
            if (data.deal_id) setDealId(String(data.deal_id));
            if (data.value !== undefined && data.value !== null) {
                setValue(String(data.value));
            }
            if (data.start_date) setStartDate(data.start_date.slice(0, 10));
            if (data.end_date) setEndDate(data.end_date.slice(0, 10));
            setAutoRenew(Boolean(data.auto_renew));
            setTerms(data.terms);

            setAiConstructOpen(false);
            setCreateOpen(true);
        } catch (err) {
            if (axios.isAxiosError(err)) {
                setAiError(
                    err.response?.data?.message ||
                        'Unable to construct contract draft from prompt.',
                );
            } else {
                setAiError('Unable to construct contract draft from prompt.');
            }
        } finally {
            setAiConstructing(false);
        }
    };

    const applyServerFilters = (nextSearch: string, nextStatus: string) => {
        const params: Record<string, string> = {};
        if (nextSearch.trim()) params.search = nextSearch.trim();
        if (nextStatus) params.status = nextStatus;
        router.get('/contracts', params, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    return (
        <AppLayout
            title="Contracts & E-Sign"
            subtitle="Manage commercial agreements, AI-assisted terms, and live e-signatures."
            headerIcon={<FileSignature className="h-5 w-5" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setTemplatesModalOpen(true)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <FileCheck2 className="h-4 w-4 text-[var(--crm-accent)]" />
                        Contract Templates ({templates.length})
                    </button>
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => {
                                setAiError(null);
                                setAiConstructOpen(true);
                            }}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-semibold text-[var(--crm-accent)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Sparkles className="h-4 w-4 text-[var(--crm-accent)]" />
                            AI Construct Contract
                        </button>
                    )}
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => setCreateOpen(true)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 text-[13px] font-medium text-[var(--crm-primary-fg)] transition hover:opacity-90"
                        >
                            <Plus className="h-4 w-4" />
                            New Contract
                        </button>
                    )}
                </div>
            }
        >
            <div className="space-y-5">
                {/* KPI Strip */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Total Contracts</span>
                            <FileSignature className="h-4 w-4 text-[var(--crm-text-muted)]" />
                        </div>
                        <div className="mt-1.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {kpis.total}
                        </div>
                    </div>

                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Awaiting Signature</span>
                            <Clock className="h-4 w-4 text-[#B45309]" />
                        </div>
                        <div className="mt-1.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {kpis.awaitingSignature}
                        </div>
                    </div>

                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Signed Contract Value</span>
                            <CheckCircle2 className="h-4 w-4 text-[var(--crm-accent)]" />
                        </div>
                        <div className="mt-1.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {formatContractMoney(kpis.signedValue)}
                        </div>
                    </div>

                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Expiring Within 30d</span>
                            <CalendarClock className="h-4 w-4 text-[#B45309]" />
                        </div>
                        <div className="mt-1.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {kpis.expiringSoon}
                        </div>
                    </div>
                </div>

                {/* Filters & Table */}
                <div className="polaris-card overflow-hidden">
                    <div className="flex flex-col gap-3 border-b border-[var(--crm-border)] p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-wrap items-center gap-1.5">
                            {STATUS_TABS.map((tab) => {
                                const active = statusFilter === tab.key;
                                return (
                                    <button
                                        key={tab.key || 'all'}
                                        type="button"
                                        onClick={() => {
                                            setStatusFilter(tab.key);
                                            applyServerFilters(search, tab.key);
                                        }}
                                        className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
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

                        <div className="relative w-full sm:w-72">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        applyServerFilters(search, statusFilter);
                                    }
                                }}
                                placeholder="Search contracts, companies..."
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                    </div>

                    {filteredContracts.length === 0 ? (
                        <div className="px-6 py-12 text-center">
                            <FileSignature className="mx-auto h-9 w-9 text-[var(--crm-text-muted)] opacity-60" />
                            <h3 className="mt-3 text-[15px] font-semibold text-[var(--crm-text)]">
                                No contracts match your filters
                            </h3>
                            <p className="mt-1 text-[14px] text-[var(--crm-text-muted)]">
                                Create an agreement, draft terms with AI, and send a secure e-sign link.
                            </p>
                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={() => setCreateOpen(true)}
                                    className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 text-[13px] font-medium text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                >
                                    <Plus className="h-4 w-4" />
                                    New Contract
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-left">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                        <th className="px-4 py-2.5">Contract</th>
                                        <th className="px-4 py-2.5">Client / Deal</th>
                                        <th className="px-4 py-2.5">Status</th>
                                        <th className="px-4 py-2.5">Value</th>
                                        <th className="px-4 py-2.5">Term</th>
                                        <th className="px-4 py-2.5">Owner</th>
                                        <th className="px-4 py-2.5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)] text-[14px]">
                                    {filteredContracts.map((contract) => {
                                        const meta =
                                            CONTRACT_STATUS_META[contract.status] ??
                                            CONTRACT_STATUS_META.draft;
                                        return (
                                            <tr
                                                key={contract.id}
                                                className="transition hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="px-4 py-3 align-middle">
                                                    <Link
                                                        href={`/contracts/${contract.id}`}
                                                        className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                    >
                                                        {contract.number}
                                                    </Link>
                                                    <div className="mt-0.5 text-[14px] text-[var(--crm-text)]">
                                                        <Link
                                                            href={`/contracts/${contract.id}`}
                                                            className="hover:underline"
                                                        >
                                                            {contract.title}
                                                        </Link>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 align-middle">
                                                    <div className="font-medium text-[var(--crm-text)]">
                                                        {contract.company?.name ?? '—'}
                                                    </div>
                                                    <div className="text-[13px] text-[var(--crm-text-muted)]">
                                                        {contract.contact?.name ??
                                                            contract.deal?.title ??
                                                            'No primary contact'}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 align-middle">
                                                    <div className="flex flex-col items-start gap-1">
                                                        <Badge variant={meta.variant} dot>
                                                            {meta.label}
                                                        </Badge>
                                                        {contract.signed_by_name && (
                                                            <span className="text-[12px] text-[var(--crm-text-muted)]">
                                                                by {contract.signed_by_name}
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 align-middle font-medium text-[var(--crm-text)]">
                                                    {formatContractMoney(contract.value)}
                                                </td>
                                                <td className="px-4 py-3 align-middle text-[13px] text-[var(--crm-text-muted)]">
                                                    <div>
                                                        {formatContractDate(contract.start_date)} –{' '}
                                                        {formatContractDate(contract.end_date)}
                                                    </div>
                                                    {contract.auto_renew && (
                                                        <span className="mt-0.5 inline-flex items-center gap-1 text-[12px] text-[var(--crm-accent)]">
                                                            <RefreshCw className="h-3 w-3" />
                                                            Auto-renew
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 align-middle text-[14px] text-[var(--crm-text)]">
                                                    {contract.owner?.name ?? '—'}
                                                </td>
                                                <td className="px-4 py-3 text-right align-middle">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <a
                                                            href={`/contracts/${contract.id}/pdf`}
                                                            title={`Download ${contract.number} as PDF`}
                                                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                        >
                                                            <Download className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                            PDF
                                                        </a>
                                                        {canMutate &&
                                                            contract.status === 'draft' && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        router.post(
                                                                            `/contracts/${contract.id}/send`,
                                                                            {},
                                                                            { preserveScroll: true },
                                                                        )
                                                                    }
                                                                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                                >
                                                                    <Send className="h-3.5 w-3.5" />
                                                                    Send
                                                                </button>
                                                            )}
                                                        {canMutate && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    router.post(
                                                                        `/contracts/${contract.id}/duplicate`,
                                                                        {},
                                                                        { preserveScroll: true },
                                                                    )
                                                                }
                                                                title={`Duplicate ${contract.number}`}
                                                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                            >
                                                                <Copy className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                        <Link
                                                            href={`/contracts/${contract.id}`}
                                                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                        >
                                                            Open
                                                            <ArrowRight className="h-3.5 w-3.5" />
                                                        </Link>
                                                        {canMutate && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setDeletingContract(contract)
                                                                }
                                                                aria-label={`Delete ${contract.number}`}
                                                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-[var(--crm-text-muted)] transition hover:border-[var(--crm-border)] hover:bg-[var(--crm-surface-muted)] hover:text-[#8E1F0B]"
                                                            >
                                                                <Trash2 className="h-4 w-4" />
                                                            </button>
                                                        )}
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
            </div>

            {/* Create Contract Modal */}
            <Modal
                open={createOpen}
                onClose={() => setCreateOpen(false)}
                title="Create Contract"
                subtitle="Draft a commercial agreement and prepare it for electronic signature."
                maxWidth="xl"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setCreateOpen(false)}
                            className="h-9 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="create-contract-form"
                            disabled={submitting}
                            className="h-9 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-medium text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-60"
                        >
                            {submitting ? 'Creating...' : 'Create Contract'}
                        </button>
                    </>
                }
            >
                <form
                    id="create-contract-form"
                    onSubmit={handleCreate}
                    className="space-y-4"
                >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                            <label htmlFor="contract-title" className={labelClass}>
                                Contract Title
                            </label>
                            <input
                                id="contract-title"
                                type="text"
                                required
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="e.g., Enterprise Master Services Agreement"
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label htmlFor="contract-deal" className={labelClass}>
                                Linked Deal
                            </label>
                            <select
                                id="contract-deal"
                                value={dealId}
                                onChange={(e) => handleDealChange(e.target.value)}
                                className={inputClass}
                            >
                                <option value="">None</option>
                                {filteredDeals.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.title} ({formatContractMoney(d.value)})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label htmlFor="contract-company" className={labelClass}>
                                Company
                            </label>
                            <select
                                id="contract-company"
                                value={companyId}
                                onChange={(e) => {
                                    setCompanyId(e.target.value);
                                    setContactId('');
                                }}
                                className={inputClass}
                            >
                                <option value="">Select company...</option>
                                {companies.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label htmlFor="contract-contact" className={labelClass}>
                                Signatory Contact
                            </label>
                            <select
                                id="contract-contact"
                                value={contactId}
                                onChange={(e) => setContactId(e.target.value)}
                                className={inputClass}
                            >
                                <option value="">Select contact...</option>
                                {filteredContacts.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                        {c.email ? ` (${c.email})` : ''}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label htmlFor="contract-owner" className={labelClass}>
                                Internal Owner
                            </label>
                            <select
                                id="contract-owner"
                                value={ownerId}
                                onChange={(e) => setOwnerId(e.target.value)}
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
                            <label htmlFor="contract-value" className={labelClass}>
                                Total Contract Value (USD)
                            </label>
                            <input
                                id="contract-value"
                                type="number"
                                min="0"
                                step="0.01"
                                required
                                value={value}
                                onChange={(e) => setValue(e.target.value)}
                                className={inputClass}
                            />
                        </div>

                        <div className="flex items-end pb-2">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-[14px] text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={autoRenew}
                                    onChange={(e) => setAutoRenew(e.target.checked)}
                                    className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                />
                                Auto-renew annually
                            </label>
                        </div>

                        <div>
                            <label htmlFor="contract-start" className={labelClass}>
                                Start Date
                            </label>
                            <input
                                id="contract-start"
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label htmlFor="contract-end" className={labelClass}>
                                End Date
                            </label>
                            <input
                                id="contract-end"
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className={inputClass}
                            />
                        </div>

                        <div className="sm:col-span-2">
                            <label htmlFor="contract-terms" className={labelClass}><span className="mr-0.5 text-[#BA0517] dark:text-[#FDA29B]">*</span>
                                Agreement Terms &amp; Clauses (Rich Text + Templates)
                            </label>
                            <ContractRichTextEditor
                                value={terms}
                                onChange={setTerms}
                                templates={templates}
                                mergeContext={{
                                    orgName,
                                    companyName: selectedCompanyName,
                                    contactName: selectedContactName,
                                    contractTitle: title,
                                    contractValue: formatContractMoney(value),
                                    startDate,
                                    endDate,
                                }}
                                onOpenAiDraft={() => {
                                    setAiError(null);
                                    setAiConstructOpen(true);
                                }}
                                minHeightClass="min-h-[260px]"
                            />
                        </div>
                    </div>
                </form>
            </Modal>

            {/* AI Contract Constructor Modal */}
            <Modal
                open={aiConstructOpen}
                onClose={() => setAiConstructOpen(false)}
                title="AI Contract Constructor"
                subtitle="Describe the agreement you need in plain English — AI will construct the title, value, term dates, and full rich-text legal clauses."
                maxWidth="xl"
            >
                <div className="space-y-4">
                    {aiError && (
                        <div className="rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-3.5 py-2.5 text-[13px] text-[#8E1F0B]">
                            {aiError}
                        </div>
                    )}

                    {/* Quick Prompt Presets */}
                    <div>
                        <div className="mb-1.5 text-[12px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Quick Prompt Starters
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {[
                                {
                                    label: 'Enterprise SaaS MSA ($85k, 99.95% SLA)',
                                    prompt: 'Draft a 12-month Enterprise SaaS Master Services Agreement worth $85,000 with 99.95% uptime SLA, SOC 2 security controls, and Net-30 payment terms.',
                                    type: 'msa',
                                },
                                {
                                    label: 'Implementation SOW (3 Milestone Phases)',
                                    prompt: 'Create a Statement of Work (SOW) for platform implementation worth $45,000 over 6 months with 3 delivery milestones (40% kickoff, 30% UAT, 30% go-live) and 5-day acceptance review.',
                                    type: 'sow',
                                },
                                {
                                    label: 'Mutual NDA (3-Year Confidentiality)',
                                    prompt: 'Construct a Mutual Non-Disclosure Agreement (NDA) for evaluating an enterprise partnership with 3-year confidentiality survival and strict need-to-know access controls.',
                                    type: 'nda',
                                },
                                {
                                    label: 'Monthly Advisory Retainer ($120k/yr)',
                                    prompt: 'Draft a 12-month Managed Services & Advisory Retainer Agreement for $120,000 with dedicated engineering hours, 20% monthly rollover, and 30-day cancellation notice.',
                                    type: 'retainer',
                                },
                                {
                                    label: 'GDPR & SOC 2 Data Processing Addendum',
                                    prompt: 'Construct a GDPR and CCPA Data Processing Addendum (DPA) with AES-256 encryption, sub-processor governance, and 48-hour security incident notification.',
                                    type: 'dpa',
                                },
                            ].map((preset) => (
                                <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() => {
                                        setAiPrompt(preset.prompt);
                                        setAiContractType(preset.type);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/60 px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:text-[var(--crm-accent)]"
                                >
                                    <Wand2 className="h-3 w-3 text-[var(--crm-accent)]" />
                                    {preset.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div>
                        <label htmlFor="ai-construct-prompt" className={labelClass}>
                            Contract Request / Prompt
                        </label>
                        <textarea
                            id="ai-construct-prompt"
                            rows={4}
                            required
                            value={aiPrompt}
                            onChange={(e) => setAiPrompt(e.target.value)}
                            placeholder="e.g., Draft a 12-month Enterprise SaaS & AI Implementation contract for Vanguard Cloud Systems worth $85,000 with 99.95% uptime SLA, SOC 2 security, and Net-30 payment terms..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-3 text-[14px] leading-relaxed text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className={labelClass}>Agreement Type</label>
                            <select
                                value={aiContractType}
                                onChange={(e) => setAiContractType(e.target.value)}
                                className={inputClass}
                            >
                                <option value="auto">Auto-detect from prompt</option>
                                <option value="msa">Master Services Agreement (MSA)</option>
                                <option value="sow">Statement of Work (SOW)</option>
                                <option value="nda">Mutual NDA</option>
                                <option value="sla">SaaS Subscription &amp; SLA</option>
                                <option value="dpa">Data Processing Addendum (DPA)</option>
                                <option value="retainer">Monthly Advisory Retainer</option>
                            </select>
                        </div>

                        <div>
                            <label className={labelClass}>Client Company (optional)</label>
                            <select
                                value={aiCompanyId}
                                onChange={(e) => setAiCompanyId(e.target.value)}
                                className={inputClass}
                            >
                                <option value="">Auto-match from prompt...</option>
                                {companies.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className={labelClass}>Linked Deal (optional)</label>
                            <select
                                value={aiDealId}
                                onChange={(e) => setAiDealId(e.target.value)}
                                className={inputClass}
                            >
                                <option value="">Auto-match from prompt...</option>
                                {deals.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.title} ({formatContractMoney(d.value)})
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--crm-border)] pt-3">
                        <button
                            type="button"
                            onClick={() => setAiConstructOpen(false)}
                            className="h-9 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={aiConstructing || !aiPrompt.trim()}
                            onClick={() => handleAiConstruct(false)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 text-[13px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                        >
                            {aiConstructing ? (
                                <Loader2 className="h-4 w-4 animate-spin text-[var(--crm-accent)]" />
                            ) : (
                                <Wand2 className="h-4 w-4 text-[var(--crm-accent)]" />
                            )}
                            Construct &amp; Open in Editor
                        </button>
                        <button
                            type="button"
                            disabled={aiConstructing || !aiPrompt.trim()}
                            onClick={() => handleAiConstruct(true)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {aiConstructing ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Sparkles className="h-4 w-4" />
                            )}
                            Construct &amp; Save Draft
                        </button>
                    </div>
                </div>
            </Modal>

            {/* Contract Templates Library Modal */}
            <Modal
                open={templatesModalOpen}
                onClose={() => setTemplatesModalOpen(false)}
                title="Contract Templates Library"
                subtitle="Select a pre-built or custom legal template to start a new contract or manage saved templates."
                maxWidth="xl"
            >
                <div className="space-y-3">
                    {templates.map((tpl) => (
                        <div
                            key={tpl.id}
                            className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 p-4 sm:flex-row sm:items-center"
                        >
                            <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <Badge variant="indigo" size="sm">
                                        {tpl.category.toUpperCase()}
                                    </Badge>
                                    <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                                        {tpl.name}
                                    </span>
                                    {tpl.is_system && (
                                        <Badge variant="neutral" size="sm">
                                            Built-in
                                        </Badge>
                                    )}
                                </div>
                                {tpl.description && (
                                    <p className="text-[13px] text-[var(--crm-text-muted)]">
                                        {tpl.description}
                                    </p>
                                )}
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                                {canMutate && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (!title.trim()) {
                                                setTitle(tpl.name);
                                            }
                                            setTerms(
                                                resolveContractPlaceholders(tpl.content, {
                                                    orgName,
                                                    companyName: selectedCompanyName,
                                                    contactName: selectedContactName,
                                                    contractTitle: title || tpl.name,
                                                    contractValue: formatContractMoney(value),
                                                    startDate,
                                                    endDate,
                                                }),
                                            );
                                            setTemplatesModalOpen(false);
                                            setCreateOpen(true);
                                        }}
                                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                    >
                                        <FileCheck2 className="h-3.5 w-3.5" />
                                        Use Template
                                    </button>
                                )}
                                {canMutate && !tpl.is_system && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            router.delete(`/contract-templates/${tpl.id}`, {
                                                preserveScroll: true,
                                            })
                                        }
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border)] text-[var(--crm-text-muted)] hover:text-[#8E1F0B]"
                                        title="Delete custom template"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </Modal>

            {/* Delete Confirmation Modal */}
            <Modal
                open={Boolean(deletingContract)}
                onClose={() => setDeletingContract(null)}
                title="Delete Contract"
                subtitle={
                    deletingContract
                        ? `Remove ${deletingContract.number} — ${deletingContract.title}?`
                        : undefined
                }
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setDeletingContract(null)}
                            className="h-9 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleDelete}
                            className="h-9 rounded-lg bg-[#8E1F0B] px-4 text-[13px] font-medium text-white transition hover:opacity-90"
                        >
                            Delete Contract
                        </button>
                    </>
                }
            >
                <p className="text-[14px] text-[var(--crm-text-muted)]">
                    This action permanently deletes the contract record and disables any associated e-signature link.
                </p>
            </Modal>
        </AppLayout>
    );
}
