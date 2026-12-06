import React, { useMemo, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import {
    CheckCircle2,
    FileMinus,
    Plus,
    Search,
    Trash2,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import {
    formatMoney,
    formatShortDate,
    LineItemEditor,
} from '@/Components/Invoicing/BillableHelpers';
import type { Company, PageProps } from '@/types';
import type { LineItem } from '@/types/invoicing';
import type {
    CreditNoteKpis,
    CreditNoteRecord,
    CreditNoteStatus,
    OpenInvoiceOption,
} from '@/types/records';

interface CreditNotesIndexProps {
    creditNotes: CreditNoteRecord[];
    kpis: CreditNoteKpis;
    companies: Company[];
    openInvoices: OpenInvoiceOption[];
    filters?: {
        search?: string;
        status?: string;
    };
}

const STATUS_TABS: Array<{ key: string; label: string }> = [
    { key: '', label: 'All' },
    { key: 'open', label: 'Open' },
    { key: 'closed', label: 'Closed' },
    { key: 'void', label: 'Void' },
];

const statusBadgeConfig: Record<
    CreditNoteStatus,
    { label: string; variant: BadgeVariant }
> = {
    open: { label: 'Open', variant: 'sky' },
    closed: { label: 'Closed', variant: 'emerald' },
    void: { label: 'Void', variant: 'amber' },
};

function CreditNoteStatusBadge({ status }: { status: CreditNoteStatus }) {
    const cfg = statusBadgeConfig[status] ?? {
        label: status,
        variant: 'neutral' as BadgeVariant,
    };
    return (
        <Badge variant={cfg.variant} size="sm" dot>
            {cfg.label}
        </Badge>
    );
}

export default function CreditNotesIndex({
    creditNotes = [],
    kpis = { totalOpen: 0, totalApplied: 0, openCount: 0, totalCount: 0 },
    companies = [],
    openInvoices = [],
    filters = {},
}: CreditNotesIndexProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [search, setSearch] = useState(filters.search ?? '');
    const [statusFilter, setStatusFilter] = useState(filters.status ?? '');

    const [createOpen, setCreateOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const [companyId, setCompanyId] = useState('');
    const [invoiceId, setInvoiceId] = useState('');
    const [issueDate, setIssueDate] = useState(
        new Date().toISOString().slice(0, 10),
    );
    const [reference, setReference] = useState('');
    const [taxRate, setTaxRate] = useState('0');
    const [discount, setDiscount] = useState('0');
    const [notes, setNotes] = useState('');
    const [lineItems, setLineItems] = useState<LineItem[]>([
        { description: '', quantity: 1, unit_price: 0 },
    ]);

    const [applyingNote, setApplyingNote] = useState<CreditNoteRecord | null>(null);
    const [applyInvoiceId, setApplyInvoiceId] = useState('');
    const [applyAmount, setApplyAmount] = useState('');
    const [applyingSubmitting, setApplyingSubmitting] = useState(false);

    const [deletingNote, setDeletingNote] = useState<CreditNoteRecord | null>(null);

    const filteredNotes = useMemo(() => {
        return creditNotes.filter((cn) => {
            if (statusFilter && cn.status !== statusFilter) return false;
            if (search.trim()) {
                const term = search.toLowerCase();
                const hit =
                    cn.number.toLowerCase().includes(term) ||
                    (cn.company?.name ?? '').toLowerCase().includes(term) ||
                    (cn.invoice?.number ?? '').toLowerCase().includes(term) ||
                    (cn.reference ?? '').toLowerCase().includes(term);
                if (!hit) return false;
            }
            return true;
        });
    }, [creditNotes, search, statusFilter]);

    const remainingFor = (cn: CreditNoteRecord): number => {
        if (cn.status === 'void') return 0;
        if (typeof cn.remaining_credits === 'number') return cn.remaining_credits;
        return Math.max(
            0,
            Math.round(
                (Number(cn.total || 0) - Number(cn.amount_applied || 0)) * 100,
            ) / 100,
        );
    };

    const resetCreateModal = () => {
        setCompanyId('');
        setInvoiceId('');
        setIssueDate(new Date().toISOString().slice(0, 10));
        setReference('');
        setTaxRate('0');
        setDiscount('0');
        setNotes('');
        setLineItems([{ description: '', quantity: 1, unit_price: 0 }]);
    };

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        router.post(
            '/credit-notes',
            {
                company_id: companyId ? Number(companyId) : null,
                invoice_id: invoiceId ? Number(invoiceId) : null,
                issue_date: issueDate,
                currency: 'USD',
                tax_rate: Number(taxRate || 0),
                discount: Number(discount || 0),
                reference: reference.trim() || null,
                notes: notes.trim() || null,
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
                    resetCreateModal();
                },
                onFinish: () => setSubmitting(false),
            },
        );
    };

    const openApplyModal = (cn: CreditNoteRecord) => {
        const rem = remainingFor(cn);
        const matchingInvoices = cn.company_id
            ? openInvoices.filter((inv) => inv.company_id === cn.company_id)
            : openInvoices;
        const firstInv = matchingInvoices[0] ?? openInvoices[0];

        setApplyingNote(cn);
        if (firstInv) {
            setApplyInvoiceId(String(firstInv.id));
            const invBal = Math.max(
                0,
                Number(firstInv.total || 0) - Number(firstInv.amount_paid || 0),
            );
            setApplyAmount(
                String(
                    invBal > 0 ? Math.min(rem, invBal).toFixed(2) : rem.toFixed(2),
                ),
            );
        } else {
            setApplyInvoiceId('');
            setApplyAmount(rem.toFixed(2));
        }
    };

    const handleApplyInvoiceChange = (nextId: string) => {
        setApplyInvoiceId(nextId);
        if (!applyingNote) return;
        const rem = remainingFor(applyingNote);
        const inv = openInvoices.find((i) => String(i.id) === nextId);
        if (inv) {
            const invBal = Math.max(
                0,
                Number(inv.total || 0) - Number(inv.amount_paid || 0),
            );
            setApplyAmount(
                String(
                    invBal > 0 ? Math.min(rem, invBal).toFixed(2) : rem.toFixed(2),
                ),
            );
        }
    };

    const handleApplySubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!applyingNote || !applyInvoiceId) return;
        setApplyingSubmitting(true);
        router.post(
            `/credit-notes/${applyingNote.id}/apply`,
            {
                invoice_id: Number(applyInvoiceId),
                amount: Number(applyAmount || 0),
            },
            {
                onSuccess: () => {
                    setApplyingNote(null);
                    setApplyInvoiceId('');
                    setApplyAmount('');
                },
                onFinish: () => setApplyingSubmitting(false),
            },
        );
    };

    const handleDelete = () => {
        if (!deletingNote) return;
        router.delete(`/credit-notes/${deletingNote.id}`, {
            onSuccess: () => setDeletingNote(null),
        });
    };

    return (
        <AppLayout
            title="Credit Notes"
            subtitle="Issue customer credits, track remaining balances, and apply them to open invoices"
            headerIcon={
                <FileMinus className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                canMutate ? (
                    <button
                        type="button"
                        onClick={() => {
                            resetCreateModal();
                            setCreateOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        New Credit Note
                    </button>
                ) : null
            }
        >
            <div className="space-y-4 text-[14px]">
                {/* Metric Summary Strip */}
                <div className="grid grid-cols-1 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Open Credits
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#1E40AF] dark:text-sky-300">
                            {formatMoney(kpis.totalOpen)}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Available to apply
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Total Applied
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-300">
                            {formatMoney(kpis.totalApplied)}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Credited to invoices
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Open Credit Notes
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.openCount}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            With active balances
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Total Credit Notes
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.totalCount}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            All issued notes
                        </p>
                    </div>
                </div>

                {/* Table Card */}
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
                                placeholder="Search credit notes..."
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-3 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                    </div>

                    {filteredNotes.length === 0 ? (
                        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                            <FileMinus className="h-9 w-9 text-[var(--crm-text-muted)] opacity-60" />
                            <p className="mt-3 text-[14px] font-semibold text-[var(--crm-text)]">
                                No credit notes found
                            </p>
                            <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                Issue a credit note to adjust a customer invoice or record a refund balance.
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
                                        <th className="px-4 py-2.5 text-right">Total</th>
                                        <th className="px-4 py-2.5 text-right">Applied</th>
                                        <th className="px-4 py-2.5 text-right">Remaining</th>
                                        <th className="px-4 py-2.5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {filteredNotes.map((cn) => {
                                        const rem = remainingFor(cn);
                                        return (
                                            <tr
                                                key={cn.id}
                                                className="transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <td className="px-4 py-2.5">
                                                    <div className="font-semibold text-[var(--crm-accent)]">
                                                        {cn.number}
                                                    </div>
                                                    {cn.reference && (
                                                        <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                            Ref: {cn.reference}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="font-medium text-[var(--crm-text)]">
                                                        {cn.company?.name ?? '—'}
                                                    </div>
                                                    {cn.invoice && (
                                                        <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                            Invoice {cn.invoice.number}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <CreditNoteStatusBadge
                                                        status={cn.status}
                                                    />
                                                </td>
                                                <td className="px-4 py-2.5 text-[var(--crm-text)]">
                                                    {formatShortDate(cn.issue_date)}
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                    {formatMoney(cn.total, cn.currency)}
                                                </td>
                                                <td className="px-4 py-2.5 text-right tabular-nums text-[var(--crm-text-muted)]">
                                                    {formatMoney(
                                                        cn.amount_applied,
                                                        cn.currency,
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-medium tabular-nums text-[var(--crm-text)]">
                                                    {formatMoney(rem, cn.currency)}
                                                </td>
                                                <td className="px-4 py-2.5 text-right">
                                                    <div className="inline-flex items-center justify-end gap-1.5">
                                                        {canMutate &&
                                                            cn.status === 'open' &&
                                                            rem > 0 && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        openApplyModal(
                                                                            cn,
                                                                        )
                                                                    }
                                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                                >
                                                                    <CheckCircle2 className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                                    Apply
                                                                </button>
                                                            )}
                                                        {canMutate && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setDeletingNote(
                                                                        cn,
                                                                    )
                                                                }
                                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-[#8E1F0B] dark:hover:text-rose-400"
                                                                title="Delete credit note"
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

            {/* Create Credit Note Modal */}
            <Modal
                open={createOpen}
                onClose={() => setCreateOpen(false)}
                title="New Credit Note"
                subtitle="Issue a credit note with line items and optional reference"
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
                            form="create-credit-note-form"
                            disabled={submitting}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {submitting ? 'Creating...' : 'Create Credit Note'}
                        </button>
                    </>
                }
            >
                <form
                    id="create-credit-note-form"
                    onSubmit={handleCreate}
                    className="space-y-4 text-[14px]"
                >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
                                Source Invoice (optional)
                            </label>
                            <select
                                value={invoiceId}
                                onChange={(e) => setInvoiceId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">None</option>
                                {openInvoices.map((inv) => (
                                    <option key={inv.id} value={inv.id}>
                                        {inv.number}
                                        {inv.company ? ` · ${inv.company.name}` : ''}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Reference
                            </label>
                            <input
                                type="text"
                                value={reference}
                                onChange={(e) => setReference(e.target.value)}
                                placeholder="e.g. SLA-ADJ-Q1"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
                    />

                    <div>
                        <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                            Notes
                        </label>
                        <textarea
                            rows={2}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Reason for credit adjustment or internal memo..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                </form>
            </Modal>

            {/* Apply to Invoice Modal */}
            <Modal
                open={Boolean(applyingNote)}
                onClose={() => setApplyingNote(null)}
                title={`Apply Credit Note ${applyingNote?.number ?? ''}`}
                subtitle={
                    applyingNote
                        ? `Available balance: ${formatMoney(
                              remainingFor(applyingNote),
                              applyingNote.currency,
                          )}`
                        : undefined
                }
                maxWidth="md"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setApplyingNote(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="apply-credit-note-form"
                            disabled={applyingSubmitting || !applyInvoiceId}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {applyingSubmitting ? 'Applying...' : 'Apply Credit'}
                        </button>
                    </>
                }
            >
                <form
                    id="apply-credit-note-form"
                    onSubmit={handleApplySubmit}
                    className="space-y-4 text-[14px]"
                >
                    <div>
                        <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                            Target Invoice
                        </label>
                        <select
                            required
                            value={applyInvoiceId}
                            onChange={(e) =>
                                handleApplyInvoiceChange(e.target.value)
                            }
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        >
                            <option value="">Select open invoice</option>
                            {openInvoices.map((inv) => {
                                const bal = Math.max(
                                    0,
                                    Number(inv.total || 0) -
                                        Number(inv.amount_paid || 0),
                                );
                                return (
                                    <option key={inv.id} value={inv.id}>
                                        {inv.number}
                                        {inv.company ? ` (${inv.company.name})` : ''}{' '}
                                        — Due {formatMoney(bal, inv.currency)}
                                    </option>
                                );
                            })}
                        </select>
                    </div>

                    <div>
                        <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                            Amount to Apply
                        </label>
                        <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            max={
                                applyingNote
                                    ? remainingFor(applyingNote)
                                    : undefined
                            }
                            required
                            value={applyAmount}
                            onChange={(e) => setApplyAmount(e.target.value)}
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                </form>
            </Modal>

            {/* Delete Confirm Modal */}
            <Modal
                open={Boolean(deletingNote)}
                onClose={() => setDeletingNote(null)}
                title="Delete Credit Note"
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setDeletingNote(null)}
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
                    Are you sure you want to delete credit note{' '}
                    <span className="font-semibold text-[var(--crm-text)]">
                        {deletingNote?.number}
                    </span>
                    ? This action cannot be undone.
                </p>
            </Modal>
        </AppLayout>
    );
}
