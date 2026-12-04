import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    Bell,
    Building2,
    Calendar,
    Check,
    CheckCheck,
    CheckCircle2,
    ChevronDown,
    Clock,
    Copy,
    CreditCard,
    Download,
    ExternalLink,
    Eye,
    File as FileIcon,
    FileSignature,
    FileText,
    FolderKanban,
    Globe,
    Home,
    KeyRound,
    Landmark,
    LifeBuoy,
    Lock,
    LogOut,
    Mail,
    MapPin,
    Menu,
    MessageSquare,
    Paperclip,
    PenTool,
    Phone,
    Plus,
    Receipt,
    ShieldCheck,
    ThumbsDown,
    ThumbsUp,
    User as UserIcon,
    Wrench,
    X,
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
import type {
    PortalAgreementWithProperty,
    PublicPortalProps,
} from '@/types/portals';

type PortalTab =
    | 'properties'
    | 'projects'
    | 'quotes'
    | 'invoices'
    | 'contracts'
    | 'tickets'
    | 'files';

const BASE_TABS: Array<{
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

const SECTION_META: Record<PortalTab, { title: string; subtitle: string }> = {
    properties: {
        title: 'Properties & Lease',
        subtitle:
            'Leased units, tenancy agreements, rent schedule, and maintenance requests',
    },
    projects: {
        title: 'Projects',
        subtitle: 'Active delivery projects, timelines, and milestone progress',
    },
    quotes: {
        title: 'Quotes',
        subtitle:
            'Commercial proposals and quotes shared with your organization',
    },
    invoices: {
        title: 'Invoices',
        subtitle:
            'Billing statements, online payment checkout, and official receipts',
    },
    contracts: {
        title: 'Contracts',
        subtitle: 'Service agreements, contract terms, and e-signature records',
    },
    tickets: {
        title: 'Support Tickets',
        subtitle: 'Support requests, service updates, and resolution status',
    },
    files: {
        title: 'Files',
        subtitle:
            'Documents, reports, and downloadable attachments shared with your team',
    },
};

type PortalNotificationTone = 'rose' | 'amber' | 'emerald' | 'sky' | 'indigo';

interface PortalNotificationItem {
    id: string;
    title: string;
    body: string;
    meta: string;
    tone: PortalNotificationTone;
    targetTab: PortalTab;
}

function getInitials(name: string): string {
    const parts = name
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length === 0) return 'CL';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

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

const PROPERTY_STATUS_VARIANTS: Record<string, BadgeVariant> = {
    available: 'emerald',
    leased: 'indigo',
    occupied: 'indigo',
    reserved: 'amber',
    under_offer: 'sky',
    sold: 'neutral',
    maintenance: 'rose',
};

const LEASE_AGREEMENT_VARIANTS: Record<string, BadgeVariant> = {
    active: 'emerald',
    expiring_soon: 'amber',
    renewal_pending: 'amber',
    renewed: 'sky',
    pending_approval: 'indigo',
    draft: 'neutral',
    expired: 'rose',
    terminated: 'rose',
};

const RENT_PAYMENT_VARIANTS: Record<string, BadgeVariant> = {
    paid: 'emerald',
    pending: 'amber',
    partially_paid: 'sky',
    overdue: 'rose',
    cancelled: 'neutral',
};

const MAINTENANCE_STATUS_VARIANTS: Record<string, BadgeVariant> = {
    open: 'amber',
    in_progress: 'sky',
    waiting_for_parts: 'indigo',
    completed: 'emerald',
    cancelled: 'neutral',
};

function renderDaysRemainingPill(days: number | null | undefined) {
    if (days === null || days === undefined) {
        return <span className="text-[12px] text-[#616161]">—</span>;
    }
    if (days < 0) {
        return (
            <Badge variant="rose" dot>
                Expired {Math.abs(days)}d ago
            </Badge>
        );
    }
    if (days === 0) {
        return (
            <Badge variant="rose" dot>
                Expires today
            </Badge>
        );
    }
    if (days <= 60) {
        return (
            <Badge variant="amber" dot>
                {days}d remaining
            </Badge>
        );
    }
    return (
        <Badge variant="emerald" dot>
            {days}d remaining
        </Badge>
    );
}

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
    propertiesModuleEnabled = false,
    rentedProperties = [],
    ownedProperties = [],
    leaseAgreements = [],
    rentPayments = [],
    propertyMaintenances = [],
}: PublicPortalProps) {
    const { flash, platformBranding } = usePage<{
        flash?: { success?: string | null; error?: string | null };
        platformBranding?: { logo_url?: string | null };
    }>().props;
    const resolvedLogoUrl = orgLogoUrl || platformBranding?.logo_url || null;
    const showPropertiesTab = Boolean(propertiesModuleEnabled);

    const hasTenancyData =
        rentedProperties.length > 0 ||
        leaseAgreements.length > 0 ||
        ownedProperties.length > 0;

    const [activeTab, setActiveTab] = useState<PortalTab>(() =>
        showPropertiesTab && hasTenancyData && projects.length === 0
            ? 'properties'
            : 'projects',
    );

    useEffect(() => {
        if (!showPropertiesTab && activeTab === 'properties') {
            setActiveTab('projects');
        }
    }, [showPropertiesTab, activeTab]);

    const [viewingLeaseAgreementId, setViewingLeaseAgreementId] = useState<
        number | null
    >(null);
    const viewingLeaseAgreement: PortalAgreementWithProperty | null =
        viewingLeaseAgreementId !== null
            ? leaseAgreements.find((a) => a.id === viewingLeaseAgreementId) ??
              null
            : null;
    const [respondingQuoteId, setRespondingQuoteId] = useState<number | null>(null);
    const [respondingInvoiceId, setRespondingInvoiceId] = useState<number | null>(null);
    const [viewingQuoteId, setViewingQuoteId] = useState<number | null>(null);
    const [viewingInvoiceId, setViewingInvoiceId] = useState<number | null>(null);
    const [viewingContractId, setViewingContractId] = useState<number | null>(null);
    const [decisionNote, setDecisionNote] = useState('');
    const [quoteSigOpen, setQuoteSigOpen] = useState(false);
    const [quoteSigName, setQuoteSigName] = useState('');
    const [quoteSigMethod, setQuoteSigMethod] = useState<'typed' | 'drawn'>('typed');
    const [quoteChangeHint, setQuoteChangeHint] = useState(false);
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
        signerName?: string,
        signatureMethod?: 'typed' | 'drawn',
    ) => {
        setRespondingQuoteId(quoteId);
        router.post(
            `/portal/${portal.token}/quotes/${quoteId}/respond`,
            {
                action,
                comment: comment?.trim() || undefined,
                signer_name: signerName?.trim() || undefined,
                signature_method: signerName?.trim() ? signatureMethod ?? 'typed' : undefined,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setDecisionNote('');
                    setQuoteSigOpen(false);
                    setQuoteSigName('');
                },
                onFinish: () => setRespondingQuoteId(null),
            },
        );
    };

    const handleQuoteRequestChanges = (quoteId: number) => {
        const text = decisionNote.trim();
        if (!text) {
            setQuoteChangeHint(true);
            document.getElementById('portal-quote-decision-note')?.focus();
            return;
        }
        setQuoteChangeHint(false);
        setRespondingQuoteId(quoteId);
        router.post(
            `/portal/${portal.token}/quotes/${quoteId}/comments`,
            { body: `Change Request: ${text}` },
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

    const visibleTabs = useMemo(() => {
        if (!showPropertiesTab) {
            return BASE_TABS;
        }
        return [
            {
                key: 'properties' as PortalTab,
                label: 'Properties & Lease',
                icon: Home,
            },
            ...BASE_TABS,
        ];
    }, [showPropertiesTab]);

    const activeLeases = useMemo(
        () =>
            leaseAgreements.filter((a) =>
                ['active', 'expiring_soon', 'renewal_pending'].includes(
                    a.status,
                ),
            ),
        [leaseAgreements],
    );

    const tenancyCurrency = useMemo(
        () =>
            activeLeases[0]?.currency ||
            rentedProperties[0]?.currency ||
            rentPayments[0]?.currency ||
            ownedProperties[0]?.currency ||
            'USD',
        [activeLeases, rentedProperties, rentPayments, ownedProperties],
    );

    const monthlyEquivalentRent = useMemo(() => {
        if (activeLeases.length > 0) {
            return activeLeases.reduce((sum, agr) => {
                const amt = Number(agr.rental_amount ?? 0);
                if (agr.payment_frequency === 'yearly') return sum + amt / 12;
                if ((agr.payment_frequency as string) === 'semi_annual')
                    return sum + amt / 6;
                if (agr.payment_frequency === 'quarterly') return sum + amt / 3;
                return sum + amt;
            }, 0);
        }
        return rentedProperties.reduce(
            (sum, p) => sum + Number(p.monthly_rent ?? p.lease_amount ?? 0),
            0,
        );
    }, [activeLeases, rentedProperties]);

    const annualEquivalentRent = monthlyEquivalentRent * 12;

    const totalRentPaid = useMemo(
        () =>
            rentPayments.reduce(
                (sum, p) => sum + Number(p.amount_paid ?? 0),
                0,
            ),
        [rentPayments],
    );

    const upcomingRentDue = useMemo(
        () =>
            rentPayments
                .filter((p) => p.status !== 'cancelled' && p.status !== 'paid')
                .reduce(
                    (sum, p) =>
                        sum +
                        Math.max(
                            0,
                            Number(p.amount_due ?? 0) -
                                Number(p.amount_paid ?? 0),
                        ),
                    0,
                ),
        [rentPayments],
    );

    const overdueRentCount = useMemo(
        () => rentPayments.filter((p) => p.status === 'overdue').length,
        [rentPayments],
    );

    const totalSecurityDeposits = useMemo(() => {
        if (activeLeases.length > 0) {
            return activeLeases.reduce(
                (sum, a) => sum + Number(a.security_deposit ?? 0),
                0,
            );
        }
        return rentedProperties.reduce(
            (sum, p) => sum + Number(p.security_deposit ?? 0),
            0,
        );
    }, [activeLeases, rentedProperties]);

    const tabCounts: Record<PortalTab, number> = {
        properties:
            rentedProperties.length +
            leaseAgreements.length +
            ownedProperties.length,
        projects: projects.length,
        quotes: quotes.length,
        invoices: invoices.length,
        contracts: contracts.length,
        tickets: tickets.length,
        files: files.length,
    };

    const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
    const [notificationsOpen, setNotificationsOpen] = useState(false);
    const [profileMenuOpen, setProfileMenuOpen] = useState(false);
    const [profileModalOpen, setProfileModalOpen] = useState(false);
    const [copiedPortalLink, setCopiedPortalLink] = useState(false);

    const notificationsRef = useRef<HTMLDivElement>(null);
    const profileMenuRef = useRef<HTMLDivElement>(null);

    const notifStorageKey = `modrix_portal_notifications_read_${portal.id}_${portal.token}`;

    const [readNotificationIds, setReadNotificationIds] = useState<string[]>(
        () => {
            if (typeof window === 'undefined') return [];
            try {
                const stored = window.localStorage.getItem(notifStorageKey);
                if (!stored) return [];
                const parsed = JSON.parse(stored);
                return Array.isArray(parsed)
                    ? parsed.filter((v): v is string => typeof v === 'string')
                    : [];
            } catch {
                return [];
            }
        },
    );

    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            const stored = window.localStorage.getItem(notifStorageKey);
            if (!stored) {
                setReadNotificationIds([]);
                return;
            }
            const parsed = JSON.parse(stored);
            setReadNotificationIds(
                Array.isArray(parsed)
                    ? parsed.filter((v): v is string => typeof v === 'string')
                    : [],
            );
        } catch {
            setReadNotificationIds([]);
        }
    }, [notifStorageKey]);

    const persistReadNotifications = (nextIds: string[]) => {
        setReadNotificationIds(nextIds);
        if (typeof window !== 'undefined') {
            try {
                window.localStorage.setItem(
                    notifStorageKey,
                    JSON.stringify(nextIds),
                );
            } catch {
                // Ignore storage quota / private mode errors
            }
        }
    };

    useEffect(() => {
        const handleOutsideClick = (event: MouseEvent) => {
            const target = event.target as Node;
            if (
                notificationsRef.current &&
                !notificationsRef.current.contains(target)
            ) {
                setNotificationsOpen(false);
            }
            if (
                profileMenuRef.current &&
                !profileMenuRef.current.contains(target)
            ) {
                setProfileMenuOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setNotificationsOpen(false);
                setProfileMenuOpen(false);
                setMobileSidebarOpen(false);
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    const portalNotifications = useMemo<PortalNotificationItem[]>(() => {
        const items: PortalNotificationItem[] = [];

        // 1. Overdue & unpaid invoices
        invoices.forEach((inv) => {
            const balance = Math.max(
                0,
                Number(inv.total) - Number(inv.amount_paid),
            );
            if (inv.status === 'overdue' && balance > 0) {
                items.push({
                    id: `inv-overdue-${inv.id}`,
                    title: `Invoice ${inv.number} is overdue`,
                    body: `Balance due ${formatMoney(balance, inv.currency)} • Due ${formatDate(inv.due_date)}`,
                    meta: 'Invoices • Action Required',
                    tone: 'rose',
                    targetTab: 'invoices',
                });
            } else if (
                inv.status === 'sent' &&
                (balance > 0 ||
                    (inv.client_status !== 'approved' &&
                        inv.client_status !== 'rejected'))
            ) {
                items.push({
                    id: `inv-open-${inv.id}-${inv.client_status ?? 'pending'}`,
                    title: `Invoice ${inv.number} awaiting review / payment`,
                    body: `Balance ${formatMoney(balance, inv.currency)} • Due ${formatDate(inv.due_date)}`,
                    meta: 'Invoices',
                    tone: 'amber',
                    targetTab: 'invoices',
                });
            }
        });

        // 2. Quotes awaiting client approval
        quotes.forEach((quote) => {
            if (
                quote.status === 'sent' ||
                (portal.allow_quote_acceptance && quote.status === 'draft')
            ) {
                items.push({
                    id: `quote-pending-${quote.id}-${quote.status}`,
                    title: `Quote ${quote.number} awaiting approval`,
                    body: `Total ${formatMoney(quote.total, quote.currency)}${
                        quote.valid_until
                            ? ` • Valid until ${formatDate(quote.valid_until)}`
                            : ''
                    }`,
                    meta: 'Quotes • Pending Decision',
                    tone: 'amber',
                    targetTab: 'quotes',
                });
            }
        });

        // 3. Contracts awaiting signature
        contracts.forEach((contract) => {
            if (contract.status === 'sent') {
                items.push({
                    id: `contract-sent-${contract.id}`,
                    title: `Contract ${contract.number} ready to sign`,
                    body: `${contract.title} • ${formatMoney(contract.value)}`,
                    meta: 'Contracts • Signature Requested',
                    tone: 'indigo',
                    targetTab: 'contracts',
                });
            }
        });

        // 4. Properties & Lease alerts (strictly gated by showPropertiesTab)
        if (showPropertiesTab) {
            rentPayments
                .filter((p) => p.status === 'overdue')
                .forEach((pay) => {
                    const dueBal = Math.max(
                        0,
                        Number(pay.amount_due ?? 0) -
                            Number(pay.amount_paid ?? 0),
                    );
                    items.push({
                        id: `rent-overdue-${pay.id}`,
                        title: 'Overdue rent installment',
                        body: `${pay.property?.name || 'Leased Unit'} • ${formatMoney(dueBal, pay.currency)} due ${formatDate(pay.due_date)}`,
                        meta: 'Properties & Lease • Overdue',
                        tone: 'rose',
                        targetTab: 'properties',
                    });
                });

            const upcomingRentItems = [...rentPayments]
                .filter(
                    (p) =>
                        p.status === 'pending' ||
                        p.status === 'partially_paid',
                )
                .sort((a, b) =>
                    String(a.due_date ?? '').localeCompare(
                        String(b.due_date ?? ''),
                    ),
                )
                .slice(0, 2);

            upcomingRentItems.forEach((pay) => {
                const dueBal = Math.max(
                    0,
                    Number(pay.amount_due ?? 0) - Number(pay.amount_paid ?? 0),
                );
                items.push({
                    id: `rent-upcoming-${pay.id}-${pay.status}`,
                    title: 'Upcoming rent payment scheduled',
                    body: `${pay.property?.name || 'Leased Unit'} • ${formatMoney(dueBal, pay.currency)} due ${formatDate(pay.due_date)}`,
                    meta: 'Properties & Lease',
                    tone: 'sky',
                    targetTab: 'properties',
                });
            });

            leaseAgreements
                .filter(
                    (agr) =>
                        agr.status === 'expiring_soon' ||
                        agr.status === 'renewal_pending' ||
                        (agr.status === 'active' &&
                            typeof agr.days_remaining === 'number' &&
                            agr.days_remaining <= 60),
                )
                .forEach((agr) => {
                    items.push({
                        id: `lease-exp-${agr.id}-${agr.status}`,
                        title: `Lease ${agr.agreement_number} renewal notice`,
                        body: `${agr.property?.name || 'Property'}${
                            typeof agr.days_remaining === 'number'
                                ? agr.days_remaining < 0
                                    ? ` • Expired ${Math.abs(agr.days_remaining)}d ago`
                                    : ` • ${agr.days_remaining}d remaining`
                                : ''
                        }`,
                        meta: 'Properties & Lease',
                        tone: 'amber',
                        targetTab: 'properties',
                    });
                });

            propertyMaintenances
                .filter((m) =>
                    ['open', 'in_progress', 'waiting_for_parts'].includes(
                        m.status,
                    ),
                )
                .slice(0, 3)
                .forEach((m) => {
                    items.push({
                        id: `maint-${m.id}-${m.status}`,
                        title: `Maintenance: ${m.title}`,
                        body: `${m.property?.name || 'Property'} • ${formatLabel(m.status)}`,
                        meta: 'Properties & Lease',
                        tone: 'sky',
                        targetTab: 'properties',
                    });
                });
        }

        // 5. Recent Support Ticket updates
        tickets
            .filter((t) => t.status !== 'closed')
            .slice(0, 4)
            .forEach((ticket) => {
                items.push({
                    id: `ticket-${ticket.id}-${ticket.status}`,
                    title: `Ticket ${ticket.number}: ${formatLabel(ticket.status)}`,
                    body: ticket.subject,
                    meta: `Support Tickets • ${formatDate(ticket.created_at)}`,
                    tone:
                        ticket.status === 'waiting_customer'
                            ? 'amber'
                            : ticket.status === 'resolved'
                              ? 'emerald'
                              : 'sky',
                    targetTab: 'tickets',
                });
            });

        // 6. Active Project milestones
        projects
            .filter((p) => p.status === 'active')
            .slice(0, 3)
            .forEach((project) => {
                const milestones = project.milestones ?? [];
                const completed = milestones.filter((m) => m.completed).length;
                const nextMilestone = milestones.find((m) => !m.completed);
                items.push({
                    id: `project-${project.id}-${completed}-${milestones.length}`,
                    title: `Project update: ${project.name}`,
                    body: nextMilestone
                        ? `Next milestone: ${nextMilestone.title} (${formatDate(nextMilestone.due_date)})`
                        : milestones.length > 0
                          ? `All ${milestones.length} milestones completed`
                          : `Target due ${formatDate(project.due_date)}`,
                    meta: 'Projects',
                    tone: 'emerald',
                    targetTab: 'projects',
                });
            });

        return items;
    }, [
        invoices,
        quotes,
        portal.allow_quote_acceptance,
        contracts,
        showPropertiesTab,
        rentPayments,
        leaseAgreements,
        propertyMaintenances,
        tickets,
        projects,
    ]);

    const unreadNotificationsCount = useMemo(
        () =>
            portalNotifications.filter(
                (item) => !readNotificationIds.includes(item.id),
            ).length,
        [portalNotifications, readNotificationIds],
    );

    const handleMarkAllRead = () => {
        const merged = Array.from(
            new Set([
                ...readNotificationIds,
                ...portalNotifications.map((item) => item.id),
            ]),
        );
        persistReadNotifications(merged);
    };

    const handleNotificationSelect = (item: PortalNotificationItem) => {
        if (!readNotificationIds.includes(item.id)) {
            persistReadNotifications([...readNotificationIds, item.id]);
        }
        setNotificationsOpen(false);
        setActiveTab(item.targetTab);
        if (typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    const primaryContact = authenticatedContact ?? portal.contact ?? null;
    const profileDisplayName = primaryContact?.name || company.name;
    const profileRoleOrCompany = primaryContact
        ? company.name
        : showPropertiesTab && rentedProperties.length > 0
          ? 'Tenant Account'
          : company.industry || 'Client Account';
    const profileEmail = primaryContact?.email || company.email || null;
    const profilePhone = primaryContact?.phone || company.phone || null;
    const profileInitials = getInitials(profileDisplayName);
    const portalStatusLabel = authenticatedContact
        ? 'Signed In'
        : portal.require_password
          ? 'Protected Access'
          : 'Active Portal';

    const handleCopyPortalLink = () => {
        if (typeof window === 'undefined') return;
        const url = `${window.location.origin}/portal/${portal.token}`;
        if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(url).then(() => {
                setCopiedPortalLink(true);
                window.setTimeout(() => setCopiedPortalLink(false), 2000);
            });
        }
    };

    const activeSectionMeta = SECTION_META[activeTab];
    const ActiveSectionIcon =
        visibleTabs.find((t) => t.key === activeTab)?.icon ?? FolderKanban;

    const renderNotificationIcon = (tone: PortalNotificationTone) => {
        switch (tone) {
            case 'rose':
                return <AlertCircle className="h-4 w-4 text-[#8E1F0B]" />;
            case 'amber':
                return <Clock className="h-4 w-4 text-[#92400E]" />;
            case 'emerald':
                return <CheckCircle2 className="h-4 w-4 text-[#008060]" />;
            case 'indigo':
                return <FileSignature className="h-4 w-4 text-[#3730A3]" />;
            default:
                return <Bell className="h-4 w-4 text-[#0369A1]" />;
        }
    };

    const renderSidebarContent = (isMobileDrawer = false) => (
        <div className="flex h-full flex-col bg-white">
            {/* Workspace Brand Header */}
            <div className="border-b border-[#E3E3E3] px-4 py-4">
                <div className="flex items-center justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-3">
                        {resolvedLogoUrl ? (
                            <img
                                src={resolvedLogoUrl}
                                alt={orgName}
                                className="h-9 w-9 shrink-0 rounded-xl border border-[#E3E3E3] bg-white object-contain p-0.5"
                            />
                        ) : (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#008060] text-white">
                                <Globe className="h-4 w-4" />
                            </div>
                        )}
                        <div className="min-w-0">
                            <div className="truncate text-[14px] font-semibold text-[#303030]">
                                {orgName}
                            </div>
                            <div className="flex items-center gap-1 text-[11.5px] font-medium text-[#616161]">
                                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#008060]" />
                                <span className="truncate">Client Portal</span>
                            </div>
                        </div>
                    </div>

                    {isMobileDrawer && (
                        <button
                            type="button"
                            onClick={() => setMobileSidebarOpen(false)}
                            aria-label="Close navigation menu"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#616161] transition hover:bg-[#F7F7F7] hover:text-[#303030]"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    )}
                </div>

                <div className="mt-3 rounded-lg border border-[#E3E3E3] bg-[#F7F7F7] px-3 py-2">
                    <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#303030]">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-[#008060]" />
                        <span className="truncate">{company.name}</span>
                    </div>
                    <div className="mt-0.5 truncate text-[11.5px] text-[#616161]">
                        {portal.name}
                    </div>
                </div>
            </div>

            {/* Vertical Sidebar Navigation Menus */}
            <div className="flex-1 overflow-y-auto px-3 py-4">
                <div className="px-2.5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[#616161]">
                    Portal Menu
                </div>
                <nav aria-label="Client portal navigation" className="space-y-1">
                    {visibleTabs.map((tab) => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => {
                                    setActiveTab(tab.key);
                                    setMobileSidebarOpen(false);
                                }}
                                className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13.5px] transition ${
                                    active
                                        ? 'bg-[#ECFDF5] font-semibold text-[#0C5132] ring-1 ring-[#A7F3C9]'
                                        : 'font-medium text-[#4A4A4A] hover:bg-[#F7F7F7] hover:text-[#303030]'
                                }`}
                            >
                                <span className="flex min-w-0 items-center gap-2.5">
                                    <Icon
                                        className={`h-4 w-4 shrink-0 ${
                                            active
                                                ? 'text-[#008060]'
                                                : 'text-[#616161]'
                                        }`}
                                    />
                                    <span className="truncate">{tab.label}</span>
                                </span>
                                <span
                                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                        active
                                            ? 'bg-[#008060] text-white'
                                            : 'bg-[#EBEBEB] text-[#4A4A4A]'
                                    }`}
                                >
                                    {tabCounts[tab.key]}
                                </span>
                            </button>
                        );
                    })}
                </nav>
            </div>

            {/* Support CTA & Quick Status Footer */}
            <div className="space-y-3 border-t border-[#E3E3E3] bg-[#FAFAFA] p-3.5">
                {portal.allow_ticket_creation && (
                    <div className="rounded-xl border border-[#E3E3E3] bg-white p-3">
                        <div className="text-[12px] font-semibold text-[#303030]">
                            Need Help or Support?
                        </div>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-[#616161]">
                            Open a ticket directly with the {orgName} team.
                        </p>
                        <button
                            type="button"
                            onClick={() => {
                                setMobileSidebarOpen(false);
                                setTicketModalOpen(true);
                            }}
                            className="mt-2.5 inline-flex h-8.5 w-full items-center justify-center gap-1.5 rounded-lg bg-[#008060] px-3 py-2 text-[12.5px] font-semibold text-white transition hover:bg-[#006e52]"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Submit Support Ticket
                        </button>
                    </div>
                )}

                <div className="flex items-center justify-between px-1 text-[11.5px] text-[#616161]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#303030]">
                        <span className="h-2 w-2 rounded-full bg-[#008060]" />
                        {portalStatusLabel}
                    </span>
                    <span className="truncate">ModrixCRM</span>
                </div>
            </div>
        </div>
    );

    return (
        <div className="min-h-screen bg-[#F4F5F7] text-[14px] text-[#303030]">
            <Head title={`${portal.name} | ${orgName}`} />

            {/* Desktop Fixed Left Sidebar */}
            <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-[#E3E3E3] lg:bg-white">
                {renderSidebarContent(false)}
            </aside>

            {/* Mobile / Tablet Slide-Over Drawer */}
            {mobileSidebarOpen && (
                <div className="fixed inset-0 z-50 flex lg:hidden">
                    <div
                        className="fixed inset-0 bg-black/40 transition-opacity"
                        onClick={() => setMobileSidebarOpen(false)}
                    />
                    <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-[#E3E3E3] bg-white shadow-2xl">
                        {renderSidebarContent(true)}
                    </aside>
                </div>
            )}

            {/* Main Content Shell */}
            <div className="flex min-h-screen flex-col lg:pl-64">
                {/* Sticky Top Bar */}
                <header className="sticky top-0 z-20 border-b border-[#E3E3E3] bg-white">
                    <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
                        {/* Left: Mobile Menu Button + Active Section Title & Subtitle */}
                        <div className="flex min-w-0 items-center gap-3">
                            <button
                                type="button"
                                onClick={() => setMobileSidebarOpen(true)}
                                aria-label="Open portal navigation"
                                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E3E3E3] bg-white text-[#303030] transition hover:bg-[#F7F7F7] lg:hidden"
                            >
                                <Menu className="h-5 w-5" />
                            </button>

                            <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E3E3E3] bg-[#F7F7F7] text-[#008060] sm:flex">
                                <ActiveSectionIcon className="h-4 w-4" />
                            </div>

                            <div className="min-w-0">
                                <h1 className="truncate text-[16px] font-semibold text-[#303030]">
                                    {activeSectionMeta.title}
                                </h1>
                                <p className="hidden truncate text-[12.5px] text-[#616161] sm:block">
                                    {activeSectionMeta.subtitle}
                                </p>
                            </div>
                        </div>

                        {/* Right: Notifications Bell + Client Profile */}
                        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                            {/* Notifications Bell + Popover */}
                            <div className="relative" ref={notificationsRef}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setProfileMenuOpen(false);
                                        setNotificationsOpen((prev) => !prev);
                                    }}
                                    aria-label="Portal notifications"
                                    aria-expanded={notificationsOpen}
                                    className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E3E3E3] bg-white text-[#303030] transition hover:bg-[#F7F7F7]"
                                >
                                    <Bell className="h-4 w-4 text-[#4A4A4A]" />
                                    {unreadNotificationsCount > 0 && (
                                        <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D92D20] px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
                                            {unreadNotificationsCount > 99
                                                ? '99+'
                                                : unreadNotificationsCount}
                                        </span>
                                    )}
                                </button>

                                {notificationsOpen && (
                                    <div className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-xl border border-[#E3E3E3] bg-white shadow-xl sm:w-96">
                                        <div className="flex items-center justify-between border-b border-[#E3E3E3] px-4 py-3">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[13.5px] font-semibold text-[#303030]">
                                                    Notifications
                                                </span>
                                                {unreadNotificationsCount > 0 && (
                                                    <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#0C5132] ring-1 ring-[#A7F3C9]">
                                                        {unreadNotificationsCount} unread
                                                    </span>
                                                )}
                                            </div>
                                            {unreadNotificationsCount > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={handleMarkAllRead}
                                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-[#008060] transition hover:bg-[#F7F7F7]"
                                                >
                                                    <CheckCheck className="h-3.5 w-3.5" />
                                                    Mark all read
                                                </button>
                                            )}
                                        </div>

                                        <div className="max-h-96 divide-y divide-[#E3E3E3] overflow-y-auto">
                                            {portalNotifications.length === 0 ? (
                                                <div className="px-4 py-10 text-center">
                                                    <Bell className="mx-auto mb-2 h-6 w-6 text-[#616161] opacity-60" />
                                                    <p className="text-[13px] font-medium text-[#303030]">
                                                        You&apos;re all caught up
                                                    </p>
                                                    <p className="mt-0.5 text-[12px] text-[#616161]">
                                                        Alerts for invoices, quotes, contracts, and support appear here.
                                                    </p>
                                                </div>
                                            ) : (
                                                portalNotifications.map(
                                                    (item) => {
                                                        const isUnread =
                                                            !readNotificationIds.includes(
                                                                item.id,
                                                            );
                                                        return (
                                                            <button
                                                                key={item.id}
                                                                type="button"
                                                                onClick={() =>
                                                                    handleNotificationSelect(
                                                                        item,
                                                                    )
                                                                }
                                                                className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-[#F7F7F7] ${
                                                                    isUnread
                                                                        ? 'bg-[#F0FDF4]/60'
                                                                        : 'bg-white'
                                                                }`}
                                                            >
                                                                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E3E3E3] bg-[#FAFAFA]">
                                                                    {renderNotificationIcon(
                                                                        item.tone,
                                                                    )}
                                                                </div>
                                                                <div className="min-w-0 flex-1">
                                                                    <div className="flex items-start justify-between gap-2">
                                                                        <p
                                                                            className={`text-[13px] leading-snug ${
                                                                                isUnread
                                                                                    ? 'font-semibold text-[#303030]'
                                                                                    : 'font-medium text-[#4A4A4A]'
                                                                            }`}
                                                                        >
                                                                            {item.title}
                                                                        </p>
                                                                        {isUnread ? (
                                                                            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#008060]" />
                                                                        ) : (
                                                                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#616161]" />
                                                                        )}
                                                                    </div>
                                                                    <p className="mt-0.5 line-clamp-2 text-[12px] text-[#616161]">
                                                                        {item.body}
                                                                    </p>
                                                                    <p className="mt-1 text-[11px] font-medium text-[#008060]">
                                                                        {item.meta}
                                                                    </p>
                                                                </div>
                                                            </button>
                                                        );
                                                    },
                                                )
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Client Profile Button + Popover */}
                            <div className="relative" ref={profileMenuRef}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setNotificationsOpen(false);
                                        setProfileMenuOpen((prev) => !prev);
                                    }}
                                    aria-expanded={profileMenuOpen}
                                    className="inline-flex items-center gap-2.5 rounded-lg border border-[#E3E3E3] bg-white py-1.5 pl-2 pr-2.5 text-left transition hover:bg-[#F7F7F7]"
                                >
                                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#008060] text-[11.5px] font-bold text-white">
                                        {profileInitials}
                                    </div>
                                    <div className="hidden min-w-0 max-w-[160px] sm:block">
                                        <div className="truncate text-[13px] font-semibold leading-tight text-[#303030]">
                                            {profileDisplayName}
                                        </div>
                                        <div className="truncate text-[11px] leading-tight text-[#616161]">
                                            {profileRoleOrCompany}
                                        </div>
                                    </div>
                                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#616161]" />
                                </button>

                                {profileMenuOpen && (
                                    <div className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-xl border border-[#E3E3E3] bg-white shadow-xl">
                                        {/* Profile Header */}
                                        <div className="border-b border-[#E3E3E3] bg-[#FAFAFA] p-4">
                                            <div className="flex items-start gap-3">
                                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#008060] text-[13px] font-bold text-white">
                                                    {profileInitials}
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <div className="truncate text-[14px] font-semibold text-[#303030]">
                                                        {profileDisplayName}
                                                    </div>
                                                    {primaryContact?.role_title && (
                                                        <div className="truncate text-[12px] text-[#616161]">
                                                            {primaryContact.role_title}
                                                        </div>
                                                    )}
                                                    <div className="mt-1.5">
                                                        <Badge variant="emerald" dot>
                                                            {portalStatusLabel}
                                                        </Badge>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Client Details */}
                                        <div className="space-y-2.5 px-4 py-3.5 text-[12.5px]">
                                            <div className="flex items-center justify-between gap-3">
                                                <span className="inline-flex items-center gap-1.5 text-[#616161]">
                                                    <UserIcon className="h-3.5 w-3.5 shrink-0" />
                                                    Contact
                                                </span>
                                                <span className="truncate font-medium text-[#303030]">
                                                    {primaryContact?.name || '—'}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between gap-3">
                                                <span className="inline-flex items-center gap-1.5 text-[#616161]">
                                                    <Building2 className="h-3.5 w-3.5 shrink-0" />
                                                    Company
                                                </span>
                                                <span className="truncate font-medium text-[#303030]">
                                                    {company.name}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between gap-3">
                                                <span className="inline-flex items-center gap-1.5 text-[#616161]">
                                                    <Mail className="h-3.5 w-3.5 shrink-0" />
                                                    Email
                                                </span>
                                                <span className="truncate font-medium text-[#303030]">
                                                    {profileEmail || '—'}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between gap-3">
                                                <span className="inline-flex items-center gap-1.5 text-[#616161]">
                                                    <Phone className="h-3.5 w-3.5 shrink-0" />
                                                    Phone
                                                </span>
                                                <span className="truncate font-medium text-[#303030]">
                                                    {profilePhone || '—'}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between gap-3">
                                                <span className="inline-flex items-center gap-1.5 text-[#616161]">
                                                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#008060]" />
                                                    Portal Status
                                                </span>
                                                <span className="truncate font-medium text-[#0C5132]">
                                                    {authenticatedContact
                                                        ? 'Verified Session'
                                                        : 'Active Link'}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Popover Actions */}
                                        <div className="space-y-1 border-t border-[#E3E3E3] bg-[#FAFAFA] p-2">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setProfileMenuOpen(false);
                                                    setProfileModalOpen(true);
                                                }}
                                                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-[#303030] transition hover:bg-white"
                                            >
                                                <UserIcon className="h-4 w-4 text-[#008060]" />
                                                View Profile Summary
                                            </button>

                                            <button
                                                type="button"
                                                onClick={handleCopyPortalLink}
                                                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-[#303030] transition hover:bg-white"
                                            >
                                                {copiedPortalLink ? (
                                                    <>
                                                        <Check className="h-4 w-4 text-[#008060]" />
                                                        <span className="text-[#0C5132]">
                                                            Portal Link Copied
                                                        </span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Copy className="h-4 w-4 text-[#616161]" />
                                                        <span>Copy Portal Link</span>
                                                    </>
                                                )}
                                            </button>

                                            {authenticatedContact ? (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        router.post(
                                                            '/portal/logout',
                                                            {
                                                                portal_token:
                                                                    portal.token,
                                                            },
                                                        )
                                                    }
                                                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-[#8E1F0B] transition hover:bg-[#FEE8EB]/60"
                                                >
                                                    <LogOut className="h-4 w-4" />
                                                    Sign Out
                                                </button>
                                            ) : (
                                                <Link
                                                    href={`/portal/login?portal=${portal.token}`}
                                                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-[#303030] transition hover:bg-white"
                                                >
                                                    <Lock className="h-4 w-4 text-[#008060]" />
                                                    Client Sign In
                                                </Link>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </header>

                {/* Main Content Body */}
                <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-6 sm:px-6 lg:px-8">
                    {portal.welcome_message && (
                        <div className="rounded-xl border border-[#E3E3E3] bg-white px-4 py-3.5 text-[13.5px] leading-relaxed text-[#303030] shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                            <span className="mr-2 font-semibold text-[#008060]">
                                Welcome:
                            </span>
                            {portal.welcome_message}
                        </div>
                    )}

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

                {/* Tab Content */}
                {showPropertiesTab && activeTab === 'properties' && (
                    <section className="space-y-5">
                        {/* Tenancy KPI Summary Cards */}
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                            <div className="rounded-xl border border-[#E3E3E3] bg-white p-3.5 shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                                <div className="flex items-center justify-between text-[11.5px] font-medium text-[#616161]">
                                    <span>
                                        {rentedProperties.length === 0 && ownedProperties.length > 0
                                            ? 'Owned Properties'
                                            : 'Currently Renting'}
                                    </span>
                                    <Home className="h-3.5 w-3.5 text-[#008060]" />
                                </div>
                                <div className="mt-1 text-[17px] font-semibold tabular-nums text-[#303030]">
                                    {rentedProperties.length === 0 && ownedProperties.length > 0
                                        ? ownedProperties.length
                                        : rentedProperties.length}
                                </div>
                                <div className="mt-0.5 text-[11px] text-[#616161]">
                                    {rentedProperties.length === 0 && ownedProperties.length > 0
                                        ? `Owned unit${ownedProperties.length === 1 ? '' : 's'}`
                                        : `Occupied unit${rentedProperties.length === 1 ? '' : 's'}`}
                                </div>
                            </div>

                            <div className="rounded-xl border border-[#E3E3E3] bg-white p-3.5 shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                                <div className="flex items-center justify-between text-[11.5px] font-medium text-[#616161]">
                                    <span>Active Leases</span>
                                    <FileSignature className="h-3.5 w-3.5 text-[#008060]" />
                                </div>
                                <div className="mt-1 text-[17px] font-semibold tabular-nums text-[#303030]">
                                    {activeLeases.length}
                                </div>
                                <div className="mt-0.5 text-[11px] text-[#616161]">
                                    {leaseAgreements.length} total contract
                                    {leaseAgreements.length === 1 ? '' : 's'}
                                </div>
                            </div>

                            <div className="rounded-xl border border-[#E3E3E3] bg-white p-3.5 shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                                <div className="flex items-center justify-between text-[11.5px] font-medium text-[#616161]">
                                    <span>Monthly / Annual</span>
                                    <Calendar className="h-3.5 w-3.5 text-[#008060]" />
                                </div>
                                <div className="mt-1 truncate text-[16px] font-semibold tabular-nums text-[#303030]">
                                    {formatMoney(
                                        monthlyEquivalentRent,
                                        tenancyCurrency,
                                    )}
                                    <span className="text-[11px] font-normal text-[#616161]">
                                        /mo
                                    </span>
                                </div>
                                <div className="mt-0.5 truncate text-[11px] text-[#616161]">
                                    {formatMoney(
                                        annualEquivalentRent,
                                        tenancyCurrency,
                                    )}
                                    /yr
                                </div>
                            </div>

                            <div className="rounded-xl border border-[#E3E3E3] bg-white p-3.5 shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                                <div className="flex items-center justify-between text-[11.5px] font-medium text-[#616161]">
                                    <span>Total Rent Paid</span>
                                    <CheckCircle2 className="h-3.5 w-3.5 text-[#008060]" />
                                </div>
                                <div className="mt-1 truncate text-[16px] font-semibold tabular-nums text-[#0C5132]">
                                    {formatMoney(
                                        totalRentPaid,
                                        tenancyCurrency,
                                    )}
                                </div>
                                <div className="mt-0.5 text-[11px] text-[#616161]">
                                    {
                                        rentPayments.filter(
                                            (p) => p.status === 'paid',
                                        ).length
                                    }{' '}
                                    paid installment
                                    {rentPayments.filter(
                                        (p) => p.status === 'paid',
                                    ).length === 1
                                        ? ''
                                        : 's'}
                                </div>
                            </div>

                            <div className="rounded-xl border border-[#E3E3E3] bg-white p-3.5 shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                                <div className="flex items-center justify-between text-[11.5px] font-medium text-[#616161]">
                                    <span>Upcoming / Due</span>
                                    <CreditCard className="h-3.5 w-3.5 text-[#008060]" />
                                </div>
                                <div
                                    className={`mt-1 truncate text-[16px] font-semibold tabular-nums ${
                                        overdueRentCount > 0
                                            ? 'text-[#8E1F0B]'
                                            : 'text-[#303030]'
                                    }`}
                                >
                                    {formatMoney(
                                        upcomingRentDue,
                                        tenancyCurrency,
                                    )}
                                </div>
                                <div className="mt-0.5 text-[11px] text-[#616161]">
                                    {overdueRentCount > 0
                                        ? `${overdueRentCount} overdue`
                                        : 'Scheduled balance'}
                                </div>
                            </div>

                            <div className="rounded-xl border border-[#E3E3E3] bg-white p-3.5 shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                                <div className="flex items-center justify-between text-[11.5px] font-medium text-[#616161]">
                                    <span>Security Deposits</span>
                                    <KeyRound className="h-3.5 w-3.5 text-[#008060]" />
                                </div>
                                <div className="mt-1 truncate text-[16px] font-semibold tabular-nums text-[#303030]">
                                    {formatMoney(
                                        totalSecurityDeposits,
                                        tenancyCurrency,
                                    )}
                                </div>
                                <div className="mt-0.5 text-[11px] text-[#616161]">
                                    Held on active leases
                                </div>
                            </div>
                        </div>

                        {/* 1. Properties Currently Renting */}
                        {(rentedProperties.length > 0 || ownedProperties.length === 0) && (
                        <div className="rounded-xl border border-[#E3E3E3] bg-white p-5 shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h2 className="text-[16px] font-semibold text-[#303030]">
                                        Properties Currently Renting
                                    </h2>
                                    <p className="text-[13px] text-[#616161]">
                                        Active units, lease periods, rent terms,
                                        and upcoming renewal dates.
                                    </p>
                                </div>
                                {portal.allow_ticket_creation &&
                                    rentedProperties.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                ticketForm.setData(
                                                    'subject',
                                                    `Maintenance / Tenancy Request — ${rentedProperties[0].code} ${rentedProperties[0].name}`,
                                                );
                                                setTicketModalOpen(true);
                                            }}
                                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3 text-[12.5px] font-medium text-[#303030] transition hover:bg-[#F7F7F7]"
                                        >
                                            <Wrench className="h-3.5 w-3.5 text-[#008060]" />
                                            Request Maintenance / Support
                                        </button>
                                    )}
                            </div>

                            {rentedProperties.length === 0 ? (
                                <div className="rounded-xl border border-dashed border-[#E3E3E3] bg-[#F7F7F7]/60 py-8 text-center">
                                    <Home className="mx-auto h-6 w-6 text-[#616161]" />
                                    <p className="mt-2 text-[14px] font-medium text-[#303030]">
                                        No active rented properties
                                    </p>
                                    <p className="mt-0.5 text-[13px] text-[#616161]">
                                        Properties leased to your account will
                                        appear here automatically.
                                    </p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                    {rentedProperties.map((prop) => {
                                        const agr = prop.current_agreement;
                                        const rentAmount =
                                            agr?.rental_amount ??
                                            prop.lease_amount ??
                                            prop.monthly_rent;
                                        const rentFreq =
                                            agr?.payment_frequency ??
                                            prop.rental_frequency ??
                                            prop.lease_frequency ??
                                            'monthly';
                                        const startDate =
                                            agr?.start_date ??
                                            prop.lease_start_date;
                                        const endDate =
                                            agr?.end_date ??
                                            prop.lease_end_date;
                                        const renewalDate =
                                            agr?.next_renewal_date ??
                                            prop.next_renewal_date ??
                                            endDate;
                                        const daysRem =
                                            agr?.days_remaining ??
                                            prop.days_until_expiry;
                                        const locationParts = [
                                            prop.unit_number
                                                ? `Unit ${prop.unit_number}`
                                                : null,
                                            prop.building_name,
                                            prop.address,
                                            prop.city,
                                        ].filter(Boolean);

                                        return (
                                            <div
                                                key={prop.id}
                                                className="flex flex-col justify-between rounded-xl border border-[#E3E3E3] bg-[#FAFAFA] p-4"
                                            >
                                                <div>
                                                    <div className="flex items-start justify-between gap-3">
                                                        <div className="min-w-0">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <span className="font-mono text-[12px] font-semibold text-[#616161]">
                                                                    {prop.code}
                                                                </span>
                                                                <Badge
                                                                    variant={
                                                                        PROPERTY_STATUS_VARIANTS[
                                                                            prop
                                                                                .status
                                                                        ] ??
                                                                        'indigo'
                                                                    }
                                                                    dot
                                                                >
                                                                    {prop.status ===
                                                                    'leased'
                                                                        ? 'Occupied'
                                                                        : formatLabel(
                                                                              prop.status,
                                                                          )}
                                                                </Badge>
                                                                <Badge variant="neutral">
                                                                    {formatLabel(
                                                                        prop.property_type,
                                                                    )}
                                                                </Badge>
                                                            </div>
                                                            <h3 className="mt-1.5 text-[15.5px] font-semibold text-[#303030]">
                                                                {prop.name}
                                                            </h3>
                                                            {locationParts.length >
                                                                0 && (
                                                                <p className="mt-1 flex items-center gap-1 text-[12.5px] text-[#616161]">
                                                                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#008060]" />
                                                                    <span>
                                                                        {locationParts.join(
                                                                            ' • ',
                                                                        )}
                                                                    </span>
                                                                </p>
                                                            )}
                                                        </div>

                                                        <div className="shrink-0 text-right">
                                                            <div className="text-[16px] font-semibold tabular-nums text-[#008060]">
                                                                {formatMoney(
                                                                    rentAmount,
                                                                    agr?.currency ||
                                                                        prop.currency,
                                                                )}
                                                            </div>
                                                            <div className="text-[11.5px] text-[#616161]">
                                                                per{' '}
                                                                {formatLabel(
                                                                    rentFreq,
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E3E3E3] pt-3 text-[12.5px]">
                                                    <div className="text-[#616161]">
                                                        <div>
                                                            Lease:{' '}
                                                            <strong className="text-[#303030]">
                                                                {formatDate(
                                                                    startDate,
                                                                )}
                                                            </strong>{' '}
                                                            –{' '}
                                                            <strong className="text-[#303030]">
                                                                {formatDate(
                                                                    endDate,
                                                                )}
                                                            </strong>
                                                        </div>
                                                        {renewalDate && (
                                                            <div>
                                                                Renewal Date:{' '}
                                                                <strong className="text-[#303030]">
                                                                    {formatDate(
                                                                        renewalDate,
                                                                    )}
                                                                </strong>
                                                            </div>
                                                        )}
                                                    </div>
                                                    {renderDaysRemainingPill(
                                                        daysRem,
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                        )}

                        {/* 2. Lease & Rental Agreements (Contracts) */}
                        <div className="overflow-hidden rounded-xl border border-[#E3E3E3] bg-white shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                            <div className="border-b border-[#E3E3E3] px-5 py-4">
                                <h2 className="text-[16px] font-semibold text-[#303030]">
                                    Lease &amp; Rental Agreements (Contracts)
                                </h2>
                                <p className="text-[13px] text-[#616161]">
                                    Executed tenancy agreements, renewals,
                                    deposit terms, and expiration countdown.
                                </p>
                            </div>

                            {leaseAgreements.length === 0 ? (
                                <div className="px-5 py-8 text-center text-[13.5px] text-[#616161]">
                                    No lease or rental agreements on file yet.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full border-collapse text-left text-[13px]">
                                        <thead>
                                            <tr className="border-b border-[#E3E3E3] bg-[#F7F7F7] text-[11.5px] font-semibold uppercase tracking-wide text-[#616161]">
                                                <th className="px-4 py-3">
                                                    Agreement #
                                                </th>
                                                <th className="px-3 py-3">
                                                    Property
                                                </th>
                                                <th className="px-3 py-3">
                                                    Type
                                                </th>
                                                <th className="px-3 py-3">
                                                    Rent &amp; Frequency
                                                </th>
                                                <th className="px-3 py-3">
                                                    Deposit
                                                </th>
                                                <th className="px-3 py-3">
                                                    Lease Period &amp; Renewal
                                                </th>
                                                <th className="px-3 py-3">
                                                    Days Remaining
                                                </th>
                                                <th className="px-3 py-3">
                                                    Status
                                                </th>
                                                <th className="px-4 py-3 text-right">
                                                    Details
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#E3E3E3]">
                                            {leaseAgreements.map((agr) => (
                                                <tr
                                                    key={agr.id}
                                                    className="hover:bg-[#F7F7F7]/60"
                                                >
                                                    <td className="px-4 py-3.5">
                                                        <div className="flex items-center gap-1.5 font-semibold text-[#303030]">
                                                            <span>
                                                                {
                                                                    agr.agreement_number
                                                                }
                                                            </span>
                                                            <Badge variant="neutral">
                                                                v
                                                                {agr.version ||
                                                                    1}
                                                            </Badge>
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-3.5">
                                                        <div className="font-medium text-[#303030]">
                                                            {agr.property
                                                                ? `${agr.property.code} • ${agr.property.name}`
                                                                : '—'}
                                                        </div>
                                                        {agr.property && (
                                                            <div className="text-[11.5px] text-[#616161]">
                                                                {[
                                                                    agr.property
                                                                        .unit_number
                                                                        ? `Unit ${agr.property.unit_number}`
                                                                        : null,
                                                                    agr.property
                                                                        .city,
                                                                ]
                                                                    .filter(
                                                                        Boolean,
                                                                    )
                                                                    .join(
                                                                        ' • ',
                                                                    )}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3.5 capitalize text-[#303030]">
                                                        {formatLabel(
                                                            agr.rental_type,
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3.5">
                                                        <div className="font-semibold tabular-nums text-[#303030]">
                                                            {formatMoney(
                                                                agr.rental_amount,
                                                                agr.currency,
                                                            )}
                                                        </div>
                                                        <div className="text-[11.5px] text-[#616161]">
                                                            {formatLabel(
                                                                agr.payment_frequency,
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-3.5 tabular-nums text-[#303030]">
                                                        {agr.security_deposit
                                                            ? formatMoney(
                                                                  agr.security_deposit,
                                                                  agr.currency,
                                                              )
                                                            : '—'}
                                                    </td>
                                                    <td className="px-3 py-3.5 text-[12px] text-[#616161]">
                                                        <div className="font-medium text-[#303030]">
                                                            {formatDate(
                                                                agr.start_date,
                                                            )}{' '}
                                                            –{' '}
                                                            {formatDate(
                                                                agr.end_date,
                                                            )}
                                                        </div>
                                                        {agr.next_renewal_date && (
                                                            <div>
                                                                Renewal:{' '}
                                                                {formatDate(
                                                                    agr.next_renewal_date,
                                                                )}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3.5">
                                                        {[
                                                            'active',
                                                            'expiring_soon',
                                                            'renewal_pending',
                                                            'expired',
                                                        ].includes(agr.status)
                                                            ? renderDaysRemainingPill(
                                                                  agr.days_remaining,
                                                              )
                                                            : '—'}
                                                    </td>
                                                    <td className="px-3 py-3.5">
                                                        <Badge
                                                            variant={
                                                                LEASE_AGREEMENT_VARIANTS[
                                                                    agr.status
                                                                ] ?? 'neutral'
                                                            }
                                                            dot
                                                        >
                                                            {formatLabel(
                                                                agr.status,
                                                            )}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-4 py-3.5 text-right">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setViewingLeaseAgreementId(
                                                                    agr.id,
                                                                )
                                                            }
                                                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2.5 text-[12px] font-medium text-[#303030] hover:bg-[#F7F7F7]"
                                                        >
                                                            <Eye className="h-3.5 w-3.5 text-[#008060]" />
                                                            Terms
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>

                        {/* 3. Rent Payment Schedule & History */}
                        <div className="overflow-hidden rounded-xl border border-[#E3E3E3] bg-white shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                            <div className="border-b border-[#E3E3E3] px-5 py-4">
                                <h2 className="text-[16px] font-semibold text-[#303030]">
                                    Rent Payment Schedule &amp; History
                                </h2>
                                <p className="text-[13px] text-[#616161]">
                                    Scheduled rent installments, payment status,
                                    and recorded payment references.
                                </p>
                            </div>

                            {rentPayments.length === 0 ? (
                                <div className="px-5 py-8 text-center text-[13.5px] text-[#616161]">
                                    No rent payment records available yet.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full border-collapse text-left text-[13px]">
                                        <thead>
                                            <tr className="border-b border-[#E3E3E3] bg-[#F7F7F7] text-[11.5px] font-semibold uppercase tracking-wide text-[#616161]">
                                                <th className="px-4 py-3">
                                                    Due Date
                                                </th>
                                                <th className="px-3 py-3">
                                                    Property / Agreement
                                                </th>
                                                <th className="px-3 py-3 text-right">
                                                    Amount Due
                                                </th>
                                                <th className="px-3 py-3 text-right">
                                                    Amount Paid
                                                </th>
                                                <th className="px-3 py-3">
                                                    Paid Date
                                                </th>
                                                <th className="px-3 py-3">
                                                    Method / Reference
                                                </th>
                                                <th className="px-4 py-3">
                                                    Status
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#E3E3E3]">
                                            {rentPayments.map((pay) => (
                                                <tr
                                                    key={pay.id}
                                                    className="hover:bg-[#F7F7F7]/60"
                                                >
                                                    <td className="px-4 py-3.5 font-medium text-[#303030]">
                                                        {formatDate(
                                                            pay.due_date,
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3.5">
                                                        <div className="font-medium text-[#303030]">
                                                            {pay.property
                                                                ? `${pay.property.code} • ${pay.property.name}`
                                                                : '—'}
                                                        </div>
                                                        {pay.agreement && (
                                                            <div className="text-[11.5px] text-[#616161]">
                                                                {
                                                                    pay
                                                                        .agreement
                                                                        .agreement_number
                                                                }
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3.5 text-right font-semibold tabular-nums text-[#303030]">
                                                        {formatMoney(
                                                            pay.amount_due,
                                                            pay.currency,
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3.5 text-right font-semibold tabular-nums text-[#0C5132]">
                                                        {formatMoney(
                                                            pay.amount_paid,
                                                            pay.currency,
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3.5 text-[#616161]">
                                                        {formatDate(
                                                            pay.paid_date,
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3.5 text-[12px] text-[#616161]">
                                                        <div>
                                                            {pay.payment_method
                                                                ? formatLabel(
                                                                      pay.payment_method,
                                                                  )
                                                                : '—'}
                                                        </div>
                                                        {pay.reference && (
                                                            <div className="font-mono text-[11px] text-[#303030]">
                                                                Ref:{' '}
                                                                {pay.reference}
                                                            </div>
                                                        )}
                                                        {pay.invoice && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setActiveTab(
                                                                        'invoices',
                                                                    );
                                                                    setViewingInvoiceId(
                                                                        pay
                                                                            .invoice!
                                                                            .id,
                                                                    );
                                                                }}
                                                                className="text-[11.5px] font-medium text-[#008060] hover:underline"
                                                            >
                                                                Invoice{' '}
                                                                {
                                                                    pay.invoice
                                                                        .number
                                                                }
                                                            </button>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3.5">
                                                        <Badge
                                                            variant={
                                                                RENT_PAYMENT_VARIANTS[
                                                                    pay.status
                                                                ] ?? 'neutral'
                                                            }
                                                            dot
                                                        >
                                                            {formatLabel(
                                                                pay.status,
                                                            )}
                                                        </Badge>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>

                        {/* 4. Owned Properties (shown when Landlord / Owner) */}
                        {ownedProperties.length > 0 && (
                            <div className="overflow-hidden rounded-xl border border-[#E3E3E3] bg-white shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                                <div className="border-b border-[#E3E3E3] px-5 py-4">
                                    <h2 className="text-[16px] font-semibold text-[#303030]">
                                        Owned Properties (
                                        {ownedProperties.length})
                                    </h2>
                                    <p className="text-[13px] text-[#616161]">
                                        Properties registered under your
                                        ownership portfolio.
                                    </p>
                                </div>
                                <div className="divide-y divide-[#E3E3E3]">
                                    {ownedProperties.map((prop) => (
                                        <div
                                            key={prop.id}
                                            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                                        >
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="font-mono text-[12px] font-semibold text-[#616161]">
                                                        {prop.code}
                                                    </span>
                                                    <span className="font-semibold text-[#303030]">
                                                        {prop.name}
                                                    </span>
                                                    <Badge
                                                        variant={
                                                            PROPERTY_STATUS_VARIANTS[
                                                                prop.status
                                                            ] ?? 'neutral'
                                                        }
                                                        dot
                                                    >
                                                        {formatLabel(
                                                            prop.status,
                                                        )}
                                                    </Badge>
                                                </div>
                                                <div className="mt-0.5 text-[12.5px] text-[#616161]">
                                                    {[
                                                        formatLabel(
                                                            prop.property_type,
                                                        ),
                                                        prop.unit_number
                                                            ? `Unit ${prop.unit_number}`
                                                            : null,
                                                        prop.city,
                                                        prop.tenant_contact
                                                            ? `Current Tenant: ${prop.tenant_contact.name}`
                                                            : null,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(' • ')}
                                                </div>
                                            </div>
                                            {prop.monthly_rent && (
                                                <div className="text-right text-[13.5px] font-semibold text-[#008060]">
                                                    {formatMoney(
                                                        prop.monthly_rent,
                                                        prop.currency,
                                                    )}
                                                    /mo
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* 5. Maintenance Requests */}
                        <div className="overflow-hidden rounded-xl border border-[#E3E3E3] bg-white shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                            <div className="border-b border-[#E3E3E3] px-5 py-4">
                                <h2 className="text-[16px] font-semibold text-[#303030]">
                                    Maintenance Requests
                                </h2>
                                <p className="text-[13px] text-[#616161]">
                                    Scheduled and historical maintenance service
                                    requests for your properties.
                                </p>
                            </div>

                            {propertyMaintenances.length === 0 ? (
                                <div className="px-5 py-8 text-center text-[13.5px] text-[#616161]">
                                    No maintenance requests logged for your
                                    properties.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full border-collapse text-left text-[13px]">
                                        <thead>
                                            <tr className="border-b border-[#E3E3E3] bg-[#F7F7F7] text-[11.5px] font-semibold uppercase tracking-wide text-[#616161]">
                                                <th className="px-4 py-3">
                                                    Request
                                                </th>
                                                <th className="px-3 py-3">
                                                    Property
                                                </th>
                                                <th className="px-3 py-3">
                                                    Category
                                                </th>
                                                <th className="px-3 py-3">
                                                    Priority
                                                </th>
                                                <th className="px-3 py-3">
                                                    Reported / Scheduled /
                                                    Completed
                                                </th>
                                                <th className="px-4 py-3">
                                                    Status
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#E3E3E3]">
                                            {propertyMaintenances.map((m) => (
                                                <tr
                                                    key={m.id}
                                                    className="hover:bg-[#F7F7F7]/60"
                                                >
                                                    <td className="px-4 py-3.5">
                                                        <div className="font-semibold text-[#303030]">
                                                            {m.title}
                                                        </div>
                                                        {m.description && (
                                                            <div className="mt-0.5 line-clamp-2 text-[12px] text-[#616161]">
                                                                {m.description}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3.5 text-[#303030]">
                                                        {m.property
                                                            ? `${m.property.code} • ${m.property.name}`
                                                            : '—'}
                                                    </td>
                                                    <td className="px-3 py-3.5 text-[#616161]">
                                                        {formatLabel(
                                                            m.category,
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3.5">
                                                        <Badge
                                                            variant={
                                                                PRIORITY_VARIANTS[
                                                                    m.priority
                                                                ] ?? 'neutral'
                                                            }
                                                        >
                                                            {formatLabel(
                                                                m.priority,
                                                            )}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-3 py-3.5 text-[12px] text-[#616161]">
                                                        <div>
                                                            Reported:{' '}
                                                            {formatDate(
                                                                m.reported_date,
                                                            )}
                                                        </div>
                                                        {m.scheduled_date && (
                                                            <div>
                                                                Scheduled:{' '}
                                                                {formatDate(
                                                                    m.scheduled_date,
                                                                )}
                                                            </div>
                                                        )}
                                                        {m.completion_date && (
                                                            <div className="text-[#0C5132]">
                                                                Completed:{' '}
                                                                {formatDate(
                                                                    m.completion_date,
                                                                )}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3.5">
                                                        <Badge
                                                            variant={
                                                                MAINTENANCE_STATUS_VARIANTS[
                                                                    m.status
                                                                ] ?? 'neutral'
                                                            }
                                                            dot
                                                        >
                                                            {formatLabel(
                                                                m.status,
                                                            )}
                                                        </Badge>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </section>
                )}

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

                </main>

                <footer className="border-t border-[#E3E3E3] bg-white px-4 py-4 text-center text-[12px] text-[#616161] sm:px-6 lg:px-8">
                    Customer Self-Service Portal • Powered by {orgName} &amp; ModrixCRM
                </footer>
            </div>

            {/* Client Profile Summary Modal */}
            <Modal
                open={profileModalOpen}
                onClose={() => setProfileModalOpen(false)}
                title="Client Profile Summary"
                subtitle={`${company.name} • ${portal.name}`}
                maxWidth="lg"
                footer={
                    <div className="flex w-full flex-wrap items-center justify-between gap-2">
                        <button
                            type="button"
                            onClick={handleCopyPortalLink}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3 text-[12.5px] font-medium text-[#303030] transition hover:bg-[#F7F7F7]"
                        >
                            {copiedPortalLink ? (
                                <>
                                    <Check className="h-3.5 w-3.5 text-[#008060]" />
                                    <span className="text-[#0C5132]">
                                        Link Copied
                                    </span>
                                </>
                            ) : (
                                <>
                                    <Copy className="h-3.5 w-3.5 text-[#616161]" />
                                    <span>Copy Portal Link</span>
                                </>
                            )}
                        </button>

                        <div className="flex items-center gap-2">
                            {authenticatedContact ? (
                                <button
                                    type="button"
                                    onClick={() =>
                                        router.post('/portal/logout', {
                                            portal_token: portal.token,
                                        })
                                    }
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-3 text-[12.5px] font-medium text-[#8E1F0B] transition hover:opacity-90"
                                >
                                    <LogOut className="h-3.5 w-3.5" />
                                    Sign Out
                                </button>
                            ) : (
                                <Link
                                    href={`/portal/login?portal=${portal.token}`}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3 text-[12.5px] font-medium text-[#303030] transition hover:bg-[#F7F7F7]"
                                >
                                    <Lock className="h-3.5 w-3.5 text-[#008060]" />
                                    Client Sign In
                                </Link>
                            )}
                            <button
                                type="button"
                                onClick={() => setProfileModalOpen(false)}
                                className="h-9 rounded-lg bg-[#008060] px-4 text-[13px] font-semibold text-white transition hover:bg-[#006e52]"
                            >
                                Done
                            </button>
                        </div>
                    </div>
                }
            >
                <div className="space-y-4 text-[13.5px] text-[#303030]">
                    {/* Identity Banner */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E3E3E3] bg-[#FAFAFA] p-4">
                        <div className="flex items-center gap-3">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#008060] text-[15px] font-bold text-white">
                                {profileInitials}
                            </div>
                            <div>
                                <div className="text-[15.5px] font-semibold text-[#303030]">
                                    {profileDisplayName}
                                </div>
                                <div className="text-[12.5px] text-[#616161]">
                                    {primaryContact?.role_title
                                        ? `${primaryContact.role_title} at ${company.name}`
                                        : company.name}
                                </div>
                            </div>
                        </div>
                        <Badge variant="emerald" dot>
                            {portalStatusLabel}
                        </Badge>
                    </div>

                    {/* Contact & Company Grid */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="rounded-xl border border-[#E3E3E3] bg-white p-3.5">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#616161]">
                                Primary Contact
                            </div>
                            <div className="mt-2 space-y-1.5 text-[13px]">
                                <div>
                                    <span className="text-[#616161]">Name: </span>
                                    <span className="font-medium text-[#303030]">
                                        {primaryContact?.name || '—'}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-[#616161]">Email: </span>
                                    <span className="font-medium text-[#303030]">
                                        {profileEmail || '—'}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-[#616161]">Phone: </span>
                                    <span className="font-medium text-[#303030]">
                                        {profilePhone || '—'}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-[#616161]">Role: </span>
                                    <span className="font-medium text-[#303030]">
                                        {primaryContact?.role_title || 'Client'}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="rounded-xl border border-[#E3E3E3] bg-white p-3.5">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#616161]">
                                Organization Details
                            </div>
                            <div className="mt-2 space-y-1.5 text-[13px]">
                                <div>
                                    <span className="text-[#616161]">Company: </span>
                                    <span className="font-medium text-[#303030]">
                                        {company.name}
                                    </span>
                                </div>
                                {company.industry && (
                                    <div>
                                        <span className="text-[#616161]">
                                            Industry:{' '}
                                        </span>
                                        <span className="font-medium text-[#303030]">
                                            {company.industry}
                                        </span>
                                    </div>
                                )}
                                {(company.domain || company.website) && (
                                    <div>
                                        <span className="text-[#616161]">
                                            Domain:{' '}
                                        </span>
                                        <span className="font-medium text-[#303030]">
                                            {company.domain || company.website}
                                        </span>
                                    </div>
                                )}
                                {[
                                    company.address,
                                    company.city,
                                    company.country,
                                    company.location,
                                ].some(Boolean) && (
                                    <div>
                                        <span className="text-[#616161]">
                                            Location:{' '}
                                        </span>
                                        <span className="font-medium text-[#303030]">
                                            {[
                                                company.address,
                                                company.city,
                                                company.country,
                                            ]
                                                .filter(Boolean)
                                                .join(', ') || company.location}
                                        </span>
                                    </div>
                                )}
                                {company.tax_id && (
                                    <div>
                                        <span className="text-[#616161]">
                                            Tax ID:{' '}
                                        </span>
                                        <span className="font-medium text-[#303030]">
                                            {company.tax_id}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Portal Permissions & Activity */}
                    <div className="rounded-xl border border-[#E3E3E3] bg-white p-3.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#616161]">
                            Portal Access &amp; Summary
                        </div>
                        <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                            {visibleTabs.map((tab) => (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => {
                                        setActiveTab(tab.key);
                                        setProfileModalOpen(false);
                                    }}
                                    className="rounded-lg border border-[#E3E3E3] bg-[#FAFAFA] px-3 py-2 text-left transition hover:border-[#008060]"
                                >
                                    <div className="truncate text-[11.5px] text-[#616161]">
                                        {tab.label}
                                    </div>
                                    <div className="mt-0.5 text-[15px] font-semibold tabular-nums text-[#303030]">
                                        {tabCounts[tab.key]}
                                    </div>
                                </button>
                            ))}
                        </div>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E3E3E3] pt-2.5 text-[12px] text-[#616161]">
                            <span>
                                Managed by{' '}
                                <strong className="text-[#303030]">{orgName}</strong>
                            </span>
                            <span>
                                {portal.last_accessed_at
                                    ? `Last accessed ${formatDate(portal.last_accessed_at)}`
                                    : 'Active portal session'}
                            </span>
                        </div>
                    </div>
                </div>
            </Modal>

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
                                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-3 text-[13px] font-semibold text-[#8E1F0B] hover:opacity-90 disabled:opacity-50"
                                            >
                                                <XCircle className="h-4 w-4" />
                                                Decline Quote
                                            </button>
                                            <button
                                                type="button"
                                                disabled={respondingQuoteId === viewingQuote.id}
                                                onClick={() =>
                                                    handleQuoteRequestChanges(viewingQuote.id)
                                                }
                                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3 text-[13px] font-semibold text-[#303030] hover:bg-[#F7F7F7] disabled:opacity-50"
                                            >
                                                <MessageSquare className="h-4 w-4 text-[#616161]" />
                                                Request Changes
                                            </button>
                                            <button
                                                type="button"
                                                disabled={respondingQuoteId === viewingQuote.id}
                                                onClick={() => {
                                                    setQuoteSigName(
                                                        viewingQuote.contact?.name ?? '',
                                                    );
                                                    setQuoteSigOpen(true);
                                                }}
                                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3 text-[13px] font-semibold text-[#303030] hover:bg-[#F7F7F7] disabled:opacity-50"
                                            >
                                                <PenTool className="h-4 w-4 text-purple-600" />
                                                e-Signature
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
                                    <label
                                        htmlFor="portal-quote-decision-note"
                                        className="mb-1 block text-[12.5px] font-medium text-[#303030]"
                                    >
                                        Decision Note / Change Request
                                    </label>
                                    <input
                                        id="portal-quote-decision-note"
                                        type="text"
                                        value={decisionNote}
                                        onChange={(e) => {
                                            setDecisionNote(e.target.value);
                                            if (quoteChangeHint) setQuoteChangeHint(false);
                                        }}
                                        placeholder="Describe requested changes, approval note, or reason for declining..."
                                        className={inputClass}
                                    />
                                    {quoteChangeHint && (
                                        <p className="mt-1 text-[11.5px] text-amber-700">
                                            Please enter the changes you would like to request above, then click Request Changes again.
                                        </p>
                                    )}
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

            {/* Client Portal Quote e-Signature Modal */}
            <Modal
                open={quoteSigOpen && Boolean(viewingQuote)}
                onClose={() => setQuoteSigOpen(false)}
                title="Sign & Approve Quote"
                subtitle={
                    viewingQuote
                        ? `${viewingQuote.number} · ${formatMoney(
                              viewingQuote.total,
                              viewingQuote.currency,
                          )}`
                        : ''
                }
                maxWidth="md"
            >
                {viewingQuote && (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (!quoteSigName.trim()) return;
                            handleQuoteRespond(
                                viewingQuote.id,
                                'approve',
                                decisionNote,
                                quoteSigName,
                                quoteSigMethod,
                            );
                        }}
                        className="space-y-4"
                    >
                        <div className="flex gap-2">
                            {(['typed', 'drawn'] as const).map((m) => (
                                <button
                                    key={m}
                                    type="button"
                                    onClick={() => setQuoteSigMethod(m)}
                                    className={`flex-1 rounded-lg border px-3 py-1.5 text-[12px] font-semibold capitalize ${
                                        quoteSigMethod === m
                                            ? 'border-[#008060] bg-[#008060]/10 text-[#008060]'
                                            : 'border-[#CCCCCC] bg-white text-[#616161]'
                                    }`}
                                >
                                    {m === 'typed' ? 'Type Signature' : 'Draw / Pad'}
                                </button>
                            ))}
                        </div>

                        <div>
                            <label className="mb-1 block text-[12.5px] font-medium text-[#303030]">
                                Full Legal Name *
                            </label>
                            <input
                                type="text"
                                required
                                value={quoteSigName}
                                onChange={(e) => setQuoteSigName(e.target.value)}
                                placeholder="Type your full name to sign"
                                className={inputClass}
                            />
                            {quoteSigName.trim() && (
                                <div className="mt-2 rounded-lg border border-[#E3E3E3] bg-[#F7F7F7] px-4 py-3 text-center font-serif text-[22px] italic text-[#303030]">
                                    {quoteSigName}
                                </div>
                            )}
                        </div>

                        <p className="text-[11.5px] text-[#616161]">
                            By signing, you authorize acceptance of {viewingQuote.number} and its stated terms.
                        </p>

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setQuoteSigOpen(false)}
                                className="h-9 rounded-lg border border-[#CCCCCC] bg-white px-4 text-[13px] font-medium text-[#303030] hover:bg-[#F7F7F7]"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={
                                    respondingQuoteId === viewingQuote.id ||
                                    !quoteSigName.trim()
                                }
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#008060] px-4 text-[13px] font-semibold text-white hover:bg-[#006e52] disabled:opacity-50"
                            >
                                <PenTool className="h-3.5 w-3.5" />
                                Sign &amp; Approve
                            </button>
                        </div>
                    </form>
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
            {/* Lease Agreement Terms Modal */}
            <Modal
                open={Boolean(viewingLeaseAgreement)}
                onClose={() => setViewingLeaseAgreementId(null)}
                title={
                    viewingLeaseAgreement
                        ? `${viewingLeaseAgreement.agreement_number} (v${viewingLeaseAgreement.version || 1})`
                        : 'Lease Agreement Details'
                }
                subtitle={
                    viewingLeaseAgreement?.property
                        ? `${viewingLeaseAgreement.property.code} • ${viewingLeaseAgreement.property.name}`
                        : undefined
                }
                maxWidth="xl"
                footer={
                    <button
                        type="button"
                        onClick={() => setViewingLeaseAgreementId(null)}
                        className="h-9 rounded-lg border border-[#CCCCCC] bg-white px-4 text-[13px] font-medium text-[#303030] hover:bg-[#F7F7F7]"
                    >
                        Close
                    </button>
                }
            >
                {viewingLeaseAgreement && (
                    <div className="space-y-4 text-[13.5px] text-[#303030]">
                        <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E3E3E3] bg-[#F7F7F7] p-4 sm:grid-cols-2">
                            <div>
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#616161]">
                                    Property &amp; Landlord
                                </div>
                                <div className="mt-1 font-semibold text-[#303030]">
                                    {viewingLeaseAgreement.property?.name || '—'}
                                </div>
                                {viewingLeaseAgreement.property && (
                                    <div className="text-[12.5px] text-[#616161]">
                                        {[
                                            viewingLeaseAgreement.property
                                                .unit_number
                                                ? `Unit ${viewingLeaseAgreement.property.unit_number}`
                                                : null,
                                            viewingLeaseAgreement.property
                                                .building_name,
                                            viewingLeaseAgreement.property
                                                .address,
                                            viewingLeaseAgreement.property.city,
                                        ]
                                            .filter(Boolean)
                                            .join(' • ')}
                                    </div>
                                )}
                                {(viewingLeaseAgreement.landlord_company ||
                                    viewingLeaseAgreement.landlord_contact) && (
                                    <div className="mt-1.5 text-[12px] text-[#616161]">
                                        Landlord:{' '}
                                        <strong className="text-[#303030]">
                                            {viewingLeaseAgreement
                                                .landlord_company?.name ||
                                                viewingLeaseAgreement
                                                    .landlord_contact?.name}
                                        </strong>
                                    </div>
                                )}
                            </div>

                            <div className="space-y-1.5 sm:text-right">
                                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                                    <Badge
                                        variant={
                                            LEASE_AGREEMENT_VARIANTS[
                                                viewingLeaseAgreement.status
                                            ] ?? 'neutral'
                                        }
                                        dot
                                    >
                                        {formatLabel(
                                            viewingLeaseAgreement.status,
                                        )}
                                    </Badge>
                                    {renderDaysRemainingPill(
                                        viewingLeaseAgreement.days_remaining,
                                    )}
                                </div>
                                <div className="text-[15px] font-semibold text-[#008060]">
                                    {formatMoney(
                                        viewingLeaseAgreement.rental_amount,
                                        viewingLeaseAgreement.currency,
                                    )}{' '}
                                    /{' '}
                                    {formatLabel(
                                        viewingLeaseAgreement.payment_frequency,
                                    )}
                                </div>
                                {viewingLeaseAgreement.security_deposit && (
                                    <div className="text-[12px] text-[#616161]">
                                        Security Deposit:{' '}
                                        <strong className="text-[#303030]">
                                            {formatMoney(
                                                viewingLeaseAgreement.security_deposit,
                                                viewingLeaseAgreement.currency,
                                            )}
                                        </strong>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E3E3E3] bg-white p-3.5 text-[12.5px] sm:grid-cols-3">
                            <div>
                                <div className="text-[#616161]">Start Date</div>
                                <div className="font-semibold text-[#303030]">
                                    {formatDate(
                                        viewingLeaseAgreement.start_date,
                                    )}
                                </div>
                            </div>
                            <div>
                                <div className="text-[#616161]">End Date</div>
                                <div className="font-semibold text-[#303030]">
                                    {formatDate(viewingLeaseAgreement.end_date)}
                                </div>
                            </div>
                            <div>
                                <div className="text-[#616161]">
                                    Renewal Date
                                </div>
                                <div className="font-semibold text-[#303030]">
                                    {formatDate(
                                        viewingLeaseAgreement.next_renewal_date ||
                                            viewingLeaseAgreement.end_date,
                                    )}
                                </div>
                            </div>
                        </div>

                        {viewingLeaseAgreement.renewal_terms && (
                            <div className="rounded-xl border border-[#E3E3E3] bg-white p-3.5">
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#616161]">
                                    Renewal Terms
                                </div>
                                <p className="mt-1 whitespace-pre-line text-[13px] text-[#303030]">
                                    {viewingLeaseAgreement.renewal_terms}
                                </p>
                            </div>
                        )}

                        {viewingLeaseAgreement.additional_conditions && (
                            <div className="rounded-xl border border-[#E3E3E3] bg-white p-3.5">
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#616161]">
                                    Additional Conditions
                                </div>
                                <p className="mt-1 whitespace-pre-line text-[13px] text-[#303030]">
                                    {
                                        viewingLeaseAgreement.additional_conditions
                                    }
                                </p>
                            </div>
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
