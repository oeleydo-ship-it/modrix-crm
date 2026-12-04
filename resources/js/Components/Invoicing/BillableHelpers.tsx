import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { Building2, ChevronDown, CreditCard, Package, Plus, Search, Trash2, User, X } from 'lucide-react';
import { Badge, type BadgeVariant } from '@/Components/Badge';
import type { Company, Contact } from '@/types';
import type {
    InvoiceStatus,
    LineItem,
    PaymentGatewayOption,
    ProductCatalogOption,
    QuoteStatus,
} from '@/types/invoicing';
import type { Product } from '@/types/products';

export function formatMoney(
    value: number | string | null | undefined,
    currency = 'USD',
): string {
    const num = Number(value ?? 0);
    const safe = Number.isNaN(num) ? 0 : num;
    try {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: currency || 'USD',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(safe);
    } catch {
        return `$${safe.toFixed(2)}`;
    }
}

export function formatShortDate(dateStr: string | null | undefined): string {
    if (!dateStr) return '—';
    const normalized = dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`;
    const d = new Date(normalized);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

const quoteStatusConfig: Record<
    QuoteStatus,
    { label: string; variant: BadgeVariant }
> = {
    draft: { label: 'Draft', variant: 'neutral' },
    sent: { label: 'Sent', variant: 'sky' },
    accepted: { label: 'Accepted', variant: 'emerald' },
    declined: { label: 'Declined', variant: 'rose' },
};

export function QuoteStatusBadge({
    status,
    size = 'sm',
}: {
    status: QuoteStatus;
    size?: 'sm' | 'md';
}) {
    const cfg = quoteStatusConfig[status] ?? {
        label: status,
        variant: 'neutral' as BadgeVariant,
    };
    return (
        <Badge variant={cfg.variant} size={size} dot>
            {cfg.label}
        </Badge>
    );
}

const invoiceStatusConfig: Record<
    InvoiceStatus,
    { label: string; variant: BadgeVariant }
> = {
    draft: { label: 'Draft', variant: 'neutral' },
    sent: { label: 'Sent', variant: 'sky' },
    paid: { label: 'Paid', variant: 'emerald' },
    overdue: { label: 'Overdue', variant: 'rose' },
    void: { label: 'Void', variant: 'amber' },
};

export function InvoiceStatusBadge({
    status,
    size = 'sm',
}: {
    status: InvoiceStatus;
    size?: 'sm' | 'md';
}) {
    const cfg = invoiceStatusConfig[status] ?? {
        label: status,
        variant: 'neutral' as BadgeVariant,
    };
    return (
        <Badge variant={cfg.variant} size={size} dot>
            {cfg.label}
        </Badge>
    );
}

export function computeBillableTotals(
    items: LineItem[],
    taxRate: number | string,
    discount: number | string,
) {
    const subtotal = items.reduce((sum, item) => {
        const qty = Number(item.quantity) || 0;
        const price = Number(item.unit_price) || 0;
        return sum + Math.round(qty * price * 100) / 100;
    }, 0);

    const safeSubtotal = Math.round(subtotal * 100) / 100;
    const safeDiscount = Math.max(0, Math.round((Number(discount) || 0) * 100) / 100);
    const safeTaxRate = Math.max(0, Number(taxRate) || 0);
    const taxable = Math.max(0, Math.round((safeSubtotal - safeDiscount) * 100) / 100);
    const taxTotal = Math.round(taxable * (safeTaxRate / 100) * 100) / 100;
    const total = Math.max(0, Math.round((taxable + taxTotal) * 100) / 100);

    return {
        subtotal: safeSubtotal,
        discount: safeDiscount,
        taxTotal,
        total,
    };
}

export const REQUESTED_PAYMENT_METHOD_OPTIONS: Array<{
    key: string;
    label: string;
}> = [
    { key: 'card_stripe', label: 'Card / Stripe' },
    { key: 'paypal', label: 'PayPal' },
    { key: 'bank_transfer', label: 'Bank Transfer / Wire' },
    { key: 'ach', label: 'ACH Direct Debit' },
    { key: 'wise', label: 'Wise' },
    { key: 'check', label: 'Check' },
    { key: 'cash', label: 'Cash' },
];

export function formatRequestedPaymentMethodLabel(
    method?: string | null,
    gateway?: { display_name?: string; provider?: string } | null,
): string {
    if (gateway?.display_name) {
        return gateway.display_name;
    }
    if (!method) return '—';
    const found = REQUESTED_PAYMENT_METHOD_OPTIONS.find((o) => o.key === method);
    if (found) return found.label;
    const aliases: Record<string, string> = {
        stripe: 'Card / Stripe',
        card: 'Card / Stripe',
        manual: 'Bank Transfer / Wire',
        razorpay: 'Razorpay',
        square: 'Square',
        paddle: 'Paddle',
    };
    if (aliases[method.toLowerCase()]) return aliases[method.toLowerCase()];
    return method
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function RequestedPaymentBadge({
    method,
    gateway,
    size = 'sm',
}: {
    method?: string | null;
    gateway?: { display_name?: string; provider?: string } | null;
    size?: 'sm' | 'md';
}) {
    if (!method && !gateway) return null;
    return (
        <Badge variant="indigo" size={size}>
            <CreditCard className="h-3 w-3" />
            {formatRequestedPaymentMethodLabel(method, gateway)}
        </Badge>
    );
}

interface RequestedPaymentSectionProps {
    preferredMethod: string;
    paymentGatewayId: string;
    requestedMethods: string[];
    paymentInstructions: string;
    termsConditions: string;
    paymentGateways?: PaymentGatewayOption[];
    readOnly?: boolean;
    onPreferredChange: (method: string, gatewayId: string) => void;
    onToggleRequestedMethod: (methodKey: string) => void;
    onPaymentInstructionsChange: (val: string) => void;
    onTermsConditionsChange: (val: string) => void;
}

export function RequestedPaymentSection({
    preferredMethod,
    paymentGatewayId,
    requestedMethods,
    paymentInstructions,
    termsConditions,
    paymentGateways = [],
    readOnly = false,
    onPreferredChange,
    onToggleRequestedMethod,
    onPaymentInstructionsChange,
    onTermsConditionsChange,
}: RequestedPaymentSectionProps) {
    const selectValue = paymentGatewayId
        ? `gateway:${paymentGatewayId}`
        : preferredMethod;

    const handleSelectChange = (val: string) => {
        if (val.startsWith('gateway:')) {
            const gwId = val.replace('gateway:', '');
            const gw = paymentGateways.find((g) => String(g.id) === gwId);
            onPreferredChange(gw?.provider ?? '', gwId);
        } else {
            onPreferredChange(val, '');
        }
    };

    return (
        <div className="space-y-4 rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-4">
            <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-[var(--crm-accent)]" />
                <h4 className="text-[13px] font-semibold text-[var(--crm-text)]">
                    Requested Payment Method(s) &amp; Terms
                </h4>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                    <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                        Primary Requested Payment Method
                    </label>
                    <select
                        disabled={readOnly}
                        value={selectValue}
                        onChange={(e) => handleSelectChange(e.target.value)}
                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                    >
                        <option value="">No preference</option>
                        <optgroup label="Standard Payment Methods">
                            {REQUESTED_PAYMENT_METHOD_OPTIONS.map((opt) => (
                                <option key={opt.key} value={opt.key}>
                                    {opt.label}
                                </option>
                            ))}
                        </optgroup>
                        {paymentGateways.length > 0 && (
                            <optgroup label="Connected Payment Gateways">
                                {paymentGateways.map((gw) => (
                                    <option
                                        key={gw.id}
                                        value={`gateway:${gw.id}`}
                                    >
                                        {gw.display_name} ({gw.provider}
                                        {gw.mode === 'sandbox'
                                            ? ' • Sandbox'
                                            : ''}
                                        )
                                    </option>
                                ))}
                            </optgroup>
                        )}
                    </select>
                </div>

                <div>
                    <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                        Accepted Payment Methods
                    </label>
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {REQUESTED_PAYMENT_METHOD_OPTIONS.map((opt) => {
                            const active = requestedMethods.includes(opt.key);
                            return (
                                <button
                                    key={opt.key}
                                    type="button"
                                    disabled={readOnly}
                                    onClick={() =>
                                        onToggleRequestedMethod(opt.key)
                                    }
                                    className={`rounded-full border px-2.5 py-1 text-[12px] font-medium transition disabled:opacity-60 ${
                                        active
                                            ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/10 text-[var(--crm-accent)]'
                                            : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    {active ? '✓ ' : ''}
                                    {opt.label}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                    <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                        Payment Instructions / Remittance Details
                    </label>
                    <textarea
                        rows={2}
                        disabled={readOnly}
                        value={paymentInstructions}
                        onChange={(e) =>
                            onPaymentInstructionsChange(e.target.value)
                        }
                        placeholder="Bank routing/IBAN, Wise email, check mailing address..."
                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                    />
                </div>
                <div>
                    <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                        Terms &amp; Conditions
                    </label>
                    <textarea
                        rows={2}
                        disabled={readOnly}
                        value={termsConditions}
                        onChange={(e) =>
                            onTermsConditionsChange(e.target.value)
                        }
                        placeholder="Net 30, late fee policy, delivery & acceptance terms..."
                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                    />
                </div>
            </div>
        </div>
    );
}

interface LineItemEditorProps {
    items: LineItem[];
    onChange: (items: LineItem[]) => void;
    currency?: string;
    taxRate?: number | string;
    discount?: number | string;
    readOnly?: boolean;
    products?: ProductCatalogOption[];
}

export function LineItemEditor({
    items,
    onChange,
    currency = 'USD',
    taxRate = 0,
    discount = 0,
    readOnly = false,
    products = [],
}: LineItemEditorProps) {
    const totals = computeBillableTotals(items, taxRate, discount);
    const [fetchedCatalog, setFetchedCatalog] = useState<Product[]>([]);
    const [activeRowIdx, setActiveRowIdx] = useState<number | null>(null);
    const [highlightIdx, setHighlightIdx] = useState(0);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [pickerQuery, setPickerQuery] = useState('');
    const pickerRef = useRef<HTMLDivElement>(null);

    const catalog = useMemo<Product[]>(() => {
        if (products && products.length > 0) {
            return products.map((p) => ({
                id: p.id,
                org_id: 0,
                name: p.name,
                sku: p.sku,
                category: null,
                description: p.description ?? null,
                unit_price: p.unit_price,
                currency: p.currency || currency,
                billing_type: 'one_time',
                status: 'active',
                taxable: true,
                stock_qty: null,
            }));
        }
        return fetchedCatalog;
    }, [products, fetchedCatalog, currency]);

    useEffect(() => {
        if (readOnly || (products && products.length > 0)) return;
        let cancelled = false;
        axios
            .get<{ products: Product[] }>('/products/catalog')
            .then((res) => {
                if (!cancelled) {
                    setFetchedCatalog(
                        Array.isArray(res.data?.products) ? res.data.products : [],
                    );
                }
            })
            .catch(() => {
                if (!cancelled) setFetchedCatalog([]);
            });
        return () => {
            cancelled = true;
        };
    }, [readOnly, products]);

    useEffect(() => {
        const handleOutside = (e: MouseEvent) => {
            if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
                setPickerOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, []);

    const filterProducts = (query: string) => {
        const q = query.trim().toLowerCase();
        if (!q) return catalog.slice(0, 8);
        return catalog
            .filter((p) =>
                [p.name, p.sku, p.category ?? '', p.description ?? '']
                    .join(' ')
                    .toLowerCase()
                    .includes(q),
            )
            .slice(0, 8);
    };

    const pickerProducts = useMemo(
        () => filterProducts(pickerQuery),
        [catalog, pickerQuery],
    );

    const updateRow = (idx: number, field: keyof LineItem, value: string) => {
        const next = items.map((item, i) =>
            i === idx ? { ...item, [field]: value } : item,
        );
        onChange(next);
    };

    const normalizeDesc = (val: string) => val.trim().toLowerCase();

    const applyProductToRow = (idx: number, product: Product) => {
        const targetKey = normalizeDesc(product.name);
        const existingIdx = items.findIndex(
            (item, i) => i !== idx && normalizeDesc(item.description) === targetKey,
        );

        if (existingIdx !== -1) {
            const addedQty = Math.max(1, Number(items[idx]?.quantity) || 1);
            const next = items
                .map((item, i) =>
                    i === existingIdx
                        ? {
                              ...item,
                              quantity:
                                  Math.round((Number(item.quantity || 0) + addedQty) * 100) /
                                  100,
                              unit_price:
                                  Number(item.unit_price) || Number(product.unit_price) || 0,
                          }
                        : item,
                )
                .filter((_, i) => i !== idx);
            onChange(next);
        } else {
            const next = items.map((item, i) =>
                i === idx
                    ? {
                          ...item,
                          description: product.name,
                          unit_price: Number(product.unit_price) || 0,
                      }
                    : item,
            );
            onChange(next);
        }
        setActiveRowIdx(null);
        setHighlightIdx(0);
    };

    const addProductFromCatalog = (product: Product) => {
        const targetKey = normalizeDesc(product.name);
        const existingIdx = items.findIndex(
            (item) => normalizeDesc(item.description) === targetKey,
        );

        if (existingIdx !== -1) {
            const next = items.map((item, i) =>
                i === existingIdx
                    ? {
                          ...item,
                          quantity:
                              Math.round((Number(item.quantity || 0) + 1) * 100) / 100,
                      }
                    : item,
            );
            onChange(next);
        } else {
            const emptyIdx = items.findIndex(
                (item) => !item.description.trim() && Number(item.unit_price || 0) === 0,
            );
            if (emptyIdx !== -1) {
                applyProductToRow(emptyIdx, product);
            } else {
                onChange([
                    ...items,
                    {
                        description: product.name,
                        quantity: 1,
                        unit_price: Number(product.unit_price) || 0,
                        position: items.length + 1,
                    },
                ]);
            }
        }
        setPickerOpen(false);
        setPickerQuery('');
    };

    const addRow = () => {
        onChange([
            ...items,
            {
                description: '',
                quantity: 1,
                unit_price: 0,
                position: items.length + 1,
            },
        ]);
    };

    const removeRow = (idx: number) => {
        if (items.length <= 1) return;
        onChange(items.filter((_, i) => i !== idx));
    };

    return (
        <div className="space-y-3">
            <div className="overflow-visible rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)]">
                <table className="w-full text-left text-[14px]">
                    <thead>
                        <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <th className="rounded-tl-[var(--crm-radius)] px-3 py-2.5">
                                Product / Description
                            </th>
                            <th className="w-24 px-3 py-2.5 text-right">Qty</th>
                            <th className="w-32 px-3 py-2.5 text-right">Unit Price</th>
                            <th
                                className={`w-32 px-3 py-2.5 text-right ${
                                    readOnly ? 'rounded-tr-[var(--crm-radius)]' : ''
                                }`}
                            >
                                Amount
                            </th>
                            {!readOnly && (
                                <th className="w-10 rounded-tr-[var(--crm-radius)] px-2 py-2.5" />
                            )}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--crm-border)]">
                        {items.map((item, idx) => {
                            const rowAmount =
                                (Number(item.quantity) || 0) *
                                (Number(item.unit_price) || 0);
                            const rowSuggestions =
                                activeRowIdx === idx
                                    ? filterProducts(item.description)
                                    : [];

                            return (
                                <tr key={idx} className="align-middle">
                                    <td className="relative px-3 py-2">
                                        {readOnly ? (
                                            <span className="text-[14px] text-[var(--crm-text)]">
                                                {item.description}
                                            </span>
                                        ) : (
                                            <div className="relative">
                                                <input
                                                    type="text"
                                                    required
                                                    autoComplete="off"
                                                    value={item.description}
                                                    onFocus={() => {
                                                        setActiveRowIdx(idx);
                                                        setHighlightIdx(0);
                                                    }}
                                                    onBlur={() => {
                                                        setTimeout(() => {
                                                            setActiveRowIdx((curr) =>
                                                                curr === idx ? null : curr,
                                                            );
                                                        }, 120);
                                                    }}
                                                    onKeyDown={(e) => {
                                                        if (
                                                            activeRowIdx !== idx ||
                                                            rowSuggestions.length === 0
                                                        ) {
                                                            return;
                                                        }
                                                        if (e.key === 'ArrowDown') {
                                                            e.preventDefault();
                                                            setHighlightIdx((h) =>
                                                                (h + 1) % rowSuggestions.length,
                                                            );
                                                        } else if (e.key === 'ArrowUp') {
                                                            e.preventDefault();
                                                            setHighlightIdx((h) =>
                                                                (h - 1 + rowSuggestions.length) %
                                                                rowSuggestions.length,
                                                            );
                                                        } else if (e.key === 'Enter') {
                                                            e.preventDefault();
                                                            const chosen =
                                                                rowSuggestions[highlightIdx] ??
                                                                rowSuggestions[0];
                                                            if (chosen) {
                                                                applyProductToRow(idx, chosen);
                                                            }
                                                        } else if (e.key === 'Escape') {
                                                            setActiveRowIdx(null);
                                                        }
                                                    }}
                                                    onChange={(e) => {
                                                        updateRow(
                                                            idx,
                                                            'description',
                                                            e.target.value,
                                                        );
                                                        setActiveRowIdx(idx);
                                                        setHighlightIdx(0);
                                                    }}
                                                    placeholder="Type product name, SKU, or custom description..."
                                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                                />

                                                {activeRowIdx === idx &&
                                                    rowSuggestions.length > 0 && (
                                                        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1 shadow-xl">
                                                            <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                                                Product Catalog Suggestions
                                                            </div>
                                                            {rowSuggestions.map((product, sIdx) => (
                                                                <button
                                                                    key={product.id}
                                                                    type="button"
                                                                    onMouseDown={(e) => {
                                                                        e.preventDefault();
                                                                        applyProductToRow(
                                                                            idx,
                                                                            product,
                                                                        );
                                                                    }}
                                                                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition ${
                                                                        sIdx === highlightIdx
                                                                            ? 'bg-[var(--crm-surface-muted)]'
                                                                            : 'hover:bg-[var(--crm-surface-muted)]'
                                                                    }`}
                                                                >
                                                                    <div className="min-w-0">
                                                                        <div className="truncate text-[13px] font-medium text-[var(--crm-text)]">
                                                                            {product.name}
                                                                        </div>
                                                                        <div className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                                                            {product.sku}
                                                                            {product.category
                                                                                ? ` · ${product.category}`
                                                                                : ''}
                                                                            {product.billing_type !==
                                                                            'one_time'
                                                                                ? ` · ${product.billing_type}`
                                                                                : ''}
                                                                        </div>
                                                                    </div>
                                                                    <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[var(--crm-accent)]">
                                                                        {formatMoney(
                                                                            product.unit_price,
                                                                            product.currency ||
                                                                                currency,
                                                                        )}
                                                                    </span>
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                            </div>
                                        )}
                                    </td>
                                    <td className="px-3 py-2 text-right">
                                        {readOnly ? (
                                            <span className="text-[14px] tabular-nums text-[var(--crm-text-muted)]">
                                                {Number(item.quantity).toFixed(2)}
                                            </span>
                                        ) : (
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0.01"
                                                required
                                                value={item.quantity}
                                                onChange={(e) =>
                                                    updateRow(
                                                        idx,
                                                        'quantity',
                                                        e.target.value,
                                                    )
                                                }
                                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1.5 text-right text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                            />
                                        )}
                                    </td>
                                    <td className="px-3 py-2 text-right">
                                        {readOnly ? (
                                            <span className="text-[14px] tabular-nums text-[var(--crm-text-muted)]">
                                                {formatMoney(item.unit_price, currency)}
                                            </span>
                                        ) : (
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                required
                                                value={item.unit_price}
                                                onChange={(e) =>
                                                    updateRow(
                                                        idx,
                                                        'unit_price',
                                                        e.target.value,
                                                    )
                                                }
                                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1.5 text-right text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                            />
                                        )}
                                    </td>
                                    <td className="px-3 py-2 text-right font-medium tabular-nums text-[var(--crm-text)]">
                                        {formatMoney(rowAmount, currency)}
                                    </td>
                                    {!readOnly && (
                                        <td className="px-2 py-2 text-center">
                                            <button
                                                type="button"
                                                disabled={items.length <= 1}
                                                onClick={() => removeRow(idx)}
                                                className="rounded-lg p-1 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-[#8E1F0B] dark:hover:text-rose-400 disabled:opacity-30"
                                                aria-label="Remove line item"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </td>
                                    )}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            <div className="flex flex-wrap items-start justify-between gap-4">
                {!readOnly ? (
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={addRow}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Plus className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                            Add Line Item
                        </button>

                        {catalog.length > 0 && (
                            <>
                                <select
                                    aria-label="Product Catalog Quick-Add"
                                    value=""
                                    onChange={(e) => {
                                        const prod = catalog.find(
                                            (p) => String(p.id) === e.target.value,
                                        );
                                        if (prod) addProductFromCatalog(prod);
                                    }}
                                    className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                >
                                    <option value="">
                                        Quick-add product...
                                    </option>
                                    {catalog.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name} (
                                            {formatMoney(
                                                p.unit_price,
                                                p.currency || currency,
                                            )}
                                            )
                                        </option>
                                    ))}
                                </select>

                                <div className="relative" ref={pickerRef}>
                                <button
                                    type="button"
                                    onClick={() => setPickerOpen((o) => !o)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <Package className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                    Add Product
                                    <ChevronDown className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                </button>

                                {pickerOpen && (
                                    <div className="absolute left-0 bottom-full z-50 mb-1.5 w-80 rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] p-2 shadow-xl">
                                        <div className="relative mb-2">
                                            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                            <input
                                                type="text"
                                                autoFocus
                                                value={pickerQuery}
                                                onChange={(e) => setPickerQuery(e.target.value)}
                                                placeholder="Search products by name or SKU..."
                                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-2.5 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                            />
                                        </div>
                                        <div className="max-h-56 space-y-0.5 overflow-y-auto">
                                            {pickerProducts.length === 0 ? (
                                                <p className="px-2.5 py-3 text-center text-[13px] text-[var(--crm-text-muted)]">
                                                    No matching active products.
                                                </p>
                                            ) : (
                                                pickerProducts.map((product) => (
                                                    <button
                                                        key={product.id}
                                                        type="button"
                                                        onClick={() =>
                                                            addProductFromCatalog(product)
                                                        }
                                                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <div className="min-w-0">
                                                            <div className="truncate text-[13px] font-medium text-[var(--crm-text)]">
                                                                {product.name}
                                                            </div>
                                                            <div className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                                                {product.sku}
                                                                {product.category
                                                                    ? ` · ${product.category}`
                                                                    : ''}
                                                            </div>
                                                        </div>
                                                        <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[var(--crm-accent)]">
                                                            {formatMoney(
                                                                product.unit_price,
                                                                product.currency || currency,
                                                            )}
                                                        </span>
                                                    </button>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                            </>
                        )}
                    </div>
                ) : (
                    <div />
                )}

                <div className="w-full max-w-xs space-y-1.5 rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-4 py-3 text-[14px]">
                    <div className="flex justify-between text-[var(--crm-text-muted)]">
                        <span>Subtotal</span>
                        <span className="font-medium tabular-nums text-[var(--crm-text)]">
                            {formatMoney(totals.subtotal, currency)}
                        </span>
                    </div>
                    {totals.discount > 0 && (
                        <div className="flex justify-between text-[var(--crm-text-muted)]">
                            <span>Discount</span>
                            <span className="font-medium tabular-nums text-[#8E1F0B] dark:text-rose-300">
                                -{formatMoney(totals.discount, currency)}
                            </span>
                        </div>
                    )}
                    <div className="flex justify-between text-[var(--crm-text-muted)]">
                        <span>Tax ({Number(taxRate || 0)}%)</span>
                        <span className="font-medium tabular-nums text-[var(--crm-text)]">
                            {formatMoney(totals.taxTotal, currency)}
                        </span>
                    </div>
                    <div className="flex justify-between border-t border-[var(--crm-border)] pt-2 text-[15px] font-semibold text-[var(--crm-text)]">
                        <span>Total</span>
                        <span className="tabular-nums">{formatMoney(totals.total, currency)}</span>
                    </div>
                </div>
            </div>
        </div>
    );
}

interface CompanyAndContactFieldsProps {
    companies: Company[];
    contacts: Contact[];
    companyId: string;
    contactId: string;
    onCompanyChange: (nextCompanyId: string) => void;
    onContactChange: (nextContactId: string) => void;
    disabled?: boolean;
    labelClassName?: string;
}

export function CompanyAndContactFields({
    companies,
    contacts,
    companyId,
    contactId,
    onCompanyChange,
    onContactChange,
    disabled = false,
    labelClassName = 'mb-1 block text-[13px] font-medium text-[var(--crm-text)]',
}: CompanyAndContactFieldsProps) {
    const companyBoxRef = useRef<HTMLDivElement>(null);
    const contactBoxRef = useRef<HTMLDivElement>(null);

    const selectedCompany = useMemo(
        () => companies.find((c) => String(c.id) === String(companyId)) ?? null,
        [companies, companyId],
    );

    const selectedContact = useMemo(
        () => contacts.find((c) => String(c.id) === String(contactId)) ?? null,
        [contacts, contactId],
    );

    const [companyQuery, setCompanyQuery] = useState('');
    const [companyOpen, setCompanyOpen] = useState(false);

    const [contactQuery, setContactQuery] = useState('');
    const [contactOpen, setContactOpen] = useState(false);

    useEffect(() => {
        setCompanyQuery(selectedCompany ? selectedCompany.name : '');
    }, [selectedCompany]);

    useEffect(() => {
        if (!companyId) {
            setContactQuery(selectedContact ? selectedContact.name : '');
        }
    }, [companyId, selectedContact]);

    useEffect(() => {
        const handleOutside = (e: MouseEvent) => {
            if (companyBoxRef.current && !companyBoxRef.current.contains(e.target as Node)) {
                setCompanyOpen(false);
                setCompanyQuery(selectedCompany ? selectedCompany.name : '');
            }
            if (contactBoxRef.current && !contactBoxRef.current.contains(e.target as Node)) {
                setContactOpen(false);
                if (!companyId) {
                    setContactQuery(selectedContact ? selectedContact.name : '');
                }
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, [selectedCompany, selectedContact, companyId]);

    // Company suggestions ONLY appear when the user types (never drops down all)
    const companySuggestions = useMemo(() => {
        const q = companyQuery.trim().toLowerCase();
        if (!q) return [];
        if (selectedCompany && q === selectedCompany.name.trim().toLowerCase() && !companyOpen) {
            return [];
        }
        return companies
            .filter((c) => c.name.toLowerCase().includes(q))
            .slice(0, 10);
    }, [companies, companyQuery, selectedCompany, companyOpen]);

    // Strictly contacts belonging to the selected company
    const companyContacts = useMemo(() => {
        if (!companyId) return [];
        return contacts.filter((c) => String(c.company_id ?? '') === String(companyId));
    }, [contacts, companyId]);

    // When NO company is selected: contact suggestions ONLY appear when typing
    const contactSuggestions = useMemo(() => {
        if (companyId) return [];
        const q = contactQuery.trim().toLowerCase();
        if (!q) return [];
        return contacts
            .filter(
                (c) =>
                    c.name.toLowerCase().includes(q) ||
                    (c.email ?? '').toLowerCase().includes(q),
            )
            .slice(0, 10);
    }, [contacts, contactQuery, companyId]);

    const handleSelectCompany = (company: Company) => {
        const nextId = String(company.id);
        onCompanyChange(nextId);
        setCompanyQuery(company.name);
        setCompanyOpen(false);

        const underNewCompany = contacts.filter(
            (c) => String(c.company_id ?? '') === nextId,
        );
        const currentStillValid = underNewCompany.some(
            (c) => String(c.id) === String(contactId),
        );
        if (!currentStillValid) {
            onContactChange(underNewCompany.length === 1 ? String(underNewCompany[0].id) : '');
        }
    };

    const handleClearCompany = () => {
        onCompanyChange('');
        setCompanyQuery('');
        setCompanyOpen(false);
        onContactChange('');
        setContactQuery('');
    };

    const handleSelectContactSuggestion = (contact: Contact) => {
        onContactChange(String(contact.id));
        setContactQuery(contact.name);
        setContactOpen(false);
    };

    const handleClearContact = () => {
        onContactChange('');
        setContactQuery('');
        setContactOpen(false);
    };

    return (
        <>
            {/* Company Type-Ahead Field (Never drops down all) */}
            <div ref={companyBoxRef} className="relative">
                <label className={labelClassName}>Company (optional)</label>
                <div className="relative">
                    <Building2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                    <input
                        type="text"
                        disabled={disabled}
                        value={companyQuery}
                        onChange={(e) => {
                            const val = e.target.value;
                            setCompanyQuery(val);
                            setCompanyOpen(val.trim().length > 0);
                            if (val.trim() === '' && companyId) {
                                onCompanyChange('');
                                onContactChange('');
                                setContactQuery('');
                            }
                        }}
                        placeholder="Type company name..."
                        autoComplete="off"
                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-2 pl-8 pr-8 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                    />
                    {(companyId || companyQuery) && !disabled && (
                        <button
                            type="button"
                            onClick={handleClearCompany}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                            title="Clear company"
                            aria-label="Clear company"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>

                {companyOpen && companyQuery.trim().length > 0 && (
                    <div className="absolute left-0 right-0 z-40 mt-1 max-h-52 overflow-y-auto rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1 shadow-lg">
                        {companySuggestions.length === 0 ? (
                            <div className="px-3 py-2 text-[12.5px] text-[var(--crm-text-muted)]">
                                No matching companies found
                            </div>
                        ) : (
                            companySuggestions.map((c) => (
                                <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => handleSelectCompany(c)}
                                    className="flex w-full items-center justify-between px-3 py-2 text-left text-[13px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <span className="truncate font-medium">{c.name}</span>
                                </button>
                            ))
                        )}
                    </div>
                )}
            </div>

            {/* Contact Field: Company-scoped list when company selected; Type-ahead when no company selected */}
            <div ref={contactBoxRef} className="relative">
                <label className={labelClassName}>
                    {companyId ? 'Company Contact' : 'Contact (type to search)'}
                </label>

                {companyId ? (
                    <select
                        disabled={disabled}
                        value={contactId}
                        onChange={(e) => onContactChange(e.target.value)}
                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                    >
                        <option value="">
                            {companyContacts.length === 0
                                ? 'No contacts under this company'
                                : 'Select company contact'}
                        </option>
                        {companyContacts.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                                {c.email ? ` (${c.email})` : ''}
                            </option>
                        ))}
                    </select>
                ) : (
                    <>
                        <div className="relative">
                            <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                            <input
                                type="text"
                                disabled={disabled}
                                value={contactQuery}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setContactQuery(val);
                                    setContactOpen(val.trim().length > 0);
                                    if (val.trim() === '' && contactId) {
                                        onContactChange('');
                                    }
                                }}
                                placeholder="Type contact name..."
                                autoComplete="off"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-2 pl-8 pr-8 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)] disabled:opacity-60"
                            />
                            {(contactId || contactQuery) && !disabled && (
                                <button
                                    type="button"
                                    onClick={handleClearContact}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                    title="Clear contact"
                                    aria-label="Clear contact"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>

                        {contactOpen && contactQuery.trim().length > 0 && (
                            <div className="absolute left-0 right-0 z-40 mt-1 max-h-52 overflow-y-auto rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1 shadow-lg">
                                {contactSuggestions.length === 0 ? (
                                    <div className="px-3 py-2 text-[12.5px] text-[var(--crm-text-muted)]">
                                        No matching contacts found
                                    </div>
                                ) : (
                                    contactSuggestions.map((c) => (
                                        <button
                                            key={c.id}
                                            type="button"
                                            onClick={() => handleSelectContactSuggestion(c)}
                                            className="flex w-full flex-col items-start px-3 py-2 text-left text-[13px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <span className="truncate font-medium">{c.name}</span>
                                            {c.email && (
                                                <span className="truncate text-[11.5px] text-[var(--crm-text-muted)]">
                                                    {c.email}
                                                </span>
                                            )}
                                        </button>
                                    ))
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>
        </>
    );
}
