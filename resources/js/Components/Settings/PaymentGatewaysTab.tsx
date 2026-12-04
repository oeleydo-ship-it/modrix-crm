import React, { useMemo, useState } from 'react';
import { router } from '@inertiajs/react';
import {
    AlertTriangle,
    Check,
    CheckCircle2,
    Copy,
    CreditCard,
    Edit3,
    Eye,
    EyeOff,
    Landmark,
    PlugZap,
    Plus,
    ShieldCheck,
    Star,
    Trash2,
    XCircle,
} from 'lucide-react';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type {
    PaymentProviderCatalogItem,
    WorkspaceGatewayProvider,
    WorkspacePaymentGateway,
} from '@/types/paymentGateways';

interface PaymentGatewaysTabProps {
    gateways: WorkspacePaymentGateway[];
    catalog: PaymentProviderCatalogItem[];
    defaultCurrency?: string;
    isAdmin: boolean;
}

const PROVIDER_COLORS: Record<WorkspaceGatewayProvider, string> = {
    stripe: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
    paypal: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    razorpay: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
    square: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    paddle: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    manual: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30',
};

const inputClass =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass =
    'mb-1 block text-[13px] font-medium text-[var(--crm-text)]';

export default function PaymentGatewaysTab({
    gateways,
    catalog,
    defaultCurrency = 'USD',
    isAdmin,
}: PaymentGatewaysTabProps) {
    const normalizedDefaultCurrency = useMemo(
        () => (defaultCurrency || 'USD').trim().toUpperCase(),
        [defaultCurrency],
    );

    const [modalOpen, setModalOpen] = useState(false);
    const [editingGateway, setEditingGateway] =
        useState<WorkspacePaymentGateway | null>(null);
    const [deletingGateway, setDeletingGateway] =
        useState<WorkspacePaymentGateway | null>(null);

    const [provider, setProvider] =
        useState<WorkspaceGatewayProvider>('stripe');
    const [displayName, setDisplayName] = useState('Stripe Checkout');
    const [mode, setMode] = useState<'sandbox' | 'live'>('sandbox');
    const [isEnabled, setIsEnabled] = useState(true);
    const [isDefault, setIsDefault] = useState(false);
    const [currenciesText, setCurrenciesText] = useState(
        normalizedDefaultCurrency,
    );
    const [creds, setCreds] = useState<Record<string, string>>({});
    const [showSecrets, setShowSecrets] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [testingId, setTestingId] = useState<number | null>(null);
    const [copiedWebhookId, setCopiedWebhookId] = useState<number | null>(null);

    const providerSpec = useMemo(
        () =>
            catalog.find((c) => c.provider === provider) ??
            catalog[0] ??
            null,
        [catalog, provider],
    );

    const isDefaultCurrencySupported = useMemo(() => {
        if (!providerSpec) return true;
        if (providerSpec.supports_all_currencies) return true;
        if (!providerSpec.supported_currencies?.length) return true;
        return providerSpec.supported_currencies.includes(
            normalizedDefaultCurrency,
        );
    }, [providerSpec, normalizedDefaultCurrency]);

    const enteredCurrencies = useMemo(
        () =>
            currenciesText
                .split(',')
                .map((c) => c.trim().toUpperCase())
                .filter(Boolean),
        [currenciesText],
    );

    const unsupportedEnteredCurrencies = useMemo(() => {
        if (
            !providerSpec ||
            providerSpec.supports_all_currencies ||
            !providerSpec.supported_currencies?.length
        ) {
            return [];
        }
        return enteredCurrencies.filter(
            (c) => !providerSpec.supported_currencies!.includes(c),
        );
    }, [providerSpec, enteredCurrencies]);

    const openCreateModal = (initialProvider?: WorkspaceGatewayProvider) => {
        const target = initialProvider ?? 'stripe';
        const spec = catalog.find((c) => c.provider === target);
        setEditingGateway(null);
        setProvider(target);
        setDisplayName(spec ? `${spec.label} (${gateways.length + 1})` : 'Stripe');
        setMode('sandbox');
        setIsEnabled(true);
        setIsDefault(gateways.length === 0);
        setCurrenciesText(normalizedDefaultCurrency);
        setCreds({});
        setShowSecrets(false);
        setModalOpen(true);
    };

    const openEditModal = (gw: WorkspacePaymentGateway) => {
        setEditingGateway(gw);
        setProvider(gw.provider);
        setDisplayName(gw.display_name);
        setMode(gw.mode);
        setIsEnabled(gw.is_enabled);
        setIsDefault(gw.is_default);
        setCurrenciesText(
            (gw.supported_currencies?.length
                ? gw.supported_currencies
                : [normalizedDefaultCurrency]
            ).join(', '),
        );
        setCreds({ ...gw.public_fields });
        setShowSecrets(false);
        setModalOpen(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);

        const payload = {
            provider,
            display_name: displayName,
            mode,
            is_enabled: isEnabled,
            is_default: isDefault,
            supported_currencies: currenciesText,
            credentials: creds,
        };

        if (editingGateway) {
            router.patch(
                `/settings/payment-gateways/${editingGateway.id}`,
                payload,
                {
                    preserveScroll: true,
                    onSuccess: () => setModalOpen(false),
                    onFinish: () => setSubmitting(false),
                },
            );
        } else {
            router.post('/settings/payment-gateways', payload, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
                onFinish: () => setSubmitting(false),
            });
        }
    };

    const handleTest = (gw: WorkspacePaymentGateway) => {
        setTestingId(gw.id);
        router.post(
            `/settings/payment-gateways/${gw.id}/test`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setTestingId(null),
            },
        );
    };

    const handleCopyWebhook = async (gw: WorkspacePaymentGateway) => {
        try {
            await navigator.clipboard.writeText(gw.webhook_url);
            setCopiedWebhookId(gw.id);
            setTimeout(() => setCopiedWebhookId(null), 2000);
        } catch {
            // Clipboard blocked
        }
    };

    return (
        <div className="space-y-4">
            {/* Header Card */}
            <div className="polaris-card flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                    <div className="flex items-center gap-2">
                        <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                            Workspace Payment Gateways
                        </h2>
                        <Badge variant="emerald">
                            {gateways.filter((g) => g.is_enabled).length} Active
                        </Badge>
                    </div>
                    <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                        Connect one or multiple payment gateways (Stripe, PayPal, Razorpay, Square, Paddle, or Bank Transfer) to collect payments directly on workspace invoices and client portals.
                    </p>
                </div>
                {isAdmin && (
                    <button
                        type="button"
                        onClick={() => openCreateModal()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Plus className="h-4 w-4" />
                        Connect Payment Gateway
                    </button>
                )}
            </div>

            {/* Quick-Add Provider Tiles when empty or for fast multi-gateway setup */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {catalog.map((item) => {
                    const count = gateways.filter(
                        (g) => g.provider === item.provider,
                    ).length;
                    const supportsDefaultCurrency =
                        item.supports_all_currencies ||
                        !item.supported_currencies?.length ||
                        item.supported_currencies.includes(
                            normalizedDefaultCurrency,
                        );
                    return (
                        <div
                            key={item.provider}
                            className="polaris-card flex flex-col justify-between p-4"
                        >
                            <div>
                                <div className="flex items-center justify-between gap-2">
                                    <span
                                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[12px] font-semibold ${PROVIDER_COLORS[item.provider]}`}
                                    >
                                        {item.provider === 'manual' ? (
                                            <Landmark className="h-3.5 w-3.5" />
                                        ) : (
                                            <CreditCard className="h-3.5 w-3.5" />
                                        )}
                                        {item.label}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                        {!supportsDefaultCurrency && (
                                            <Badge variant="amber">
                                                {normalizedDefaultCurrency} not supported
                                            </Badge>
                                        )}
                                        {count > 0 && (
                                            <span className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                                                {count} connected
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <p className="mt-2 text-[13px] text-[var(--crm-text-muted)]">
                                    {item.description}
                                </p>
                            </div>
                            {isAdmin && (
                                <button
                                    type="button"
                                    onClick={() => openCreateModal(item.provider)}
                                    className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    Add {item.label}
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Connected Gateways List */}
            <div className="polaris-card p-5">
                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                    Connected Gateways ({gateways.length})
                </h3>

                {gateways.length === 0 ? (
                    <div className="mt-4 rounded-xl border border-dashed border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] p-8 text-center">
                        <CreditCard className="mx-auto h-8 w-8 text-[var(--crm-text-muted)]" />
                        <p className="mt-2 text-[14px] font-medium text-[var(--crm-text)]">
                            No payment gateways connected yet
                        </p>
                        <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                            Connect Stripe, PayPal, Razorpay, Square, Paddle, or Bank Transfer above to start collecting invoice payments online.
                        </p>
                    </div>
                ) : (
                    <div className="mt-4 space-y-3">
                        {gateways.map((gw) => {
                            const gwProviderSpec = catalog.find(
                                (c) => c.provider === gw.provider,
                            );
                            const providerSupportsDefault =
                                !gwProviderSpec ||
                                gwProviderSpec.supports_all_currencies ||
                                !gwProviderSpec.supported_currencies?.length ||
                                gwProviderSpec.supported_currencies.includes(
                                    normalizedDefaultCurrency,
                                );
                            const gatewayIncludesDefault =
                                gw.supported_currencies
                                    .map((c) => c.toUpperCase())
                                    .includes(normalizedDefaultCurrency);

                            return (
                            <div
                                key={gw.id}
                                className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-4"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span
                                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${PROVIDER_COLORS[gw.provider]}`}
                                            >
                                                {gw.provider_label}
                                            </span>
                                            <span className="text-[15px] font-semibold text-[var(--crm-text)]">
                                                {gw.display_name}
                                            </span>
                                            <Badge
                                                variant={
                                                    gw.mode === 'live'
                                                        ? 'emerald'
                                                        : 'amber'
                                                }
                                            >
                                                {gw.mode === 'live'
                                                    ? 'Live'
                                                    : 'Sandbox'}
                                            </Badge>
                                            {gw.is_default && (
                                                <Badge variant="indigo">
                                                    Default
                                                </Badge>
                                            )}
                                            <Badge
                                                variant={
                                                    gw.is_enabled
                                                        ? 'emerald'
                                                        : 'neutral'
                                                }
                                                dot
                                            >
                                                {gw.is_enabled
                                                    ? 'Enabled'
                                                    : 'Disabled'}
                                            </Badge>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-3 text-[12px] text-[var(--crm-text-muted)]">
                                            <span>
                                                Currencies:{' '}
                                                <strong className="text-[var(--crm-text)]">
                                                    {gw.supported_currencies.join(', ')}
                                                </strong>
                                            </span>
                                            {!providerSupportsDefault && (
                                                <Badge variant="amber">
                                                    Default ({normalizedDefaultCurrency}) not supported by {gw.provider_label}
                                                </Badge>
                                            )}
                                            {providerSupportsDefault &&
                                                !gatewayIncludesDefault && (
                                                    <Badge variant="amber">
                                                        Missing default ({normalizedDefaultCurrency})
                                                    </Badge>
                                                )}
                                            {gw.has_secret && (
                                                <span>
                                                    Secret:{' '}
                                                    <code className="rounded bg-[var(--crm-surface)] px-1.5 py-0.5 text-[11px]">
                                                        {gw.secret_preview}
                                                    </code>
                                                </span>
                                            )}
                                            {gw.last_test_status ===
                                                'connected' && (
                                                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                                    {gw.last_test_message ||
                                                        'Verified'}
                                                </span>
                                            )}
                                            {gw.last_test_status ===
                                                'failed' && (
                                                <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300">
                                                    <XCircle className="h-3.5 w-3.5" />
                                                    {gw.last_test_message ||
                                                        'Verification failed'}
                                                </span>
                                            )}
                                        </div>

                                        {gw.provider !== 'manual' && (
                                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-[var(--crm-text-muted)]">
                                                <span>Webhook URL:</span>
                                                <code className="rounded border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] text-[var(--crm-text)]">
                                                    {gw.webhook_url}
                                                </code>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleCopyWebhook(gw)
                                                    }
                                                    className="inline-flex items-center gap-1 rounded border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    {copiedWebhookId ===
                                                    gw.id ? (
                                                        <>
                                                            <Check className="h-3 w-3 text-emerald-600" />
                                                            Copied
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Copy className="h-3 w-3" />
                                                            Copy
                                                        </>
                                                    )}
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {isAdmin && (
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <button
                                                type="button"
                                                disabled={testingId === gw.id}
                                                onClick={() => handleTest(gw)}
                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                            >
                                                <PlugZap className="h-3.5 w-3.5" />
                                                {testingId === gw.id
                                                    ? 'Testing...'
                                                    : 'Test'}
                                            </button>
                                            {!gw.is_default && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        router.post(
                                                            `/settings/payment-gateways/${gw.id}/default`,
                                                            {},
                                                            { preserveScroll: true },
                                                        )
                                                    }
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <Star className="h-3.5 w-3.5" />
                                                    Set Default
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    router.patch(
                                                        `/settings/payment-gateways/${gw.id}/toggle`,
                                                        {},
                                                        { preserveScroll: true },
                                                    )
                                                }
                                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                {gw.is_enabled
                                                    ? 'Disable'
                                                    : 'Enable'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    openEditModal(gw)
                                                }
                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <Edit3 className="h-3.5 w-3.5" />
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setDeletingGateway(gw)
                                                }
                                                className="inline-flex items-center justify-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] hover:border-rose-300 hover:text-rose-600"
                                                title="Remove gateway"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Add / Edit Gateway Modal */}
            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={
                    editingGateway
                        ? `Edit ${editingGateway.display_name}`
                        : 'Connect Payment Gateway'
                }
                maxWidth="md"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="workspace-gateway-form"
                            disabled={submitting}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            <ShieldCheck className="h-4 w-4" />
                            {submitting
                                ? 'Saving...'
                                : editingGateway
                                  ? 'Save Gateway'
                                  : 'Connect Gateway'}
                        </button>
                    </>
                }
            >
                <form
                    id="workspace-gateway-form"
                    onSubmit={handleSubmit}
                    className="space-y-4"
                >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Provider</label>
                            <select
                                disabled={Boolean(editingGateway)}
                                value={provider}
                                onChange={(e) => {
                                    const next = e.target
                                        .value as WorkspaceGatewayProvider;
                                    const spec = catalog.find(
                                        (c) => c.provider === next,
                                    );
                                    setProvider(next);
                                    if (!editingGateway && spec) {
                                        setDisplayName(spec.label);
                                    }
                                }}
                                className={`${inputClass} disabled:opacity-60`}
                            >
                                {catalog.map((item) => (
                                    <option
                                        key={item.provider}
                                        value={item.provider}
                                    >
                                        {item.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className={labelClass}>Display Name</label>
                            <input
                                type="text"
                                required
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                placeholder="e.g. Stripe US Account"
                                className={inputClass}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>Environment Mode</label>
                            <select
                                value={mode}
                                onChange={(e) =>
                                    setMode(
                                        e.target.value === 'live'
                                            ? 'live'
                                            : 'sandbox',
                                    )
                                }
                                className={inputClass}
                            >
                                <option value="sandbox">
                                    Sandbox / Test Mode
                                </option>
                                <option value="live">Live Production</option>
                            </select>
                        </div>

                        <div>
                            <div className="mb-1 flex items-center justify-between gap-2">
                                <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                                    Supported Currencies
                                </label>
                                {!enteredCurrencies.includes(
                                    normalizedDefaultCurrency,
                                ) && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setCurrenciesText((prev) => {
                                                const trimmed = prev.trim();
                                                return trimmed
                                                    ? `${trimmed}, ${normalizedDefaultCurrency}`
                                                    : normalizedDefaultCurrency;
                                            })
                                        }
                                        className="text-[11px] font-medium text-[var(--crm-accent)] hover:underline"
                                    >
                                        + Use {normalizedDefaultCurrency}
                                    </button>
                                )}
                            </div>
                            <input
                                type="text"
                                value={currenciesText}
                                onChange={(e) =>
                                    setCurrenciesText(
                                        e.target.value.toUpperCase(),
                                    )
                                }
                                placeholder={`${normalizedDefaultCurrency}, EUR, GBP`}
                                className={inputClass}
                            />
                            <p className="mt-1 text-[11.5px] text-[var(--crm-text-muted)]">
                                Workspace default:{' '}
                                <span className="font-semibold text-[var(--crm-text)]">
                                    {normalizedDefaultCurrency}
                                </span>
                                {providerSpec?.supports_all_currencies
                                    ? ' (all currencies supported)'
                                    : null}
                            </p>
                        </div>
                    </div>

                    {(!isDefaultCurrencySupported ||
                        unsupportedEnteredCurrencies.length > 0) &&
                        providerSpec && (
                            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-[12.5px] text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                                <div className="space-y-1">
                                    {!isDefaultCurrencySupported && (
                                        <p className="font-medium">
                                            Your workspace default currency (
                                            {normalizedDefaultCurrency}) is not
                                            supported by {providerSpec.label}.
                                        </p>
                                    )}
                                    {unsupportedEnteredCurrencies.length >
                                        0 && (
                                        <p>
                                            Unsupported{' '}
                                            {unsupportedEnteredCurrencies.length ===
                                            1
                                                ? 'currency'
                                                : 'currencies'}{' '}
                                            for {providerSpec.label}:{' '}
                                            <span className="font-mono font-semibold">
                                                {unsupportedEnteredCurrencies.join(
                                                    ', ',
                                                )}
                                            </span>
                                            .
                                        </p>
                                    )}
                                    {providerSpec.supported_currencies &&
                                        providerSpec.supported_currencies
                                            .length > 0 && (
                                            <p className="text-[11.5px] opacity-90">
                                                Supported by{' '}
                                                {providerSpec.label}:{' '}
                                                {providerSpec.supported_currencies
                                                    .slice(0, 10)
                                                    .join(', ')}
                                                {providerSpec
                                                    .supported_currencies
                                                    .length > 10
                                                    ? ` (+${providerSpec.supported_currencies.length - 10} more)`
                                                    : ''}
                                            </p>
                                        )}
                                </div>
                            </div>
                        )}

                    {providerSpec && (
                        <div className="space-y-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-4">
                            <div className="flex items-center justify-between">
                                <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                                    {providerSpec.label} Credentials
                                </span>
                                {(providerSpec.secret_field ||
                                    providerSpec.webhook_secret_field) && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setShowSecrets((v) => !v)
                                        }
                                        className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--crm-accent)] hover:underline"
                                    >
                                        {showSecrets ? (
                                            <>
                                                <EyeOff className="h-3.5 w-3.5" />
                                                Hide Secrets
                                            </>
                                        ) : (
                                            <>
                                                <Eye className="h-3.5 w-3.5" />
                                                Show Secrets
                                            </>
                                        )}
                                    </button>
                                )}
                            </div>

                            {providerSpec.public_fields.map((field) => (
                                <div key={field.key}>
                                    <label className={labelClass}>
                                        {field.label}
                                    </label>
                                    {field.type === 'textarea' ? (
                                        <textarea
                                            rows={3}
                                            value={creds[field.key] ?? ''}
                                            onChange={(e) =>
                                                setCreds((prev) => ({
                                                    ...prev,
                                                    [field.key]: e.target.value,
                                                }))
                                            }
                                            placeholder={field.placeholder}
                                            className={inputClass}
                                        />
                                    ) : (
                                        <input
                                            type="text"
                                            value={creds[field.key] ?? ''}
                                            onChange={(e) =>
                                                setCreds((prev) => ({
                                                    ...prev,
                                                    [field.key]: e.target.value,
                                                }))
                                            }
                                            placeholder={field.placeholder}
                                            className={inputClass}
                                        />
                                    )}
                                </div>
                            ))}

                            {providerSpec.secret_field && (
                                <div>
                                    <label className={labelClass}>
                                        {providerSpec.secret_field.label}
                                        {editingGateway?.has_secret && (
                                            <span className="ml-2 text-[11px] font-normal text-[var(--crm-text-muted)]">
                                                (Configured:{' '}
                                                {editingGateway.secret_preview}{' '}
                                                — leave blank to keep)
                                            </span>
                                        )}
                                    </label>
                                    <input
                                        type={showSecrets ? 'text' : 'password'}
                                        value={
                                            creds[
                                                providerSpec.secret_field.key
                                            ] ?? ''
                                        }
                                        onChange={(e) => {
                                            const key =
                                                providerSpec.secret_field!.key;
                                            setCreds((prev) => ({
                                                ...prev,
                                                [key]: e.target.value,
                                            }));
                                        }}
                                        placeholder={
                                            editingGateway?.has_secret
                                                ? '•••••••• (unchanged)'
                                                : providerSpec.secret_field
                                                      .placeholder
                                        }
                                        className={inputClass}
                                    />
                                </div>
                            )}

                            {providerSpec.webhook_secret_field && (
                                <div>
                                    <label className={labelClass}>
                                        {
                                            providerSpec.webhook_secret_field
                                                .label
                                        }
                                        {editingGateway?.has_webhook_secret && (
                                            <span className="ml-2 text-[11px] font-normal text-[var(--crm-text-muted)]">
                                                (Configured:{' '}
                                                {
                                                    editingGateway.webhook_secret_preview
                                                }
                                                )
                                            </span>
                                        )}
                                    </label>
                                    <input
                                        type={showSecrets ? 'text' : 'password'}
                                        value={
                                            creds[
                                                providerSpec
                                                    .webhook_secret_field.key
                                            ] ?? ''
                                        }
                                        onChange={(e) => {
                                            const key =
                                                providerSpec
                                                    .webhook_secret_field!.key;
                                            setCreds((prev) => ({
                                                ...prev,
                                                [key]: e.target.value,
                                            }));
                                        }}
                                        placeholder={
                                            providerSpec.webhook_secret_field
                                                .placeholder
                                        }
                                        className={inputClass}
                                    />
                                </div>
                            )}
                        </div>
                    )}

                    <div className="flex flex-wrap items-center gap-6">
                        <label className="inline-flex items-center gap-2 text-[13px] text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={isEnabled}
                                onChange={(e) => setIsEnabled(e.target.checked)}
                                className="rounded border-[var(--crm-border-strong)]"
                            />
                            Enabled for invoice payments
                        </label>
                        <label className="inline-flex items-center gap-2 text-[13px] text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={isDefault}
                                onChange={(e) => setIsDefault(e.target.checked)}
                                className="rounded border-[var(--crm-border-strong)]"
                            />
                            Set as default gateway
                        </label>
                    </div>
                </form>
            </Modal>

            {/* Delete Confirmation Modal */}
            <Modal
                open={Boolean(deletingGateway)}
                onClose={() => setDeletingGateway(null)}
                title="Remove Payment Gateway"
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setDeletingGateway(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                if (!deletingGateway) return;
                                router.delete(
                                    `/settings/payment-gateways/${deletingGateway.id}`,
                                    {
                                        preserveScroll: true,
                                        onSuccess: () =>
                                            setDeletingGateway(null),
                                    },
                                );
                            }}
                            className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-rose-500"
                        >
                            Remove
                        </button>
                    </>
                }
            >
                <p className="text-[14px] text-[var(--crm-text-muted)]">
                    Remove{' '}
                    <strong className="text-[var(--crm-text)]">
                        {deletingGateway?.display_name}
                    </strong>
                    ? Existing recorded invoice payments will remain intact.
                </p>
            </Modal>
        </div>
    );
}
