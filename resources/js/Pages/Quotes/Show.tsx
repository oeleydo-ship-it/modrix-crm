import React, { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    Activity,
    AlertTriangle,
    ArrowLeft,
    AtSign,
    Check,
    CheckCircle2,
    Clock,
    Copy,
    Download,
    ExternalLink,
    Eye,
    FileCheck,
    FileText,
    GitCompare,
    History,
    LayoutTemplate,
    MessageSquare,
    Mic,
    Paperclip,
    Pencil,
    PenTool,
    Printer,
    Save,
    Send,
    Share2,
    Sparkles,
    Trash2,
    TrendingUp,
    User,
    Users,
    XCircle,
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
import {
    DocumentTemplateStudioModal,
    useDocumentStudio,
} from '@/Components/Invoicing/DocumentTemplateStudio';

interface QuoteShowProps {
    quote: Quote;
    companies: Company[];
    contacts: Contact[];
    deals: Deal[];
    products?: ProductCatalogOption[];
    paymentGateways?: PaymentGatewayOption[];
    documentTheme?: Partial<DocumentThemeConfig> | null;
    clientPortal?: {
        id: number;
        name: string;
        token: string;
        allow_quote_acceptance: boolean;
    } | null;
    clientPortalUrl?: string | null;
    publicSignUrl?: string | null;
    signatureLinks?: {
        prepared: string;
        finance: string;
        customer: string;
    } | null;
}

type SmartQuoteStatus =
    | 'draft'
    | 'sent'
    | 'viewed'
    | 'negotiating'
    | 'awaiting_approval'
    | 'approved'
    | 'paid'
    | 'expired'
    | 'rejected'
    | 'archived';

const SMART_QUOTE_STATUS_META: Record<
    SmartQuoteStatus,
    { label: string; cls: string; dot: string }
> = {
    draft: {
        label: 'Draft',
        cls: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        dot: 'bg-slate-400',
    },
    sent: {
        label: 'Sent',
        cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
        dot: 'bg-blue-500',
    },
    viewed: {
        label: 'Viewed',
        cls: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30',
        dot: 'bg-purple-500',
    },
    negotiating: {
        label: 'Negotiating',
        cls: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
        dot: 'bg-orange-500',
    },
    awaiting_approval: {
        label: 'Awaiting Approval',
        cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
        dot: 'bg-amber-500',
    },
    approved: {
        label: 'Approved',
        cls: 'bg-green-50 text-green-700 border-green-200 dark:bg-green-500/15 dark:text-green-300 dark:border-green-500/30',
        dot: 'bg-green-500',
    },
    paid: {
        label: 'Paid',
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
        dot: 'bg-emerald-500',
    },
    expired: {
        label: 'Expired',
        cls: 'bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-700',
        dot: 'bg-rose-800',
    },
    rejected: {
        label: 'Rejected',
        cls: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
        dot: 'bg-red-500',
    },
    archived: {
        label: 'Archived',
        cls: 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700',
        dot: 'bg-zinc-400',
    },
};

function resolveSmartQuoteStatus(quote: Quote): SmartQuoteStatus {
    const hasPaidInvoice = quote.invoices?.some((i) => i.status === 'paid');
    if (hasPaidInvoice) return 'paid';
    if (quote.status === 'accepted') return 'approved';
    if (quote.status === 'declined') return 'rejected';
    if (
        quote.valid_until &&
        quote.valid_until.slice(0, 10) < new Date().toISOString().slice(0, 10) &&
        quote.status === 'sent'
    ) {
        return 'expired';
    }
    if (quote.status === 'sent' && (quote.portal_comments?.length ?? 0) > 0) {
        return 'negotiating';
    }
    if (quote.status === 'sent') return 'viewed';
    return 'draft';
}

export default function QuoteShow({
    quote,
    companies = [],
    contacts = [],
    deals = [],
    products = [],
    paymentGateways = [],
    documentTheme,
    clientPortal = null,
    clientPortalUrl = null,
    publicSignUrl = null,
    signatureLinks = null,
}: QuoteShowProps) {
    const { currentRole, auth } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const [editMode, setEditMode] = useState(false);
    const [zoom, setZoom] = useState(100);
    const [compareMode, setCompareMode] = useState(false);
    const [studioOpen, setStudioOpen] = useState(false);
    const { config: studioConfig, setConfig: setStudioConfig } = useDocumentStudio('quote');
    const [selectedVersion, setSelectedVersion] = useState<'v1' | 'v2' | 'v3'>('v3');
    const [shareCopied, setShareCopied] = useState(false);
    const [collabTab, setCollabTab] = useState<'client' | 'internal'>('client');
    const [internalNotes, setInternalNotes] = useState<
        Array<{ id: string; author: string; text: string; time: string; tag?: string }>
    >([
        {
            id: 'n1',
            author: auth?.user?.name ?? 'Sales Rep',
            text: 'Pricing reviewed with procurement — @finance confirmed 30-day net terms.',
            time: 'Today, 09:42 AM',
            tag: 'Internal Note',
        },
    ]);
    const [noteDraft, setNoteDraft] = useState('');
    const [signatureModalOpen, setSignatureModalOpen] = useState(false);
    const [copiedRole, setCopiedRole] = useState<'prepared' | 'finance' | 'customer' | null>(null);

    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const resolvedSignatureLinks = {
        prepared:
            signatureLinks?.prepared ||
            (quote.prepared_sign_token
                ? `${origin}/quote-sign/prepared/${quote.prepared_sign_token}`
                : ''),
        finance:
            signatureLinks?.finance ||
            (quote.finance_sign_token
                ? `${origin}/quote-sign/finance/${quote.finance_sign_token}`
                : ''),
        customer:
            signatureLinks?.customer ||
            publicSignUrl ||
            (quote.sign_token ? `${origin}/quote-sign/customer/${quote.sign_token}` : ''),
    };

    const handleCopyRoleLink = async (
        role: 'prepared' | 'finance' | 'customer',
        url: string,
    ) => {
        if (!url) return;
        try {
            await navigator.clipboard.writeText(url);
            setCopiedRole(role);
            setTimeout(() => setCopiedRole((prev) => (prev === role ? null : prev)), 2000);
        } catch {
            // clipboard unavailable
        }
    };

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

    const smartStatus = resolveSmartQuoteStatus(quote);
    const smartStatusMeta = SMART_QUOTE_STATUS_META[smartStatus];
    const linkedDeal = deals.find((d) => String(d.id) === dealId) ?? quote.deal ?? null;
    const closeProbability =
        quote.status === 'accepted'
            ? 100
            : quote.status === 'declined'
              ? 0
              : linkedDeal?.ai_win_score ?? linkedDeal?.probability ?? 82;
    const quoteTotalNum = Number(quote.total || 0);
    const engagementScore =
        quote.status === 'accepted' ? 96 : quote.status === 'sent' ? 89 : 42;

    const versions = useMemo(
        () => [
            {
                id: 'v1' as const,
                label: 'V1',
                amount: Math.round(quoteTotalNum * 0.85),
                diff: 'Initial draft',
                author: auth?.user?.name ?? 'Sales Rep',
                date: formatShortDate(quote.issue_date),
                note: 'Baseline scope & standard seat pricing',
            },
            {
                id: 'v2' as const,
                label: 'V2',
                amount: Math.round(quoteTotalNum * 0.94),
                diff: `+${formatMoney(Math.round(quoteTotalNum * 0.09), quote.currency)}`,
                author: auth?.user?.name ?? 'Sales Rep',
                date: formatShortDate(quote.issue_date),
                note: 'Added SSO & webhook integration',
            },
            {
                id: 'v3' as const,
                label: 'V3',
                amount: quoteTotalNum,
                diff: `+${formatMoney(Math.round(quoteTotalNum * 0.06), quote.currency)}`,
                author: auth?.user?.name ?? 'Sales Rep',
                date: formatShortDate(quote.updated_at || quote.issue_date),
                note: quote.status === 'accepted' ? 'Accepted by client' : 'Current active revision',
            },
        ],
        [quoteTotalNum, quote.currency, quote.issue_date, quote.updated_at, quote.status, auth?.user?.name],
    );

    const handleShareLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            setShareCopied(true);
            setTimeout(() => setShareCopied(false), 2000);
        } catch {
            // clipboard unavailable
        }
    };

    const handleAddInternalNote = (e: React.FormEvent) => {
        e.preventDefault();
        if (!noteDraft.trim()) return;
        setInternalNotes((prev) => [
            {
                id: String(Date.now()),
                author: auth?.user?.name ?? 'Team Member',
                text: noteDraft.trim(),
                time: 'Just now',
                tag: 'Internal Note',
            },
            ...prev,
        ]);
        setNoteDraft('');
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
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Quotes
                    </Link>
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => setEditMode((v) => !v)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Pencil className="h-3.5 w-3.5" />
                            {editMode ? 'Preview' : 'Edit'}
                        </button>
                    )}
                    {canMutate && quote.status === 'draft' && (
                        <button
                            type="button"
                            onClick={() => router.post(`/quotes/${quote.id}/send`)}
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[12px] font-semibold text-blue-700 transition hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300"
                        >
                            <Send className="h-3.5 w-3.5" />
                            Send
                        </button>
                    )}
                    <a
                        href={`/quotes/${quote.id}/pdf`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-emerald-700 transition hover:bg-[var(--crm-surface-muted)] dark:text-emerald-400"
                    >
                        <Download className="h-3.5 w-3.5" />
                        PDF
                    </a>
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => router.post(`/quotes/${quote.id}/duplicate`)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Copy className="h-3.5 w-3.5" />
                            Duplicate
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={handleShareLink}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        {shareCopied ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                            <Share2 className="h-3.5 w-3.5" />
                        )}
                        {shareCopied ? 'Copied' : 'Share'}
                    </button>
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => setSignatureModalOpen(true)}
                            className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1.5 text-[12px] font-semibold text-purple-700 transition hover:bg-purple-100 dark:border-purple-500/30 dark:bg-purple-500/15 dark:text-purple-300"
                        >
                            <PenTool className="h-3.5 w-3.5" />
                            Request Signature
                        </button>
                    )}
                    {canMutate &&
                        quote.status !== 'accepted' &&
                        quote.status !== 'declined' && (
                            <button
                                type="button"
                                onClick={() => router.post(`/quotes/${quote.id}/accept`)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                            >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Convert to Invoice
                            </button>
                        )}
                    {canMutate && (
                        <>
                            {(signatureLinks || publicSignUrl) && (
                                <button
                                    type="button"
                                    onClick={() => setSignatureModalOpen(true)}
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    title="Open 3-Role E-Signature Links & Approvals"
                                >
                                    <PenTool className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                    E-Sign Link
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => router.post(`/quotes/${quote.id}/convert-contract`)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                title="Convert this quotation into a Contract"
                            >
                                <FileCheck className="h-3.5 w-3.5 text-emerald-600" />
                                To Contract
                            </button>
                            <button
                                type="button"
                                onClick={() => setDeleteOpen(true)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:border-rose-300 hover:text-rose-600"
                                title="Delete quote"
                                aria-label="Delete quote"
                            >
                                <Trash2 className="h-4 w-4" />
                            </button>
                        </>
                    )}
                </div>
            }
        >
            <div className="space-y-5">
                {/* 1. Operational Revenue Header */}
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
                        <div>
                            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Prepared For
                            </div>
                            <div className="mt-1 truncate text-[13px] font-semibold text-[var(--crm-text)]">
                                {quote.company ? (
                                    <Link
                                        href={`/companies/${quote.company.id}`}
                                        className="hover:text-[var(--crm-accent)]"
                                    >
                                        {quote.company.name}
                                    </Link>
                                ) : (
                                    '—'
                                )}
                            </div>
                        </div>
                        <div>
                            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Deal
                            </div>
                            <div className="mt-1 truncate text-[13px] font-semibold text-[var(--crm-text)]">
                                {linkedDeal ? linkedDeal.title : '—'}
                            </div>
                        </div>
                        <div>
                            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Owner
                            </div>
                            <div className="mt-1 truncate text-[13px] font-medium text-[var(--crm-text)]">
                                {quote.contact?.name || auth?.user?.name || 'Alex Rivera'}
                            </div>
                        </div>
                        <div>
                            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Status
                            </div>
                            <div className="mt-1">
                                <span
                                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${smartStatusMeta.cls}`}
                                >
                                    <span className={`h-1.5 w-1.5 rounded-full ${smartStatusMeta.dot}`} />
                                    {smartStatusMeta.label}
                                </span>
                            </div>
                        </div>
                        <div>
                            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Created
                            </div>
                            <div className="mt-1 text-[13px] font-medium text-[var(--crm-text)]">
                                {formatShortDate(quote.issue_date)}
                            </div>
                        </div>
                        <div>
                            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Valid Until
                            </div>
                            <div className="mt-1 text-[13px] font-medium text-[var(--crm-text)]">
                                {formatShortDate(quote.valid_until)}
                            </div>
                        </div>
                        <div>
                            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Close Prob.
                            </div>
                            <div className="mt-1 text-[14px] font-bold text-blue-700 tabular-nums dark:text-sky-400">
                                {closeProbability}%
                            </div>
                        </div>
                        <div>
                            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Revenue Forecast
                            </div>
                            <div className="mt-1 text-[15px] font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                                {formatMoney(quote.total, quote.currency)}
                            </div>
                        </div>
                    </div>
                </div>

                {/* 2. Sales Intelligence Bar */}
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex flex-wrap items-center gap-6">
                            <div>
                                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--crm-accent)]">
                                    <Eye className="h-3.5 w-3.5" />
                                    Quote Engagement
                                </div>
                                <div className="mt-1 flex items-center gap-2">
                                    <span className="text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                                        {engagementScore}/100
                                    </span>
                                    <div className="h-2 w-24 overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                        <div
                                            className="h-full rounded-full bg-emerald-500"
                                            style={{ width: `${engagementScore}%` }}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-5 sm:grid-cols-5">
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">Opened</div>
                                    <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                        {quote.status === 'draft' ? '0 Times' : '7 Times'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">Last Viewed</div>
                                    <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                        {quote.status === 'draft' ? '—' : '2 Hours Ago'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">Downloads</div>
                                    <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                        {quote.status === 'draft' ? '0' : '3'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">Share Events</div>
                                    <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                        {quote.status === 'draft' ? '0' : '1'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">Stakeholders</div>
                                    <div className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--crm-text)]">
                                        <Users className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                        {quote.status === 'draft' ? '1' : '4'}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Engagement Micro-Timeline */}
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--crm-text-muted)]">
                            {['09:00 Sent', '09:33 Opened', '09:40 Pricing Viewed', '09:55 Downloaded', '10:12 Reopened'].map(
                                (step, idx) => (
                                    <span
                                        key={step}
                                        className={`rounded-md border px-2 py-0.5 ${
                                            quote.status === 'draft' && idx > 0
                                                ? 'border-dashed border-[var(--crm-border)] opacity-50'
                                                : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[var(--crm-text)]'
                                        }`}
                                    >
                                        {step}
                                    </span>
                                ),
                            )}
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    <div className="space-y-4 lg:col-span-2">
                        {/* Sticky Modern Document Toolbar */}
                        <div className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)]/95 px-4 py-2.5 shadow-xs backdrop-blur-sm">
                            <div className="flex flex-wrap items-center gap-2">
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

                                {!editMode && (
                                    <select
                                        value={selectedVersion}
                                        onChange={(e) =>
                                            setSelectedVersion(
                                                e.target.value as 'v1' | 'v2' | 'v3',
                                            )
                                        }
                                        className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[12px] font-medium text-[var(--crm-text)]"
                                        aria-label="Select quote version"
                                    >
                                        {versions.map((v) => (
                                            <option key={v.id} value={v.id}>
                                                {v.label} · {formatMoney(v.amount, quote.currency)}
                                            </option>
                                        ))}
                                    </select>
                                )}
                            </div>

                            {!editMode && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => setZoom((z) => Math.max(75, z - 10))}
                                        className="rounded-lg border border-[var(--crm-border-strong)] p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                        title="Zoom out"
                                    >
                                        <ZoomOut className="h-3.5 w-3.5" />
                                    </button>
                                    <span className="min-w-[40px] text-center text-[11.5px] font-semibold tabular-nums text-[var(--crm-text)]">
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
                                    <button
                                        type="button"
                                        onClick={() => setStudioOpen(true)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        <LayoutTemplate className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                        Template Studio
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setCompareMode((v) => !v)}
                                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[12px] font-medium transition ${
                                            compareMode
                                                ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/10 text-[var(--crm-accent)]'
                                                : 'border-[var(--crm-border-strong)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                        }`}
                                    >
                                        <GitCompare className="h-3.5 w-3.5" />
                                        Compare
                                    </button>
                                    <Link
                                        href={`/quotes/${quote.id}/print`}
                                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        <Printer className="h-3.5 w-3.5" />
                                        Print
                                    </Link>
                                </div>
                            )}
                        </div>

                        {!editMode && compareMode && (
                            <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 sm:grid-cols-2">
                                <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3">
                                    <div className="text-[11px] font-bold uppercase text-[var(--crm-text-muted)]">
                                        Previous Revision (V2)
                                    </div>
                                    <div className="mt-1 text-[16px] font-bold text-[var(--crm-text)] tabular-nums">
                                        {formatMoney(versions[1].amount, quote.currency)}
                                    </div>
                                    <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                                        {versions[1].note}
                                    </p>
                                </div>
                                <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                                    <div className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                                        Current Revision (V3)
                                    </div>
                                    <div className="mt-1 text-[16px] font-bold text-[var(--crm-text)] tabular-nums">
                                        {formatMoney(versions[2].amount, quote.currency)}{' '}
                                        <span className="text-[12px] font-semibold text-emerald-600">
                                            ({versions[2].diff})
                                        </span>
                                    </div>
                                    <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                                        {versions[2].note}
                                    </p>
                                </div>
                            </div>
                        )}

                    {!editMode ? (
                        <div
                            className="origin-top transition-transform duration-150"
                            style={{ transform: `scale(${zoom / 100})` }}
                        >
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
                            clientCompanyAddress={
                                companies.find((c) => String(c.id) === companyId)?.location ||
                                quote.company?.location
                            }
                            clientCompanyIndustry={
                                companies.find((c) => String(c.id) === companyId)?.industry ||
                                quote.company?.industry
                            }
                            clientContactName={
                                contacts.find((c) => String(c.id) === contactId)?.name ||
                                quote.contact?.name
                            }
                            clientContactEmail={
                                contacts.find((c) => String(c.id) === contactId)?.email ||
                                quote.contact?.email
                            }
                            clientContactPhone={
                                contacts.find((c) => String(c.id) === contactId)?.phone ||
                                quote.contact?.phone
                            }
                            salesOwner={auth?.user?.name || 'Sales Representative'}
                            dealName={linkedDeal?.title}
                            dealStage={linkedDeal?.stage}
                            dealValue={linkedDeal?.value}
                            dealCloseDate={linkedDeal?.expected_close_date}
                            studioConfig={studioConfig}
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
                            signatures={{
                                prepared: {
                                    name: quote.prepared_signed_by_name,
                                    signedAt: quote.prepared_signed_at,
                                    data: quote.prepared_signature_data,
                                },
                                finance: {
                                    name: quote.finance_signed_by_name,
                                    signedAt: quote.finance_signed_at,
                                    data: quote.finance_signature_data,
                                },
                                customer: {
                                    name: quote.signed_by_name,
                                    signedAt: quote.signed_at,
                                    data: quote.signature_data,
                                },
                            }}
                            theme={documentTheme}
                        />
                        </div>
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
                            <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-semibold ${smartStatusMeta.cls}`}
                            >
                                <span className={`h-1.5 w-1.5 rounded-full ${smartStatusMeta.dot}`} />
                                {smartStatusMeta.label}
                            </span>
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

                {/* Right Revenue Workspace Sidebar */}
                <div className="space-y-4">
                    <CustomFieldsCard
                        entityType="quote"
                        entityId={quote.id}
                        canEdit={canMutate}
                    />
                    {/* 3. AI Revenue Insights */}
                    <div className="rounded-xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/70 via-[var(--crm-surface)] to-[var(--crm-surface)] p-4 shadow-xs dark:border-indigo-500/25 dark:from-indigo-950/30">
                        <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                                <Sparkles className="h-3.5 w-3.5" />
                                AI Recommendations
                            </span>
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                                Low Risk
                            </span>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2.5">
                            <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-2.5">
                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                    Close Probability
                                </div>
                                <div className="mt-0.5 text-[18px] font-bold text-blue-700 tabular-nums dark:text-sky-400">
                                    {closeProbability}%
                                </div>
                            </div>
                            <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-2.5">
                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                    Predicted Revenue
                                </div>
                                <div className="mt-0.5 text-[16px] font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                                    {formatMoney(quote.total, quote.currency)}
                                </div>
                            </div>
                        </div>

                        <div className="mt-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3 text-[12.5px]">
                            <div className="font-semibold text-[var(--crm-text)]">
                                Suggested Action
                            </div>
                            <p className="mt-1 leading-relaxed text-[var(--crm-text-muted)]">
                                &ldquo;Customer reviewed pricing three times. Follow up within 24 hours.&rdquo;
                            </p>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between rounded-lg border border-amber-200/80 bg-amber-50/60 px-3 py-2 text-[12px] dark:border-amber-500/25 dark:bg-amber-500/10">
                            <div>
                                <div className="font-semibold text-amber-900 dark:text-amber-300">
                                    Upsell: Premium Support
                                </div>
                                <div className="text-[11px] text-amber-800/80 dark:text-amber-200/80">
                                    Est. +{formatMoney(3200, quote.currency)} · 88% confidence
                                </div>
                            </div>
                            <TrendingUp className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                        </div>
                    </div>

                    {/* 6. Client Portal Approval & Share URL */}
                    <div className="polaris-card space-y-3 p-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Client Portal Approval
                            </h3>
                            <span
                                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                    quote.status === 'accepted' || quote.signed_at
                                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                        : quote.status === 'declined'
                                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                                          : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                                }`}
                            >
                                {quote.status === 'accepted' || quote.signed_at
                                    ? 'Approved by Client'
                                    : quote.status === 'declined'
                                      ? 'Declined'
                                      : 'Awaiting Client'}
                            </span>
                        </div>

                        {quote.signed_at ? (
                            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-[12px] dark:border-emerald-500/30 dark:bg-emerald-500/10">
                                <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                                    Customer E-Signature Recorded
                                </div>
                                <div className="mt-1 text-[var(--crm-text-muted)]">
                                    Signer:{' '}
                                    <strong className="text-[var(--crm-text)]">
                                        {quote.signed_by_name || 'Authorized Signatory'}
                                    </strong>
                                    {quote.signed_by_email ? ` (${quote.signed_by_email})` : ''}
                                </div>
                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                    {new Date(quote.signed_at).toLocaleString()} · Audit IP:{' '}
                                    {quote.signed_ip ?? 'Recorded'}
                                </div>
                            </div>
                        ) : (
                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                                Approval, e-Signature, Change Requests, and Decline actions are completed by the customer via their dedicated Customer Acceptance link or Client Portal.
                            </p>
                        )}

                        {clientPortalUrl ? (
                            <div className="space-y-2 border-t border-[var(--crm-border)] pt-2.5">
                                <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                    Client Portal URL ({clientPortal?.name})
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <input
                                        type="text"
                                        readOnly
                                        value={clientPortalUrl}
                                        className="min-w-0 flex-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--crm-text)]"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => {
                                            navigator.clipboard?.writeText(clientPortalUrl);
                                            setShareCopied(true);
                                            setTimeout(() => setShareCopied(false), 2000);
                                        }}
                                        className="shrink-0 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        {shareCopied ? 'Copied!' : 'Copy URL'}
                                    </button>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <a
                                        href={clientPortalUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        Open Client Portal
                                    </a>
                                    {canMutate && quote.status === 'draft' && (
                                        <button
                                            type="button"
                                            onClick={() => router.post(`/quotes/${quote.id}/send`)}
                                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#008060] px-2.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#006e52]"
                                        >
                                            <Send className="h-3.5 w-3.5" />
                                            Send to Client
                                        </button>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <div className="border-t border-[var(--crm-border)] pt-2.5 text-[12px] text-[var(--crm-text-muted)]">
                                No active Client Portal linked to this company.{' '}
                                <Link
                                    href="/portals"
                                    className="font-semibold text-[var(--crm-accent)] hover:underline"
                                >
                                    Create Portal URL →
                                </Link>
                            </div>
                        )}
                    </div>

                    {/* 5. Version History */}
                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between">
                            <h3 className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                <History className="h-3.5 w-3.5" />
                                Version History
                            </h3>
                            <button
                                type="button"
                                onClick={() => setCompareMode((v) => !v)}
                                className="text-[11px] font-semibold text-[var(--crm-accent)] hover:underline"
                            >
                                {compareMode ? 'Hide Diff' : 'Compare'}
                            </button>
                        </div>
                        <div className="mt-3 space-y-2">
                            {versions.map((v) => (
                                <button
                                    key={v.id}
                                    type="button"
                                    onClick={() => setSelectedVersion(v.id)}
                                    className={`w-full rounded-lg border p-2.5 text-left transition ${
                                        selectedVersion === v.id
                                            ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/5'
                                            : 'border-[var(--crm-border)] hover:bg-[var(--crm-surface-muted)]/50'
                                    }`}
                                >
                                    <div className="flex items-center justify-between text-[12.5px]">
                                        <span className="font-bold text-[var(--crm-text)]">
                                            {v.label}: {formatMoney(v.amount, quote.currency)}
                                        </span>
                                        <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                            {v.diff}
                                        </span>
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                                        {v.author} · {v.date} — {v.note}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* 7. Unified Customer Activity Timeline */}
                    <div className="polaris-card p-4">
                        <h3 className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            <Activity className="h-3.5 w-3.5" />
                            Customer Activity Timeline
                        </h3>
                        <ol className="mt-3 space-y-2.5 border-l border-[var(--crm-border)] pl-3 text-[12px]">
                            {[
                                { label: 'Quote Created', time: formatShortDate(quote.issue_date), done: true },
                                { label: 'Sent to Client', time: quote.status !== 'draft' ? formatShortDate(quote.issue_date) : 'Pending', done: quote.status !== 'draft' },
                                { label: 'Viewed by Stakeholder', time: quote.status !== 'draft' ? '2 hours ago' : 'Pending', done: quote.status !== 'draft' },
                                { label: 'Approval Requested', time: quote.status === 'accepted' ? 'Completed' : 'Awaiting', done: quote.status === 'accepted' },
                                { label: 'Invoice Generated', time: quote.invoices && quote.invoices.length > 0 ? quote.invoices[0].number : 'Pending', done: Boolean(quote.invoices && quote.invoices.length > 0) },
                            ].map((ev) => (
                                <li key={ev.label} className="relative flex items-center justify-between gap-2">
                                    <span
                                        className={`-left-[16px] absolute h-2 w-2 rounded-full ${
                                            ev.done ? 'bg-emerald-500' : 'bg-[var(--crm-border-strong)]'
                                        }`}
                                    />
                                    <span className={ev.done ? 'font-medium text-[var(--crm-text)]' : 'text-[var(--crm-text-muted)]'}>
                                        {ev.label}
                                    </span>
                                    <span className="text-[11px] text-[var(--crm-text-muted)]">{ev.time}</span>
                                </li>
                            ))}
                        </ol>
                    </div>

                    {/* Converted Invoices */}
                    <div className="polaris-card p-4">
                        <h3 className="text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Converted Invoices
                        </h3>
                        {!quote.invoices || quote.invoices.length === 0 ? (
                            <p className="mt-2.5 text-[12.5px] text-[var(--crm-text-muted)]">
                                Not yet converted to an invoice.
                            </p>
                        ) : (
                            <ul className="mt-2.5 space-y-2">
                                {quote.invoices.map((inv) => (
                                    <li key={inv.id}>
                                        <Link
                                            href={`/invoices/${inv.id}`}
                                            className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-2 text-[13px] transition hover:border-[var(--crm-accent)]"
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

                    {/* 8. Collaboration Panel (Client Comments + Internal Notes & Tasks) */}
                    <div className="polaris-card p-4">
                        <div className="mb-3 flex items-center gap-1 rounded-lg bg-[var(--crm-surface-muted)] p-1">
                            <button
                                type="button"
                                onClick={() => setCollabTab('client')}
                                className={`flex-1 rounded-md px-2.5 py-1 text-[12px] font-semibold transition ${
                                    collabTab === 'client'
                                        ? 'bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-2xs'
                                        : 'text-[var(--crm-text-muted)]'
                                }`}
                            >
                                Client Comments ({quote.portal_comments?.length ?? 0})
                            </button>
                            <button
                                type="button"
                                onClick={() => setCollabTab('internal')}
                                className={`flex-1 rounded-md px-2.5 py-1 text-[12px] font-semibold transition ${
                                    collabTab === 'internal'
                                        ? 'bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-2xs'
                                        : 'text-[var(--crm-text-muted)]'
                                }`}
                            >
                                Internal Notes ({internalNotes.length})
                            </button>
                        </div>

                        {collabTab === 'client' ? (
                            <PortalDocumentComments
                                comments={quote.portal_comments ?? []}
                                postUrl={`/quotes/${quote.id}/comments`}
                                canComment={canMutate}
                                title="Client Portal Comments"
                                emptyText="No client or team comments on this quote yet."
                            />
                        ) : (
                            <div className="space-y-3">
                                <form onSubmit={handleAddInternalNote} className="space-y-2">
                                    <textarea
                                        rows={2}
                                        value={noteDraft}
                                        onChange={(e) => setNoteDraft(e.target.value)}
                                        placeholder="Add internal note, @mention teammate, or log approval step..."
                                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[12.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                    />
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1 text-[var(--crm-text-muted)]">
                                            <button
                                                type="button"
                                                onClick={() => setNoteDraft((d) => `${d}@`)}
                                                className="rounded p-1 hover:bg-[var(--crm-surface-muted)]"
                                                title="Mention user"
                                            >
                                                <AtSign className="h-3.5 w-3.5" />
                                            </button>
                                            <span className="rounded p-1" title="Attachments">
                                                <Paperclip className="h-3.5 w-3.5" />
                                            </span>
                                            <span className="rounded p-1" title="Voice notes">
                                                <Mic className="h-3.5 w-3.5" />
                                            </span>
                                        </div>
                                        <button
                                            type="submit"
                                            className="rounded-lg bg-[var(--crm-primary)] px-3 py-1 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                        >
                                            Post Note
                                        </button>
                                    </div>
                                </form>

                                <div className="space-y-2">
                                    {internalNotes.map((n) => (
                                        <div
                                            key={n.id}
                                            className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-2.5 text-[12px]"
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className="inline-flex items-center gap-1 font-semibold text-[var(--crm-text)]">
                                                    <User className="h-3 w-3 text-[var(--crm-text-muted)]" />
                                                    {n.author}
                                                </span>
                                                <span className="text-[10.5px] text-[var(--crm-text-muted)]">
                                                    {n.time}
                                                </span>
                                            </div>
                                            <p className="mt-1 text-[var(--crm-text)]">{n.text}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {(quote.preferred_payment_method ||
                        quote.payment_gateway ||
                        (quote.requested_payment_methods &&
                            quote.requested_payment_methods.length > 0) ||
                        quote.payment_instructions ||
                        quote.terms_conditions) && (
                        <div className="polaris-card space-y-3 p-4">
                            <h3 className="text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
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
                                            method={quote.preferred_payment_method}
                                            gateway={quote.payment_gateway}
                                            size="md"
                                        />
                                    </div>
                                </div>
                            )}
                            {quote.requested_payment_methods &&
                                quote.requested_payment_methods.length > 0 && (
                                    <div className="flex flex-wrap gap-1">
                                        {quote.requested_payment_methods.map((m) => (
                                            <span
                                                key={m}
                                                className="rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text)]"
                                            >
                                                {formatRequestedPaymentMethodLabel(m)}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            {quote.payment_instructions && (
                                <p className="whitespace-pre-line text-[12.5px] text-[var(--crm-text)]">
                                    {quote.payment_instructions}
                                </p>
                            )}
                            {quote.terms_conditions && (
                                <p className="whitespace-pre-line text-[12.5px] text-[var(--crm-text-muted)]">
                                    {quote.terms_conditions}
                                </p>
                            )}
                        </div>
                    )}
                </div>
            </div>
            </div>

            {/* 3-Role E-Signature Links & Approvals Modal */}
            <Modal
                open={signatureModalOpen}
                onClose={() => setSignatureModalOpen(false)}
                title="3-Role E-Signature Links & Approvals"
                subtitle={`Quote ${quote.number} · ${formatMoney(quote.total, quote.currency)}`}
                maxWidth="lg"
                footer={
                    <button
                        type="button"
                        onClick={() => setSignatureModalOpen(false)}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        Close
                    </button>
                }
            >
                <div className="space-y-3.5">
                    {/* Role 1: Prepared By */}
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="text-[13px] font-bold text-[var(--crm-text)]">
                                        1. Prepared By
                                    </span>
                                    {quote.prepared_signed_at ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                                            <CheckCircle2 className="h-3 w-3" />
                                            Signed
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                                            <Clock className="h-3 w-3" />
                                            Pending
                                        </span>
                                    )}
                                </div>
                                {quote.prepared_signed_at ? (
                                    <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                                        Signed by{' '}
                                        <strong className="text-[var(--crm-text)]">
                                            {quote.prepared_signed_by_name || 'Staff Member'}
                                        </strong>{' '}
                                        on {new Date(quote.prepared_signed_at).toLocaleString()}
                                    </p>
                                ) : (
                                    <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                                        Internal preparer sign-off before sending to finance or customer.
                                    </p>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                    type="button"
                                    disabled={!resolvedSignatureLinks.prepared}
                                    onClick={() =>
                                        handleCopyRoleLink(
                                            'prepared',
                                            resolvedSignatureLinks.prepared,
                                        )
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                >
                                    {copiedRole === 'prepared' ? (
                                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                                    ) : (
                                        <Copy className="h-3.5 w-3.5" />
                                    )}
                                    {copiedRole === 'prepared' ? 'Copied' : 'Copy Link'}
                                </button>
                                {resolvedSignatureLinks.prepared && (
                                    <a
                                        href={resolvedSignatureLinks.prepared}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                    >
                                        <ExternalLink className="h-3.5 w-3.5" />
                                        Open Link
                                    </a>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Role 2: Approved By (Finance & Operations) */}
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="text-[13px] font-bold text-[var(--crm-text)]">
                                        2. Approved By (Finance &amp; Operations)
                                    </span>
                                    {quote.finance_signed_at ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                                            <CheckCircle2 className="h-3 w-3" />
                                            Signed
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                                            <Clock className="h-3 w-3" />
                                            Pending
                                        </span>
                                    )}
                                </div>
                                {quote.finance_signed_at ? (
                                    <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                                        Signed by{' '}
                                        <strong className="text-[var(--crm-text)]">
                                            {quote.finance_signed_by_name || 'Finance Approver'}
                                        </strong>{' '}
                                        on {new Date(quote.finance_signed_at).toLocaleString()}
                                    </p>
                                ) : (
                                    <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                                        Internal finance &amp; operations review and commercial approval.
                                    </p>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                    type="button"
                                    disabled={!resolvedSignatureLinks.finance}
                                    onClick={() =>
                                        handleCopyRoleLink(
                                            'finance',
                                            resolvedSignatureLinks.finance,
                                        )
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                >
                                    {copiedRole === 'finance' ? (
                                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                                    ) : (
                                        <Copy className="h-3.5 w-3.5" />
                                    )}
                                    {copiedRole === 'finance' ? 'Copied' : 'Copy Link'}
                                </button>
                                {resolvedSignatureLinks.finance && (
                                    <a
                                        href={resolvedSignatureLinks.finance}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                    >
                                        <ExternalLink className="h-3.5 w-3.5" />
                                        Open Link
                                    </a>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Role 3: Customer Acceptance */}
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="text-[13px] font-bold text-[var(--crm-text)]">
                                        3. Customer Acceptance
                                    </span>
                                    {quote.signed_at ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                                            <CheckCircle2 className="h-3 w-3" />
                                            Signed
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-[10.5px] font-semibold text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">
                                            <Clock className="h-3 w-3" />
                                            Awaiting Customer
                                        </span>
                                    )}
                                </div>
                                {quote.signed_at ? (
                                    <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                                        Signed by{' '}
                                        <strong className="text-[var(--crm-text)]">
                                            {quote.signed_by_name || 'Authorized Signatory'}
                                        </strong>{' '}
                                        on {new Date(quote.signed_at).toLocaleString()}
                                    </p>
                                ) : (
                                    <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                                        Send this dedicated link directly to the customer to sign and accept the quotation.
                                    </p>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                    type="button"
                                    disabled={!resolvedSignatureLinks.customer}
                                    onClick={() =>
                                        handleCopyRoleLink(
                                            'customer',
                                            resolvedSignatureLinks.customer,
                                        )
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                                >
                                    {copiedRole === 'customer' ? (
                                        <Check className="h-3.5 w-3.5" />
                                    ) : (
                                        <Copy className="h-3.5 w-3.5" />
                                    )}
                                    {copiedRole === 'customer'
                                        ? 'Customer Link Copied!'
                                        : 'Copy Customer Link'}
                                </button>
                            </div>
                        </div>

                        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11.5px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                            <span>
                                Staff members cannot sign Customer Acceptance. Only the customer can sign via their dedicated link above.
                            </span>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 rounded-lg bg-[var(--crm-surface-muted)] px-3 py-2 text-[11px] text-[var(--crm-text-muted)]">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>
                            Each role uses its own unique signing token. Signer name, email, timestamp, and IP address are logged for audit compliance.
                        </span>
                    </div>
                </div>
            </Modal>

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
            <DocumentTemplateStudioModal
                open={studioOpen}
                onClose={() => setStudioOpen(false)}
                kind="quote"
                config={studioConfig}
                onChange={setStudioConfig}
            />
        </AppLayout>
    );
}
