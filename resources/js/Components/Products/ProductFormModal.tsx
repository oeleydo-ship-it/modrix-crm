import React, { useState } from 'react';
import { FormField, FormSection, RecordFormModal, recordInputClass } from '@/Components/RecordForm';
import { CURRENCY_CODES } from '@/lib/currencies';
import { useRecordSave } from '@/lib/useRecordSave';
import type { Product } from '@/types/products';

const valuesOf = (product: Product | null) => ({
    name: product?.name ?? '',
    sku: product?.sku ?? '',
    category: product?.category ?? '',
    description: product?.description ?? '',
    unit_price: String(product?.unit_price ?? '0.00'),
    currency: product?.currency || 'USD',
    billing_type: product?.billing_type || 'one_time',
    status: product?.status || 'active',
    stock_qty: String(product?.stock_qty ?? ''),
});

const SHOWN_ERRORS = Object.keys(valuesOf(null));

/** New Product, or Edit Product when a product is given. Render it only while it is open. */
export default function ProductFormModal({
    product,
    categories,
    onClose,
}: {
    product: Product | null;
    categories: string[];
    onClose: () => void;
}) {
    const [data, setData] = useState(() => valuesOf(product));
    const [taxable, setTaxable] = useState(product ? Boolean(product.taxable) : true);
    const { saving, errors, otherErrors, save } = useRecordSave(SHOWN_ERRORS);

    const submit = (addAnother: boolean) =>
        save(
            product ? 'put' : 'post',
            product ? `/products/${product.id}` : '/products',
            {
                ...data,
                category: data.category.trim() || null,
                description: data.description.trim() || null,
                unit_price: Number(data.unit_price || 0),
                stock_qty: data.stock_qty === '' ? null : Number(data.stock_qty),
                taxable,
            },
            () => {
                if (!addAnother) return onClose();
                setData(valuesOf(null));
                setTaxable(true);
            },
        );

    const control = (key: keyof typeof data) => ({
        value: data[key],
        onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
            setData((prev) => ({ ...prev, [key]: e.target.value })),
        className: recordInputClass,
    });

    return (
        <RecordFormModal
            open
            title={product ? 'Edit Product' : 'New Product'}
            onClose={onClose}
            onSubmit={submit}
            saving={saving}
            errors={otherErrors}
            allowSaveAndNew={!product}
        >
            <FormSection title="About">
                <FormField label="Product Name" required error={errors.name}>
                    <input type="text" maxLength={255} {...control('name')} />
                </FormField>
                <FormField label="SKU" required error={errors.sku} hint="A code of your own, for example MOD-PLAT-ENT">
                    <input type="text" maxLength={100} {...control('sku')} />
                </FormField>
                <FormField label="Category" error={errors.category}>
                    <input type="text" maxLength={100} list="product-categories" {...control('category')} />
                </FormField>
                <datalist id="product-categories">
                    {categories.map((category) => (
                        <option key={category} value={category} />
                    ))}
                </datalist>
                <FormField label="Status" error={errors.status}>
                    <select {...control('status')}>
                        <option value="active">Active</option>
                        <option value="draft">Draft</option>
                        <option value="archived">Archived</option>
                    </select>
                </FormField>
                <FormField label="Description" error={errors.description}>
                    <textarea
                        rows={3}
                        maxLength={2000}
                        {...control('description')}
                        className={`${recordInputClass} !h-auto py-1.5`}
                    />
                </FormField>
            </FormSection>
            <FormSection title="Pricing and Stock">
                <FormField label="Billing Type" error={errors.billing_type}>
                    <select {...control('billing_type')}>
                        <option value="one_time">One-time</option>
                        <option value="monthly">Monthly</option>
                        <option value="annual">Annual</option>
                    </select>
                </FormField>
                <FormField label="Unit Price" required error={errors.unit_price}>
                    <input type="number" min={0} step="0.01" {...control('unit_price')} />
                </FormField>
                <FormField label="Currency" error={errors.currency}>
                    <select {...control('currency')}>
                        {/* A currency saved earlier that is not in the list stays selectable. */}
                        {Array.from(new Set<string>([...CURRENCY_CODES, data.currency])).map((code) => (
                            <option key={code} value={code}>
                                {code}
                            </option>
                        ))}
                    </select>
                </FormField>
                <FormField label="Stock Quantity" error={errors.stock_qty} hint="Leave empty for unlimited stock">
                    <input type="number" min={0} step={1} {...control('stock_qty')} />
                </FormField>
                <label className="flex items-center gap-2 text-[13px] text-[var(--crm-text)]">
                    <input
                        type="checkbox"
                        checked={taxable}
                        onChange={(e) => setTaxable(e.target.checked)}
                        className="h-4 w-4 accent-[var(--crm-primary)]"
                    />
                    Taxable product
                </label>
            </FormSection>
        </RecordFormModal>
    );
}
