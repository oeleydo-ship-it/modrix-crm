import React, { useEffect, useRef, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import {
    Archive,
    CheckCircle2,
    FileEdit,
    Package,
    Pencil,
    Plus,
    Search,
    Trash2,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import { CURRENCY_CODES as CURRENCY_OPTIONS } from '@/lib/currencies';
import type { PageProps } from '@/types';
import type {
    Product,
    ProductBillingType,
    ProductFilters,
    ProductKpis,
    ProductStatus,
} from '@/types/products';

interface ProductsIndexProps {
    products: Product[];
    categories: string[];
    kpis: ProductKpis;
    filters?: ProductFilters;
}

const STATUS_TABS: Array<{ key: string; label: string }> = [
    { key: '', label: 'All' },
    { key: 'active', label: 'Active' },
    { key: 'draft', label: 'Draft' },
    { key: 'archived', label: 'Archived' },
];

const BILLING_LABELS: Record<ProductBillingType, string> = {
    one_time: 'One-time',
    monthly: 'Monthly',
    annual: 'Annual',
};

const BILLING_BADGE_VARIANT: Record<ProductBillingType, BadgeVariant> = {
    one_time: 'neutral',
    monthly: 'sky',
    annual: 'indigo',
};

const STATUS_CONFIG: Record<
    ProductStatus,
    { label: string; variant: BadgeVariant }
> = {
    active: { label: 'Active', variant: 'emerald' },
    draft: { label: 'Draft', variant: 'amber' },
    archived: { label: 'Archived', variant: 'neutral' },
};

function formatPrice(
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

interface ProductFormState {
    name: string;
    sku: string;
    category: string;
    description: string;
    unit_price: string;
    currency: string;
    billing_type: ProductBillingType;
    status: ProductStatus;
    taxable: boolean;
    stock_qty: string;
}

const EMPTY_FORM: ProductFormState = {
    name: '',
    sku: '',
    category: '',
    description: '',
    unit_price: '0.00',
    currency: 'USD',
    billing_type: 'one_time',
    status: 'active',
    taxable: true,
    stock_qty: '',
};

export default function ProductsIndex({
    products = [],
    categories = [],
    kpis,
    filters = {},
}: ProductsIndexProps) {
    const { currentRole, errors = {} } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [search, setSearch] = useState(filters.search ?? '');
    const [statusFilter, setStatusFilter] = useState(filters.status ?? '');
    const [categoryFilter, setCategoryFilter] = useState(
        filters.category ?? '',
    );
    const [billingFilter, setBillingFilter] = useState(
        filters.billing_type ?? '',
    );

    const [formOpen, setFormOpen] = useState(false);
    const [editingProduct, setEditingProduct] = useState<Product | null>(null);
    const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
    const [submitting, setSubmitting] = useState(false);
    const [deletingProduct, setDeletingProduct] = useState<Product | null>(
        null,
    );

    const isFirstRender = useRef(true);

    const applyFilters = (next: {
        search: string;
        status: string;
        category: string;
        billing_type: string;
    }) => {
        const params: Record<string, string> = {};
        if (next.search.trim()) params.search = next.search.trim();
        if (next.status) params.status = next.status;
        if (next.category) params.category = next.category;
        if (next.billing_type) params.billing_type = next.billing_type;

        router.get('/products', params, {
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
                category: categoryFilter,
                billing_type: billingFilter,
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
            category: categoryFilter,
            billing_type: billingFilter,
        });
    };

    const handleCategoryChange = (nextCategory: string) => {
        setCategoryFilter(nextCategory);
        applyFilters({
            search,
            status: statusFilter,
            category: nextCategory,
            billing_type: billingFilter,
        });
    };

    const handleBillingChange = (nextBilling: string) => {
        setBillingFilter(nextBilling);
        applyFilters({
            search,
            status: statusFilter,
            category: categoryFilter,
            billing_type: nextBilling,
        });
    };

    const openCreateModal = () => {
        setEditingProduct(null);
        setForm(EMPTY_FORM);
        setFormOpen(true);
    };

    const openEditModal = (product: Product) => {
        setEditingProduct(product);
        setForm({
            name: product.name,
            sku: product.sku,
            category: product.category ?? '',
            description: product.description ?? '',
            unit_price: String(product.unit_price ?? '0'),
            currency: product.currency || 'USD',
            billing_type: product.billing_type || 'one_time',
            status: product.status || 'active',
            taxable: Boolean(product.taxable),
            stock_qty:
                product.stock_qty !== null && product.stock_qty !== undefined
                    ? String(product.stock_qty)
                    : '',
        });
        setFormOpen(true);
    };

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);

        const payload = {
            name: form.name,
            sku: form.sku,
            category: form.category.trim() || null,
            description: form.description.trim() || null,
            unit_price: Number(form.unit_price || 0),
            currency: form.currency || 'USD',
            billing_type: form.billing_type,
            status: form.status,
            taxable: form.taxable,
            stock_qty:
                form.stock_qty.trim() === '' ? null : Number(form.stock_qty),
        };

        if (editingProduct) {
            router.put(`/products/${editingProduct.id}`, payload, {
                preserveScroll: true,
                onSuccess: () => {
                    setFormOpen(false);
                    setEditingProduct(null);
                },
                onFinish: () => setSubmitting(false),
            });
        } else {
            router.post('/products', payload, {
                preserveScroll: true,
                onSuccess: () => {
                    setFormOpen(false);
                    setForm(EMPTY_FORM);
                },
                onFinish: () => setSubmitting(false),
            });
        }
    };

    const handleQuickStatus = (product: Product, nextStatus: ProductStatus) => {
        if (!canMutate || product.status === nextStatus) return;
        router.patch(
            `/products/${product.id}/status`,
            { status: nextStatus },
            { preserveScroll: true },
        );
    };

    const handleDelete = () => {
        if (!deletingProduct) return;
        router.delete(`/products/${deletingProduct.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeletingProduct(null),
        });
    };

    return (
        <AppLayout
            title="Products & Price Books"
            subtitle="Manage your standardized SKUs, recurring plans, and service rates for quotes and invoices"
            headerIcon={
                <Package className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                canMutate ? (
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        New Product
                    </button>
                ) : null
            }
        >
            <div className="space-y-4">
                {/* Metric Summary Strip */}
                <div className="grid grid-cols-2 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Total Products
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.total}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            All catalog SKUs
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Active SKUs
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-300">
                            {kpis.active}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Available in pickers
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Recurring Plans
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#1E40AF] dark:text-sky-300">
                            {kpis.recurring}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Monthly &amp; annual items
                        </p>
                    </div>
                    <div className="px-4 py-3">
                        <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                            Average Unit Price
                        </p>
                        <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {formatPrice(kpis.avgPrice)}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Across catalog items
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
                                aria-label="Filter by category"
                                value={categoryFilter}
                                onChange={(e) =>
                                    handleCategoryChange(e.target.value)
                                }
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">All categories</option>
                                {categories.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {cat}
                                    </option>
                                ))}
                            </select>

                            <select
                                aria-label="Filter by billing type"
                                value={billingFilter}
                                onChange={(e) =>
                                    handleBillingChange(e.target.value)
                                }
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">All billing</option>
                                <option value="one_time">One-time</option>
                                <option value="monthly">Monthly</option>
                                <option value="annual">Annual</option>
                            </select>

                            <div className="relative w-full sm:w-60">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search name, SKU, category..."
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-3 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>
                        </div>
                    </div>

                    {products.length === 0 ? (
                        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                            <Package className="h-9 w-9 text-[var(--crm-text-muted)] opacity-60" />
                            <p className="mt-3 text-[14px] font-semibold text-[var(--crm-text)]">
                                No products found
                            </p>
                            <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                Add products or adjust your active filters to view catalog items.
                            </p>
                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={openCreateModal}
                                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    Add First Product
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[14px]">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                        <th className="px-4 py-2.5">Product</th>
                                        <th className="px-4 py-2.5">SKU</th>
                                        <th className="px-4 py-2.5">Category</th>
                                        <th className="px-4 py-2.5">Billing</th>
                                        <th className="px-4 py-2.5 text-right">
                                            Unit Price
                                        </th>
                                        <th className="px-4 py-2.5">Tax / Stock</th>
                                        <th className="px-4 py-2.5">Status</th>
                                        {canMutate && (
                                            <th className="px-4 py-2.5 text-right">
                                                Actions
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {products.map((product) => {
                                        const statusCfg =
                                            STATUS_CONFIG[product.status] ?? {
                                                label: product.status,
                                                variant: 'neutral' as BadgeVariant,
                                            };
                                        const nextQuickStatus: ProductStatus =
                                            product.status === 'active'
                                                ? 'archived'
                                                : 'active';

                                        return (
                                            <tr
                                                key={product.id}
                                                className="transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <td className="px-4 py-2.5">
                                                    <div className="font-medium text-[var(--crm-text)]">
                                                        {product.name}
                                                    </div>
                                                    {product.description && (
                                                        <div className="line-clamp-1 max-w-xs text-[12px] text-[var(--crm-text-muted)]">
                                                            {product.description}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 font-mono text-[13px] text-[var(--crm-text)]">
                                                    {product.sku}
                                                </td>
                                                <td className="px-4 py-2.5 text-[var(--crm-text-muted)]">
                                                    {product.category ?? '—'}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <Badge
                                                        variant={
                                                            BILLING_BADGE_VARIANT[
                                                                product.billing_type
                                                            ] ?? 'neutral'
                                                        }
                                                        size="md"
                                                        className="text-[12px]"
                                                    >
                                                        {BILLING_LABELS[
                                                            product.billing_type
                                                        ] ?? product.billing_type}
                                                    </Badge>
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                    {formatPrice(
                                                        product.unit_price,
                                                        product.currency,
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <Badge
                                                            variant={
                                                                product.taxable
                                                                    ? 'indigo'
                                                                    : 'neutral'
                                                            }
                                                            size="md"
                                                            className="text-[12px]"
                                                        >
                                                            {product.taxable
                                                                ? 'Taxable'
                                                                : 'Tax-exempt'}
                                                        </Badge>
                                                        {product.stock_qty !==
                                                            null && (
                                                            <span className="text-[12px] tabular-nums text-[var(--crm-text-muted)]">
                                                                Qty:{' '}
                                                                {
                                                                    product.stock_qty
                                                                }
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <Badge
                                                        variant={
                                                            statusCfg.variant
                                                        }
                                                        size="md"
                                                        dot
                                                        className="text-[12px]"
                                                    >
                                                        {statusCfg.label}
                                                    </Badge>
                                                </td>
                                                {canMutate && (
                                                    <td className="px-4 py-2.5 text-right">
                                                        <div className="inline-flex items-center justify-end gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleQuickStatus(
                                                                        product,
                                                                        nextQuickStatus,
                                                                    )
                                                                }
                                                                title={
                                                                    nextQuickStatus ===
                                                                    'active'
                                                                        ? 'Activate product'
                                                                        : 'Archive product'
                                                                }
                                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                            >
                                                                {nextQuickStatus ===
                                                                'active' ? (
                                                                    <>
                                                                        <CheckCircle2 className="h-3.5 w-3.5 text-[#0C5132] dark:text-emerald-300" />
                                                                        Activate
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <Archive className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                                        Archive
                                                                    </>
                                                                )}
                                                            </button>

                                                            {product.status ===
                                                                'active' && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        handleQuickStatus(
                                                                            product,
                                                                            'draft',
                                                                        )
                                                                    }
                                                                    title="Move to Draft"
                                                                    className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                >
                                                                    <FileEdit className="h-3.5 w-3.5" />
                                                                </button>
                                                            )}

                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    openEditModal(
                                                                        product,
                                                                    )
                                                                }
                                                                title="Edit product"
                                                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                            >
                                                                <Pencil className="h-3.5 w-3.5" />
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setDeletingProduct(
                                                                        product,
                                                                    )
                                                                }
                                                                title="Delete product"
                                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-[#8E1F0B] dark:hover:text-rose-400"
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

            {/* Create / Edit Product Modal */}
            <Modal
                open={formOpen}
                onClose={() => setFormOpen(false)}
                title={editingProduct ? 'Edit Product' : 'New Product'}
                subtitle={
                    editingProduct
                        ? `Update pricing and catalog metadata for ${editingProduct.sku}`
                        : 'Add a standardized product, license, or consulting rate to your price book'
                }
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
                            form="product-form"
                            disabled={submitting}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {submitting
                                ? 'Saving...'
                                : editingProduct
                                  ? 'Save Changes'
                                  : 'Create Product'}
                        </button>
                    </>
                }
            >
                <form
                    id="product-form"
                    onSubmit={handleSave}
                    className="space-y-4"
                >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Product Name
                            </label>
                            <input
                                type="text"
                                required
                                value={form.name}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        name: e.target.value,
                                    }))
                                }
                                placeholder="e.g. Enterprise Platform License"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                            {errors.name && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.name}
                                </p>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                SKU
                            </label>
                            <input
                                type="text"
                                required
                                value={form.sku}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        sku: e.target.value,
                                    }))
                                }
                                placeholder="e.g. MOD-PLAT-ENT"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 font-mono text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                            {errors.sku && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.sku}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Category
                            </label>
                            <input
                                type="text"
                                list="product-categories"
                                value={form.category}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        category: e.target.value,
                                    }))
                                }
                                placeholder="e.g. Platform Licenses"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                            <datalist id="product-categories">
                                {categories.map((cat) => (
                                    <option key={cat} value={cat} />
                                ))}
                            </datalist>
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Billing Type
                            </label>
                            <select
                                value={form.billing_type}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        billing_type: e.target
                                            .value as ProductBillingType,
                                    }))
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="one_time">One-time</option>
                                <option value="monthly">Monthly</option>
                                <option value="annual">Annual</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="col-span-2 sm:col-span-2">
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Unit Price
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                required
                                value={form.unit_price}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        unit_price: e.target.value,
                                    }))
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] tabular-nums text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                            {errors.unit_price && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.unit_price}
                                </p>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Currency
                            </label>
                            <select
                                value={form.currency}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        currency: e.target.value,
                                    }))
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                {CURRENCY_OPTIONS.map((c) => (
                                    <option key={c} value={c}>
                                        {c}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Stock Qty
                            </label>
                            <input
                                type="number"
                                min="0"
                                step="1"
                                value={form.stock_qty}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        stock_qty: e.target.value,
                                    }))
                                }
                                placeholder="Unlimited"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] tabular-nums text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                                Status
                            </label>
                            <select
                                value={form.status}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        status: e.target.value as ProductStatus,
                                    }))
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="active">Active</option>
                                <option value="draft">Draft</option>
                                <option value="archived">Archived</option>
                            </select>
                        </div>

                        <div className="flex items-end pb-2">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-[14px] text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={form.taxable}
                                    onChange={(e) =>
                                        setForm((f) => ({
                                            ...f,
                                            taxable: e.target.checked,
                                        }))
                                    }
                                    className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                />
                                Taxable product
                            </label>
                        </div>
                    </div>

                    <div>
                        <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text)]">
                            Description
                        </label>
                        <textarea
                            rows={3}
                            value={form.description}
                            onChange={(e) =>
                                setForm((f) => ({
                                    ...f,
                                    description: e.target.value,
                                }))
                            }
                            placeholder="Scope, deliverables, or seat details shown to sales reps..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                </form>
            </Modal>

            {/* Delete Confirm Modal */}
            <Modal
                open={Boolean(deletingProduct)}
                onClose={() => setDeletingProduct(null)}
                title="Delete Product"
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setDeletingProduct(null)}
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
                    Are you sure you want to permanently delete{' '}
                    <span className="font-semibold text-[var(--crm-text)]">
                        {deletingProduct?.name}
                    </span>{' '}
                    ({deletingProduct?.sku})?
                </p>
            </Modal>
        </AppLayout>
    );
}
