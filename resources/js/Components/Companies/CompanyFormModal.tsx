import React, { useState } from 'react';
import { FormField, FormSection, RecordFormModal, recordInputClass } from '@/Components/RecordForm';
import { useRecordSave } from '@/lib/useRecordSave';
import type { Company } from '@/types';

export const SIZE_OPTIONS = ['1-10', '11-50', '51-200', '201-1000', '1000+'];

const ENTITY_TYPES: Array<[string, string]> = [
    ['landlord_entity', 'Landlord / Owner Entity'],
    ['property_management', 'Property Management'],
    ['brokerage', 'Real Estate Brokerage'],
    ['developer', 'Developer'],
    ['hoa_community', 'HOA / Community'],
    ['maintenance_vendor', 'Maintenance Vendor'],
    ['corporate_tenant', 'Corporate Tenant'],
];

const FIELDS = [
    'name',
    'domain',
    'website',
    'phone',
    'email',
    'industry',
    'company_type',
    'size',
    'arr',
    'location',
    'address',
    'city',
    'state',
    'postal_code',
    'country',
    'tax_id',
    'linkedin_url',
    'founded_year',
    'description',
] as const;

type Field = (typeof FIELDS)[number];

const valuesOf = (company: Company | null) =>
    Object.fromEntries(FIELDS.map((key) => [key, String(company?.[key] ?? '')])) as Record<Field, string>;

/** New Company, or Edit Company when a company is given. Render it only while it is open. */
export default function CompanyFormModal({
    company,
    defaultName = '',
    showEntityType,
    onCreated,
    onClose,
}: {
    company: Company | null;
    /** Name a new company starts with. */
    defaultName?: string;
    showEntityType: boolean;
    /** Called with the id of the new company, by a form that needs it. */
    onCreated?: (id: number) => void;
    onClose: () => void;
}) {
    const [data, setData] = useState(() => (company ? valuesOf(company) : { ...valuesOf(null), name: defaultName }));
    const { saving, errors, otherErrors, save } = useRecordSave(
        FIELDS.filter((key) => key !== 'company_type' || showEntityType),
    );

    const submit = (addAnother: boolean) =>
        save(company ? 'put' : 'post', company ? `/companies/${company.id}` : '/companies', data, (flash) => {
            if (flash?.createdCompanyId) onCreated?.(flash.createdCompanyId);
            if (addAnother) setData(valuesOf(null));
            else onClose();
        });

    const control = (key: Field) => ({
        value: data[key],
        onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
            setData((prev) => ({ ...prev, [key]: e.target.value })),
        className: recordInputClass,
    });

    const text = (
        key: Field,
        label: string,
        props: React.InputHTMLAttributes<HTMLInputElement> = {},
        hint?: string,
    ) => (
        <FormField label={label} required={key === 'name'} error={errors[key]} hint={hint}>
            <input type="text" maxLength={255} {...props} {...control(key)} />
        </FormField>
    );

    // A size typed in or imported earlier stays selectable.
    const sizes = data.size && !SIZE_OPTIONS.includes(data.size) ? [...SIZE_OPTIONS, data.size] : SIZE_OPTIONS;

    return (
        <RecordFormModal
            open
            title={company ? 'Edit Company' : 'New Company'}
            onClose={onClose}
            onSubmit={submit}
            saving={saving}
            errors={otherErrors}
            allowSaveAndNew={!company && !onCreated}
        >
            <FormSection title="About">
                {text('name', 'Company Name')}
                {text('website', 'Website', { inputMode: 'url' })}
                {text('domain', 'Primary Domain', {}, 'For example, example.com')}
                {text('industry', 'Industry')}
                {showEntityType && (
                    <FormField label="Property Entity Type" error={errors.company_type}>
                        <select {...control('company_type')}>
                            <option value="">--None--</option>
                            {ENTITY_TYPES.map(([value, label]) => (
                                <option key={value} value={value}>
                                    {label}
                                </option>
                            ))}
                        </select>
                    </FormField>
                )}
                <FormField label="Description" error={errors.description}>
                    <textarea
                        rows={3}
                        maxLength={5000}
                        {...control('description')}
                        className={`${recordInputClass} !h-auto py-1.5`}
                    />
                </FormField>
                <FormField label="Company Size" error={errors.size}>
                    <select {...control('size')}>
                        <option value="">--None--</option>
                        {sizes.map((size) => (
                            <option key={size} value={size}>
                                {size}
                            </option>
                        ))}
                    </select>
                </FormField>
                {text('arr', 'ARR (USD)', { type: 'number', min: 0, step: 'any' })}
                {text('founded_year', 'Founded Year', { type: 'number', min: 1800, max: 2100 })}
            </FormSection>
            <FormSection title="Get in Touch">
                {text('phone', 'Phone', { type: 'tel', maxLength: 100 })}
                {text('email', 'General / Billing Email', { type: 'email' })}
                {text('linkedin_url', 'LinkedIn Page')}
            </FormSection>
            <FormSection title="Address">
                {text('address', 'Street', { maxLength: 1000 })}
                {text('city', 'City', { maxLength: 150 })}
                {text('state', 'State / Province', { maxLength: 150 })}
                {text('postal_code', 'Postal / ZIP Code', { maxLength: 50 })}
                {text('country', 'Country', { maxLength: 150 })}
                {text('location', 'Location Label', {}, 'Shown in lists, for example Dubai, UAE')}
                {text('tax_id', 'Tax ID / VAT / TRN', { maxLength: 100 })}
            </FormSection>
        </RecordFormModal>
    );
}
