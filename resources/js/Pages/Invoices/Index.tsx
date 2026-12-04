import React, { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    Copy,
    Plus,
    Printer,
    Receipt,
    Search,
    Send,
    Trash2,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Modal from '@/Components/Modal';
import {
    formatMoney,
    formatShortDate,
    InvoiceStatusBadge,
    LineItemEditor,
    RequestedPaymentBadge,
    RequestedPaymentSection,
} from '@/Components/Invoicing/BillableHelpers';
import type { Company, Contact, PageProps, Project } from '@/types';
import type {
    Invoice,
    InvoiceKpis,
    InvoiceStatus,
    LineItem,
    PaymentGatewayOption,
    ProductCatalogOption,
} from '@/types/invoicing';

interface InvoicesIndexProps {
    invoices: Invoice[];
    kpis: InvoiceKpis;
    companies: Company[];
    contacts: Contact[];
    projects: Project[];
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
    { key: 'paid', label: 'Paid' },
    { key: 'overdue', label: 'Overdue' },
    { key: 'void', label: 'Void' },
];

export default function InvoicesIndex({
    invoices = [],
    kpis = { outstanding: 0, overdue: 0, overdue_count: 0, paid_this_month: 0 },
    companies = [],
    contacts = [],
    projects = [],
    products = [],
    paymentGateways = [],
    filters = {},
}: InvoicesIndexProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [search, setSearch] = useState(filters.search ?? '');
    const [statusFilter, setStatusFilter] = useState(filters.status ?? '');
    const [createOpen, setCreateOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [deletingInvoice, setDeletingInvoice] = useState<Invoice | null>(null);

    const [title, setTitle] = useState('');
    const [poNumber, setPoNumber] = useState('');
    const [reference, setReference] = useState('');
    const [projectId, setProjectId] = useState('');
    const [companyId, setCompanyId] = useState('');
    const [contactId, setContactId] = useState('');
    const [issueDate, setIssueDate] = useState(
        new Date().toISOString().slice(0, 10),
    );
    const [dueDate, setDueDate] = useState(
        new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    );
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

    const filteredInvoices = useMemo(() => {
        return invoices.filter((inv) => {
            if (statusFilter && inv.status !== statusFilter) return false;
            if (search.trim()) {
                const term = search.toLowerCase();
                const hit =
                    inv.number.toLowerCase().includes(term) ||
                    (inv.title ?? '').toLowerCase().includes(term) ||
                    (inv.po_number ?? '').toLowerCase().includes(term) ||
                    (inv.reference ?? '').toLowerCase().includes(term) ||
                    (inv.company?.name ?? '').toLowerCase().includes(term) ||
                    (inv.contact?.name ?? '').toLowerCase().includes(term) ||
                    (inv.project?.name ?? '').toLowerCase().includes(term);
                if (!hit) return false;
            }
            return true;
        });
    }, [invoices, search, statusFilter]);

    const filteredContacts = useMemo(() => {
        if (!companyId) return contacts;
        return contacts.filter(
            (c) => !c.company_id || String(c.company_id) === companyId,
        );
    }, [contacts, companyId]);

    const resetModal = () => {
        setTitle('');
        setPoNumber('');
        setReference('');
        setProjectId('');
        setCompanyId('');
        setContactId('');
        setIssueDate(new Date().toISOString().slice(0, 10));
        setDueDate(
            new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
        );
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

    const handleProjectChange = (nextProjectId: string) => {
        setProjectId(nextProjectId);
        const proj = projects.find((p) => String(p.id) === nextProjectId);
        if (proj?.company_id) {
            setCompanyId(String(proj.company_id));
        }
    };

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        router.post(
            '/invoices',
            {
                title: title || null,
                po_number: poNumber || null,
                reference: reference || null,
                project_id: projectId ? Number(projectId) : null,
                company_id: companyId ? Number(companyId) : null,
                contact_id: contactId ? Number(contactId) : null,
                issue_date: issueDate,
                due_date: dueDate || null,
                currency: 'USD',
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
        if (!deletingInvoice) return;
        router.delete(`/invoices/${deletingInvoice.id}`, {
            onSuccess: () => setDeletingInvoice(null),
        });
    };

    return (
        <AppLayout
            title="Invoices"
            subtitle="Issue customer invoices, track receivables, and record payments"
            headerIcon={<Receipt className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex items-center gap-2">
                    <Link
                        href="/quotes"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        View Quotes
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
                            New Invoice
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
                            Outstanding
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#1E40AF] dark:text-sky-300">
                            {formatMoney(kpis.outstanding)}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Unpaid sent &amp; overdue balances
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Overdue
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#8E1F0B] dark:text-rose-300">
                            {formatMoney(kpis.overdue)}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            {kpis.overdue_count} overdue{' '}
                            {kpis.overdue_count === 1 ? 'invoice' : 'invoices'}
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Paid This Month
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-300">
                            {formatMoney(kpis.paid_this_month)}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Collected in current month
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
                                placeholder="Search invoices, companies..."
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-3 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                    </div>

                    {filteredInvoices.length === 0 ? (
                        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                            <Receipt className="h-9 w-9 text-[var(--crm-text-muted)] opacity-60" />
                            <p className="mt-3 text-[14px] font-semibold text-[var(--crm-text)]">
                                No invoices found
                            </p>
                            <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                Create an invoice, convert an accepted quote, or bill project time.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[14px]">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                        <th className="px-4 py-2.5">Number</th>
                                        <th className="px-4 py-2.5">Customer</th>
                                        <th className="px-4 py-2.5">Status</th>
                                        <th className="px-4 py-2.5">Issue Date</th>
                                        <th className="px-4 py-2.5">Due Date</th>
                                        <th className="px-4 py-2.5 text-right">Total</th>
                                        <th className="px-4 py-2.5 text-right">Balance</th>
                                        <th className="px-4 py-2.5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {filteredInvoices.map((inv) => {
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
                                                <td className="px-4 py-2.5 font-semibold text-[var(--crm-accent)]">
                                                    <Link
                                                        href={`/invoices/${inv.id}`}
                                                        className="hover:underline"
                                                    >
                                                        {inv.number}
                                                    </Link>
                                                    {inv.title && (
                                                        <div className="text-[12px] font-normal text-[var(--crm-text)]">
                                                            {inv.title}
                                                        </div>
                                                    )}
                                                    {inv.po_number && (
                                                        <div className="text-[11px] font-normal text-[var(--crm-text-muted)]">
                                                            PO: {inv.po_number}
                                                        </div>
                                                    )}
                                                    {inv.quote && (
                                                        <div className="text-[12px] font-normal text-[var(--crm-text-muted)]">
                                                            from {inv.quote.number}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="font-medium text-[var(--crm-text)]">
                                                        {inv.company?.name ?? '—'}
                                                    </div>
                                                    {inv.contact && (
                                                        <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                            {inv.contact.name}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="flex flex-col items-start gap-1">
                                                        <InvoiceStatusBadge
                                                            status={
                                                                inv.status as InvoiceStatus
                                                            }
                                                        />
                                                        {(inv.preferred_payment_method ||
                                                            inv.payment_gateway) && (
                                                            <RequestedPaymentBadge
                                                                method={
                                                                    inv.preferred_payment_method
                                                                }
                                                                gateway={
                                                                    inv.payment_gateway
                                                                }
                                                            />
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5 text-[var(--crm-text)]">
                                                    {formatShortDate(inv.issue_date)}
                                                </td>
                                                <td className="px-4 py-2.5 text-[var(--crm-text-muted)]">
                                                    {formatShortDate(inv.due_date)}
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                    {formatMoney(
                                                        inv.total,
                                                        inv.currency,
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-medium tabular-nums text-[var(--crm-text)]">
                                                    {formatMoney(
                                                        balance,
                                                        inv.currency,
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-right">
                                                    <div className="inline-flex items-center justify-end gap-1.5">
                                                        {canMutate &&
                                                            inv.status === 'draft' && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        router.post(
                                                                            `/invoices/${inv.id}/send`,
                                                                        )
                                                                    }
                                                                    title="Mark Sent"
                                                                    className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1.5 text-[#1E40AF] transition hover:bg-[var(--crm-surface-muted)] dark:text-sky-300"
                                                                >
                                                                    <Send className="h-3.5 w-3.5" />
                                                                </button>
                                                            )}
                                                        <Link
                                                            href={`/invoices/${inv.id}/print`}
                                                            title="Print View"
                                                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                        >
                                                            <Printer className="h-3.5 w-3.5" />
                                                        </Link>
                                                        {canMutate && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    router.post(
                                                                        `/invoices/${inv.id}/duplicate`,
                                                                    )
                                                                }
                                                                title="Duplicate invoice"
                                                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                            >
                                                                <Copy className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                        <Link
                                                            href={`/invoices/${inv.id}`}
                                                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                        >
                                                            Open
                                                            <ArrowRight className="h-3 w-3" />
                                                        </Link>
                                                        {canMutate && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setDeletingInvoice(
                                                                        inv,
                                                                    )
                                                                }
                                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-[#8E1F0B] dark:hover:text-rose-400"
                                                                title="Delete invoice"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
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

            {/* Create Invoice Modal */}
            <Modal
                open={createOpen}
                onClose={() => setCreateOpen(false)}
                title="New Invoice"
                subtitle="Create a customer invoice with line items, taxes, and payment terms"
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
                            form="create-invoice-form"
                            disabled={submitting}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {submitting ? 'Creating...' : 'Create Invoice'}
                        </button>
                    </>
                }
            >
                <form
                    id="create-invoice-form"
                    onSubmit={handleCreate}
                    className="space-y-4"
                >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Document Title
                            </label>
                            <input
                                type="text"
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="e.g. October Retainer Invoice"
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
                                placeholder="SOW / Contract ref"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Project (optional)
                            </label>
                            <select
                                value={projectId}
                                onChange={(e) => handleProjectChange(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">No project linked</option>
                                {projects.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}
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
                                Due Date
                            </label>
                            <input
                                type="date"
                                value={dueDate}
                                onChange={(e) => setDueDate(e.target.value)}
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

                    <LineItemEditor
                        items={lineItems}
                        onChange={setLineItems}
                        currency="USD"
                        taxRate={taxRate}
                        discount={discount}
                        products={products}
                    />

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
                            placeholder="ACH instructions, Net-30 terms, or billing notes..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                </form>
            </Modal>

            {/* Delete Confirm Modal */}
            <Modal
                open={Boolean(deletingInvoice)}
                onClose={() => setDeletingInvoice(null)}
                title="Delete Invoice"
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setDeletingInvoice(null)}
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
                    Are you sure you want to delete invoice{' '}
                    <span className="font-semibold text-[var(--crm-text)]">
                        {deletingInvoice?.number}
                    </span>
                    ? Any linked time entries will become unbilled again.
                </p>
            </Modal>
        </AppLayout>
    );
}
