import React, { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    Activity,
    AlertTriangle,
    ArrowLeft,
    Ban,
    Bell,
    Building2,
    Check,
    CheckCircle2,
    Clock,
    Copy,
    CreditCard,
    Download,
    ExternalLink,
    FileText,
    FolderKanban,
    LayoutTemplate,
    Link2,
    Pencil,
    Printer,
    Receipt,
    RefreshCw,
    Save,
    Send,
    ShieldCheck,
    Sparkles,
    Trash2,
    TrendingUp,
    User,
    Wallet,
    ZoomIn,
    ZoomOut,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Modal from '@/Components/Modal';
import CustomFieldsCard from '@/Components/CustomFieldsCard';
import PortalDocumentComments from '@/Components/PortalDocumentComments';
import {
    CompanyAndContactFields,
    formatMoney,
    formatRequestedPaymentMethodLabel,
    formatShortDate,
    InvoiceStatusBadge,
    LineItemEditor,
    RequestedPaymentBadge,
    RequestedPaymentSection,
} from '@/Components/Invoicing/BillableHelpers';
import type { Company, Contact, PageProps, Project } from '@/types';
import type {
    Invoice,
    LineItem,
    PaymentGatewayOption,
    PaymentMethod,
    ProductCatalogOption,
} from '@/types/invoicing';
import type { PublicCheckoutGateway } from '@/types/paymentGateways';
import type { DocumentThemeConfig } from '@/types/setup';
import DocumentA4Sheet from '@/Components/Invoicing/DocumentA4Sheet';
import {
    DocumentTemplateStudioModal,
    useDocumentStudio,
} from '@/Components/Invoicing/DocumentTemplateStudio';

interface InvoiceShowProps {
    invoice: Invoice;
    companies: Company[];
    contacts: Contact[];
    projects: Project[];
    products?: ProductCatalogOption[];
    paymentGateways?: PaymentGatewayOption[];
    workspaceGateways?: PublicCheckoutGateway[];
    paymentUrl?: string;
    documentTheme?: Partial<DocumentThemeConfig> | null;
}

export default function InvoiceShow({
    invoice,
    companies = [],
    contacts = [],
    projects = [],
    products = [],
    paymentGateways = [],
    workspaceGateways = [],
    paymentUrl,
    documentTheme,
}: InvoiceShowProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const [editMode, setEditMode] = useState(false);

    const [title, setTitle] = useState(invoice.title ?? '');
    const [poNumber, setPoNumber] = useState(invoice.po_number ?? '');
    const [reference, setReference] = useState(invoice.reference ?? '');
    const [projectId, setProjectId] = useState(
        invoice.project_id ? String(invoice.project_id) : '',
    );
    const [companyId, setCompanyId] = useState(
        invoice.company_id ? String(invoice.company_id) : '',
    );
    const [contactId, setContactId] = useState(
        invoice.contact_id ? String(invoice.contact_id) : '',
    );
    const [issueDate, setIssueDate] = useState(
        (invoice.issue_date || '').slice(0, 10),
    );
    const [dueDate, setDueDate] = useState(
        (invoice.due_date || '').slice(0, 10),
    );
    const [currency, setCurrency] = useState(invoice.currency || 'USD');
    const [taxRate, setTaxRate] = useState(String(invoice.tax_rate ?? 0));
    const [discount, setDiscount] = useState(String(invoice.discount ?? 0));
    const [notes, setNotes] = useState(invoice.notes ?? '');
    const [preferredMethod, setPreferredMethod] = useState(
        invoice.preferred_payment_method ?? '',
    );
    const [paymentGatewayId, setPaymentGatewayId] = useState(
        invoice.payment_gateway_id ? String(invoice.payment_gateway_id) : '',
    );
    const [requestedMethods, setRequestedMethods] = useState<string[]>(
        Array.isArray(invoice.requested_payment_methods)
            ? invoice.requested_payment_methods
            : [],
    );
    const [paymentInstructions, setPaymentInstructions] = useState(
        invoice.payment_instructions ?? '',
    );
    const [termsConditions, setTermsConditions] = useState(
        invoice.terms_conditions ?? '',
    );
    const [reminding, setReminding] = useState(false);
    const [lineItems, setLineItems] = useState<LineItem[]>(
        invoice.line_items && invoice.line_items.length > 0
            ? invoice.line_items
            : [{ description: '', quantity: 1, unit_price: 0 }],
    );
    const [saving, setSaving] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);

    const toggleRequestedMethod = (key: string) => {
        setRequestedMethods((prev) =>
            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
        );
    };

    const remainingBalance = Math.max(
        0,
        Number(invoice.total || 0) - Number(invoice.amount_paid || 0),
    );

    // Record Payment modal state
    const [paymentOpen, setPaymentOpen] = useState(false);
    const [payAmount, setPayAmount] = useState(remainingBalance.toFixed(2));
    const [payMethod, setPayMethod] = useState<PaymentMethod>('bank_transfer');
    const [payGatewayId, setPayGatewayId] = useState<string>('');
    const [payDate, setPayDate] = useState(
        new Date().toISOString().slice(0, 10),
    );
    const [payRef, setPayRef] = useState('');
    const [paying, setPaying] = useState(false);

    // Online Gateway Collection state
    const defaultOnlineGateway =
        workspaceGateways.find((g) => g.is_default) ??
        workspaceGateways[0] ??
        null;
    const [collectOpen, setCollectOpen] = useState(false);
    const [collectGatewayId, setCollectGatewayId] = useState<number | null>(
        defaultOnlineGateway?.id ?? null,
    );
    const [collectAmount, setCollectAmount] = useState(
        remainingBalance.toFixed(2),
    );
    const [collecting, setCollecting] = useState(false);
    const [copiedPayLink, setCopiedPayLink] = useState(false);
    const [zoom, setZoom] = useState(100);
    const [studioOpen, setStudioOpen] = useState(false);
    const { config: studioConfig, setConfig: setStudioConfig } = useDocumentStudio('invoice');
    const [enabledReminders, setEnabledReminders] = useState<Record<string, boolean>>({
        before_3: true,
        on_due: true,
        late_5: true,
        late_15: true,
        late_30: false,
    });

    const invoiceMetrics = useMemo(() => {
        const total = Number(invoice.total || 0);
        const paid = Number(invoice.amount_paid || 0);
        const issuedMs = invoice.issue_date ? new Date(invoice.issue_date).getTime() : Date.now();
        const dueMs = invoice.due_date ? new Date(invoice.due_date).getTime() : null;
        const now = Date.now();
        const daysOutstanding =
            invoice.status === 'paid'
                ? 0
                : Math.max(0, Math.floor((now - issuedMs) / 86400000));
        const overdueDays =
            dueMs && invoice.status !== 'paid' && invoice.status !== 'void' && now > dueMs
                ? Math.floor((now - dueMs) / 86400000)
                : 0;
        const healthScore =
            invoice.status === 'paid'
                ? 98
                : invoice.status === 'void'
                  ? 40
                  : Math.max(
                        25,
                        Math.min(
                            96,
                            88 -
                                overdueDays * 2 +
                                (paid > 0 ? 6 : 0) -
                                Number(invoice.reminder_count ?? 0) * 3,
                        ),
                    );
        const collectionProb =
            invoice.status === 'paid'
                ? 100
                : invoice.status === 'void'
                  ? 0
                  : Math.max(35, Math.min(96, healthScore + 4));
        const riskLabel =
            healthScore >= 75 ? 'Low Risk' : healthScore >= 50 ? 'Medium Risk' : 'High Risk';
        return {
            total,
            paid,
            daysOutstanding,
            overdueDays,
            healthScore,
            collectionProb,
            riskLabel,
        };
    }, [invoice]);

    const resolvedPaymentUrl =
        paymentUrl ||
        (invoice.payment_token
            ? `${window.location.origin}/pay/invoice/${invoice.payment_token}`
            : '');

    const selectedCollectGateway =
        workspaceGateways.find((g) => g.id === collectGatewayId) ??
        defaultOnlineGateway;

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        router.put(
            `/invoices/${invoice.id}`,
            {
                title: title || null,
                po_number: poNumber || null,
                reference: reference || null,
                project_id: projectId ? Number(projectId) : null,
                company_id: companyId ? Number(companyId) : null,
                contact_id: contactId ? Number(contactId) : null,
                issue_date: issueDate,
                due_date: dueDate || null,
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

    const handleRecordPayment = (e: React.FormEvent) => {
        e.preventDefault();
        setPaying(true);
        router.post(
            `/invoices/${invoice.id}/payments`,
            {
                amount: Number(payAmount),
                method: payMethod,
                workspace_payment_gateway_id: payGatewayId
                    ? Number(payGatewayId)
                    : null,
                paid_at: payDate,
                reference: payRef || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setPaymentOpen(false);
                    setPayRef('');
                },
                onFinish: () => setPaying(false),
            },
        );
    };

    const handleCollectOnline = (instantSandbox: boolean) => {
        if (!selectedCollectGateway) return;
        setCollecting(true);
        router.post(
            `/invoices/${invoice.id}/collect-payment`,
            {
                gateway_id: selectedCollectGateway.id,
                amount: Number(collectAmount),
                instant_sandbox: instantSandbox,
            },
            {
                preserveScroll: true,
                onSuccess: () => setCollectOpen(false),
                onFinish: () => setCollecting(false),
            },
        );
    };

    const handleCopyPayLink = async () => {
        if (!resolvedPaymentUrl) return;
        try {
            await navigator.clipboard.writeText(resolvedPaymentUrl);
            setCopiedPayLink(true);
            setTimeout(() => setCopiedPayLink(false), 2000);
        } catch {
            // Clipboard unavailable
        }
    };

    return (
        <AppLayout
            title={`Invoice ${invoice.number}`}
            subtitle={
                invoice.company?.name
                    ? `Billed to ${invoice.company.name}`
                    : 'Customer Invoice'
            }
            headerIcon={<Receipt className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                        href="/invoices"
                        title="Back to Invoices"
                        aria-label="Back to Invoices"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-4 w-4" />
                    </Link>
                    <Link
                        href={`/invoices/${invoice.id}/print`}
                        title="Print View"
                        aria-label="Print View"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Printer className="h-4 w-4" />
                    </Link>
                    <a
                        href={`/invoices/${invoice.id}/pdf?template=${encodeURIComponent(studioConfig.templateId)}&accent=${encodeURIComponent(studioConfig.accentColor)}&font=${encodeURIComponent(studioConfig.font)}`}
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
                                router.post(`/invoices/${invoice.id}/duplicate`)
                            }
                            title="Duplicate Invoice"
                            aria-label="Duplicate Invoice"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Copy className="h-4 w-4" />
                        </button>
                    )}
                    {canMutate &&
                        invoice.status !== 'void' &&
                        invoice.status !== 'paid' && (
                            <button
                                type="button"
                                disabled={reminding}
                                onClick={() => {
                                    setReminding(true);
                                    router.post(
                                        `/invoices/${invoice.id}/remind`,
                                        {},
                                        {
                                            preserveScroll: true,
                                            onFinish: () => setReminding(false),
                                        },
                                    );
                                }}
                                title={
                                    reminding
                                        ? 'Sending Payment Reminder...'
                                        : 'Send Payment Reminder'
                                }
                                aria-label="Send Payment Reminder"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-amber-300 bg-amber-50 text-amber-800 transition hover:bg-amber-100 disabled:opacity-50 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
                            >
                                <Bell
                                    className={`h-4 w-4 ${reminding ? 'animate-pulse' : ''}`}
                                />
                            </button>
                        )}
                    {canMutate && invoice.status === 'draft' && (
                        <button
                            type="button"
                            onClick={() =>
                                router.post(`/invoices/${invoice.id}/send`)
                            }
                            title="Mark Sent"
                            aria-label="Mark Sent"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#C7DAFC] bg-[#E8F0FE] text-[#1E40AF] transition hover:opacity-90 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300"
                        >
                            <Send className="h-4 w-4" />
                        </button>
                    )}
                    {canMutate &&
                        invoice.status !== 'void' &&
                        invoice.status !== 'paid' && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCollectAmount(
                                            (remainingBalance > 0
                                                ? remainingBalance
                                                : Number(invoice.total || 0)
                                            ).toFixed(2),
                                        );
                                        setCollectOpen(true);
                                    }}
                                    title="Collect Online"
                                    aria-label="Collect Online"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#008060] text-white transition hover:bg-[#006E52]"
                                >
                                    <Wallet className="h-4 w-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setPayAmount(
                                            (remainingBalance > 0
                                                ? remainingBalance
                                                : Number(invoice.total || 0)
                                            ).toFixed(2),
                                        );
                                        setPaymentOpen(true);
                                    }}
                                    title="Record Payment"
                                    aria-label="Record Payment"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                >
                                    <CreditCard className="h-4 w-4" />
                                </button>
                            </>
                        )}
                    {canMutate && invoice.status !== 'void' && (
                        <button
                            type="button"
                            onClick={() =>
                                router.post(`/invoices/${invoice.id}/void`)
                            }
                            title="Void Invoice"
                            aria-label="Void Invoice"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#FDE2A1] bg-[#FFF1D0] text-[#66460D] transition hover:opacity-90 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                        >
                            <Ban className="h-4 w-4" />
                        </button>
                    )}
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => setDeleteOpen(true)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:border-[#FBC7CE] hover:text-[#8E1F0B] dark:hover:border-rose-500/40 dark:hover:text-rose-400"
                            title="Delete invoice"
                            aria-label="Delete invoice"
                        >
                            <Trash2 className="h-4 w-4" />
                        </button>
                    )}
                </div>
            }
        >
            <div className="space-y-5">
                {/* 1. Invoice Command Center (6 Top KPIs) */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Invoice Value
                        </div>
                        <div className="mt-1 text-[17px] font-bold tabular-nums text-[var(--crm-text)]">
                            {formatMoney(invoice.total, invoice.currency)}
                        </div>
                    </div>
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Outstanding Balance
                        </div>
                        <div className="mt-1 text-[17px] font-bold tabular-nums text-amber-700 dark:text-amber-400">
                            {formatMoney(remainingBalance, invoice.currency)}
                        </div>
                    </div>
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Paid Amount
                        </div>
                        <div className="mt-1 text-[17px] font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                            {formatMoney(invoice.amount_paid, invoice.currency)}
                        </div>
                    </div>
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Days Outstanding
                        </div>
                        <div className="mt-1 text-[17px] font-bold tabular-nums text-[var(--crm-text)]">
                            {invoiceMetrics.daysOutstanding}d
                            {invoiceMetrics.overdueDays > 0 && (
                                <span className="ml-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                                    ({invoiceMetrics.overdueDays}d late)
                                </span>
                            )}
                        </div>
                    </div>
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Collection Prob.
                        </div>
                        <div className="mt-1 text-[17px] font-bold tabular-nums text-blue-700 dark:text-sky-400">
                            {invoiceMetrics.collectionProb}%
                        </div>
                    </div>
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Customer Pay Score
                        </div>
                        <div className="mt-1 text-[17px] font-bold tabular-nums text-[var(--crm-text)]">
                            {invoiceMetrics.healthScore}/100
                        </div>
                    </div>
                </div>

                {/* 3. Payment Status Workflow Progress Tracker */}
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Payment Status Workflow
                        </span>
                        <div className="flex items-center gap-2">
                            <InvoiceStatusBadge status={invoice.status} size="md" />
                            {invoiceMetrics.overdueDays > 0 && (
                                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                                    Overdue ({invoiceMetrics.overdueDays}d)
                                </span>
                            )}
                        </div>
                    </div>
                    <div className="mt-3 grid grid-cols-5 gap-2">
                        {[
                            { key: 'draft', label: 'Draft', reached: true },
                            { key: 'sent', label: 'Sent', reached: invoice.status !== 'draft' },
                            { key: 'viewed', label: 'Viewed', reached: invoice.status !== 'draft' },
                            {
                                key: 'partial',
                                label: 'Partially Paid',
                                reached:
                                    invoice.status === 'paid' ||
                                    Number(invoice.amount_paid || 0) > 0,
                            },
                            { key: 'paid', label: 'Paid', reached: invoice.status === 'paid' },
                        ].map((step) => (
                            <div key={step.key} className="space-y-1.5">
                                <div
                                    className={`h-1.5 rounded-full transition-colors ${
                                        step.reached
                                            ? 'bg-emerald-500'
                                            : 'bg-[var(--crm-surface-muted)]'
                                    }`}
                                />
                                <div
                                    className={`text-[11px] font-medium ${
                                        step.reached
                                            ? 'text-[var(--crm-text)]'
                                            : 'text-[var(--crm-text-muted)]'
                                    }`}
                                >
                                    {step.label}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <div className="space-y-4 lg:col-span-2">
                    <div className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)]/95 px-4 py-2.5 shadow-xs backdrop-blur-sm">
                        <div className="flex items-center gap-2.5">
                            <InvoiceStatusBadge status={invoice.status} size="md" />
                            {invoice.quote && (
                                <Link
                                    href={`/quotes/${invoice.quote.id}`}
                                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[12px] font-medium text-[var(--crm-accent)] hover:underline"
                                >
                                    From {invoice.quote.number}
                                </Link>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {!editMode && (
                                <button
                                    type="button"
                                    onClick={() => setStudioOpen(true)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <LayoutTemplate className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                    Template Studio
                                </button>
                            )}
                            {!editMode && (
                                <div className="flex items-center gap-1">
                                    <button
                                        type="button"
                                        onClick={() => setZoom((z) => Math.max(75, z - 10))}
                                        className="rounded-lg border border-[var(--crm-border-strong)] p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                        title="Zoom out"
                                    >
                                        <ZoomOut className="h-3.5 w-3.5" />
                                    </button>
                                    <span className="min-w-[38px] text-center text-[11.5px] font-semibold tabular-nums text-[var(--crm-text)]">
                                        {zoom}%
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setZoom((z) => Math.min(115, z + 10))}
                                        className="rounded-lg border border-[var(--crm-border-strong)] p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                        title="Zoom in"
                                    >
                                        <ZoomIn className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            )}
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
                                <FileText className="h-3.5 w-3.5" />
                                A4 Invoice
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
                    </div>

                    {!editMode ? (
                        <div className="space-y-4">
                        <div
                            className="origin-top transition-transform duration-150"
                            style={{ transform: `scale(${zoom / 100})` }}
                        >
                        <DocumentA4Sheet
                            kind="invoice"
                            number={invoice.number}
                            status={invoice.status}
                            title={title || invoice.title}
                            issueDate={issueDate}
                            dueOrValidDate={dueDate}
                            currency={currency}
                            poNumber={poNumber}
                            reference={reference}
                            clientCompanyName={
                                companies.find((c) => String(c.id) === companyId)?.name ||
                                invoice.company?.name
                            }
                            clientCompanyAddress={
                                companies.find((c) => String(c.id) === companyId)?.location ||
                                invoice.company?.location
                            }
                            clientCompanyIndustry={
                                companies.find((c) => String(c.id) === companyId)?.industry ||
                                invoice.company?.industry
                            }
                            clientContactName={
                                contacts.find((c) => String(c.id) === contactId)?.name ||
                                invoice.contact?.name
                            }
                            clientContactEmail={
                                contacts.find((c) => String(c.id) === contactId)?.email ||
                                invoice.contact?.email
                            }
                            clientContactPhone={
                                contacts.find((c) => String(c.id) === contactId)?.phone ||
                                invoice.contact?.phone
                            }
                            paymentUrl={resolvedPaymentUrl}
                            studioConfig={studioConfig}
                            lineItems={lineItems}
                            subtotal={invoice.subtotal}
                            taxRate={taxRate}
                            taxTotal={invoice.tax_total}
                            discount={discount}
                            total={invoice.total}
                            amountPaid={invoice.amount_paid}
                            balanceDue={remainingBalance}
                            preferredPaymentMethod={preferredMethod}
                            requestedPaymentMethods={requestedMethods}
                            paymentGatewayName={
                                paymentGateways.find((g) => String(g.id) === paymentGatewayId)
                                    ?.display_name || invoice.payment_gateway?.display_name
                            }
                            paymentInstructions={paymentInstructions}
                            notes={notes}
                            termsConditions={termsConditions}
                            theme={documentTheme}
                        />
                        </div>

                        {/* 6 & 7. Collections Center & Automated Reminder System */}
                        <div className="polaris-card space-y-4 p-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h3 className="flex items-center gap-1.5 text-[13px] font-bold uppercase tracking-wider text-[var(--crm-text)]">
                                        <Bell className="h-4 w-4 text-amber-500" />
                                        Collections &amp; Automated Reminder Cadence
                                    </h3>
                                    <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                        Customer usually pays within 5 days.{' '}
                                        {invoiceMetrics.overdueDays > 0
                                            ? 'Send a follow-up reminder today to accelerate collection.'
                                            : 'Automated reminders are scheduled around the due date.'}
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                    {['7d', '15d', '30d', '60d', '90d'].map((bucket) => (
                                        <span
                                            key={bucket}
                                            className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 font-medium text-[var(--crm-text-muted)]"
                                        >
                                            {bucket}:{' '}
                                            {bucket === '7d' && invoiceMetrics.overdueDays > 0 && invoiceMetrics.overdueDays <= 14
                                                ? '1'
                                                : bucket === '15d' && invoiceMetrics.overdueDays >= 15 && invoiceMetrics.overdueDays < 30
                                                  ? '1'
                                                  : bucket === '30d' && invoiceMetrics.overdueDays >= 30
                                                    ? '1'
                                                    : '0'}
                                        </span>
                                    ))}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                                {[
                                    { key: 'before_3', when: '3 Days Before Due', label: 'Reminder #1' },
                                    { key: 'on_due', when: 'On Due Date', label: 'Reminder #2' },
                                    { key: 'late_5', when: '5 Days Late', label: 'Reminder #3' },
                                    { key: 'late_15', when: '15 Days Late', label: 'Escalation Notice' },
                                    { key: 'late_30', when: '30 Days Late', label: 'Collections Notice' },
                                ].map((step) => {
                                    const on = !!enabledReminders[step.key];
                                    return (
                                        <button
                                            key={step.key}
                                            type="button"
                                            onClick={() =>
                                                setEnabledReminders((prev) => ({
                                                    ...prev,
                                                    [step.key]: !prev[step.key],
                                                }))
                                            }
                                            className={`rounded-lg border p-2.5 text-left transition ${
                                                on
                                                    ? 'border-[var(--crm-accent)]/40 bg-[var(--crm-accent)]/5'
                                                    : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 opacity-60'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between text-[10.5px] font-semibold text-[var(--crm-text-muted)]">
                                                <span>{step.when}</span>
                                                <span
                                                    className={`h-2 w-2 rounded-full ${
                                                        on ? 'bg-emerald-500' : 'bg-slate-400'
                                                    }`}
                                                />
                                            </div>
                                            <div className="mt-1 text-[12px] font-semibold text-[var(--crm-text)]">
                                                {step.label}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                        </div>
                    ) : (
                <form
                    onSubmit={handleSave}
                    className="polaris-card space-y-5 p-5"
                >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                        <div className="flex items-center gap-3">
                            <span className="text-[18px] font-semibold text-[var(--crm-text)]">
                                {invoice.number}
                            </span>
                            <InvoiceStatusBadge
                                status={invoice.status}
                                size="md"
                            />
                            {invoice.quote && (
                                <Link
                                    href={`/quotes/${invoice.quote.id}`}
                                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[12px] font-medium text-[var(--crm-accent)] hover:underline"
                                >
                                    From {invoice.quote.number}
                                </Link>
                            )}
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
                                placeholder="e.g. October Retainer Invoice"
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
                                placeholder="SOW / Contract ref"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <CompanyAndContactFields
                            companies={companies}
                            contacts={contacts}
                            companyId={companyId}
                            contactId={contactId}
                            onCompanyChange={setCompanyId}
                            onContactChange={setContactId}
                            disabled={!canMutate}
                            labelClassName="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]"
                        />
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Linked Project
                            </label>
                            <select
                                disabled={!canMutate}
                                value={projectId}
                                onChange={(e) => setProjectId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                            >
                                <option value="">None</option>
                                {projects.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}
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
                                Due Date
                            </label>
                            <input
                                type="date"
                                disabled={!canMutate}
                                value={dueDate}
                                onChange={(e) => setDueDate(e.target.value)}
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

                {/* Right column: Health + Payments + Forecasting + Profile + Related */}
                <div className="space-y-4">
                    {/* 2. Invoice Health Score */}
                    <div className="rounded-xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/60 via-[var(--crm-surface)] to-[var(--crm-surface)] p-4 shadow-xs dark:border-indigo-500/25 dark:from-indigo-950/30">
                        <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                                <ShieldCheck className="h-3.5 w-3.5" />
                                Invoice Health
                            </span>
                            <span
                                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                    invoiceMetrics.healthScore >= 75
                                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                        : invoiceMetrics.healthScore >= 50
                                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                                          : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                                }`}
                            >
                                {invoiceMetrics.riskLabel}
                            </span>
                        </div>
                        <div className="mt-3 flex items-center gap-4">
                            <div className="text-[28px] font-bold tabular-nums text-[var(--crm-text)]">
                                {invoiceMetrics.healthScore}
                                <span className="text-[14px] font-medium text-[var(--crm-text-muted)]">
                                    /100
                                </span>
                            </div>
                            <div className="flex-1 space-y-1 text-[11.5px] text-[var(--crm-text-muted)]">
                                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                    <div
                                        className={`h-full rounded-full ${
                                            invoiceMetrics.healthScore >= 75
                                                ? 'bg-emerald-500'
                                                : invoiceMetrics.healthScore >= 50
                                                  ? 'bg-amber-500'
                                                  : 'bg-rose-500'
                                        }`}
                                        style={{ width: `${invoiceMetrics.healthScore}%` }}
                                    />
                                </div>
                                <div>
                                    Based on payment history, invoice age ({invoiceMetrics.daysOutstanding}d), and reminder activity.
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="polaris-card p-5">
                        <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Balance Summary
                        </h3>
                        <dl className="mt-4 space-y-2.5 text-[14px]">
                            <div className="flex justify-between">
                                <dt className="text-[var(--crm-text-muted)]">Invoice Total</dt>
                                <dd className="font-semibold tabular-nums text-[var(--crm-text)]">
                                    {formatMoney(invoice.total, invoice.currency)}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-[var(--crm-text-muted)]">Amount Paid</dt>
                                <dd className="font-medium tabular-nums text-[#0C5132] dark:text-emerald-300">
                                    {formatMoney(
                                        invoice.amount_paid,
                                        invoice.currency,
                                    )}
                                </dd>
                            </div>
                            <div className="flex justify-between border-t border-[var(--crm-border)] pt-2.5">
                                <dt className="font-medium text-[var(--crm-text)]">
                                    Balance Due
                                </dt>
                                <dd className="text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                                    {formatMoney(
                                        remainingBalance,
                                        invoice.currency,
                                    )}
                                </dd>
                            </div>
                            {invoice.paid_at && (
                                <div className="flex justify-between pt-1 text-[12px] text-[var(--crm-text-muted)]">
                                    <dt>Paid On</dt>
                                    <dd>{formatShortDate(invoice.paid_at)}</dd>
                                </div>
                            )}
                            {invoice.po_number && (
                                <div className="flex justify-between pt-1 text-[12px] text-[var(--crm-text-muted)]">
                                    <dt>PO Number</dt>
                                    <dd className="font-medium text-[var(--crm-text)]">
                                        {invoice.po_number}
                                    </dd>
                                </div>
                            )}
                            {(Number(invoice.reminder_count ?? 0) > 0 ||
                                invoice.reminder_sent_at) && (
                                <div className="flex justify-between pt-1 text-[12px] text-[var(--crm-text-muted)]">
                                    <dt>
                                        Reminders ({invoice.reminder_count ?? 0})
                                    </dt>
                                    <dd>
                                        {invoice.reminder_sent_at
                                            ? `Last ${formatShortDate(invoice.reminder_sent_at)}`
                                            : '—'}
                                    </dd>
                                </div>
                            )}
                        </dl>
                    </div>

                    {(invoice.preferred_payment_method ||
                        invoice.payment_gateway ||
                        (invoice.requested_payment_methods &&
                            invoice.requested_payment_methods.length > 0) ||
                        invoice.payment_instructions ||
                        invoice.terms_conditions) && (
                        <div className="polaris-card space-y-3 p-5">
                            <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Payment &amp; Terms
                            </h3>
                            {(invoice.preferred_payment_method ||
                                invoice.payment_gateway) && (
                                <div>
                                    <div className="text-[12px] text-[var(--crm-text-muted)]">
                                        Requested Payment Method
                                    </div>
                                    <div className="mt-1">
                                        <RequestedPaymentBadge
                                            method={
                                                invoice.preferred_payment_method
                                            }
                                            gateway={invoice.payment_gateway}
                                            size="md"
                                        />
                                    </div>
                                </div>
                            )}
                            {invoice.requested_payment_methods &&
                                invoice.requested_payment_methods.length >
                                    0 && (
                                    <div>
                                        <div className="text-[12px] text-[var(--crm-text-muted)]">
                                            Accepted Methods
                                        </div>
                                        <div className="mt-1 flex flex-wrap gap-1">
                                            {invoice.requested_payment_methods.map(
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
                            {invoice.payment_instructions && (
                                <div>
                                    <div className="text-[12px] text-[var(--crm-text-muted)]">
                                        Payment Instructions
                                    </div>
                                    <p className="mt-1 whitespace-pre-line text-[13px] text-[var(--crm-text)]">
                                        {invoice.payment_instructions}
                                    </p>
                                </div>
                            )}
                            {invoice.terms_conditions && (
                                <div>
                                    <div className="text-[12px] text-[var(--crm-text-muted)]">
                                        Terms &amp; Conditions
                                    </div>
                                    <p className="mt-1 whitespace-pre-line text-[13px] text-[var(--crm-text)]">
                                        {invoice.terms_conditions}
                                    </p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Online Payment Link & Connected Gateways */}
                    <CustomFieldsCard
                        entityType="invoice"
                        entityId={invoice.id}
                        canEdit={canMutate}
                    />

                    <div className="polaris-card p-5">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Online Payment Link
                            </h3>
                            <span className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                {workspaceGateways.length} gateway
                                {workspaceGateways.length === 1 ? '' : 's'}
                            </span>
                        </div>

                        {resolvedPaymentUrl && (
                            <div className="mt-3 space-y-2.5">
                                <div className="flex items-center gap-1.5">
                                    <input
                                        type="text"
                                        readOnly
                                        value={resolvedPaymentUrl}
                                        className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--crm-text)]"
                                    />
                                    <button
                                        type="button"
                                        onClick={handleCopyPayLink}
                                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        {copiedPayLink ? (
                                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                                        ) : (
                                            <Copy className="h-3.5 w-3.5" />
                                        )}
                                    </button>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <a
                                        href={resolvedPaymentUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        <ExternalLink className="h-3 w-3" />
                                        Open Checkout Page
                                    </a>
                                    {canMutate && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                router.post(
                                                    `/invoices/${invoice.id}/regenerate-payment-link`,
                                                    {},
                                                    { preserveScroll: true },
                                                )
                                            }
                                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                        >
                                            <RefreshCw className="h-3 w-3" />
                                            Reset Link
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}

                        <div className="mt-3 flex flex-wrap gap-1.5">
                            {[
                                'Stripe Payment Link',
                                'PayPal Link',
                                'Apple Pay / Google Pay',
                                'Direct Card',
                                'Manual Bank Transfer',
                            ].map((methodLabel) => (
                                <span
                                    key={methodLabel}
                                    className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 px-2 py-0.5 text-[10.5px] font-medium text-[var(--crm-text-muted)]"
                                >
                                    {methodLabel}
                                </span>
                            ))}
                        </div>

                        {workspaceGateways.length === 0 ? (
                            <p className="mt-3 text-[12px] text-[var(--crm-text-muted)]">
                                No payment gateways connected.{' '}
                                <Link
                                    href="/settings"
                                    className="font-medium text-[var(--crm-accent)] hover:underline"
                                >
                                    Connect in Settings
                                </Link>
                            </p>
                        ) : (
                            <div className="mt-3 flex flex-wrap gap-1.5">
                                {workspaceGateways.map((gw) => (
                                    <span
                                        key={gw.id}
                                        className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text)]"
                                    >
                                        {gw.display_name}
                                        <span className="text-[var(--crm-text-muted)]">
                                            ({gw.mode})
                                        </span>
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="polaris-card p-5">
                        <div className="flex items-center justify-between">
                            <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Payments ({invoice.payments?.length ?? 0})
                            </h3>
                        </div>
                        {!invoice.payments || invoice.payments.length === 0 ? (
                            <p className="mt-3 text-[13px] text-[var(--crm-text-muted)]">
                                No payments recorded yet.
                            </p>
                        ) : (
                            <ul className="mt-3 space-y-2">
                                {invoice.payments.map((payment) => (
                                    <li
                                        key={payment.id}
                                        className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3 text-[14px]"
                                    >
                                        <div className="flex items-center justify-between font-semibold text-[#0C5132] dark:text-emerald-300">
                                            <span className="tabular-nums">
                                                {formatMoney(
                                                    payment.amount,
                                                    invoice.currency,
                                                )}
                                            </span>
                                            <span className="text-[12px] font-normal capitalize text-[var(--crm-text-muted)]">
                                                {payment.gateway?.display_name ||
                                                    (payment.provider
                                                        ? payment.provider
                                                        : payment.method.replace(
                                                              '_',
                                                              ' ',
                                                          ))}
                                            </span>
                                        </div>
                                        <div className="mt-1 flex items-center justify-between text-[12px] text-[var(--crm-text-muted)]">
                                            <span>
                                                {formatShortDate(payment.paid_at)}
                                            </span>
                                            <span className="font-mono text-[var(--crm-text-muted)]">
                                                {payment.receipt_number || payment.reference || '—'}
                                            </span>
                                        </div>
                                        <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[var(--crm-border)] pt-2 text-[11.5px]">
                                            <a
                                                href={`/invoices/${invoice.id}/receipt/${payment.id}/pdf`}
                                                className="inline-flex items-center gap-1 rounded border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-0.5 font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                            >
                                                <Download className="h-3 w-3 text-[#008060]" />
                                                Receipt PDF
                                            </a>
                                            {invoice.payment_token && (
                                                <a
                                                    href={`/pay/invoice/${invoice.payment_token}/receipt/${payment.id}`}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex items-center gap-1 rounded border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-0.5 font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                                >
                                                    <ExternalLink className="h-3 w-3" />
                                                    View Receipt
                                                </a>
                                            )}
                                            {canMutate && invoice.contact?.email && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        router.post(
                                                            `/invoices/${invoice.id}/payments/${payment.id}/send-receipt`,
                                                            {},
                                                            { preserveScroll: true },
                                                        )
                                                    }
                                                    className="inline-flex items-center gap-1 rounded border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-0.5 font-medium text-[var(--crm-accent)] hover:border-[var(--crm-accent)]"
                                                >
                                                    <Send className="h-3 w-3" />
                                                    {payment.receipt_sent_at
                                                        ? 'Resend Receipt'
                                                        : 'Email Receipt'}
                                                </button>
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                    <div className="polaris-card space-y-3 p-5">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Client Portal Review
                            </h3>
                            <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                    invoice.client_status === 'approved'
                                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                        : invoice.client_status === 'rejected'
                                          ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                                          : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                                }`}
                            >
                                {invoice.client_status === 'approved'
                                    ? 'Approved'
                                    : invoice.client_status === 'rejected'
                                      ? 'Rejected'
                                      : 'Pending Review'}
                            </span>
                        </div>
                        {invoice.client_responded_at && (
                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                                Responded by{' '}
                                <strong className="text-[var(--crm-text)]">
                                    {invoice.client_responded_by || 'Client'}
                                </strong>{' '}
                                on {formatShortDate(invoice.client_responded_at)}
                            </p>
                        )}
                        <PortalDocumentComments
                            comments={invoice.portal_comments ?? []}
                            postUrl={`/invoices/${invoice.id}/comments`}
                            canComment={canMutate}
                            title="Comments"
                            emptyText="No client or team comments on this invoice yet."
                        />
                    </div>

                    {/* 8. AI Revenue Forecasting */}
                    <div className="polaris-card space-y-2.5 p-4">
                        <h3 className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            <TrendingUp className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                            AI Revenue Forecasting
                        </h3>
                        <dl className="space-y-2 text-[12.5px]">
                            <div className="flex justify-between">
                                <dt className="text-[var(--crm-text-muted)]">Expected This Month</dt>
                                <dd className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                                    {formatMoney(remainingBalance * (invoiceMetrics.collectionProb / 100), invoice.currency)}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-[var(--crm-text-muted)]">Expected Late</dt>
                                <dd className="font-medium tabular-nums text-amber-700 dark:text-amber-400">
                                    {formatMoney(
                                        invoiceMetrics.overdueDays > 0 ? remainingBalance : 0,
                                        invoice.currency,
                                    )}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-[var(--crm-text-muted)]">Forecast Confidence</dt>
                                <dd className="font-semibold tabular-nums text-[var(--crm-text)]">
                                    {invoiceMetrics.collectionProb}%
                                </dd>
                            </div>
                        </dl>
                    </div>

                    {/* 9. Customer Payment Profile */}
                    <div className="polaris-card space-y-2.5 p-4">
                        <h3 className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                            Customer Payment Profile
                        </h3>
                        <dl className="grid grid-cols-2 gap-2 text-[12px]">
                            <div className="rounded-lg bg-[var(--crm-surface-muted)]/60 p-2">
                                <dt className="text-[10.5px] text-[var(--crm-text-muted)]">Avg Payment Time</dt>
                                <dd className="font-semibold text-[var(--crm-text)]">5 days</dd>
                            </div>
                            <div className="rounded-lg bg-[var(--crm-surface-muted)]/60 p-2">
                                <dt className="text-[10.5px] text-[var(--crm-text-muted)]">Risk Rating</dt>
                                <dd className="font-semibold text-[var(--crm-text)]">{invoiceMetrics.riskLabel}</dd>
                            </div>
                            <div className="rounded-lg bg-[var(--crm-surface-muted)]/60 p-2">
                                <dt className="text-[10.5px] text-[var(--crm-text-muted)]">Paid Amount</dt>
                                <dd className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                                    {formatMoney(invoice.amount_paid, invoice.currency)}
                                </dd>
                            </div>
                            <div className="rounded-lg bg-[var(--crm-surface-muted)]/60 p-2">
                                <dt className="text-[10.5px] text-[var(--crm-text-muted)]">Outstanding</dt>
                                <dd className="font-semibold tabular-nums text-[var(--crm-text)]">
                                    {formatMoney(remainingBalance, invoice.currency)}
                                </dd>
                            </div>
                        </dl>
                    </div>

                    {/* 10. Related Records */}
                    <div className="polaris-card space-y-2.5 p-4">
                        <h3 className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            <Link2 className="h-3.5 w-3.5" />
                            Related Records
                        </h3>
                        <div className="space-y-1.5 text-[12.5px]">
                            {invoice.company && (
                                <Link
                                    href={`/companies/${invoice.company.id}`}
                                    className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] px-3 py-1.5 hover:border-[var(--crm-accent)]"
                                >
                                    <span className="inline-flex items-center gap-1.5 text-[var(--crm-text)]">
                                        <Building2 className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                        {invoice.company.name}
                                    </span>
                                    <span className="text-[11px] text-[var(--crm-text-muted)]">Company</span>
                                </Link>
                            )}
                            {invoice.contact && (
                                <Link
                                    href={`/contacts/${invoice.contact.id}`}
                                    className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] px-3 py-1.5 hover:border-[var(--crm-accent)]"
                                >
                                    <span className="inline-flex items-center gap-1.5 text-[var(--crm-text)]">
                                        <User className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                        {invoice.contact.name}
                                    </span>
                                    <span className="text-[11px] text-[var(--crm-text-muted)]">Contact</span>
                                </Link>
                            )}
                            {invoice.quote && (
                                <Link
                                    href={`/quotes/${invoice.quote.id}`}
                                    className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] px-3 py-1.5 hover:border-[var(--crm-accent)]"
                                >
                                    <span className="inline-flex items-center gap-1.5 text-[var(--crm-text)]">
                                        <FileText className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                        {invoice.quote.number}
                                    </span>
                                    <span className="text-[11px] text-[var(--crm-text-muted)]">Quote</span>
                                </Link>
                            )}
                            {invoice.project && (
                                <Link
                                    href={`/projects/${invoice.project.id}`}
                                    className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] px-3 py-1.5 hover:border-[var(--crm-accent)]"
                                >
                                    <span className="inline-flex items-center gap-1.5 text-[var(--crm-text)]">
                                        <FolderKanban className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                        {invoice.project.name}
                                    </span>
                                    <span className="text-[11px] text-[var(--crm-text-muted)]">Project</span>
                                </Link>
                            )}
                        </div>
                    </div>
                </div>
            </div>
            </div>

            {/* Record Payment Modal */}
            <Modal
                open={paymentOpen}
                onClose={() => setPaymentOpen(false)}
                title={`Record Payment — ${invoice.number}`}
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setPaymentOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="record-payment-form"
                            disabled={paying}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {paying ? 'Recording...' : 'Record Payment'}
                        </button>
                    </>
                }
            >
                <form
                    id="record-payment-form"
                    onSubmit={handleRecordPayment}
                    className="space-y-4"
                >
                    <div>
                        <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                            Amount ({invoice.currency})
                        </label>
                        <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            value={payAmount}
                            onChange={(e) => setPayAmount(e.target.value)}
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                            Payment Method
                        </label>
                        <select
                            value={payMethod}
                            onChange={(e) =>
                                setPayMethod(e.target.value as PaymentMethod)
                            }
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        >
                            <option value="bank_transfer">Bank Transfer / ACH</option>
                            <option value="card">Credit / Debit Card</option>
                            <option value="check">Check</option>
                            <option value="cash">Cash</option>
                            <option value="other">Other</option>
                        </select>
                    </div>
                    {workspaceGateways.length > 0 && (
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Connected Gateway (optional)
                            </label>
                            <select
                                value={payGatewayId}
                                onChange={(e) =>
                                    setPayGatewayId(e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">None (Manual entry)</option>
                                {workspaceGateways.map((gw) => (
                                    <option key={gw.id} value={gw.id}>
                                        {gw.display_name} ({gw.provider_label})
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                    <div>
                        <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                            Payment Date
                        </label>
                        <input
                            type="date"
                            required
                            value={payDate}
                            onChange={(e) => setPayDate(e.target.value)}
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                            Reference (optional)
                        </label>
                        <input
                            type="text"
                            value={payRef}
                            onChange={(e) => setPayRef(e.target.value)}
                            placeholder="ACH-12345 or transaction ID"
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                </form>
            </Modal>

            {/* Collect Online via Workspace Gateway Modal */}
            <Modal
                open={collectOpen}
                onClose={() => setCollectOpen(false)}
                title={`Collect Payment — ${invoice.number}`}
                maxWidth="md"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setCollectOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        {selectedCollectGateway?.mode === 'sandbox' && (
                            <button
                                type="button"
                                disabled={collecting}
                                onClick={() => handleCollectOnline(true)}
                                className="rounded-lg bg-[#008060] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#006E52] disabled:opacity-50"
                            >
                                {collecting
                                    ? 'Processing...'
                                    : 'Collect Now (Sandbox)'}
                            </button>
                        )}
                        {selectedCollectGateway && (
                            <button
                                type="button"
                                disabled={collecting}
                                onClick={() => handleCollectOnline(false)}
                                className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                {collecting
                                    ? 'Starting...'
                                    : selectedCollectGateway.mode === 'live'
                                      ? 'Open Live Checkout'
                                      : 'Open Hosted Checkout'}
                            </button>
                        )}
                    </>
                }
            >
                {workspaceGateways.length === 0 ? (
                    <div className="space-y-3 py-2 text-[14px] text-[var(--crm-text-muted)]">
                        <p>
                            Your workspace has no enabled payment gateways yet.
                            Connect Stripe, PayPal, Razorpay, Square, Paddle, or
                            Bank Transfer in Settings.
                        </p>
                        <Link
                            href="/settings"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)]"
                        >
                            Configure Payment Gateways
                        </Link>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Choose Connected Gateway
                            </label>
                            <div className="space-y-2">
                                {workspaceGateways.map((gw) => {
                                    const active =
                                        (selectedCollectGateway?.id ?? null) ===
                                        gw.id;
                                    return (
                                        <button
                                            key={gw.id}
                                            type="button"
                                            onClick={() =>
                                                setCollectGatewayId(gw.id)
                                            }
                                            className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                                                active
                                                    ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)] ring-1 ring-[var(--crm-accent)]'
                                                    : 'border-[var(--crm-border)] bg-[var(--crm-surface)] hover:bg-[var(--crm-surface-muted)]'
                                            }`}
                                        >
                                            <div>
                                                <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                    {gw.display_name}
                                                </div>
                                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                    {gw.provider_label} •{' '}
                                                    {gw.mode === 'live'
                                                        ? 'Live Production'
                                                        : 'Sandbox'}
                                                </div>
                                            </div>
                                            {gw.is_default && (
                                                <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                                                    Default
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Amount to Collect ({invoice.currency})
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                max={remainingBalance}
                                value={collectAmount}
                                onChange={(e) =>
                                    setCollectAmount(e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                    </div>
                )}
            </Modal>

            <Modal
                open={deleteOpen}
                onClose={() => setDeleteOpen(false)}
                title="Delete Invoice"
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
                            onClick={() => router.delete(`/invoices/${invoice.id}`)}
                            className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-rose-500"
                        >
                            Delete
                        </button>
                    </>
                }
            >
                <p className="text-[14px] text-[var(--crm-text-muted)]">
                    Delete invoice{' '}
                    <span className="font-semibold text-[var(--crm-text)]">
                        {invoice.number}
                    </span>
                    ? Linked time entries will become unbilled.
                </p>
            </Modal>
            <DocumentTemplateStudioModal
                open={studioOpen}
                onClose={() => setStudioOpen(false)}
                kind="invoice"
                config={studioConfig}
                onChange={setStudioConfig}
            />
        </AppLayout>
    );
}
