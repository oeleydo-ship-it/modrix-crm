import React, { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    Building2,
    CheckCircle2,
    Clock,
    CreditCard,
    Download,
    ExternalLink,
    Eye,
    File as FileIcon,
    FileSignature,
    FileText,
    FolderKanban,
    Globe,
    Landmark,
    LifeBuoy,
    Lock,
    LogOut,
    MessageSquare,
    Paperclip,
    Plus,
    Receipt,
    ShieldCheck,
    ThumbsDown,
    ThumbsUp,
    XCircle,
} from 'lucide-react';
import { Badge, type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import PortalDocumentComments from '@/Components/PortalDocumentComments';
import {
    formatRequestedPaymentMethodLabel,
    RequestedPaymentBadge,
} from '@/Components/Invoicing/BillableHelpers';
import { ensureHtmlTerms } from '@/Components/Contracts/ContractRichTextEditor';
import type { Contract } from '@/types/extras';
import type { Invoice, Quote } from '@/types/invoicing';
import type { PublicPortalProps } from '@/types/portals';

type PortalTab = 'projects' | 'quotes' | 'invoices' | 'contracts' | 'tickets' | 'files';

const TABS: Array<{
    key: PortalTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
}> = [
    { key: 'projects', label: 'Projects', icon: FolderKanban },
    { key: 'quotes', label: 'Quotes', icon: FileText },
    { key: 'invoices', label: 'Invoices', icon: Receipt },
    { key: 'contracts', label: 'Contracts', icon: FileSignature },
    { key: 'tickets', label: 'Support Tickets', icon: LifeBuoy },
    { key: 'files', label: 'Files', icon: Paperclip },
];

const PROJECT_STATUS_VARIANTS: Record<string, BadgeVariant> = {
    planning: 'neutral',
    active: 'emerald',
    on_hold: 'amber',
    completed: 'indigo',
};

const QUOTE_STATUS_VARIANTS: Record<string, BadgeVariant> = {
    draft: 'neutral',
    sent: 'amber',
    accepted: 'emerald',
    declined: 'rose',
};

const INVOICE_STATUS_VARIANTS: Record<string, BadgeVariant> = {
    draft: 'neutral',
    sent: 'sky',
    paid: 'emerald',
    overdue: 'rose',
    void: 'neutral',
};

const CONTRACT_STATUS_VARIANTS: Record<string, BadgeVariant> = {
    sent: 'amber',
    signed: 'emerald',
};

const TICKET_STATUS_VARIANTS: Record<string, BadgeVariant> = {
    open: 'sky',
    in_progress: 'indigo',
    waiting_customer: 'amber',
    resolved: 'emerald',
    closed: 'neutral',
};

const PRIORITY_VARIANTS: Record<string, BadgeVariant> = {
    low: 'neutral',
    medium: 'sky',
    high: 'amber',
    urgent: 'rose',
};

function formatMoney(
    value: number | string | null | undefined,
    currency = 'USD',
): string {
    const num = Number(value ?? 0);
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency || 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(Number.isNaN(num) ? 0 : num);
}

function formatDate(raw: string | null | undefined): string {
    if (!raw) return '—';
    const d = new Date(raw.length === 10 ? `${raw}T00:00:00` : raw);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

function formatLabel(raw: string): string {
    return raw.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

const inputClass =
    'h-10 w-full rounded-lg border border-[#CCCCCC] bg-white px-3 text-[14px] text-[#303030] placeholder-[#616161] focus:border-[#008060] focus:outline-none focus:ring-1 focus:ring-[#008060]';

export default function PublicPortal({
    portal,
    authenticatedContact = null,
    orgName,
    orgLogoUrl = null,
    company,
    projects = [],
    quotes = [],
    invoices = [],
    hasPaymentGateways = false,
    paymentGateways = [],
    contracts = [],
    tickets = [],
    files = [],
}: PublicPortalProps) {
    const { flash, platformBranding } = usePage<{
        flash?: { success?: string | null; error?: string | null };
        platformBranding?: { logo_url?: string | null };
    }>().props;
    const resolvedLogoUrl = orgLogoUrl || platformBranding?.logo_url || null;

    const [activeTab, setActiveTab] = useState<PortalTab>('projects');
    const [respondingQuoteId, setRespondingQuoteId] = useState<number | null>(null);
    const [respondingInvoiceId, setRespondingInvoiceId] = useState<number | null>(null);
    const [viewingQuoteId, setViewingQuoteId] = useState<number | null>(null);
    const [viewingInvoiceId, setViewingInvoiceId] = useState<number | null>(null);
    const [viewingContractId, setViewingContractId] = useState<number | null>(null);
    const [decisionNote, setDecisionNote] = useState('');
    const [payingInvoiceId, setPayingInvoiceId] = useState<number | null>(null);
    const [payGatewayId, setPayGatewayId] = useState<number | null>(null);
    const [payAmount, setPayAmount] = useState('');
    const [payNote, setPayNote] = useState('');
    const [payBusy, setPayBusy] = useState(false);
    const [ticketModalOpen, setTicketModalOpen] = useState(false);

    const viewingQuote: Quote | null =
        viewingQuoteId !== null
            ? quotes.find((q) => q.id === viewingQuoteId) ?? null
            : null;
    const viewingInvoice: Invoice | null =
        viewingInvoiceId !== null
            ? invoices.find((inv) => inv.id === viewingInvoiceId) ?? null
            : null;
    const viewingContract: Contract | null =
        viewingContractId !== null
            ? contracts.find((c) => c.id === viewingContractId) ?? null
            : null;
    const payingInvoice: Invoice | null =
        payingInvoiceId !== null
            ? invoices.find((inv) => inv.id === payingInvoiceId) ?? null
            : null;

    const resolveDefaultGatewayForInvoice = (inv: Invoice): number | null => {
        if (paymentGateways.length === 0) return null;
        if (inv.payment_gateway_id) {
            const exact = paymentGateways.find((g) => g.id === inv.payment_gateway_id);
            if (exact) return exact.id;
        }
        if (inv.preferred_payment_method) {
            const matched = paymentGateways.find(
                (g) =>
                    g.provider === inv.preferred_payment_method ||
                    (inv.preferred_payment_method === 'card_stripe' && g.provider === 'stripe') ||
                    (inv.preferred_payment_method === 'bank_transfer' && g.provider === 'manual'),
            );
            if (matched) return matched.id;
        }
        return paymentGateways.find((g) => g.is_default)?.id ?? paymentGateways[0]?.id ?? null;
    };

    const openPayOnlineModal = (inv: Invoice) => {
        const balance = Math.max(0, Number(inv.total) - Number(inv.amount_paid));
        setPayingInvoiceId(inv.id);
        setPayGatewayId(resolveDefaultGatewayForInvoice(inv));
        setPayAmount(balance.toFixed(2));
        setPayNote('');
    };

    const submitPortalPay = (e: React.FormEvent) => {
        e.preventDefault();
        if (!payingInvoice || !payGatewayId) return;
        setPayBusy(true);
        router.post(
            `/portal/${portal.token}/invoices/${payingInvoice.id}/pay`,
            {
                gateway_id: payGatewayId,
                amount: Number(payAmount),
                customer_note: payNote.trim() || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => setPayingInvoiceId(null),
                onFinish: () => setPayBusy(false),
            },
        );
    };

    const invoiceCanPayOnline = (inv: Invoice): boolean => {
        const balance = Math.max(0, Number(inv.total) - Number(inv.amount_paid));
        if (
            inv.status === 'draft' ||
            inv.status === 'void' ||
            inv.status === 'paid' ||
            balance <= 0
        ) {
            return false;
        }
        return Boolean(
            hasPaymentGateways ||
                paymentGateways.length > 0 ||
                inv.payment_gateway_id ||
                inv.preferred_payment_method ||
                (inv.requested_payment_methods && inv.requested_payment_methods.length > 0) ||
                inv.payment_instructions,
        );
    };

    const ticketForm = useForm({
        subject: '',
        category: 'support',
        priority: 'medium',
        description: '',
    });

    const handleQuoteRespond = (
        quoteId: number,
        action: 'accept' | 'decline' | 'approve' | 'reject',
        comment?: string,
    ) => {
        setRespondingQuoteId(quoteId);
        router.post(
            `/portal/${portal.token}/quotes/${quoteId}/respond`,
            { action, comment: comment?.trim() || undefined },
            {
                preserveScroll: true,
                onSuccess: () => setDecisionNote(''),
                onFinish: () => setRespondingQuoteId(null),
            },
        );
    };

    const handleInvoiceRespond = (
        invoiceId: number,
        action: 'approve' | 'reject',
        comment?: string,
    ) => {
        setRespondingInvoiceId(invoiceId);
        router.post(
            `/portal/${portal.token}/invoices/${invoiceId}/respond`,
            { action, comment: comment?.trim() || undefined },
            {
                preserveScroll: true,
                onSuccess: () => setDecisionNote(''),
                onFinish: () => setRespondingInvoiceId(null),
            },
        );
    };

    const handleTicketSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        ticketForm.post(`/portal/${portal.token}/tickets`, {
            preserveScroll: true,
            onSuccess: () => {
                ticketForm.reset();
                setTicketModalOpen(false);
                setActiveTab('tickets');
            },
        });
    };

    const tabCounts: Record<PortalTab, number> = {
        projects: projects.length,
        quotes: quotes.length,
        invoices: invoices.length,
        contracts: contracts.length,
        tickets: tickets.length,
        files: files.length,
    };

    return (
        <div className="min-h-screen bg-[#F1F1F1] px-4 py-8 text-[14px] text-[#303030]">
            <Head title={`${portal.name} | ${orgName}`} />

            <div className="mx-auto max-w-5xl space-y-5">
                {/* Brand & Company Header */}
                <header className="rounded-xl border border-[#E3E3E3] bg-white p-5 shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                            {resolvedLogoUrl ? (
                                <img
                                    src={resolvedLogoUrl}
                                    alt={orgName}
                                    className="h-11 max-w-[160px] shrink-0 rounded-xl object-contain"
                                />
                            ) : (
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#008060] text-white shadow-xs">
                                    <Globe className="h-5 w-5" />
                                </div>
                            )}
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1 rounded-full border border-[#E3E3E3] bg-[#F7F7F7] px-2.5 py-0.5 text-[12px] font-semibold text-[#303030]">
                                        <ShieldCheck className="h-3.5 w-3.5 text-[#008060]" />
                                        {orgName}
                                    </span>
                                    <h1 className="text-lg font-semibold text-[#303030]">
                                        {portal.name}
                                    </h1>
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] text-[#616161]">
                                    <span className="inline-flex items-center gap-1 font-medium text-[#303030]">
                                        <Building2 className="h-3.5 w-3.5 text-[#616161]" />
                                        {company.name}
                                    </span>
                                    {portal.contact && (
                                        <span>
                                            • Primary Contact: {portal.contact.name}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {authenticatedContact ? (
                                <>
                                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#A7F3C9] bg-[#CDFEE1] px-2.5 py-1.5 text-[12px] font-medium text-[#0C5132]">
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        Signed in: {authenticatedContact.name}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            router.post('/portal/logout', {
                                                portal_token: portal.token,
                                            })
                                        }
                                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3 text-[13px] font-medium text-[#303030] transition hover:bg-[#F7F7F7]"
                                    >
                                        <LogOut className="h-3.5 w-3.5 text-[#616161]" />
                                        Sign Out
                                    </button>
                                </>
                            ) : (
                                <Link
                                    href={`/portal/login?portal=${portal.token}`}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3 text-[13px] font-medium text-[#303030] transition hover:bg-[#F7F7F7]"
                                >
                                    <Lock className="h-3.5 w-3.5 text-[#008060]" />
                                    Client Sign In
                                </Link>
                            )}

                            {portal.allow_ticket_creation && (
                                <button
                                    type="button"
                                    onClick={() => setTicketModalOpen(true)}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#008060] px-3.5 text-[13px] font-medium text-white transition hover:bg-[#006e52]"
                                >
                                    <Plus className="h-4 w-4" />
                                    Submit Support Ticket
                                </button>
                            )}
                        </div>
                    </div>

                    {portal.welcome_message && (
                        <div className="mt-4 rounded-lg border border-[#E3E3E3] bg-[#F7F7F7] px-4 py-3 text-[14px] leading-relaxed text-[#303030]">
                            {portal.welcome_message}
                        </div>
                    )}
                </header>

                {/* Flash Messages */}
                {flash?.error && (
                    <div className="flex items-center gap-2 rounded-xl border border-[#FBC7CE] bg-[#FEE8EB] px-4 py-3 text-[14px] text-[#8E1F0B]">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{flash.error}</span>
                    </div>
                )}

                {flash?.success && (
                    <div className="flex items-center gap-2 rounded-xl border border-[#A7F3C9] bg-[#CDFEE1] px-4 py-3 text-[14px] text-[#0C5132]">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>{flash.success}</span>
                    </div>
                )}

                {/* KPI Overview Strip (17px values) */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    {TABS.map((tab) => {
                        const Icon = tab.icon;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setActiveTab(tab.key)}
                                className={`rounded-xl border bg-white p-3.5 text-left shadow-[0_1px_0_rgba(0,0,0,0.04)] transition ${
                                    activeTab === tab.key
                                        ? 'border-[#008060] ring-1 ring-[#008060]'
                                        : 'border-[#E3E3E3] hover:border-[#CCCCCC]'
                                }`}
                            >
                                <div className="flex items-center justify-between text-[12px] font-medium text-[#616161]">
                                    <span>{tab.label}</span>
                                    <Icon className="h-3.5 w-3.5 text-[#008060]" />
                                </div>
                                <div className="mt-1 text-[17px] font-semibold text-[#303030]">
                                    {tabCounts[tab.key]}
                                </div>
                            </button>
                        );
                    })}
                </div>

                {/* Tab Navigation Bar */}
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E3E3E3] bg-white p-2 shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                    {TABS.map((tab) => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setActiveTab(tab.key)}
                                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-medium transition ${
                                    active
                                        ? 'bg-[#303030] text-white'
                                        : 'text-[#616161] hover:bg-[#F7F7F7] hover:text-[#303030]'
                                }`}
                            >
                                <Icon className="h-4 w-4" />
                                <span>{tab.label}</span>
                                <span
                                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                                        active
                                            ? 'bg-white/20 text-white'
                                            : 'bg-[#EBEBEB] text-[#4A4A4A]'
                                    }`}
                                >
                                    {tabCounts[tab.key]}
                                </span>
                            </button>
                        );
                    })}
                </div>

                {/* Tab Content */}
                {activeTab === 'projects' && (
                    <section className="space-y-4">
                        {projects.length === 0 ? (
                            <EmptyCard
                                icon={<FolderKanban className="h-5 w-5" />}
                                title="No projects yet"
                                description="Active delivery projects and milestones will appear here."
                            />
                        ) : (
                            projects.map((project) => {
                                const milestones = project.milestones ?? [];
                                const completedCount = milestones.filter((m) => m.completed).length;
                                const progressPct =
                                    milestones.length > 0
                                        ? Math.round((completedCount / milestones.length) * 100)
                                        : 0;

                                return (
                                    <div
                                        key={project.id}
                                        className="rounded-xl border border-[#E3E3E3] bg-white p-5 shadow-[0_1px_0_rgba(0,0,0,0.04)]"
                                    >
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h2 className="text-[16px] font-semibold text-[#303030]">
                                                        {project.name}
                                                    </h2>
                                                    <Badge
                                                        variant={
                                                            PROJECT_STATUS_VARIANTS[project.status] ??
                                                            'neutral'
                                                        }
                                                        dot
                                                    >
                                                        {formatLabel(project.status)}
                                                    </Badge>
                                                    <Badge
                                                        variant={
                                                            PRIORITY_VARIANTS[project.priority] ??
                                                            'neutral'
                                                        }
                                                    >
                                                        {formatLabel(project.priority)}
                                                    </Badge>
                                                </div>
                                                {project.description && (
                                                    <p className="mt-1.5 text-[14px] text-[#616161]">
                                                        {project.description}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="text-right text-[13px] text-[#616161]">
                                                <div>
                                                    Start:{' '}
                                                    <span className="font-medium text-[#303030]">
                                                        {formatDate(project.start_date)}
                                                    </span>
                                                </div>
                                                <div>
                                                    Target Due:{' '}
                                                    <span className="font-medium text-[#303030]">
                                                        {formatDate(project.due_date)}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        {milestones.length > 0 && (
                                            <div className="mt-4 border-t border-[#E3E3E3] pt-4">
                                                <div className="mb-2 flex items-center justify-between text-[13px]">
                                                    <span className="font-medium text-[#303030]">
                                                        Milestones ({completedCount}/{milestones.length})
                                                    </span>
                                                    <span className="font-semibold text-[#008060]">
                                                        {progressPct}% complete
                                                    </span>
                                                </div>
                                                <div className="mb-3 h-2 w-full overflow-hidden rounded-full bg-[#EBEBEB]">
                                                    <div
                                                        className="h-full rounded-full bg-[#008060] transition-all"
                                                        style={{ width: `${progressPct}%` }}
                                                    />
                                                </div>
                                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                                    {milestones.map((m) => (
                                                        <div
                                                            key={m.id}
                                                            className="flex items-center justify-between gap-2 rounded-lg border border-[#E3E3E3] bg-[#F7F7F7] px-3 py-2 text-[13px]"
                                                        >
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                {m.completed ? (
                                                                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#008060]" />
                                                                ) : (
                                                                    <Clock className="h-4 w-4 shrink-0 text-[#616161]" />
                                                                )}
                                                                <span
                                                                    className={`truncate ${
                                                                        m.completed
                                                                            ? 'font-medium text-[#303030]'
                                                                            : 'text-[#303030]'
                                                                    }`}
                                                                >
                                                                    {m.title}
                                                                </span>
                                                            </div>
                                                            <span className="shrink-0 text-[12px] text-[#616161]">
                                                                {formatDate(m.due_date)}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </section>
                )}

                {activeTab === 'quotes' && (
                    <section className="space-y-4">
                        {quotes.length === 0 ? (
                            <EmptyCard
                                icon={<FileText className="h-5 w-5" />}
                                title="No quotes available"
                                description="Commercial proposals and quotes shared with your team will appear here."
                            />
                        ) : (
                            quotes.map((quote) => {
                                const canRespond =
                                    portal.allow_quote_acceptance &&
                                    (quote.status === 'draft' || quote.status === 'sent');
                                const isBusy = respondingQuoteId === quote.id;

                                return (
                                    <div
                                        key={quote.id}
                                        className="rounded-xl border border-[#E3E3E3] bg-white p-5 shadow-[0_1px_0_rgba(0,0,0,0.04)]"
                                    >
                                        <div className="flex flex-wrap items-start justify-between gap-4">
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="text-[16px] font-semibold text-[#303030]">
                                                        {quote.number}
                                                    </span>
                                                    <Badge
                                                        variant={
                                                            QUOTE_STATUS_VARIANTS[quote.status] ??
                                                            'neutral'
                                                        }
                                                        dot
                                                    >
                                                        {formatLabel(quote.status)}
                                                    </Badge>
                                                </div>
                                                <div className="mt-1 text-[13px] text-[#616161]">
                                                    Issued {formatDate(quote.issue_date)}
                                                    {quote.valid_until
                                                        ? ` • Valid until ${formatDate(quote.valid_until)}`
                                                        : ''}
                                                </div>
                                                {quote.notes && (
                                                    <p className="mt-2 text-[14px] text-[#616161]">
                                                        {quote.notes}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="flex flex-col items-end gap-2">
                                                <div className="text-right">
                                                    <div className="text-[12px] font-medium uppercase tracking-wide text-[#616161]">
                                                        Total
                                                    </div>
                                                    <div className="text-[17px] font-semibold text-[#303030]">
                                                        {formatMoney(quote.total, quote.currency)}
                                                    </div>
                                                </div>

                                                <div className="flex flex-wrap items-center justify-end gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setDecisionNote('');
                                                            setViewingQuoteId(quote.id);
                                                        }}
                                                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2.5 text-[12.5px] font-medium text-[#303030] transition hover:bg-[#F7F7F7]"
                                                    >
                                                        <Eye className="h-3.5 w-3.5 text-[#008060]" />
                                                        View Full
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setDecisionNote('');
                                                            setViewingQuoteId(quote.id);
                                                        }}
                                                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2.5 text-[12.5px] font-medium text-[#303030] transition hover:bg-[#F7F7F7]"
                                                    >
                                                        <MessageSquare className="h-3.5 w-3.5 text-[#616161]" />
                                                        {quote.portal_comments?.length ?? 0}
                                                    </button>
                                                    <a
                                                        href={`/portal/${portal.token}/quotes/${quote.id}/download`}
                                                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2.5 text-[12.5px] font-medium text-[#303030] transition hover:bg-[#F7F7F7]"
                                                    >
                                                        <Download className="h-3.5 w-3.5 text-[#008060]" />
                                                        Download PDF
                                                    </a>
                                                    {canRespond && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                disabled={isBusy}
                                                                onClick={() =>
                                                                    handleQuoteRespond(
                                                                        quote.id,
                                                                        'reject',
                                                                    )
                                                                }
                                                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-3 text-[12.5px] font-medium text-[#8E1F0B] transition hover:opacity-90 disabled:opacity-50"
                                                            >
                                                                <XCircle className="h-3.5 w-3.5" />
                                                                Reject
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={isBusy}
                                                                onClick={() =>
                                                                    handleQuoteRespond(
                                                                        quote.id,
                                                                        'approve',
                                                                    )
                                                                }
                                                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#008060] px-3 text-[12.5px] font-medium text-white transition hover:bg-[#006e52] disabled:opacity-50"
                                                            >
                                                                <CheckCircle2 className="h-3.5 w-3.5" />
                                                                Approve
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {quote.line_items && quote.line_items.length > 0 && (
                                            <div className="mt-4 overflow-x-auto rounded-lg border border-[#E3E3E3]">
                                                <table className="w-full border-collapse text-left text-[13px]">
                                                    <thead>
                                                        <tr className="border-b border-[#E3E3E3] bg-[#F7F7F7] text-[12px] font-semibold text-[#616161]">
                                                            <th className="px-3 py-2">Item</th>
                                                            <th className="px-3 py-2 text-right">
                                                                Qty
                                                            </th>
                                                            <th className="px-3 py-2 text-right">
                                                                Unit Price
                                                            </th>
                                                            <th className="px-3 py-2 text-right">
                                                                Amount
                                                            </th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-[#E3E3E3]">
                                                        {quote.line_items.map((item, idx) => (
                                                            <tr key={item.id ?? idx}>
                                                                <td className="px-3 py-2 text-[#303030]">
                                                                    {item.description}
                                                                </td>
                                                                <td className="px-3 py-2 text-right text-[#616161]">
                                                                    {Number(item.quantity)}
                                                                </td>
                                                                <td className="px-3 py-2 text-right text-[#616161]">
                                                                    {formatMoney(
                                                                        item.unit_price,
                                                                        quote.currency,
                                                                    )}
                                                                </td>
                                                                <td className="px-3 py-2 text-right font-medium text-[#303030]">
                                                                    {formatMoney(
                                                                        item.amount ??
                                                                            Number(item.quantity) *
                                                                                Number(
                                                                                    item.unit_price,
                                                                                ),
                                                                        quote.currency,
                                                                    )}
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </section>
                )}

                {activeTab === 'invoices' && (
                    <section>
                        {invoices.length === 0 ? (
                            <EmptyCard
                                icon={<Receipt className="h-5 w-5" />}
                                title="No invoices yet"
                                description="Billing statements and payment status will appear here."
                            />
                        ) : (
                            <div className="overflow-hidden rounded-xl border border-[#E3E3E3] bg-white shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                                <div className="overflow-x-auto">
                                    <table className="w-full border-collapse text-left text-[13.5px]">
                                        <thead>
                                            <tr className="border-b border-[#E3E3E3] bg-[#F7F7F7] text-[11.5px] font-semibold uppercase tracking-wide text-[#616161]">
                                                <th className="px-4 py-3">Invoice</th>
                                                <th className="px-3 py-3">Status</th>
                                                <th className="px-3 py-3">Client Review</th>
                                                <th className="px-3 py-3">Issued / Due</th>
                                                <th className="px-3 py-3 text-right">Total</th>
                                                <th className="px-3 py-3 text-right">Balance</th>
                                                <th className="px-4 py-3 text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#E3E3E3]">
                                            {invoices.map((inv) => {
                                                const balance = Math.max(
                                                    0,
                                                    Number(inv.total) - Number(inv.amount_paid),
                                                );
                                                const canReviewInvoice =
                                                    inv.status !== 'draft' &&
                                                    inv.status !== 'void' &&
                                                    inv.client_status !== 'approved' &&
                                                    inv.client_status !== 'rejected';
                                                const invBusy = respondingInvoiceId === inv.id;

                                                return (
                                                    <tr key={inv.id} className="hover:bg-[#F7F7F7]/60">
                                                        <td className="px-4 py-3.5 font-semibold text-[#303030]">
                                                            <div>{inv.number}</div>
                                                            {inv.project?.name && (
                                                                <div className="text-[11.5px] font-normal text-[#616161]">
                                                                    {inv.project.name}
                                                                </div>
                                                            )}
                                                            {(inv.preferred_payment_method || inv.payment_gateway) && (
                                                                <div className="mt-1">
                                                                    <RequestedPaymentBadge
                                                                        method={inv.preferred_payment_method}
                                                                        gateway={inv.payment_gateway}
                                                                    />
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-3.5">
                                                            <Badge
                                                                variant={
                                                                    INVOICE_STATUS_VARIANTS[
                                                                        inv.status
                                                                    ] ?? 'neutral'
                                                                }
                                                                dot
                                                            >
                                                                {formatLabel(inv.status)}
                                                            </Badge>
                                                        </td>
                                                        <td className="px-3 py-3.5">
                                                            {inv.client_status === 'approved' ? (
                                                                <Badge variant="emerald" dot>
                                                                    Approved
                                                                </Badge>
                                                            ) : inv.client_status === 'rejected' ? (
                                                                <Badge variant="rose" dot>
                                                                    Rejected
                                                                </Badge>
                                                            ) : inv.status === 'draft' ||
                                                              inv.status === 'void' ? (
                                                                <span className="text-[12px] text-[#616161]">
                                                                    —
                                                                </span>
                                                            ) : (
                                                                <Badge variant="amber" dot>
                                                                    Pending Review
                                                                </Badge>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-3.5 text-[12.5px] text-[#616161]">
                                                            <div>{formatDate(inv.issue_date)}</div>
                                                            <div>Due {formatDate(inv.due_date)}</div>
                                                        </td>
                                                        <td className="px-3 py-3.5 text-right font-medium text-[#303030] tabular-nums">
                                                            <div>{formatMoney(inv.total, inv.currency)}</div>
                                                            {Number(inv.amount_paid) > 0 && (
                                                                <div className="text-[11.5px] text-[#0C5132]">
                                                                    Paid {formatMoney(inv.amount_paid, inv.currency)}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-3.5 text-right font-semibold text-[#303030] tabular-nums">
                                                            {formatMoney(balance, inv.currency)}
                                                        </td>
                                                        <td className="px-4 py-3.5 text-right">
                                                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setDecisionNote('');
                                                                        setViewingInvoiceId(inv.id);
                                                                    }}
                                                                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2.5 text-[12px] font-medium text-[#303030] hover:bg-[#F7F7F7]"
                                                                >
                                                                    <Eye className="h-3.5 w-3.5 text-[#008060]" />
                                                                    View Full
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setDecisionNote('');
                                                                        setViewingInvoiceId(inv.id);
                                                                    }}
                                                                    title="Comments"
                                                                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2 text-[12px] font-medium text-[#303030] hover:bg-[#F7F7F7]"
                                                                >
                                                                    <MessageSquare className="h-3.5 w-3.5 text-[#616161]" />
                                                                    {inv.portal_comments?.length ?? 0}
                                                                </button>
                                                                <a
                                                                    href={`/portal/${portal.token}/invoices/${inv.id}/download`}
                                                                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2.5 text-[12px] font-medium text-[#303030] hover:bg-[#F7F7F7]"
                                                                >
                                                                    <Download className="h-3.5 w-3.5 text-[#008060]" />
                                                                    PDF
                                                                </a>
                                                                {inv.payments &&
                                                                    inv.payments.length > 0 && (
                                                                        <a
                                                                            href={`/portal/${portal.token}/invoices/${inv.id}/receipt/download`}
                                                                            title="Download Official Payment Receipt PDF"
                                                                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[12px] font-semibold text-emerald-700 hover:bg-emerald-100"
                                                                        >
                                                                            <Receipt className="h-3.5 w-3.5" />
                                                                            Receipt
                                                                        </a>
                                                                    )}
                                                                {canReviewInvoice && (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            disabled={invBusy}
                                                                            onClick={() =>
                                                                                handleInvoiceRespond(
                                                                                    inv.id,
                                                                                    'reject',
                                                                                )
                                                                            }
                                                                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-2.5 text-[12px] font-medium text-[#8E1F0B] hover:opacity-90 disabled:opacity-50"
                                                                        >
                                                                            <ThumbsDown className="h-3 w-3" />
                                                                            Reject
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            disabled={invBusy}
                                                                            onClick={() =>
                                                                                handleInvoiceRespond(
                                                                                    inv.id,
                                                                                    'approve',
                                                                                )
                                                                            }
                                                                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#008060] px-2.5 text-[12px] font-medium text-white hover:bg-[#006e52] disabled:opacity-50"
                                                                        >
                                                                            <ThumbsUp className="h-3 w-3" />
                                                                            Approve
                                                                        </button>
                                                                    </>
                                                                )}
                                                                {invoiceCanPayOnline(inv) && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openPayOnlineModal(inv)}
                                                                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#008060] px-3 text-[12px] font-semibold text-white transition hover:bg-[#006e52]"
                                                                    >
                                                                        <CreditCard className="h-3.5 w-3.5" />
                                                                        Pay Online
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
                            </div>
                        )}
                    </section>
                )}

                {activeTab === 'contracts' && (
                    <section className="space-y-4">
                        {contracts.length === 0 ? (
                            <EmptyCard
                                icon={<FileSignature className="h-5 w-5" />}
                                title="No active contracts"
                                description="Agreements awaiting signature or executed contracts will appear here."
                            />
                        ) : (
                            contracts.map((contract) => (
                                <div
                                    key={contract.id}
                                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E3E3E3] bg-white p-5 shadow-[0_1px_0_rgba(0,0,0,0.04)]"
                                >
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-[13px] font-medium text-[#616161]">
                                                {contract.number}
                                            </span>
                                            <Badge
                                                variant={
                                                    CONTRACT_STATUS_VARIANTS[contract.status] ??
                                                    'neutral'
                                                }
                                                dot
                                            >
                                                {formatLabel(contract.status)}
                                            </Badge>
                                        </div>
                                        <h3 className="mt-1 text-[16px] font-semibold text-[#303030]">
                                            {contract.title}
                                        </h3>
                                        <div className="mt-1 text-[13px] text-[#616161]">
                                            Value:{' '}
                                            <span className="font-medium text-[#303030]">
                                                {formatMoney(contract.value)}
                                            </span>
                                            {' • '}Term: {formatDate(contract.start_date)} –{' '}
                                            {formatDate(contract.end_date)}
                                            {contract.signed_at && contract.signed_by_name
                                                ? ` • Signed by ${contract.signed_by_name} on ${formatDate(contract.signed_at)}`
                                                : ''}
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setViewingContractId(contract.id)}
                                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3 text-[13px] font-medium text-[#303030] transition hover:bg-[#F7F7F7]"
                                        >
                                            <Eye className="h-4 w-4 text-[#008060]" />
                                            View Full
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setViewingContractId(contract.id)}
                                            className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2.5 text-[13px] font-medium text-[#303030] transition hover:bg-[#F7F7F7]"
                                        >
                                            <MessageSquare className="h-3.5 w-3.5 text-[#616161]" />
                                            {contract.portal_comments?.length ?? 0}
                                        </button>
                                        <a
                                            href={`/portal/${portal.token}/contracts/${contract.id}/download`}
                                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3 text-[13px] font-medium text-[#303030] transition hover:bg-[#F7F7F7]"
                                        >
                                            <Download className="h-3.5 w-3.5 text-[#008060]" />
                                            Download PDF
                                        </a>
                                        {contract.sign_token && (
                                            <a
                                                href={`/sign/${contract.sign_token}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-medium transition ${
                                                    contract.status === 'sent'
                                                        ? 'bg-[#008060] text-white hover:bg-[#006e52]'
                                                        : 'border border-[#CCCCCC] bg-white text-[#303030] hover:bg-[#F7F7F7]'
                                                }`}
                                            >
                                                <FileSignature className="h-4 w-4" />
                                                {contract.status === 'sent'
                                                    ? 'Review & Sign'
                                                    : 'Sign Link'}
                                                <ExternalLink className="h-3.5 w-3.5" />
                                            </a>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                    </section>
                )}

                {activeTab === 'tickets' && (
                    <section className="space-y-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <h2 className="text-[15px] font-semibold text-[#303030]">
                                    Support Tickets
                                </h2>
                                <p className="text-[13px] text-[#616161]">
                                    Showing latest {tickets.length} support requests for{' '}
                                    {company.name}.
                                </p>
                            </div>
                            {portal.allow_ticket_creation && (
                                <button
                                    type="button"
                                    onClick={() => setTicketModalOpen(true)}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#008060] px-3.5 text-[13px] font-medium text-white transition hover:bg-[#006e52]"
                                >
                                    <Plus className="h-4 w-4" />
                                    New Ticket
                                </button>
                            )}
                        </div>

                        {tickets.length === 0 ? (
                            <EmptyCard
                                icon={<LifeBuoy className="h-5 w-5" />}
                                title="No support tickets"
                                description="Need assistance? Submit a new support request and our team will respond promptly."
                            />
                        ) : (
                            <div className="space-y-3">
                                {tickets.map((ticket) => (
                                    <div
                                        key={ticket.id}
                                        className="rounded-xl border border-[#E3E3E3] bg-white p-4 shadow-[0_1px_0_rgba(0,0,0,0.04)]"
                                    >
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-mono text-[13px] font-semibold text-[#616161]">
                                                        {ticket.number}
                                                    </span>
                                                    <Badge
                                                        variant={
                                                            TICKET_STATUS_VARIANTS[ticket.status] ??
                                                            'neutral'
                                                        }
                                                        dot
                                                    >
                                                        {formatLabel(ticket.status)}
                                                    </Badge>
                                                    <Badge
                                                        variant={
                                                            PRIORITY_VARIANTS[ticket.priority] ??
                                                            'neutral'
                                                        }
                                                    >
                                                        {formatLabel(ticket.priority)}
                                                    </Badge>
                                                    <Badge variant="neutral">
                                                        {formatLabel(ticket.category)}
                                                    </Badge>
                                                </div>
                                                <h3 className="mt-1.5 text-[15px] font-semibold text-[#303030]">
                                                    {ticket.subject}
                                                </h3>
                                                {ticket.description && (
                                                    <p className="mt-1 text-[14px] text-[#616161]">
                                                        {ticket.description}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="text-right text-[12px] text-[#616161]">
                                                <div>Submitted {formatDate(ticket.created_at)}</div>
                                                {ticket.contact && (
                                                    <div className="mt-0.5">
                                                        By {ticket.contact.name}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {activeTab === 'files' && (
                    <section className="space-y-4">
                        {files.length === 0 ? (
                            <EmptyCard
                                icon={<Paperclip className="h-5 w-5" />}
                                title="No shared files"
                                description="Documents, reports, and attachments shared by your account team will appear here."
                            />
                        ) : (
                            <div className="divide-y divide-[#E3E3E3] overflow-hidden rounded-xl border border-[#E3E3E3] bg-white shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                                {files.map((file) => (
                                    <div
                                        key={file.id}
                                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#F7F7F7]/60"
                                    >
                                        <div className="flex min-w-0 flex-1 items-start gap-3">
                                            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E3E3E3] bg-[#F7F7F7] text-[#008060]">
                                                <FileIcon className="h-4 w-4" />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="truncate text-[14px] font-semibold text-[#303030]">
                                                    {file.original_name}
                                                </div>
                                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-[#616161]">
                                                    <span>
                                                        {file.readable_size ?? `${file.size_bytes} B`}
                                                    </span>
                                                    {file.mime_type && <span>• {file.mime_type}</span>}
                                                    {file.created_at && (
                                                        <span>• Shared {formatDate(file.created_at)}</span>
                                                    )}
                                                </div>
                                                {file.description && (
                                                    <p className="mt-1 text-[13px] text-[#616161]">
                                                        {file.description}
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        <a
                                            href={`/portal/${portal.token}/files/${file.id}/download`}
                                            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3.5 text-[13px] font-medium text-[#303030] transition hover:bg-[#F7F7F7]"
                                        >
                                            <Download className="h-3.5 w-3.5 text-[#008060]" />
                                            Download
                                        </a>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                )}

                <footer className="pb-4 text-center text-[12px] text-[#616161]">
                    Customer Self-Service Portal • Powered by {orgName} & ModrixCRM
                </footer>
            </div>

            {/* Submit New Ticket Modal */}
            <Modal
                open={ticketModalOpen}
                onClose={() => setTicketModalOpen(false)}
                title="Submit Support Ticket"
                subtitle={`Create a support request for ${company.name}.`}
                maxWidth="md"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setTicketModalOpen(false)}
                            className="rounded-lg border border-[#CCCCCC] bg-white px-4 py-2 text-[13px] font-medium text-[#303030] transition hover:bg-[#F7F7F7]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="portal-ticket-form"
                            disabled={ticketForm.processing}
                            className="rounded-lg bg-[#008060] px-4 py-2 text-[13px] font-medium text-white transition hover:bg-[#006e52] disabled:opacity-50"
                        >
                            {ticketForm.processing ? 'Submitting...' : 'Submit Ticket'}
                        </button>
                    </>
                }
            >
                <form
                    id="portal-ticket-form"
                    onSubmit={handleTicketSubmit}
                    className="space-y-4"
                >
                    <div>
                        <label
                            htmlFor="ticket-subject"
                            className="mb-1.5 block text-[13px] font-medium text-[#303030]"
                        >
                            Subject *
                        </label>
                        <input
                            id="ticket-subject"
                            type="text"
                            required
                            value={ticketForm.data.subject}
                            onChange={(e) => ticketForm.setData('subject', e.target.value)}
                            placeholder="Briefly describe your request or issue"
                            className={inputClass}
                        />
                        {ticketForm.errors.subject && (
                            <p className="mt-1 text-[12px] text-[#8E1F0B]">
                                {ticketForm.errors.subject}
                            </p>
                        )}
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label
                                htmlFor="ticket-category"
                                className="mb-1.5 block text-[13px] font-medium text-[#303030]"
                            >
                                Category
                            </label>
                            <select
                                id="ticket-category"
                                value={ticketForm.data.category}
                                onChange={(e) =>
                                    ticketForm.setData('category', e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="support">Support</option>
                                <option value="bug">Bug Report</option>
                                <option value="billing">Billing</option>
                                <option value="onboarding">Onboarding</option>
                                <option value="feature">Feature Request</option>
                            </select>
                        </div>

                        <div>
                            <label
                                htmlFor="ticket-priority"
                                className="mb-1.5 block text-[13px] font-medium text-[#303030]"
                            >
                                Priority
                            </label>
                            <select
                                id="ticket-priority"
                                value={ticketForm.data.priority}
                                onChange={(e) =>
                                    ticketForm.setData('priority', e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="low">Low</option>
                                <option value="medium">Medium</option>
                                <option value="high">High</option>
                                <option value="urgent">Urgent</option>
                            </select>
                        </div>
                    </div>

                    <div>
                        <label
                            htmlFor="ticket-description"
                            className="mb-1.5 block text-[13px] font-medium text-[#303030]"
                        >
                            Description
                        </label>
                        <textarea
                            id="ticket-description"
                            rows={4}
                            value={ticketForm.data.description}
                            onChange={(e) =>
                                ticketForm.setData('description', e.target.value)
                            }
                            placeholder="Include steps to reproduce, account impact, or relevant details..."
                            className="w-full rounded-lg border border-[#CCCCCC] bg-white px-3 py-2 text-[14px] text-[#303030] placeholder-[#616161] focus:border-[#008060] focus:outline-none focus:ring-1 focus:ring-[#008060]"
                        />
                    </div>
                </form>
            </Modal>

            {/* Full Quote View Modal */}
            <Modal
                open={Boolean(viewingQuote)}
                onClose={() => setViewingQuoteId(null)}
                title={viewingQuote ? `Quote ${viewingQuote.number}` : 'Quote Details'}
                subtitle={
                    viewingQuote
                        ? `Issued ${formatDate(viewingQuote.issue_date)}${
                              viewingQuote.valid_until
                                  ? ` • Valid until ${formatDate(viewingQuote.valid_until)}`
                                  : ''
                          }`
                        : undefined
                }
                maxWidth="2xl"
                footer={
                    viewingQuote ? (
                        <div className="flex w-full flex-wrap items-center justify-between gap-2">
                            <a
                                href={`/portal/${portal.token}/quotes/${viewingQuote.id}/download`}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3.5 text-[13px] font-medium text-[#303030] hover:bg-[#F7F7F7]"
                            >
                                <Download className="h-4 w-4 text-[#008060]" />
                                Download PDF
                            </a>
                            <div className="flex flex-wrap items-center gap-2">
                                {portal.allow_quote_acceptance &&
                                    (viewingQuote.status === 'draft' ||
                                        viewingQuote.status === 'sent') && (
                                        <>
                                            <button
                                                type="button"
                                                disabled={respondingQuoteId === viewingQuote.id}
                                                onClick={() =>
                                                    handleQuoteRespond(
                                                        viewingQuote.id,
                                                        'reject',
                                                        decisionNote,
                                                    )
                                                }
                                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-3.5 text-[13px] font-semibold text-[#8E1F0B] hover:opacity-90 disabled:opacity-50"
                                            >
                                                <XCircle className="h-4 w-4" />
                                                Reject Quote
                                            </button>
                                            <button
                                                type="button"
                                                disabled={respondingQuoteId === viewingQuote.id}
                                                onClick={() =>
                                                    handleQuoteRespond(
                                                        viewingQuote.id,
                                                        'approve',
                                                        decisionNote,
                                                    )
                                                }
                                                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#008060] px-4 text-[13px] font-semibold text-white hover:bg-[#006e52] disabled:opacity-50"
                                            >
                                                <CheckCircle2 className="h-4 w-4" />
                                                Approve Quote
                                            </button>
                                        </>
                                    )}
                                <button
                                    type="button"
                                    onClick={() => setViewingQuoteId(null)}
                                    className="h-9 rounded-lg border border-[#CCCCCC] bg-white px-4 text-[13px] font-medium text-[#303030] hover:bg-[#F7F7F7]"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    ) : undefined
                }
            >
                {viewingQuote && (
                    <div className="space-y-5 text-[13.5px] text-[#303030]">
                        <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E3E3E3] bg-[#F7F7F7] p-4 sm:grid-cols-2">
                            <div>
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#616161]">
                                    Prepared For
                                </div>
                                <div className="mt-1 font-semibold text-[#303030]">
                                    {viewingQuote.company?.name ?? company.name}
                                </div>
                                {viewingQuote.contact && (
                                    <div className="text-[12.5px] text-[#616161]">
                                        {viewingQuote.contact.name}
                                        {viewingQuote.contact.email
                                            ? ` • ${viewingQuote.contact.email}`
                                            : ''}
                                    </div>
                                )}
                            </div>
                            <div className="sm:text-right">
                                <div className="inline-flex items-center gap-2">
                                    <Badge
                                        variant={
                                            QUOTE_STATUS_VARIANTS[viewingQuote.status] ?? 'neutral'
                                        }
                                        dot
                                    >
                                        {formatLabel(viewingQuote.status)}
                                    </Badge>
                                </div>
                                {viewingQuote.deal?.title && (
                                    <div className="mt-1 text-[12.5px] text-[#616161]">
                                        Deal: <strong className="text-[#303030]">{viewingQuote.deal.title}</strong>
                                    </div>
                                )}
                            </div>
                        </div>

                        {viewingQuote.line_items && viewingQuote.line_items.length > 0 && (
                            <div className="overflow-x-auto rounded-lg border border-[#E3E3E3]">
                                <table className="w-full border-collapse text-left text-[13px]">
                                    <thead>
                                        <tr className="border-b border-[#E3E3E3] bg-[#F7F7F7] text-[12px] font-semibold text-[#616161]">
                                            <th className="px-3 py-2">Description</th>
                                            <th className="px-3 py-2 text-right">Qty</th>
                                            <th className="px-3 py-2 text-right">Unit Price</th>
                                            <th className="px-3 py-2 text-right">Amount</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#E3E3E3]">
                                        {viewingQuote.line_items.map((item, idx) => (
                                            <tr key={item.id ?? idx}>
                                                <td className="px-3 py-2">{item.description}</td>
                                                <td className="px-3 py-2 text-right text-[#616161]">
                                                    {Number(item.quantity)}
                                                </td>
                                                <td className="px-3 py-2 text-right text-[#616161]">
                                                    {formatMoney(item.unit_price, viewingQuote.currency)}
                                                </td>
                                                <td className="px-3 py-2 text-right font-medium">
                                                    {formatMoney(
                                                        item.amount ??
                                                            Number(item.quantity) *
                                                                Number(item.unit_price),
                                                        viewingQuote.currency,
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        <div className="ml-auto max-w-xs space-y-1.5 rounded-lg border border-[#E3E3E3] bg-[#F7F7F7] p-3 text-[13px]">
                            <div className="flex justify-between">
                                <span className="text-[#616161]">Subtotal</span>
                                <span className="tabular-nums">
                                    {formatMoney(viewingQuote.subtotal, viewingQuote.currency)}
                                </span>
                            </div>
                            {Number(viewingQuote.discount) > 0 && (
                                <div className="flex justify-between">
                                    <span className="text-[#616161]">Discount</span>
                                    <span className="tabular-nums text-[#8E1F0B]">
                                        -{formatMoney(viewingQuote.discount, viewingQuote.currency)}
                                    </span>
                                </div>
                            )}
                            <div className="flex justify-between">
                                <span className="text-[#616161]">
                                    Tax ({Number(viewingQuote.tax_rate)}%)
                                </span>
                                <span className="tabular-nums">
                                    {formatMoney(viewingQuote.tax_total, viewingQuote.currency)}
                                </span>
                            </div>
                            <div className="flex justify-between border-t border-[#E3E3E3] pt-1.5 text-[15px] font-semibold">
                                <span>Total</span>
                                <span className="tabular-nums text-[#008060]">
                                    {formatMoney(viewingQuote.total, viewingQuote.currency)}
                                </span>
                            </div>
                        </div>

                        {viewingQuote.notes && (
                            <div className="rounded-lg border border-[#E3E3E3] bg-white p-3">
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#616161]">
                                    Notes &amp; Terms
                                </div>
                                <p className="mt-1 whitespace-pre-wrap text-[13px] text-[#303030]">
                                    {viewingQuote.notes}
                                </p>
                            </div>
                        )}

                        {portal.allow_quote_acceptance &&
                            (viewingQuote.status === 'draft' ||
                                viewingQuote.status === 'sent') && (
                                <div>
                                    <label className="mb-1 block text-[12.5px] font-medium text-[#303030]">
                                        Optional Decision Note (attached when clicking Approve / Reject)
                                    </label>
                                    <input
                                        type="text"
                                        value={decisionNote}
                                        onChange={(e) => setDecisionNote(e.target.value)}
                                        placeholder="e.g. Approved as scoped, or reason for rejection..."
                                        className={inputClass}
                                    />
                                </div>
                            )}

                        <div className="border-t border-[#E3E3E3] pt-4">
                            <PortalDocumentComments
                                comments={viewingQuote.portal_comments ?? []}
                                postUrl={`/portal/${portal.token}/quotes/${viewingQuote.id}/comments`}
                                lightTheme
                            />
                        </div>
                    </div>
                )}
            </Modal>

            {/* Full Invoice View Modal */}
            <Modal
                open={Boolean(viewingInvoice)}
                onClose={() => setViewingInvoiceId(null)}
                title={viewingInvoice ? `Invoice ${viewingInvoice.number}` : 'Invoice Details'}
                subtitle={
                    viewingInvoice
                        ? `Issued ${formatDate(viewingInvoice.issue_date)} • Due ${formatDate(
                              viewingInvoice.due_date,
                          )}`
                        : undefined
                }
                maxWidth="2xl"
                footer={
                    viewingInvoice ? (
                        <div className="flex w-full flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                                <a
                                    href={`/portal/${portal.token}/invoices/${viewingInvoice.id}/download`}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3.5 text-[13px] font-medium text-[#303030] hover:bg-[#F7F7F7]"
                                >
                                    <Download className="h-4 w-4 text-[#008060]" />
                                    Download Invoice PDF
                                </a>
                                {viewingInvoice.payments &&
                                    viewingInvoice.payments.length > 0 && (
                                        <a
                                            href={`/portal/${portal.token}/invoices/${viewingInvoice.id}/receipt/download`}
                                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 text-[13px] font-semibold text-emerald-800 hover:bg-emerald-100"
                                        >
                                            <Receipt className="h-4 w-4" />
                                            Download Receipt PDF
                                        </a>
                                    )}
                                {invoiceCanPayOnline(viewingInvoice) && (
                                    <button
                                        type="button"
                                        onClick={() => openPayOnlineModal(viewingInvoice)}
                                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#008060] px-3.5 text-[13px] font-semibold text-white hover:bg-[#006e52]"
                                    >
                                        <CreditCard className="h-4 w-4" />
                                        Pay Online
                                    </button>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                {viewingInvoice.status !== 'draft' &&
                                    viewingInvoice.status !== 'void' &&
                                    viewingInvoice.client_status !== 'approved' &&
                                    viewingInvoice.client_status !== 'rejected' && (
                                        <>
                                            <button
                                                type="button"
                                                disabled={
                                                    respondingInvoiceId === viewingInvoice.id
                                                }
                                                onClick={() =>
                                                    handleInvoiceRespond(
                                                        viewingInvoice.id,
                                                        'reject',
                                                        decisionNote,
                                                    )
                                                }
                                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-3.5 text-[13px] font-semibold text-[#8E1F0B] hover:opacity-90 disabled:opacity-50"
                                            >
                                                <ThumbsDown className="h-4 w-4" />
                                                Reject Invoice
                                            </button>
                                            <button
                                                type="button"
                                                disabled={
                                                    respondingInvoiceId === viewingInvoice.id
                                                }
                                                onClick={() =>
                                                    handleInvoiceRespond(
                                                        viewingInvoice.id,
                                                        'approve',
                                                        decisionNote,
                                                    )
                                                }
                                                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#008060] px-4 text-[13px] font-semibold text-white hover:bg-[#006e52] disabled:opacity-50"
                                            >
                                                <ThumbsUp className="h-4 w-4" />
                                                Approve Invoice
                                            </button>
                                        </>
                                    )}
                                <button
                                    type="button"
                                    onClick={() => setViewingInvoiceId(null)}
                                    className="h-9 rounded-lg border border-[#CCCCCC] bg-white px-4 text-[13px] font-medium text-[#303030] hover:bg-[#F7F7F7]"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    ) : undefined
                }
            >
                {viewingInvoice && (
                    <div className="space-y-5 text-[13.5px] text-[#303030]">
                        <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E3E3E3] bg-[#F7F7F7] p-4 sm:grid-cols-2">
                            <div>
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#616161]">
                                    Billed To
                                </div>
                                <div className="mt-1 font-semibold text-[#303030]">
                                    {viewingInvoice.company?.name ?? company.name}
                                </div>
                                {viewingInvoice.contact && (
                                    <div className="text-[12.5px] text-[#616161]">
                                        {viewingInvoice.contact.name}
                                        {viewingInvoice.contact.email
                                            ? ` • ${viewingInvoice.contact.email}`
                                            : ''}
                                    </div>
                                )}
                            </div>
                            <div className="space-y-1 sm:text-right">
                                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                                    <Badge
                                        variant={
                                            INVOICE_STATUS_VARIANTS[viewingInvoice.status] ??
                                            'neutral'
                                        }
                                        dot
                                    >
                                        {formatLabel(viewingInvoice.status)}
                                    </Badge>
                                    {viewingInvoice.client_status === 'approved' ? (
                                        <Badge variant="emerald" dot>
                                            Client Approved
                                        </Badge>
                                    ) : viewingInvoice.client_status === 'rejected' ? (
                                        <Badge variant="rose" dot>
                                            Client Rejected
                                        </Badge>
                                    ) : (
                                        viewingInvoice.status !== 'draft' &&
                                        viewingInvoice.status !== 'void' && (
                                            <Badge variant="amber" dot>
                                                Pending Client Review
                                            </Badge>
                                        )
                                    )}
                                </div>
                                {viewingInvoice.client_responded_at && (
                                    <div className="text-[12px] text-[#616161]">
                                        Responded by {viewingInvoice.client_responded_by || 'Client'}{' '}
                                        on {formatDate(viewingInvoice.client_responded_at)}
                                    </div>
                                )}
                            </div>
                        </div>

                        {viewingInvoice.line_items && viewingInvoice.line_items.length > 0 && (
                            <div className="overflow-x-auto rounded-lg border border-[#E3E3E3]">
                                <table className="w-full border-collapse text-left text-[13px]">
                                    <thead>
                                        <tr className="border-b border-[#E3E3E3] bg-[#F7F7F7] text-[12px] font-semibold text-[#616161]">
                                            <th className="px-3 py-2">Description</th>
                                            <th className="px-3 py-2 text-right">Qty</th>
                                            <th className="px-3 py-2 text-right">Unit Price</th>
                                            <th className="px-3 py-2 text-right">Amount</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#E3E3E3]">
                                        {viewingInvoice.line_items.map((item, idx) => (
                                            <tr key={item.id ?? idx}>
                                                <td className="px-3 py-2">{item.description}</td>
                                                <td className="px-3 py-2 text-right text-[#616161]">
                                                    {Number(item.quantity)}
                                                </td>
                                                <td className="px-3 py-2 text-right text-[#616161]">
                                                    {formatMoney(
                                                        item.unit_price,
                                                        viewingInvoice.currency,
                                                    )}
                                                </td>
                                                <td className="px-3 py-2 text-right font-medium">
                                                    {formatMoney(
                                                        item.amount ??
                                                            Number(item.quantity) *
                                                                Number(item.unit_price),
                                                        viewingInvoice.currency,
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        <div className="ml-auto max-w-xs space-y-1.5 rounded-lg border border-[#E3E3E3] bg-[#F7F7F7] p-3 text-[13px]">
                            <div className="flex justify-between">
                                <span className="text-[#616161]">Subtotal</span>
                                <span className="tabular-nums">
                                    {formatMoney(viewingInvoice.subtotal, viewingInvoice.currency)}
                                </span>
                            </div>
                            {Number(viewingInvoice.discount) > 0 && (
                                <div className="flex justify-between">
                                    <span className="text-[#616161]">Discount</span>
                                    <span className="tabular-nums text-[#8E1F0B]">
                                        -
                                        {formatMoney(
                                            viewingInvoice.discount,
                                            viewingInvoice.currency,
                                        )}
                                    </span>
                                </div>
                            )}
                            <div className="flex justify-between">
                                <span className="text-[#616161]">
                                    Tax ({Number(viewingInvoice.tax_rate)}%)
                                </span>
                                <span className="tabular-nums">
                                    {formatMoney(
                                        viewingInvoice.tax_total,
                                        viewingInvoice.currency,
                                    )}
                                </span>
                            </div>
                            <div className="flex justify-between border-t border-[#E3E3E3] pt-1.5 font-semibold">
                                <span>Total</span>
                                <span className="tabular-nums">
                                    {formatMoney(viewingInvoice.total, viewingInvoice.currency)}
                                </span>
                            </div>
                            <div className="flex justify-between text-[#0C5132]">
                                <span>Amount Paid</span>
                                <span className="tabular-nums">
                                    {formatMoney(
                                        viewingInvoice.amount_paid,
                                        viewingInvoice.currency,
                                    )}
                                </span>
                            </div>
                            <div className="flex justify-between border-t border-[#E3E3E3] pt-1.5 text-[15px] font-semibold">
                                <span>Balance Due</span>
                                <span className="tabular-nums text-[#008060]">
                                    {formatMoney(
                                        Math.max(
                                            0,
                                            Number(viewingInvoice.total) -
                                                Number(viewingInvoice.amount_paid),
                                        ),
                                        viewingInvoice.currency,
                                    )}
                                </span>
                            </div>
                        </div>

                        {(viewingInvoice.preferred_payment_method ||
                            viewingInvoice.payment_gateway ||
                            (viewingInvoice.requested_payment_methods &&
                                viewingInvoice.requested_payment_methods.length > 0) ||
                            viewingInvoice.payment_instructions) && (
                            <div className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 text-[13px] text-indigo-950">
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-900">
                                    Requested Payment Method(s)
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {(viewingInvoice.preferred_payment_method ||
                                        viewingInvoice.payment_gateway) && (
                                        <RequestedPaymentBadge
                                            method={viewingInvoice.preferred_payment_method}
                                            gateway={viewingInvoice.payment_gateway}
                                            size="md"
                                        />
                                    )}
                                    {viewingInvoice.requested_payment_methods?.map((m) => (
                                        <span
                                            key={m}
                                            className="rounded-full border border-indigo-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-indigo-900"
                                        >
                                            {formatRequestedPaymentMethodLabel(m)}
                                        </span>
                                    ))}
                                </div>
                                {viewingInvoice.payment_instructions && (
                                    <p className="whitespace-pre-line text-[12.5px] text-indigo-900/90">
                                        {viewingInvoice.payment_instructions}
                                    </p>
                                )}
                            </div>
                        )}

                        {viewingInvoice.notes && (
                            <div className="rounded-lg border border-[#E3E3E3] bg-white p-3">
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#616161]">
                                    Notes &amp; Payment Instructions
                                </div>
                                <p className="mt-1 whitespace-pre-wrap text-[13px] text-[#303030]">
                                    {viewingInvoice.notes}
                                </p>
                            </div>
                        )}

                        {viewingInvoice.status !== 'draft' &&
                            viewingInvoice.status !== 'void' &&
                            viewingInvoice.client_status !== 'approved' &&
                            viewingInvoice.client_status !== 'rejected' && (
                                <div>
                                    <label className="mb-1 block text-[12.5px] font-medium text-[#303030]">
                                        Optional Review Note (attached when clicking Approve / Reject)
                                    </label>
                                    <input
                                        type="text"
                                        value={decisionNote}
                                        onChange={(e) => setDecisionNote(e.target.value)}
                                        placeholder="e.g. Approved for payment run, or item discrepancy..."
                                        className={inputClass}
                                    />
                                </div>
                            )}

                        {viewingInvoice.payments && viewingInvoice.payments.length > 0 && (
                            <div className="space-y-2 rounded-xl border border-[#E3E3E3] bg-[#F7F7F7] p-3.5">
                                <div className="text-[11.5px] font-semibold uppercase tracking-wide text-[#616161]">
                                    Payment Receipts ({viewingInvoice.payments.length})
                                </div>
                                <div className="space-y-2">
                                    {viewingInvoice.payments.map((pay) => (
                                        <div
                                            key={pay.id}
                                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E3E3E3] bg-white px-3 py-2 text-[12.5px]"
                                        >
                                            <div>
                                                <div className="font-semibold text-[#0C5132]">
                                                    {pay.receipt_number || `Payment #${pay.id}`} •{' '}
                                                    {formatMoney(pay.amount, viewingInvoice.currency)}
                                                </div>
                                                <div className="text-[11.5px] text-[#616161]">
                                                    {formatDate(pay.paid_at)} •{' '}
                                                    {pay.gateway?.display_name ||
                                                        pay.provider ||
                                                        formatLabel(pay.method)}
                                                    {pay.reference ? ` • Ref: ${pay.reference}` : ''}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                {viewingInvoice.payment_token && (
                                                    <a
                                                        href={`/pay/invoice/${viewingInvoice.payment_token}/receipt/${pay.id}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex h-7 items-center gap-1 rounded border border-[#CCCCCC] bg-white px-2 text-[11.5px] font-medium text-[#303030] hover:bg-[#F7F7F7]"
                                                    >
                                                        View Receipt
                                                        <ExternalLink className="h-3 w-3" />
                                                    </a>
                                                )}
                                                <a
                                                    href={`/portal/${portal.token}/invoices/${viewingInvoice.id}/receipt/${pay.id}/download`}
                                                    className="inline-flex h-7 items-center gap-1 rounded bg-[#008060] px-2.5 text-[11.5px] font-semibold text-white hover:bg-[#006e52]"
                                                >
                                                    <Download className="h-3 w-3" />
                                                    PDF
                                                </a>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="border-t border-[#E3E3E3] pt-4">
                            <PortalDocumentComments
                                comments={viewingInvoice.portal_comments ?? []}
                                postUrl={`/portal/${portal.token}/invoices/${viewingInvoice.id}/comments`}
                                lightTheme
                            />
                        </div>
                    </div>
                )}
            </Modal>

            {/* Full Contract View Modal */}
            <Modal
                open={Boolean(viewingContract)}
                onClose={() => setViewingContractId(null)}
                title={
                    viewingContract
                        ? `${viewingContract.number} — ${viewingContract.title}`
                        : 'Contract Details'
                }
                subtitle={
                    viewingContract
                        ? `Value ${formatMoney(viewingContract.value)} • Term ${formatDate(
                              viewingContract.start_date,
                          )} – ${formatDate(viewingContract.end_date)}`
                        : undefined
                }
                maxWidth="2xl"
                footer={
                    viewingContract ? (
                        <div className="flex w-full flex-wrap items-center justify-between gap-2">
                            <a
                                href={`/portal/${portal.token}/contracts/${viewingContract.id}/download`}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3.5 text-[13px] font-medium text-[#303030] hover:bg-[#F7F7F7]"
                            >
                                <Download className="h-4 w-4 text-[#008060]" />
                                Download PDF
                            </a>
                            <div className="flex items-center gap-2">
                                {viewingContract.sign_token && (
                                    <a
                                        href={`/sign/${viewingContract.sign_token}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-semibold ${
                                            viewingContract.status === 'sent'
                                                ? 'bg-[#008060] text-white hover:bg-[#006e52]'
                                                : 'border border-[#CCCCCC] bg-white text-[#303030] hover:bg-[#F7F7F7]'
                                        }`}
                                    >
                                        <FileSignature className="h-4 w-4" />
                                        {viewingContract.status === 'sent'
                                            ? 'Review & Sign'
                                            : 'Open Executed Link'}
                                        <ExternalLink className="h-3.5 w-3.5" />
                                    </a>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setViewingContractId(null)}
                                    className="h-9 rounded-lg border border-[#CCCCCC] bg-white px-4 text-[13px] font-medium text-[#303030] hover:bg-[#F7F7F7]"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    ) : undefined
                }
            >
                {viewingContract && (
                    <div className="space-y-5 text-[13.5px] text-[#303030]">
                        <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E3E3E3] bg-[#F7F7F7] p-4 sm:grid-cols-2">
                            <div>
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#616161]">
                                    Customer &amp; Signatory
                                </div>
                                <div className="mt-1 font-semibold text-[#303030]">
                                    {viewingContract.company?.name ?? company.name}
                                </div>
                                {viewingContract.contact && (
                                    <div className="text-[12.5px] text-[#616161]">
                                        {viewingContract.contact.name}
                                        {viewingContract.contact.email
                                            ? ` • ${viewingContract.contact.email}`
                                            : ''}
                                    </div>
                                )}
                            </div>
                            <div className="space-y-1 sm:text-right">
                                <Badge
                                    variant={
                                        CONTRACT_STATUS_VARIANTS[viewingContract.status] ?? 'neutral'
                                    }
                                    dot
                                >
                                    {formatLabel(viewingContract.status)}
                                </Badge>
                                <div className="text-[12.5px] text-[#616161]">
                                    Renewal:{' '}
                                    <strong className="text-[#303030]">
                                        {viewingContract.auto_renew ? 'Auto-Renews' : 'Fixed Term'}
                                    </strong>
                                </div>
                                {viewingContract.signed_at && viewingContract.signed_by_name && (
                                    <div className="text-[12px] font-medium text-[#0C5132]">
                                        Signed by {viewingContract.signed_by_name} on{' '}
                                        {formatDate(viewingContract.signed_at)}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="max-h-80 overflow-y-auto rounded-lg border border-[#E3E3E3] bg-white p-4">
                            <div
                                className="prose prose-sm max-w-none text-[#303030]"
                                dangerouslySetInnerHTML={{
                                    __html: ensureHtmlTerms(viewingContract.terms || ''),
                                }}
                            />
                        </div>

                        <div className="border-t border-[#E3E3E3] pt-4">
                            <PortalDocumentComments
                                comments={viewingContract.portal_comments ?? []}
                                postUrl={`/portal/${portal.token}/contracts/${viewingContract.id}/comments`}
                                lightTheme
                            />
                        </div>
                    </div>
                )}
            </Modal>

            {/* Pay Invoice Online Modal */}
            <Modal
                open={Boolean(payingInvoice)}
                onClose={() => setPayingInvoiceId(null)}
                title={payingInvoice ? `Pay Invoice ${payingInvoice.number} Online` : 'Pay Invoice'}
                subtitle={
                    payingInvoice
                        ? `Balance Due: ${formatMoney(
                              Math.max(
                                  0,
                                  Number(payingInvoice.total) -
                                      Number(payingInvoice.amount_paid),
                              ),
                              payingInvoice.currency,
                          )}`
                        : undefined
                }
                maxWidth="md"
                footer={
                    payingInvoice ? (
                        <div className="flex w-full flex-wrap items-center justify-between gap-2">
                            {payingInvoice.payment_token ? (
                                <a
                                    href={`/pay/invoice/${payingInvoice.payment_token}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3 text-[12.5px] font-medium text-[#303030] hover:bg-[#F7F7F7]"
                                >
                                    <ExternalLink className="h-3.5 w-3.5" />
                                    Hosted Checkout Page
                                </a>
                            ) : (
                                <span />
                            )}
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setPayingInvoiceId(null)}
                                    className="h-9 rounded-lg border border-[#CCCCCC] bg-white px-4 text-[13px] font-medium text-[#303030] hover:bg-[#F7F7F7]"
                                >
                                    Cancel
                                </button>
                                {paymentGateways.length > 0 && (
                                    <button
                                        type="submit"
                                        form="portal-pay-invoice-form"
                                        disabled={payBusy || !payGatewayId}
                                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#008060] px-4 text-[13px] font-semibold text-white hover:bg-[#006e52] disabled:opacity-50"
                                    >
                                        <CreditCard className="h-4 w-4" />
                                        {payBusy ? 'Starting Checkout...' : 'Pay Now Online'}
                                    </button>
                                )}
                            </div>
                        </div>
                    ) : undefined
                }
            >
                {payingInvoice && (
                    <div className="space-y-4 text-[13.5px] text-[#303030]">
                        {(payingInvoice.preferred_payment_method ||
                            payingInvoice.payment_gateway ||
                            (payingInvoice.requested_payment_methods &&
                                payingInvoice.requested_payment_methods.length > 0) ||
                            payingInvoice.payment_instructions) && (
                            <div className="space-y-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 text-[12.5px] text-indigo-950">
                                <div className="font-semibold text-indigo-900">
                                    Requested by {orgName}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {(payingInvoice.preferred_payment_method ||
                                        payingInvoice.payment_gateway) && (
                                        <RequestedPaymentBadge
                                            method={payingInvoice.preferred_payment_method}
                                            gateway={payingInvoice.payment_gateway}
                                        />
                                    )}
                                    {payingInvoice.requested_payment_methods?.map((m) => (
                                        <span
                                            key={m}
                                            className="rounded-full border border-indigo-200 bg-white px-2 py-0.5 text-[11px] font-medium text-indigo-900"
                                        >
                                            {formatRequestedPaymentMethodLabel(m)}
                                        </span>
                                    ))}
                                </div>
                                {payingInvoice.payment_instructions && (
                                    <p className="whitespace-pre-line text-indigo-900/90">
                                        {payingInvoice.payment_instructions}
                                    </p>
                                )}
                            </div>
                        )}

                        {paymentGateways.length === 0 ? (
                            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-[13px] text-amber-900">
                                Online checkout gateways are not active yet for this workspace. Please follow the payment instructions above or open the Hosted Checkout Page link.
                            </div>
                        ) : (
                            <form
                                id="portal-pay-invoice-form"
                                onSubmit={submitPortalPay}
                                className="space-y-3.5"
                            >
                                <div>
                                    <label className="mb-1.5 block text-[12.5px] font-medium text-[#303030]">
                                        Select Online Payment Method
                                    </label>
                                    <div className="space-y-2">
                                        {paymentGateways.map((gw) => {
                                            const selected = gw.id === payGatewayId;
                                            return (
                                                <button
                                                    key={gw.id}
                                                    type="button"
                                                    onClick={() => setPayGatewayId(gw.id)}
                                                    className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                                                        selected
                                                            ? 'border-[#008060] bg-[#F0FDF4] ring-1 ring-[#008060]'
                                                            : 'border-[#E3E3E3] bg-white hover:bg-[#F7F7F7]'
                                                    }`}
                                                >
                                                    <div className="flex items-center gap-2.5">
                                                        {gw.provider === 'manual' ? (
                                                            <Landmark className="h-4 w-4 text-[#616161]" />
                                                        ) : (
                                                            <CreditCard className="h-4 w-4 text-[#008060]" />
                                                        )}
                                                        <div>
                                                            <div className="text-[13px] font-semibold text-[#303030]">
                                                                {gw.display_name}
                                                            </div>
                                                            <div className="text-[11.5px] text-[#616161]">
                                                                {gw.provider_label}
                                                                {gw.mode === 'sandbox'
                                                                    ? ' (Test Sandbox)'
                                                                    : ''}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    {selected && (
                                                        <CheckCircle2 className="h-4 w-4 text-[#008060]" />
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <div>
                                        <label className="mb-1 block text-[12.5px] font-medium text-[#303030]">
                                            Amount ({payingInvoice.currency})
                                        </label>
                                        <input
                                            type="number"
                                            min="0.01"
                                            step="0.01"
                                            max={Math.max(
                                                0.01,
                                                Number(payingInvoice.total) -
                                                    Number(payingInvoice.amount_paid),
                                            )}
                                            required
                                            value={payAmount}
                                            onChange={(e) => setPayAmount(e.target.value)}
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-[12.5px] font-medium text-[#303030]">
                                            Payment Reference / Note
                                        </label>
                                        <input
                                            type="text"
                                            value={payNote}
                                            onChange={(e) => setPayNote(e.target.value)}
                                            placeholder="Optional reference..."
                                            className={inputClass}
                                        />
                                    </div>
                                </div>
                            </form>
                        )}
                    </div>
                )}
            </Modal>
        </div>
    );
}

function EmptyCard({
    icon,
    title,
    description,
}: {
    icon: React.ReactNode;
    title: string;
    description: string;
}) {
    return (
        <div className="flex flex-col items-center justify-center rounded-xl border border-[#E3E3E3] bg-white px-6 py-12 text-center shadow-[0_1px_0_rgba(0,0,0,0.04)]">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F7F7F7] text-[#008060]">
                {icon}
            </div>
            <h3 className="mt-3 text-[15px] font-semibold text-[#303030]">
                {title}
            </h3>
            <p className="mt-1 max-w-md text-[14px] text-[#616161]">
                {description}
            </p>
        </div>
    );
}
