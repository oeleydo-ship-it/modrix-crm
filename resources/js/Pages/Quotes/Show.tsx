import React, { useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    CheckCircle2,
    Copy,
    Download,
    FileCheck,
    FileText,
    Printer,
    Save,
    Send,
    Trash2,
    XCircle,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Modal from '@/Components/Modal';
import PortalDocumentComments from '@/Components/PortalDocumentComments';
import {
    formatMoney,
    formatRequestedPaymentMethodLabel,
    formatShortDate,
    InvoiceStatusBadge,
    LineItemEditor,
    QuoteStatusBadge,
    RequestedPaymentBadge,
    RequestedPaymentSection,
} from '@/Components/Invoicing/BillableHelpers';
import type { Company, Contact, Deal, PageProps } from '@/types';
import type {
    InvoiceStatus,
    LineItem,
    PaymentGatewayOption,
    ProductCatalogOption,
    Quote,
} from '@/types/invoicing';
import type { DocumentThemeConfig } from '@/types/setup';
import DocumentA4Sheet from '@/Components/Invoicing/DocumentA4Sheet';
import { Pencil, FileText as A4Icon } from 'lucide-react';

interface QuoteShowProps {
    quote: Quote;
    companies: Company[];
    contacts: Contact[];
    deals: Deal[];
    products?: ProductCatalogOption[];
    paymentGateways?: PaymentGatewayOption[];
    documentTheme?: Partial<DocumentThemeConfig> | null;
}

export default function QuoteShow({
    quote,
    companies = [],
    contacts = [],
    deals = [],
    products = [],
    paymentGateways = [],
    documentTheme,
}: QuoteShowProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const [editMode, setEditMode] = useState(false);

    const [title, setTitle] = useState(quote.title ?? '');
    const [poNumber, setPoNumber] = useState(quote.po_number ?? '');
    const [reference, setReference] = useState(quote.reference ?? '');
    const [dealId, setDealId] = useState(quote.deal_id ? String(quote.deal_id) : '');
    const [companyId, setCompanyId] = useState(
        quote.company_id ? String(quote.company_id) : '',
    );
    const [contactId, setContactId] = useState(
        quote.contact_id ? String(quote.contact_id) : '',
    );
    const [issueDate, setIssueDate] = useState(
        (quote.issue_date || '').slice(0, 10),
    );
    const [validUntil, setValidUntil] = useState(
        (quote.valid_until || '').slice(0, 10),
    );
    const [currency, setCurrency] = useState(quote.currency || 'USD');
    const [taxRate, setTaxRate] = useState(String(quote.tax_rate ?? 0));
    const [discount, setDiscount] = useState(String(quote.discount ?? 0));
    const [notes, setNotes] = useState(quote.notes ?? '');
    const [preferredMethod, setPreferredMethod] = useState(
        quote.preferred_payment_method ?? '',
    );
    const [paymentGatewayId, setPaymentGatewayId] = useState(
        quote.payment_gateway_id ? String(quote.payment_gateway_id) : '',
    );
    const [requestedMethods, setRequestedMethods] = useState<string[]>(
        Array.isArray(quote.requested_payment_methods)
            ? quote.requested_payment_methods
            : [],
    );
    const [paymentInstructions, setPaymentInstructions] = useState(
        quote.payment_instructions ?? '',
    );
    const [termsConditions, setTermsConditions] = useState(
        quote.terms_conditions ?? '',
    );
    const [lineItems, setLineItems] = useState<LineItem[]>(
        quote.line_items && quote.line_items.length > 0
            ? quote.line_items
            : [{ description: '', quantity: 1, unit_price: 0 }],
    );
    const [saving, setSaving] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);

    const toggleRequestedMethod = (key: string) => {
        setRequestedMethods((prev) =>
            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
        );
    };

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        router.put(
            `/quotes/${quote.id}`,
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
                line_items: lineItems.map((li, idx) => ({
                    description: li.description,
                    quantity: Number(li.quantity || 1),
                    unit_price: Number(li.unit_price || 0),
                    position: idx + 1,
                })),
            },
            {
                preserveScroll: true,
                onFinish: () => setSaving(false),
            },
        );
    };

    const handleDelete = () => {
        router.delete(`/quotes/${quote.id}`);
    };

    return (
        <AppLayout
            title={`Quote ${quote.number}`}
            subtitle={
                quote.company?.name
                    ? `Prepared for ${quote.company.name}`
                    : 'Customer Quote'
            }
            headerIcon={<FileText className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                        href="/quotes"
                        title="Back to Quotes"
                        aria-label="Back to Quotes"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-4 w-4" />
                    </Link>
                    <Link
                        href={`/quotes/${quote.id}/print`}
                        title="Print View"
                        aria-label="Print View"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Printer className="h-4 w-4" />
                    </Link>
                    <a
                        href={`/quotes/${quote.id}/pdf`}
                        title="Download PDF"
                        aria-label="Download PDF"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[#008060] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Download className="h-4 w-4" />
                    </a>
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() =>
                                router.post(`/quotes/${quote.id}/duplicate`)
                            }
                            title="Duplicate Quote"
                            aria-label="Duplicate Quote"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Copy className="h-4 w-4" />
                        </button>
                    )}
                    {canMutate && quote.status === 'draft' && (
                        <button
                            type="button"
                            onClick={() => router.post(`/quotes/${quote.id}/send`)}
                            title="Mark Sent"
                            aria-label="Mark Sent"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#C7DAFC] bg-[#E8F0FE] text-[#1E40AF] transition hover:opacity-90 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300"
                        >
                            <Send className="h-4 w-4" />
                        </button>
                    )}
                    {canMutate &&
                        quote.status !== 'accepted' &&
                        quote.status !== 'declined' && (
                            <>
                                <button
                                    type="button"
                                    onClick={() =>
                                        router.post(`/quotes/${quote.id}/decline`)
                                    }
                                    title="Decline Quote"
                                    aria-label="Decline Quote"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] text-[#8E1F0B] transition hover:opacity-90 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                                >
                                    <XCircle className="h-4 w-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() =>
                                        router.post(`/quotes/${quote.id}/accept`)
                                    }
                                    title="Accept & Convert to Invoice"
                                    aria-label="Accept & Convert to Invoice"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                >
                                    <CheckCircle2 className="h-4 w-4" />
                                </button>
                            </>
                        )}
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => setDeleteOpen(true)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:border-[#FBC7CE] hover:text-[#8E1F0B] dark:hover:border-rose-500/40 dark:hover:text-rose-400"
                            title="Delete quote"
                            aria-label="Delete quote"
                        >
                            <Trash2 className="h-4 w-4" />
                        </button>
                    )}
                </div>
            }
        >
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <div className="space-y-4 lg:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                            <QuoteStatusBadge status={quote.status} size="md" />
                        </div>
                        <div className="inline-flex rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-0.5">
                            <button
                                type="button"
                                onClick={() => setEditMode(false)}
                                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[12px] font-semibold transition ${
                                    !editMode
                                        ? 'bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-xs'
                                        : 'text-[var(--crm-text-muted)]'
                                }`}
                            >
                                <A4Icon className="h-3.5 w-3.5" />
                                A4 Quotation
                            </button>
                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={() => setEditMode(true)}
                                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[12px] font-semibold transition ${
                                        editMode
                                            ? 'bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-xs'
                                            : 'text-[var(--crm-text-muted)]'
                                    }`}
                                >
                                    <Pencil className="h-3.5 w-3.5" />
                                    Edit Details
                                </button>
                            )}
                        </div>
                    </div>

                    {!editMode ? (
                        <DocumentA4Sheet
                            kind="quote"
                            number={quote.number}
                            status={quote.status}
                            title={title || quote.title}
                            issueDate={issueDate}
                            dueOrValidDate={validUntil}
                            currency={currency}
                            poNumber={poNumber}
                            reference={reference}
                            clientCompanyName={
                                companies.find((c) => String(c.id) === companyId)?.name ||
                                quote.company?.name
                            }
                            clientContactName={
                                contacts.find((c) => String(c.id) === contactId)?.name ||
                                quote.contact?.name
                            }
                            clientContactEmail={
                                contacts.find((c) => String(c.id) === contactId)?.email ||
                                quote.contact?.email
                            }
                            lineItems={lineItems}
                            subtotal={quote.subtotal}
                            taxRate={taxRate}
                            taxTotal={quote.tax_total}
                            discount={discount}
                            total={quote.total}
                            preferredPaymentMethod={preferredMethod}
                            requestedPaymentMethods={requestedMethods}
                            paymentGatewayName={
                                paymentGateways.find((g) => String(g.id) === paymentGatewayId)
                                    ?.display_name || quote.payment_gateway?.display_name
                            }
                            paymentInstructions={paymentInstructions}
                            notes={notes}
                            termsConditions={termsConditions}
                            theme={documentTheme}
                        />
                    ) : (
                <form
                    onSubmit={handleSave}
                    className="polaris-card space-y-5 p-5"
                >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                        <div className="flex items-center gap-3">
                            <span className="text-[18px] font-semibold text-[var(--crm-text)]">
                                {quote.number}
                            </span>
                            <QuoteStatusBadge status={quote.status} size="md" />
                        </div>
                        {canMutate && (
                            <button
                                type="submit"
                                disabled={saving}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                            >
                                <Save className="h-3.5 w-3.5" />
                                {saving ? 'Saving...' : 'Save Changes'}
                            </button>
                        )}
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Document Title
                            </label>
                            <input
                                type="text"
                                disabled={!canMutate}
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="e.g. Annual Platform Proposal"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                PO Number
                            </label>
                            <input
                                type="text"
                                disabled={!canMutate}
                                value={poNumber}
                                onChange={(e) => setPoNumber(e.target.value)}
                                placeholder="PO-2026-001"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Reference
                            </label>
                            <input
                                type="text"
                                disabled={!canMutate}
                                value={reference}
                                onChange={(e) => setReference(e.target.value)}
                                placeholder="RFP / Contract ref"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Company
                            </label>
                            <select
                                disabled={!canMutate}
                                value={companyId}
                                onChange={(e) => setCompanyId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                            >
                                <option value="">None</option>
                                {companies.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Contact
                            </label>
                            <select
                                disabled={!canMutate}
                                value={contactId}
                                onChange={(e) => setContactId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                            >
                                <option value="">None</option>
                                {contacts.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Linked Deal
                            </label>
                            <select
                                disabled={!canMutate}
                                value={dealId}
                                onChange={(e) => setDealId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                            >
                                <option value="">None</option>
                                {deals.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.title}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Issue Date
                            </label>
                            <input
                                type="date"
                                disabled={!canMutate}
                                value={issueDate}
                                onChange={(e) => setIssueDate(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Valid Until
                            </label>
                            <input
                                type="date"
                                disabled={!canMutate}
                                value={validUntil}
                                onChange={(e) => setValidUntil(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Currency
                            </label>
                            <input
                                type="text"
                                maxLength={3}
                                disabled={!canMutate}
                                value={currency}
                                onChange={(e) =>
                                    setCurrency(e.target.value.toUpperCase())
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Tax (%)
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                max="100"
                                disabled={!canMutate}
                                value={taxRate}
                                onChange={(e) => setTaxRate(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Discount
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                disabled={!canMutate}
                                value={discount}
                                onChange={(e) => setDiscount(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                            />
                        </div>
                    </div>

                    <LineItemEditor
                        items={lineItems}
                        onChange={setLineItems}
                        currency={currency}
                        taxRate={taxRate}
                        discount={discount}
                        readOnly={!canMutate}
                        products={products}
                    />

                    <RequestedPaymentSection
                        preferredMethod={preferredMethod}
                        paymentGatewayId={paymentGatewayId}
                        requestedMethods={requestedMethods}
                        paymentInstructions={paymentInstructions}
                        termsConditions={termsConditions}
                        paymentGateways={paymentGateways}
                        readOnly={!canMutate}
                        onPreferredChange={(method, gwId) => {
                            setPreferredMethod(method);
                            setPaymentGatewayId(gwId);
                        }}
                        onToggleRequestedMethod={toggleRequestedMethod}
                        onPaymentInstructionsChange={setPaymentInstructions}
                        onTermsConditionsChange={setTermsConditions}
                    />

                    <div>
                        <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Internal / Additional Notes
                        </label>
                        <textarea
                            rows={3}
                            disabled={!canMutate}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                        />
                    </div>
                </form>
                    )}
                </div>

                {/* Sidebar details */}
                <div className="space-y-4">
                    <div className="polaris-card p-5">
                        <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Quote Summary
                        </h3>
                        <dl className="mt-4 space-y-2.5 text-[14px]">
                            <div className="flex justify-between">
                                <dt className="text-[var(--crm-text-muted)]">Number</dt>
                                <dd className="font-semibold text-[var(--crm-text)]">
                                    {quote.number}
                                </dd>
                            </div>
                            {quote.po_number && (
                                <div className="flex justify-between">
                                    <dt className="text-[var(--crm-text-muted)]">
                                        PO Number
                                    </dt>
                                    <dd className="font-medium text-[var(--crm-text)]">
                                        {quote.po_number}
                                    </dd>
                                </div>
                            )}
                            {quote.reference && (
                                <div className="flex justify-between">
                                    <dt className="text-[var(--crm-text-muted)]">
                                        Reference
                                    </dt>
                                    <dd className="text-[var(--crm-text)]">
                                        {quote.reference}
                                    </dd>
                                </div>
                            )}
                            <div className="flex justify-between">
                                <dt className="text-[var(--crm-text-muted)]">Issued</dt>
                                <dd className="text-[var(--crm-text)]">
                                    {formatShortDate(quote.issue_date)}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-[var(--crm-text-muted)]">Valid Until</dt>
                                <dd className="text-[var(--crm-text)]">
                                    {formatShortDate(quote.valid_until)}
                                </dd>
                            </div>
                            <div className="flex justify-between border-t border-[var(--crm-border)] pt-2.5">
                                <dt className="font-medium text-[var(--crm-text)]">
                                    Total
                                </dt>
                                <dd className="text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                                    {formatMoney(quote.total, quote.currency)}
                                </dd>
                            </div>
                        </dl>
                    </div>

                    {(quote.preferred_payment_method ||
                        quote.payment_gateway ||
                        (quote.requested_payment_methods &&
                            quote.requested_payment_methods.length > 0) ||
                        quote.payment_instructions ||
                        quote.terms_conditions) && (
                        <div className="polaris-card space-y-3 p-5">
                            <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Payment &amp; Terms
                            </h3>
                            {(quote.preferred_payment_method ||
                                quote.payment_gateway) && (
                                <div>
                                    <div className="text-[12px] text-[var(--crm-text-muted)]">
                                        Requested Payment Method
                                    </div>
                                    <div className="mt-1">
                                        <RequestedPaymentBadge
                                            method={
                                                quote.preferred_payment_method
                                            }
                                            gateway={quote.payment_gateway}
                                            size="md"
                                        />
                                    </div>
                                </div>
                            )}
                            {quote.requested_payment_methods &&
                                quote.requested_payment_methods.length > 0 && (
                                    <div>
                                        <div className="text-[12px] text-[var(--crm-text-muted)]">
                                            Accepted Methods
                                        </div>
                                        <div className="mt-1 flex flex-wrap gap-1">
                                            {quote.requested_payment_methods.map(
                                                (m) => (
                                                    <span
                                                        key={m}
                                                        className="rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text)]"
                                                    >
                                                        {formatRequestedPaymentMethodLabel(
                                                            m,
                                                        )}
                                                    </span>
                                                ),
                                            )}
                                        </div>
                                    </div>
                                )}
                            {quote.payment_instructions && (
                                <div>
                                    <div className="text-[12px] text-[var(--crm-text-muted)]">
                                        Payment Instructions
                                    </div>
                                    <p className="mt-1 whitespace-pre-line text-[13px] text-[var(--crm-text)]">
                                        {quote.payment_instructions}
                                    </p>
                                </div>
                            )}
                            {quote.terms_conditions && (
                                <div>
                                    <div className="text-[12px] text-[var(--crm-text-muted)]">
                                        Terms &amp; Conditions
                                    </div>
                                    <p className="mt-1 whitespace-pre-line text-[13px] text-[var(--crm-text)]">
                                        {quote.terms_conditions}
                                    </p>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="polaris-card p-5">
                        <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Converted Invoices
                        </h3>
                        {!quote.invoices || quote.invoices.length === 0 ? (
                            <p className="mt-3 text-[13px] text-[var(--crm-text-muted)]">
                                Not yet converted to an invoice.
                            </p>
                        ) : (
                            <ul className="mt-3 space-y-2">
                                {quote.invoices.map((inv) => (
                                    <li key={inv.id}>
                                        <Link
                                            href={`/invoices/${inv.id}`}
                                            className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-2 text-[14px] transition hover:border-[var(--crm-accent)]"
                                        >
                                            <span className="inline-flex items-center gap-2 font-semibold text-[var(--crm-accent)]">
                                                <FileCheck className="h-3.5 w-3.5" />
                                                {inv.number}
                                            </span>
                                            <InvoiceStatusBadge
                                                status={inv.status as InvoiceStatus}
                                            />
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                    <div className="polaris-card p-5">
                        <PortalDocumentComments
                            comments={quote.portal_comments ?? []}
                            postUrl={`/quotes/${quote.id}/comments`}
                            canComment={canMutate}
                            title="Client Portal Comments"
                            emptyText="No client or team comments on this quote yet."
                        />
                    </div>
                </div>
            </div>

            <Modal
                open={deleteOpen}
                onClose={() => setDeleteOpen(false)}
                title="Delete Quote"
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setDeleteOpen(false)}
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
                    Delete quote{' '}
                    <span className="font-semibold text-[var(--crm-text)]">
                        {quote.number}
                    </span>
                    ? This cannot be undone.
                </p>
            </Modal>
        </AppLayout>
    );
}
