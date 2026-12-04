import React, { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    CheckCircle2,
    Copy,
    FileText,
    Plus,
    Printer,
    Search,
    Send,
    Trash2,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Modal from '@/Components/Modal';
import {
    formatMoney,
    formatShortDate,
    LineItemEditor,
    QuoteStatusBadge,
    RequestedPaymentBadge,
    RequestedPaymentSection,
} from '@/Components/Invoicing/BillableHelpers';
import type { Company, Contact, Deal, PageProps } from '@/types';
import type {
    LineItem,
    PaymentGatewayOption,
    ProductCatalogOption,
    Quote,
    QuoteStatus,
} from '@/types/invoicing';

interface QuotesIndexProps {
    quotes: Quote[];
    companies: Company[];
    contacts: Contact[];
    deals: Deal[];
    products?: ProductCatalogOption[];
    paymentGateways?: PaymentGatewayOption[];
    filters?: {
        search?: string;
        status?: string;
    };
}

const STATUS_TABS: Array<{ key: string; label: string }> = [
    { key: '', label: 'All' },
    { key: 'draft', label: 'Draft' },
    { key: 'sent', label: 'Sent' },
    { key: 'accepted', label: 'Accepted' },
    { key: 'declined', label: 'Declined' },
];

export default function QuotesIndex({
    quotes = [],
    companies = [],
    contacts = [],
    deals = [],
    products = [],
    paymentGateways = [],
    filters = {},
}: QuotesIndexProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [search, setSearch] = useState(filters.search ?? '');
    const [statusFilter, setStatusFilter] = useState(filters.status ?? '');
    const [createOpen, setCreateOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [deletingQuote, setDeletingQuote] = useState<Quote | null>(null);

    const [title, setTitle] = useState('');
    const [poNumber, setPoNumber] = useState('');
    const [reference, setReference] = useState('');
    const [dealId, setDealId] = useState('');
    const [companyId, setCompanyId] = useState('');
    const [contactId, setContactId] = useState('');
    const [issueDate, setIssueDate] = useState(
        new Date().toISOString().slice(0, 10),
    );
    const [validUntil, setValidUntil] = useState(
        new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    );
    const [currency, setCurrency] = useState('USD');
    const [taxRate, setTaxRate] = useState('0');
    const [discount, setDiscount] = useState('0');
    const [notes, setNotes] = useState('');
    const [preferredMethod, setPreferredMethod] = useState('');
    const [paymentGatewayId, setPaymentGatewayId] = useState('');
    const [requestedMethods, setRequestedMethods] = useState<string[]>([]);
    const [paymentInstructions, setPaymentInstructions] = useState('');
    const [termsConditions, setTermsConditions] = useState('');
    const [lineItems, setLineItems] = useState<LineItem[]>([
        { description: '', quantity: 1, unit_price: 0 },
    ]);

    const filteredQuotes = useMemo(() => {
        return quotes.filter((q) => {
            if (statusFilter && q.status !== statusFilter) return false;
            if (search.trim()) {
                const term = search.toLowerCase();
                const hit =
                    q.number.toLowerCase().includes(term) ||
                    (q.title ?? '').toLowerCase().includes(term) ||
                    (q.po_number ?? '').toLowerCase().includes(term) ||
                    (q.reference ?? '').toLowerCase().includes(term) ||
                    (q.company?.name ?? '').toLowerCase().includes(term) ||
                    (q.contact?.name ?? '').toLowerCase().includes(term) ||
                    (q.deal?.title ?? '').toLowerCase().includes(term);
                if (!hit) return false;
            }
            return true;
        });
    }, [quotes, search, statusFilter]);

    const summary = useMemo(() => {
        const totalValue = quotes.reduce((s, q) => s + Number(q.total || 0), 0);
        const openValue = quotes
            .filter((q) => q.status === 'draft' || q.status === 'sent')
            .reduce((s, q) => s + Number(q.total || 0), 0);
        const acceptedValue = quotes
            .filter((q) => q.status === 'accepted')
            .reduce((s, q) => s + Number(q.total || 0), 0);
        return { totalValue, openValue, acceptedValue };
    }, [quotes]);

    const handleDealChange = (nextDealId: string) => {
        setDealId(nextDealId);
        const deal = deals.find((d) => String(d.id) === nextDealId);
        if (deal) {
            if (deal.company_id) setCompanyId(String(deal.company_id));
            if (deal.contact_id) setContactId(String(deal.contact_id));
            if (lineItems.length === 1 && !lineItems[0].description) {
                setLineItems([
                    {
                        description: deal.title,
                        quantity: 1,
                        unit_price: Number(deal.value || 0),
                    },
                ]);
            }
        }
    };

    const resetModal = () => {
        setTitle('');
        setPoNumber('');
        setReference('');
        setDealId('');
        setCompanyId('');
        setContactId('');
        setIssueDate(new Date().toISOString().slice(0, 10));
        setValidUntil(
            new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
        );
        setCurrency('USD');
        setTaxRate('0');
        setDiscount('0');
        setNotes('');
        setPreferredMethod('');
        setPaymentGatewayId('');
        setRequestedMethods([]);
        setPaymentInstructions('');
        setTermsConditions('');
        setLineItems([{ description: '', quantity: 1, unit_price: 0 }]);
    };

    const toggleRequestedMethod = (key: string) => {
        setRequestedMethods((prev) =>
            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
        );
    };

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        router.post(
            '/quotes',
            {
                title: title || null,
                po_number: poNumber || null,
                reference: reference || null,
                deal_id: dealId ? Number(dealId) : null,
                company_id: companyId ? Number(companyId) : null,
                contact_id: contactId ? Number(contactId) : null,
                issue_date: issueDate,
                valid_until: validUntil || null,
                currency,
                tax_rate: Number(taxRate || 0),
                discount: Number(discount || 0),
                notes: notes || null,
                preferred_payment_method: preferredMethod || null,
                payment_gateway_id: paymentGatewayId
                    ? Number(paymentGatewayId)
                    : null,
                requested_payment_methods:
                    requestedMethods.length > 0 ? requestedMethods : null,
                payment_instructions: paymentInstructions || null,
                terms_conditions: termsConditions || null,
                line_items: lineItems.map((li, i) => ({
                    description: li.description,
                    quantity: Number(li.quantity || 1),
                    unit_price: Number(li.unit_price || 0),
                    position: i + 1,
                })),
            },
            {
                onSuccess: () => {
                    setCreateOpen(false);
                    resetModal();
                },
                onFinish: () => setSubmitting(false),
            },
        );
    };

    const handleDelete = () => {
        if (!deletingQuote) return;
        router.delete(`/quotes/${deletingQuote.id}`, {
            onSuccess: () => setDeletingQuote(null),
        });
    };

    const filteredContacts = useMemo(() => {
        if (!companyId) return contacts;
        return contacts.filter(
            (c) => !c.company_id || String(c.company_id) === companyId,
        );
    }, [contacts, companyId]);

    return (
        <AppLayout
            title="Quotes"
            subtitle="Create customer proposals, track approvals, and convert accepted quotes into invoices"
            headerIcon={<FileText className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex items-center gap-2">
                    <Link
                        href="/invoices"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        View Invoices
                    </Link>
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => {
                                resetModal();
                                setCreateOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            New Quote
                        </button>
                    )}
                </div>
            }
        >
            <div className="space-y-4">
                {/* Metric Summary Strip */}
                <div className="grid grid-cols-1 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Total Quoted
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {formatMoney(summary.totalValue)}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            {quotes.length} total quotes
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Open Pipeline Quotes
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#1E40AF] dark:text-sky-300">
                            {formatMoney(summary.openValue)}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Draft &amp; sent proposals
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Accepted Value
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-300">
                            {formatMoney(summary.acceptedValue)}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Approved &amp; ready for billing
                        </p>
                    </div>
                </div>

                {/* Table Card with Integrated Filter Toolbar */}
                <div className="polaris-card overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                            {STATUS_TABS.map((tab) => (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => setStatusFilter(tab.key)}
                                    className={`rounded-lg px-2.5 py-1 text-[13px] font-medium transition ${
                                        statusFilter === tab.key
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>

                        <div className="relative w-full sm:w-64">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search quotes, companies..."
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-3 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                    </div>

                    {filteredQuotes.length === 0 ? (
                        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                            <FileText className="h-9 w-9 text-[var(--crm-text-muted)] opacity-60" />
                            <p className="mt-3 text-[14px] font-semibold text-[var(--crm-text)]">
                                No quotes found
                            </p>
                            <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                Create a quote manually or directly from an existing deal.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[14px]">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                        <th className="px-4 py-2.5">Number</th>
                                        <th className="px-4 py-2.5">Customer</th>
                                        <th className="px-4 py-2.5">Deal</th>
                                        <th className="px-4 py-2.5">Status</th>
                                        <th className="px-4 py-2.5">Issue Date</th>
                                        <th className="px-4 py-2.5">Valid Until</th>
                                        <th className="px-4 py-2.5 text-right">Total</th>
                                        <th className="px-4 py-2.5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {filteredQuotes.map((quote) => (
                                        <tr
                                            key={quote.id}
                                            className="transition hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <td className="px-4 py-2.5 font-semibold text-[var(--crm-accent)]">
                                                <Link
                                                    href={`/quotes/${quote.id}`}
                                                    className="hover:underline"
                                                >
                                                    {quote.number}
                                                </Link>
                                                {quote.title && (
                                                    <div className="text-[12px] font-normal text-[var(--crm-text)]">
                                                        {quote.title}
                                                    </div>
                                                )}
                                                {quote.po_number && (
                                                    <div className="text-[11px] font-normal text-[var(--crm-text-muted)]">
                                                        PO: {quote.po_number}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-2.5">
                                                <div className="font-medium text-[var(--crm-text)]">
                                                    {quote.company?.name ?? '—'}
                                                </div>
                                                {quote.contact && (
                                                    <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                        {quote.contact.name}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-2.5 text-[var(--crm-text)]">
                                                {quote.deal?.title ?? '—'}
                                            </td>
                                            <td className="px-4 py-2.5">
                                                <div className="flex flex-col items-start gap-1">
                                                    <QuoteStatusBadge
                                                        status={quote.status as QuoteStatus}
                                                    />
                                                    {(quote.preferred_payment_method ||
                                                        quote.payment_gateway) && (
                                                        <RequestedPaymentBadge
                                                            method={
                                                                quote.preferred_payment_method
                                                            }
                                                            gateway={
                                                                quote.payment_gateway
                                                            }
                                                        />
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 py-2.5 text-[var(--crm-text)]">
                                                {formatShortDate(quote.issue_date)}
                                            </td>
                                            <td className="px-4 py-2.5 text-[var(--crm-text-muted)]">
                                                {formatShortDate(quote.valid_until)}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                {formatMoney(quote.total, quote.currency)}
                                            </td>
                                            <td className="px-4 py-2.5 text-right">
                                                <div className="inline-flex items-center justify-end gap-1.5">
                                                    {canMutate &&
                                                        quote.status === 'draft' && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    router.post(
                                                                        `/quotes/${quote.id}/send`,
                                                                    )
                                                                }
                                                                title="Mark Sent"
                                                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1.5 text-[#1E40AF] transition hover:bg-[var(--crm-surface-muted)] dark:text-sky-300"
                                                            >
                                                                <Send className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                    {canMutate &&
                                                        quote.status !== 'accepted' &&
                                                        quote.status !== 'declined' && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    router.post(
                                                                        `/quotes/${quote.id}/accept`,
                                                                    )
                                                                }
                                                                title="Accept & Convert to Invoice"
                                                                className="rounded-lg border border-[#A7F3C9] bg-[#CDFEE1] p-1.5 text-[#0C5132] transition hover:opacity-90 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                                                            >
                                                                <CheckCircle2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                    <Link
                                                        href={`/quotes/${quote.id}/print`}
                                                        title="Print / PDF"
                                                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                    >
                                                        <Printer className="h-3.5 w-3.5" />
                                                    </Link>
                                                    {canMutate && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                router.post(
                                                                    `/quotes/${quote.id}/duplicate`,
                                                                )
                                                            }
                                                            title="Duplicate quote"
                                                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                        >
                                                            <Copy className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}
                                                    <Link
                                                        href={`/quotes/${quote.id}`}
                                                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        Open
                                                        <ArrowRight className="h-3 w-3" />
                                                    </Link>
                                                    {canMutate && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setDeletingQuote(quote)
                                                            }
                                                            className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-[#8E1F0B] dark:hover:text-rose-400"
                                                            title="Delete quote"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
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
            </div>

            {/* Create Quote Modal */}
            <Modal
                open={createOpen}
                onClose={() => setCreateOpen(false)}
                title="New Quote"
                subtitle="Build a line-item proposal for a company, contact, or deal"
                maxWidth="2xl"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setCreateOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="create-quote-form"
                            disabled={submitting}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {submitting ? 'Creating...' : 'Create Quote'}
                        </button>
                    </>
                }
            >
                <form id="create-quote-form" onSubmit={handleCreate} className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="sm:col-span-1">
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Document Title
                            </label>
                            <input
                                type="text"
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="e.g. Q4 Website Redesign Proposal"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                PO Number
                            </label>
                            <input
                                type="text"
                                value={poNumber}
                                onChange={(e) => setPoNumber(e.target.value)}
                                placeholder="PO-2026-001"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Reference
                            </label>
                            <input
                                type="text"
                                value={reference}
                                onChange={(e) => setReference(e.target.value)}
                                placeholder="RFP / Contract ref"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Deal (optional)
                            </label>
                            <select
                                value={dealId}
                                onChange={(e) => handleDealChange(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">No deal linked</option>
                                {deals.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.title}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Company
                            </label>
                            <select
                                value={companyId}
                                onChange={(e) => setCompanyId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">Select company</option>
                                {companies.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Contact
                            </label>
                            <select
                                value={contactId}
                                onChange={(e) => setContactId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">Select contact</option>
                                {filteredContacts.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Issue Date
                            </label>
                            <input
                                type="date"
                                required
                                value={issueDate}
                                onChange={(e) => setIssueDate(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Valid Until
                            </label>
                            <input
                                type="date"
                                value={validUntil}
                                onChange={(e) => setValidUntil(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Tax Rate (%)
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                max="100"
                                value={taxRate}
                                onChange={(e) => setTaxRate(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Discount ($)
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={discount}
                                onChange={(e) => setDiscount(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Line Items
                        </label>
                        <LineItemEditor
                            items={lineItems}
                            onChange={setLineItems}
                            currency={currency}
                            taxRate={taxRate}
                            discount={discount}
                            products={products}
                        />
                    </div>

                    <RequestedPaymentSection
                        preferredMethod={preferredMethod}
                        paymentGatewayId={paymentGatewayId}
                        requestedMethods={requestedMethods}
                        paymentInstructions={paymentInstructions}
                        termsConditions={termsConditions}
                        paymentGateways={paymentGateways}
                        onPreferredChange={(method, gwId) => {
                            setPreferredMethod(method);
                            setPaymentGatewayId(gwId);
                        }}
                        onToggleRequestedMethod={toggleRequestedMethod}
                        onPaymentInstructionsChange={setPaymentInstructions}
                        onTermsConditionsChange={setTermsConditions}
                    />

                    <div>
                        <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                            Internal / Additional Notes
                        </label>
                        <textarea
                            rows={2}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Payment terms, scope notes, or validity conditions..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                </form>
            </Modal>

            {/* Delete Confirm Modal */}
            <Modal
                open={Boolean(deletingQuote)}
                onClose={() => setDeletingQuote(null)}
                title="Delete Quote"
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setDeletingQuote(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleDelete}
                            className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-rose-500"
                        >
                            Delete
                        </button>
                    </>
                }
            >
                <p className="text-[14px] text-[var(--crm-text-muted)]">
                    Are you sure you want to permanently delete quote{' '}
                    <span className="font-semibold text-[var(--crm-text)]">
                        {deletingQuote?.number}
                    </span>
                    ?
                </p>
            </Modal>
        </AppLayout>
    );
}
