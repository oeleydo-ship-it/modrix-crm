import React, { useEffect, useRef, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    CalendarClock,
    CheckCircle2,
    FilePlus2,
    Pencil,
    Plus,
    RefreshCw,
    Repeat,
    Search,
    Trash2,
    XCircle,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { PageProps } from '@/types';
import type {
    Subscription,
    SubscriptionBillingCycle,
    SubscriptionCompanyOption,
    SubscriptionFilters,
    SubscriptionKpis,
    SubscriptionProductOption,
    SubscriptionStatus,
} from '@/types/subscriptions';

interface SubscriptionsIndexProps {
    subscriptions: Subscription[];
    kpis: SubscriptionKpis;
    companies: SubscriptionCompanyOption[];
    products: SubscriptionProductOption[];
    filters?: SubscriptionFilters;
}

const STATUS_TABS: Array<{ key: string; label: string }> = [
    { key: '', label: 'All' },
    { key: 'active', label: 'Active' },
    { key: 'trialing', label: 'Trialing' },
    { key: 'past_due', label: 'Past Due' },
    { key: 'canceled', label: 'Canceled' },
];

const STATUS_CONFIG: Record<
    SubscriptionStatus,
    { label: string; variant: BadgeVariant }
> = {
    active: { label: 'Active', variant: 'emerald' },
    trialing: { label: 'Trialing', variant: 'sky' },
    past_due: { label: 'Past Due', variant: 'amber' },
    canceled: { label: 'Canceled', variant: 'rose' },
};

const BILLING_LABELS: Record<SubscriptionBillingCycle, string> = {
    monthly: 'Monthly',
    annual: 'Annual',
};

const BILLING_BADGE_VARIANT: Record<SubscriptionBillingCycle, BadgeVariant> = {
    monthly: 'sky',
    annual: 'indigo',
};

function formatCurrency(value: number | string | null | undefined): string {
    const num = Number(value ?? 0);
    const safe = Number.isNaN(num) ? 0 : num;
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(safe);
}

function toDateInputValue(value: string | null | undefined): string {
    if (!value) return '';
    return value.slice(0, 10);
}

function addBillingPeriod(
    startDate: string,
    cycle: SubscriptionBillingCycle,
): string {
    if (!startDate) return '';
    const parsed = new Date(`${startDate.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return '';
    if (cycle === 'annual') {
        parsed.setFullYear(parsed.getFullYear() + 1);
    } else {
        parsed.setMonth(parsed.getMonth() + 1);
    }
    return parsed.toISOString().slice(0, 10);
}

function formatDateDisplay(value: string | null | undefined): string {
    if (!value) return '—';
    const d = new Date(`${value.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

function daysUntil(value: string | null | undefined): number | null {
    if (!value) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(`${value.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(target.getTime())) return null;
    return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function healthColorClasses(score: number): {
    bar: string;
    text: string;
    label: string;
} {
    if (score >= 75) {
        return {
            bar: 'bg-[#008060] dark:bg-emerald-500',
            text: 'text-[#0C5132] dark:text-emerald-300',
            label: 'Healthy',
        };
    }
    if (score >= 45) {
        return {
            bar: 'bg-amber-500',
            text: 'text-[#66460D] dark:text-amber-300',
            label: 'Watch',
        };
    }
    return {
        bar: 'bg-rose-500',
        text: 'text-[#8E1F0B] dark:text-rose-300',
        label: 'At Risk',
    };
}

interface SubscriptionFormState {
    company_id: string;
    product_id: string;
    plan_name: string;
    billing_cycle: SubscriptionBillingCycle;
    amount: string;
    seats: string;
    status: SubscriptionStatus;
    started_at: string;
    current_period_end: string;
    auto_renew: boolean;
}

function makeEmptyForm(defaultCompanyId = ''): SubscriptionFormState {
    const today = new Date().toISOString().slice(0, 10);
    return {
        company_id: defaultCompanyId,
        product_id: '',
        plan_name: '',
        billing_cycle: 'monthly',
        amount: '0.00',
        seats: '1',
        status: 'active',
        started_at: today,
        current_period_end: addBillingPeriod(today, 'monthly'),
        auto_renew: true,
    };
}

export default function SubscriptionsIndex({
    subscriptions = [],
    kpis,
    companies = [],
    products = [],
    filters = {},
}: SubscriptionsIndexProps) {
    const { currentRole, errors = {} } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [search, setSearch] = useState(filters.search ?? '');
    const [statusFilter, setStatusFilter] = useState(filters.status ?? '');
    const [billingFilter, setBillingFilter] = useState(
        filters.billing_cycle ?? '',
    );

    const [formOpen, setFormOpen] = useState(false);
    const [editingSubscription, setEditingSubscription] =
        useState<Subscription | null>(null);
    const [form, setForm] = useState<SubscriptionFormState>(() =>
        makeEmptyForm(companies[0] ? String(companies[0].id) : ''),
    );
    const [submitting, setSubmitting] = useState(false);
    const [invoicingId, setInvoicingId] = useState<number | null>(null);
    const [deletingSubscription, setDeletingSubscription] =
        useState<Subscription | null>(null);

    const isFirstRender = useRef(true);

    const applyFilters = (next: {
        search: string;
        status: string;
        billing_cycle: string;
    }) => {
        const params: Record<string, string> = {};
        if (next.search.trim()) params.search = next.search.trim();
        if (next.status) params.status = next.status;
        if (next.billing_cycle) params.billing_cycle = next.billing_cycle;

        router.get('/subscriptions', params, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return;
        }
        const timer = window.setTimeout(() => {
            applyFilters({
                search,
                status: statusFilter,
                billing_cycle: billingFilter,
            });
        }, 220);

        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const handleTabChange = (nextStatus: string) => {
        setStatusFilter(nextStatus);
        applyFilters({
            search,
            status: nextStatus,
            billing_cycle: billingFilter,
        });
    };

    const handleBillingChange = (nextBilling: string) => {
        setBillingFilter(nextBilling);
        applyFilters({
            search,
            status: statusFilter,
            billing_cycle: nextBilling,
        });
    };

    const openCreateModal = () => {
        setEditingSubscription(null);
        setForm(makeEmptyForm(companies[0] ? String(companies[0].id) : ''));
        setFormOpen(true);
    };

    const openEditModal = (sub: Subscription) => {
        setEditingSubscription(sub);
        setForm({
            company_id: String(sub.company_id),
            product_id: sub.product_id ? String(sub.product_id) : '',
            plan_name: sub.plan_name,
            billing_cycle: sub.billing_cycle,
            amount: String(sub.amount ?? '0.00'),
            seats: String(sub.seats ?? 1),
            status: sub.status,
            started_at: toDateInputValue(sub.started_at),
            current_period_end: toDateInputValue(sub.current_period_end),
            auto_renew: Boolean(sub.auto_renew),
        });
        setFormOpen(true);
    };

    const handleProductQuickFill = (productIdStr: string) => {
        if (!productIdStr) {
            setForm((f) => ({ ...f, product_id: '' }));
            return;
        }
        const product = products.find((p) => String(p.id) === productIdStr);
        if (!product) {
            setForm((f) => ({ ...f, product_id: productIdStr }));
            return;
        }

        const nextCycle: SubscriptionBillingCycle =
            product.billing_type === 'annual' ? 'annual' : 'monthly';

        setForm((f) => ({
            ...f,
            product_id: productIdStr,
            plan_name: product.name,
            amount: Number(product.unit_price ?? 0).toFixed(2),
            billing_cycle: nextCycle,
            current_period_end: !editingSubscription
                ? addBillingPeriod(f.started_at, nextCycle)
                : f.current_period_end,
        }));
    };

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);

        const payload = {
            company_id: Number(form.company_id),
            product_id: form.product_id ? Number(form.product_id) : null,
            plan_name: form.plan_name,
            billing_cycle: form.billing_cycle,
            amount: Number(form.amount || 0),
            seats: Number(form.seats || 1),
            status: form.status,
            started_at: form.started_at,
            current_period_end: form.current_period_end,
            auto_renew: form.auto_renew,
        };

        if (editingSubscription) {
            router.put(`/subscriptions/${editingSubscription.id}`, payload, {
                preserveScroll: true,
                onSuccess: () => {
                    setFormOpen(false);
                    setEditingSubscription(null);
                },
                onFinish: () => setSubmitting(false),
            });
        } else {
            router.post('/subscriptions', payload, {
                preserveScroll: true,
                onSuccess: () => {
                    setFormOpen(false);
                    setForm(
                        makeEmptyForm(
                            companies[0] ? String(companies[0].id) : '',
                        ),
                    );
                },
                onFinish: () => setSubmitting(false),
            });
        }
    };

    const handleQuickStatus = (
        sub: Subscription,
        nextStatus: SubscriptionStatus,
    ) => {
        if (!canMutate || sub.status === nextStatus) return;
        router.patch(
            `/subscriptions/${sub.id}/status`,
            { status: nextStatus },
            { preserveScroll: true },
        );
    };

    const handleGenerateInvoice = (sub: Subscription) => {
        if (!canMutate || invoicingId !== null) return;
        setInvoicingId(sub.id);
        router.post(
            `/subscriptions/${sub.id}/invoice`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setInvoicingId(null),
            },
        );
    };

    const handleDelete = () => {
        if (!deletingSubscription) return;
        router.delete(`/subscriptions/${deletingSubscription.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeletingSubscription(null),
        });
    };

    return (
        <AppLayout
            title="Subscriptions & MRR"
            subtitle="Track recurring customer revenue, renewal periods, account health, and 1-click renewal invoicing"
            headerIcon={
                <Repeat className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                canMutate ? (
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        New Subscription
                    </button>
                ) : null
            }
        >
            <div className="space-y-4 text-[14px]">
                {/* KPI Metric Strip (17px values) */}
                <div className="grid grid-cols-2 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Monthly Recurring (MRR)
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {formatCurrency(kpis.mrr)}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Active normalized monthly
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Annual Run Rate (ARR)
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-300">
                            {formatCurrency(kpis.arr)}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            12x committed MRR
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Active Subscriptions
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.activeCount}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Paying accounts
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Past Due
                        </p>
                        <p
                            className={`mt-0.5 text-[17px] font-semibold tabular-nums ${
                                kpis.pastDueCount > 0
                                    ? 'text-[#66460D] dark:text-amber-300'
                                    : 'text-[var(--crm-text)]'
                            }`}
                        >
                            {kpis.pastDueCount}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Requires dunning follow-up
                        </p>
                    </div>
                    <div className="col-span-2 px-4 py-3 sm:col-span-1">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Renewing Soon
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#1E40AF] dark:text-sky-300">
                            {kpis.renewingSoonCount}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Within next 30 days
                        </p>
                    </div>
                </div>

                {/* Main Table Card */}
                <div className="polaris-card overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                            {STATUS_TABS.map((tab) => (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => handleTabChange(tab.key)}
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

                        <div className="flex flex-wrap items-center gap-2">
                            <select
                                aria-label="Filter by billing cycle"
                                value={billingFilter}
                                onChange={(e) =>
                                    handleBillingChange(e.target.value)
                                }
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">All billing cycles</option>
                                <option value="monthly">Monthly</option>
                                <option value="annual">Annual</option>
                            </select>

                            <div className="relative w-full sm:w-64">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search company, plan, SKU..."
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-3 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>
                        </div>
                    </div>

                    {subscriptions.length === 0 ? (
                        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                            <Repeat className="h-9 w-9 text-[var(--crm-text-muted)] opacity-60" />
                            <p className="mt-3 text-[14px] font-semibold text-[var(--crm-text)]">
                                No subscriptions found
                            </p>
                            <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                Create a recurring subscription or adjust your
                                active filters.
                            </p>
                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={openCreateModal}
                                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    New Subscription
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[14px]">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                        <th className="px-4 py-2.5">
                                            Customer &amp; Plan
                                        </th>
                                        <th className="px-4 py-2.5">Billing</th>
                                        <th className="px-4 py-2.5 text-right">
                                            Amount / MRR
                                        </th>
                                        <th className="px-4 py-2.5">
                                            Period End
                                        </th>
                                        <th className="px-4 py-2.5">
                                            Customer Health
                                        </th>
                                        <th className="px-4 py-2.5">Status</th>
                                        {canMutate && (
                                            <th className="px-4 py-2.5 text-right">
                                                Actions
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {subscriptions.map((sub) => {
                                        const statusCfg =
                                            STATUS_CONFIG[sub.status] ??
                                            STATUS_CONFIG.active;
                                        const health = healthColorClasses(
                                            sub.company_health ?? 100,
                                        );
                                        const remainingDays = daysUntil(
                                            sub.current_period_end,
                                        );
                                        const isRenewingSoon =
                                            remainingDays !== null &&
                                            remainingDays >= 0 &&
                                            remainingDays <= 30 &&
                                            (sub.status === 'active' ||
                                                sub.status === 'trialing');

                                        return (
                                            <tr
                                                key={sub.id}
                                                className="transition hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="px-4 py-2.5">
                                                    <div className="font-semibold text-[var(--crm-text)]">
                                                        {sub.company?.name ??
                                                            'Unknown Company'}
                                                    </div>
                                                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] text-[var(--crm-text-muted)]">
                                                        <span>
                                                            {sub.plan_name}
                                                        </span>
                                                        {sub.product?.sku && (
                                                            <span className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--crm-text-muted)]">
                                                                {
                                                                    sub.product
                                                                        .sku
                                                                }
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>

                                                <td className="px-4 py-2.5">
                                                    <div className="flex items-center gap-1.5">
                                                        <Badge
                                                            variant={
                                                                BILLING_BADGE_VARIANT[
                                                                    sub
                                                                        .billing_cycle
                                                                ]
                                                            }
                                                        >
                                                            {
                                                                BILLING_LABELS[
                                                                    sub
                                                                        .billing_cycle
                                                                ]
                                                            }
                                                        </Badge>
                                                        <span className="text-[13px] tabular-nums text-[var(--crm-text-muted)]">
                                                            {sub.seats}{' '}
                                                            {sub.seats === 1
                                                                ? 'seat'
                                                                : 'seats'}
                                                        </span>
                                                    </div>
                                                    <div className="mt-1 flex items-center gap-1 text-[12px] text-[var(--crm-text-muted)]">
                                                        <RefreshCw className="h-3 w-3" />
                                                        {sub.auto_renew
                                                            ? 'Auto-renew on'
                                                            : 'Manual renew'}
                                                    </div>
                                                </td>

                                                <td className="px-4 py-2.5 text-right tabular-nums">
                                                    <div className="font-semibold text-[var(--crm-text)]">
                                                        {formatCurrency(
                                                            sub.amount,
                                                        )}
                                                        <span className="text-[12px] font-normal text-[var(--crm-text-muted)]">
                                                            {sub.billing_cycle ===
                                                            'annual'
                                                                ? '/yr'
                                                                : '/mo'}
                                                        </span>
                                                    </div>
                                                    <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                        {formatCurrency(
                                                            sub.mrr,
                                                        )}{' '}
                                                        MRR
                                                    </div>
                                                </td>

                                                <td className="px-4 py-2.5">
                                                    <div className="flex items-center gap-1.5 text-[var(--crm-text)]">
                                                        <CalendarClock className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                        <span className="tabular-nums">
                                                            {formatDateDisplay(
                                                                sub.current_period_end,
                                                            )}
                                                        </span>
                                                    </div>
                                                    {isRenewingSoon && (
                                                        <p className="mt-0.5 text-[12px] font-medium text-[#1E40AF] dark:text-sky-300">
                                                            {remainingDays === 0
                                                                ? 'Renews today'
                                                                : `In ${remainingDays}d`}
                                                        </p>
                                                    )}
                                                </td>

                                                <td className="px-4 py-2.5">
                                                    <div className="w-36">
                                                        <div className="flex items-center justify-between text-[12px]">
                                                            <span
                                                                className={`font-semibold tabular-nums ${health.text}`}
                                                            >
                                                                {
                                                                    sub.company_health
                                                                }
                                                                /100
                                                            </span>
                                                            <span className="text-[var(--crm-text-muted)]">
                                                                {health.label}
                                                            </span>
                                                        </div>
                                                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                                            <div
                                                                className={`h-full rounded-full transition-all ${health.bar}`}
                                                                style={{
                                                                    width: `${Math.max(0, Math.min(100, sub.company_health))}%`,
                                                                }}
                                                            />
                                                        </div>
                                                    </div>
                                                </td>

                                                <td className="px-4 py-2.5">
                                                    <Badge
                                                        variant={
                                                            statusCfg.variant
                                                        }
                                                        dot
                                                    >
                                                        {statusCfg.label}
                                                    </Badge>
                                                </td>

                                                {canMutate && (
                                                    <td className="px-4 py-2.5 text-right">
                                                        <div className="inline-flex items-center justify-end gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleGenerateInvoice(
                                                                        sub,
                                                                    )
                                                                }
                                                                disabled={
                                                                    invoicingId ===
                                                                    sub.id
                                                                }
                                                                className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                                                title="Generate renewal invoice"
                                                            >
                                                                <FilePlus2 className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                                {invoicingId ===
                                                                sub.id
                                                                    ? 'Creating...'
                                                                    : 'Generate Invoice'}
                                                            </button>

                                                            {sub.status !==
                                                                'active' && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        handleQuickStatus(
                                                                            sub,
                                                                            'active',
                                                                        )
                                                                    }
                                                                    className="rounded-md p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[#0C5132] dark:hover:text-emerald-300"
                                                                    title="Mark active"
                                                                >
                                                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                                                </button>
                                                            )}

                                                            {sub.status ===
                                                                'active' && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        handleQuickStatus(
                                                                            sub,
                                                                            'past_due',
                                                                        )
                                                                    }
                                                                    className="rounded-md p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[#66460D] dark:hover:text-amber-300"
                                                                    title="Mark past due"
                                                                >
                                                                    <AlertTriangle className="h-3.5 w-3.5" />
                                                                </button>
                                                            )}

                                                            {sub.status !==
                                                                'canceled' && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        handleQuickStatus(
                                                                            sub,
                                                                            'canceled',
                                                                        )
                                                                    }
                                                                    className="rounded-md p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[#8E1F0B] dark:hover:text-rose-300"
                                                                    title="Cancel subscription"
                                                                >
                                                                    <XCircle className="h-3.5 w-3.5" />
                                                                </button>
                                                            )}

                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    openEditModal(
                                                                        sub,
                                                                    )
                                                                }
                                                                className="rounded-md p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                title="Edit subscription"
                                                            >
                                                                <Pencil className="h-3.5 w-3.5" />
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setDeletingSubscription(
                                                                        sub,
                                                                    )
                                                                }
                                                                className="rounded-md p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[#8E1F0B] dark:hover:text-rose-400"
                                                                title="Delete subscription"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {/* Create / Edit Subscription Modal */}
            <Modal
                open={formOpen}
                onClose={() => setFormOpen(false)}
                title={
                    editingSubscription
                        ? 'Edit Subscription'
                        : 'New Subscription'
                }
                subtitle="Configure recurring billing cadence, seats, and renewal schedule"
                maxWidth="lg"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setFormOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="subscription-form"
                            disabled={submitting}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {submitting
                                ? 'Saving...'
                                : editingSubscription
                                  ? 'Save Changes'
                                  : 'Create Subscription'}
                        </button>
                    </>
                }
            >
                <form
                    id="subscription-form"
                    onSubmit={handleSave}
                    className="space-y-4 text-[14px]"
                >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Customer Company
                            </label>
                            <select
                                required
                                value={form.company_id}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        company_id: e.target.value,
                                    }))
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="" disabled>
                                    Select a company...
                                </option>
                                {companies.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                            {errors.company_id && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.company_id}
                                </p>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Product Quick-Fill (Optional)
                            </label>
                            <select
                                value={form.product_id}
                                onChange={(e) =>
                                    handleProductQuickFill(e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">Custom plan (no SKU)</option>
                                {products.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name} ({p.sku}) —{' '}
                                        {formatCurrency(p.unit_price)}/
                                        {p.billing_type === 'annual'
                                            ? 'yr'
                                            : 'mo'}
                                    </option>
                                ))}
                            </select>
                            {errors.product_id && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.product_id}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Plan Name
                            </label>
                            <input
                                type="text"
                                required
                                value={form.plan_name}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        plan_name: e.target.value,
                                    }))
                                }
                                placeholder="e.g. Modrix Enterprise Platform"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                            {errors.plan_name && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.plan_name}
                                </p>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Billing Cycle
                            </label>
                            <select
                                value={form.billing_cycle}
                                onChange={(e) => {
                                    const cycle = e.target
                                        .value as SubscriptionBillingCycle;
                                    setForm((f) => ({
                                        ...f,
                                        billing_cycle: cycle,
                                        current_period_end:
                                            !editingSubscription && f.started_at
                                                ? addBillingPeriod(
                                                      f.started_at,
                                                      cycle,
                                                  )
                                                : f.current_period_end,
                                    }));
                                }}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="monthly">Monthly</option>
                                <option value="annual">Annual</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Recurring Amount ($)
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                required
                                value={form.amount}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        amount: e.target.value,
                                    }))
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                            {errors.amount && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.amount}
                                </p>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Seats
                            </label>
                            <input
                                type="number"
                                min="1"
                                step="1"
                                required
                                value={form.seats}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        seats: e.target.value,
                                    }))
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Status
                            </label>
                            <select
                                value={form.status}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        status: e.target
                                            .value as SubscriptionStatus,
                                    }))
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="active">Active</option>
                                <option value="trialing">Trialing</option>
                                <option value="past_due">Past Due</option>
                                <option value="canceled">Canceled</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Started At
                            </label>
                            <input
                                type="date"
                                required
                                value={form.started_at}
                                onChange={(e) => {
                                    const nextStart = e.target.value;
                                    setForm((f) => ({
                                        ...f,
                                        started_at: nextStart,
                                        current_period_end:
                                            !editingSubscription && nextStart
                                                ? addBillingPeriod(
                                                      nextStart,
                                                      f.billing_cycle,
                                                  )
                                                : f.current_period_end,
                                    }));
                                }}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                            {errors.started_at && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.started_at}
                                </p>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Current Period End
                            </label>
                            <input
                                type="date"
                                required
                                value={form.current_period_end}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        current_period_end: e.target.value,
                                    }))
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                            {errors.current_period_end && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.current_period_end}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-2.5">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-[14px] text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={form.auto_renew}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        auto_renew: e.target.checked,
                                    }))
                                }
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                            />
                            Auto-renew at end of billing period
                        </label>
                        <span className="text-[13px] font-medium tabular-nums text-[var(--crm-text-muted)]">
                            MRR:{' '}
                            {formatCurrency(
                                form.billing_cycle === 'annual'
                                    ? Number(form.amount || 0) / 12
                                    : Number(form.amount || 0),
                            )}
                        </span>
                    </div>
                </form>
            </Modal>

            {/* Delete Confirm Modal */}
            <Modal
                open={Boolean(deletingSubscription)}
                onClose={() => setDeletingSubscription(null)}
                title="Delete Subscription"
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setDeletingSubscription(null)}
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
                    Are you sure you want to delete{' '}
                    <span className="font-semibold text-[var(--crm-text)]">
                        {deletingSubscription?.plan_name}
                    </span>{' '}
                    for{' '}
                    <span className="font-semibold text-[var(--crm-text)]">
                        {deletingSubscription?.company?.name}
                    </span>
                    ?
                </p>
            </Modal>
        </AppLayout>
    );
}
