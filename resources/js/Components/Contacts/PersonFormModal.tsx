import React, { useState } from 'react';
import CompanyField from '@/Components/Companies/CompanyField';
import {
    FormField,
    FormSection,
    NameFields,
    RecordFormModal,
    joinName,
    recordInputClass,
    splitName,
} from '@/Components/RecordForm';
import { useRecordSave } from '@/lib/useRecordSave';
import { WEBSITE_HINT, WEBSITE_PATTERN } from '@/lib/website';
import type { Company, Contact, LeadStatus, User } from '@/types';

const STATUSES: Array<[LeadStatus, string]> = [
    ['new', 'New'],
    ['contacted', 'Contacted'],
    ['qualified', 'Qualified'],
    ['customer', 'Customer'],
    ['churned', 'Churned'],
];

const PROPERTY_ROLES: Array<[string, string]> = [
    ['tenant', 'Tenant'],
    ['landlord', 'Landlord / Owner'],
    ['buyer', 'Buyer'],
    ['seller', 'Seller'],
    ['broker', 'Broker / Agent'],
    ['vendor', 'Vendor / Maintenance'],
    ['investor', 'Investor'],
];

const SHOWN_ERRORS = [
    'name',
    'company_id',
    'role_title',
    'website',
    'notes',
    'owner_id',
    'lead_score',
    'phone',
    'email',
    'lead_status',
    'tags',
];

const valuesOf = (person: Contact | null, companyId: string, ownerId: string) => ({
    ...splitName(person?.name),
    salutation: person?.salutation ?? '',
    company_id: person?.company_id ? String(person.company_id) : companyId,
    role_title: person?.role_title ?? '',
    website: person?.website ?? '',
    property_role: person?.property_role ?? '',
    notes: person?.notes ?? '',
    owner_id: person ? String(person.owner_id ?? '') : ownerId,
    lead_score: String(person?.lead_score ?? 50),
    phone: person?.phone ?? '',
    email: person?.email ?? '',
    lead_status: (person?.lead_status ?? 'new') as LeadStatus,
    tags_text: (person?.tags ?? []).join(', '),
});

/**
 * Edit window of a single lead or contact, and "New Contact" on a company page.
 * Render it only while it is open.
 */
export default function PersonFormModal({
    person,
    companies,
    members,
    companyId = '',
    currentUserId,
    showPropertyRole = false,
    onAddExisting,
    onClose,
}: {
    person: Contact | null;
    companies: Array<Pick<Company, 'id' | 'name'>>;
    members: Array<Pick<User, 'id' | 'name'>>;
    /** Company of a new contact; it cannot be changed. */
    companyId?: string;
    currentUserId?: number;
    showPropertyRole?: boolean;
    /** Offers to choose someone who is already in the workspace instead. */
    onAddExisting?: () => void;
    onClose: () => void;
}) {
    const kind = person?.is_lead ? 'Lead' : 'Contact';
    const blank = () => valuesOf(null, companyId, currentUserId ? String(currentUserId) : '');
    const [data, setData] = useState(() => (person ? valuesOf(person, '', '') : blank()));
    const { saving, errors, otherErrors, save } = useRecordSave(SHOWN_ERRORS);

    type Field = keyof typeof data;

    const control = (key: Field) => ({
        value: data[key],
        onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
            setData((prev) => ({ ...prev, [key]: e.target.value })),
        className: recordInputClass,
    });

    const submit = (addAnother: boolean) => {
        const { first_name, last_name, tags_text, property_role, ...rest } = data;
        const payload = {
            ...rest,
            name: joinName(first_name, last_name),
            website: rest.website.trim(),
            lead_score: Number(rest.lead_score || 0),
            tags: tags_text
                .split(',')
                .map((tag) => tag.trim())
                .filter(Boolean),
            ...(showPropertyRole ? { property_role } : {}),
        };
        save(person ? 'put' : 'post', person ? `/contacts/${person.id}` : '/contacts', payload, () =>
            addAnother ? setData(blank()) : onClose(),
        );
    };

    // A role saved earlier under another name stays selectable.
    const roles: Array<[string, string]> =
        data.property_role && !PROPERTY_ROLES.some(([value]) => value === data.property_role)
            ? [...PROPERTY_ROLES, [data.property_role, data.property_role]]
            : PROPERTY_ROLES;

    const status = (
        <FormField label={person?.is_lead ? 'Lead Status' : 'Status'} required error={errors.lead_status}>
            <select {...control('lead_status')}>
                {STATUSES.map(([value, label]) => (
                    <option key={value} value={value}>
                        {label}
                    </option>
                ))}
            </select>
        </FormField>
    );

    return (
        <RecordFormModal
            open
            title={`${person ? 'Edit' : 'New'} ${kind}`}
            onClose={onClose}
            onSubmit={submit}
            saving={saving}
            errors={otherErrors}
            allowSaveAndNew={!person}
        >
            {onAddExisting && (
                <p className="px-3 text-[13px] text-[var(--crm-text)] sm:px-8">
                    Already in your workspace?{' '}
                    <button
                        type="button"
                        onClick={onAddExisting}
                        className="font-semibold text-[var(--list-link)] hover:underline"
                    >
                        Add an existing contact or lead
                    </button>
                </p>
            )}
            <FormSection title="About">
                {person?.is_lead && status}
                <NameFields
                    salutation={data.salutation}
                    first={data.first_name}
                    last={data.last_name}
                    onChange={(key, value) => setData((prev) => ({ ...prev, [key]: value }))}
                    error={errors.name}
                />
                {companyId ? (
                    <FormField label="Company" error={errors.company_id}>
                        <select {...control('company_id')} disabled>
                            {companies.map((company) => (
                                <option key={company.id} value={company.id}>
                                    {company.name}
                                </option>
                            ))}
                        </select>
                    </FormField>
                ) : (
                    <CompanyField
                        companies={companies}
                        value={data.company_id}
                        onChange={(company_id) => setData((prev) => ({ ...prev, company_id }))}
                        error={errors.company_id}
                        enteredName={person?.company_name}
                    />
                )}
                <FormField label="Title" error={errors.role_title}>
                    <input type="text" maxLength={255} {...control('role_title')} />
                </FormField>
                <FormField label="Website" error={errors.website}>
                    <input
                        type="text"
                        inputMode="url"
                        pattern={WEBSITE_PATTERN}
                        title={WEBSITE_HINT}
                        maxLength={255}
                        {...control('website')}
                    />
                </FormField>
                {showPropertyRole && (
                    <FormField label="Property Role">
                        <select {...control('property_role')}>
                            <option value="">--None--</option>
                            {roles.map(([value, label]) => (
                                <option key={value} value={value}>
                                    {label}
                                </option>
                            ))}
                        </select>
                    </FormField>
                )}
                <FormField label="Description" error={errors.notes}>
                    <textarea rows={3} {...control('notes')} className={`${recordInputClass} !h-auto py-1.5`} />
                </FormField>
                <FormField label={`${kind} Owner`} error={errors.owner_id}>
                    <select {...control('owner_id')}>
                        {person && <option value="">Unassigned</option>}
                        {members.map((member) => (
                            <option key={member.id} value={member.id}>
                                {member.name}
                            </option>
                        ))}
                    </select>
                </FormField>
                <FormField label="Lead Score" error={errors.lead_score} hint="0 to 100">
                    <input type="number" min={0} max={100} {...control('lead_score')} />
                </FormField>
            </FormSection>
            <FormSection title="Get in Touch">
                <FormField label="Phone" error={errors.phone}>
                    <input type="tel" {...control('phone')} />
                </FormField>
                <FormField label="Email" error={errors.email}>
                    <input type="email" {...control('email')} />
                </FormField>
            </FormSection>
            <FormSection title="Segment">
                {!person?.is_lead && status}
                <FormField label="Tags" error={errors.tags} hint="Separate tags with commas">
                    <input type="text" {...control('tags_text')} />
                </FormField>
            </FormSection>
        </RecordFormModal>
    );
}
