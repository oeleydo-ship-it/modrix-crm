import React, { useState } from 'react';
import { FormField, FormSection, RecordFormModal, recordInputClass } from '@/Components/RecordForm';
import SearchableContactSelect, { type SearchableContactOption } from '@/Components/SearchableContactSelect';
import {
    AMENITY_PRESETS,
    FURNISHED_LABELS,
    PROPERTY_CONDITION_LABELS,
    PROPERTY_TYPE_LABELS,
    SALE_STATUS_LABELS,
} from '@/lib/propertyOptions';
import { useRecordSave } from '@/lib/useRecordSave';
import type { Company, User } from '@/types';
import type { ModuleSetupConfig } from '@/types/setup';

const STATUSES = {
    available: 'Available',
    leased: 'Occupied / Leased',
    under_offer: 'Reserved / Under Offer',
    sold: 'Sold',
    maintenance: 'Maintenance',
};

const FREQUENCIES = { monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly' };

const GENERAL_FIELDS = [
    'name',
    'code',
    'property_type',
    'status',
    'property_condition',
    'furnished_status',
    'bedrooms',
    'bathrooms',
    'area_sqft',
    'parking_spaces',
    'year_built',
    'permit_number',
    'notes',
    'building_name',
    'floor_number',
    'unit_number',
    'street',
    'address',
    'area_community',
    'city',
    'state',
    'postal_code',
    'country',
    'google_maps_url',
    'owner_company_id',
    'owner_contact_id',
    'tenant_contact_id',
    'buyer_contact_id',
    'agent_user_id',
    'currency',
] as const;

const SALE_FIELDS = ['sale_status', 'asking_price', 'commission_rate', 'listed_at', 'listing_expiry_date'] as const;

const RENT_FIELDS = [
    'monthly_rent',
    'rental_frequency',
    'service_charge_annual',
    'minimum_rental_period',
    'available_from',
] as const;

const LEASE_FIELDS = [
    'lease_amount',
    'lease_frequency',
    'lease_duration_months',
    'lease_start_date',
    'lease_end_date',
    'renewal_options',
] as const;

const FIELDS = [...GENERAL_FIELDS, ...SALE_FIELDS, ...RENT_FIELDS, ...LEASE_FIELDS, 'security_deposit'] as const;

type Field = (typeof FIELDS)[number];

const DATE_FIELDS: readonly Field[] = [
    'listed_at',
    'listing_expiry_date',
    'available_from',
    'lease_start_date',
    'lease_end_date',
];

type EditableProperty = Partial<Record<Field, string | number | null>> & {
    id: number;
    listing_type: string;
    is_for_sale?: boolean;
    is_for_rent?: boolean;
    is_for_lease?: boolean;
    amenities?: string[] | null;
};

type Setup = Partial<ModuleSetupConfig['properties']> & {
    enable_sales?: boolean;
    enable_rentals?: boolean;
    enable_leasing?: boolean;
};

/** New Property, or Edit Property when a property is given. Render it only while it is open. */
export default function PropertyFormModal({
    property,
    setup,
    companies,
    contacts,
    members,
    onClose,
}: {
    property: EditableProperty | null;
    setup: Setup;
    companies: Array<Pick<Company, 'id' | 'name'>>;
    contacts: SearchableContactOption[];
    members: Array<Pick<User, 'id' | 'name'>>;
    onClose: () => void;
}) {
    const saleEnabled = setup.enable_sales ?? setup.enable_for_sale ?? true;
    const rentEnabled = setup.enable_rentals ?? setup.enable_for_rent ?? true;
    const leaseEnabled = setup.enable_leasing ?? setup.enable_for_rent ?? true;
    const defaultCurrency = setup.default_currency ?? 'USD';

    const initial = () => {
        const values = Object.fromEntries(
            FIELDS.map((key) => {
                const value = String(property?.[key] ?? '');
                return [key, DATE_FIELDS.includes(key) ? value.slice(0, 10) : value];
            }),
        ) as Record<Field, string>;
        values.property_type ||= 'residential';
        values.status ||= 'available';
        values.currency ||= defaultCurrency;
        values.commission_rate ||= String(setup.default_commission_rate ?? 2);
        values.rental_frequency ||= 'monthly';
        values.lease_frequency ||= 'yearly';
        if (!values.sale_status || values.sale_status === 'not_listed') values.sale_status = 'active';
        if (!property) values.property_condition = 'ready';

        const mode = setup.default_listing_mode ?? 'both';
        const listing = property?.listing_type ?? '';
        const sale = property
            ? Boolean(property.is_for_sale || ['sale', 'both'].includes(listing))
            : saleEnabled && ['sale', 'both'].includes(mode);

        return {
            values,
            sale,
            rent: property
                ? Boolean(property.is_for_rent ?? ['lease', 'both', 'managed'].includes(listing))
                : (rentEnabled && ['lease', 'both'].includes(mode)) || !sale,
            lease: Boolean(property?.is_for_lease),
            amenities: property?.amenities ?? [],
        };
    };

    const [start] = useState(initial);
    const [data, setData] = useState(start.values);
    const [sale, setSale] = useState(start.sale);
    const [rent, setRent] = useState(start.rent);
    const [lease, setLease] = useState(start.lease);
    const [amenities, setAmenities] = useState<string[]>(start.amenities);
    const [photo, setPhoto] = useState<File | null>(null);
    // A file input can only be emptied by drawing it again.
    const [photoKey, setPhotoKey] = useState(0);
    const { saving, errors, otherErrors, save } = useRecordSave([
        ...GENERAL_FIELDS,
        ...(saleEnabled && sale ? SALE_FIELDS : []),
        ...(rentEnabled && rent ? RENT_FIELDS : []),
        ...(leaseEnabled && lease ? LEASE_FIELDS : []),
        ...((rentEnabled && rent) || (leaseEnabled && lease) ? ['security_deposit'] : []),
        ...(setup.enable_photo_gallery === false ? [] : ['photo']),
    ]);

    const reset = () => {
        const blank = initial();
        setData(blank.values);
        setSale(blank.sale);
        setRent(blank.rent);
        setLease(blank.lease);
        setAmenities(blank.amenities);
        setPhoto(null);
        setPhotoKey((key) => key + 1);
    };

    const submit = (addAnother: boolean) => {
        const payload: Record<string, string | number | boolean | string[] | File | null> = {
            listing_type:
                property?.listing_type === 'managed' && !sale && rent && !lease
                    ? 'managed'
                    : sale && (rent || lease)
                      ? 'both'
                      : sale
                        ? 'sale'
                        : 'lease',
            is_for_sale: sale,
            is_for_rent: rent,
            is_for_lease: lease,
            amenities,
        };
        const put = (keys: readonly Field[], on: boolean, wasOn: boolean) => {
            // Terms are cleared when a listing is switched off; terms that were never on show stay as saved.
            if (on || wasOn || !property) keys.forEach((key) => (payload[key] = on ? data[key].trim() || null : null));
        };
        put(GENERAL_FIELDS, true, true);
        put(SALE_FIELDS, sale, start.sale);
        put(RENT_FIELDS, rent, start.rent);
        put(LEASE_FIELDS, lease, start.lease);
        put(['security_deposit'], rent || lease, start.rent || start.lease);
        if (!sale) payload.sale_status = 'not_listed';
        // Reports read the rent, so a property that is only leased keeps its lease amount there too.
        if (lease && !rent) {
            payload.monthly_rent = payload.lease_amount;
            payload.rental_frequency = payload.lease_frequency;
        } else if (!rent && 'rental_frequency' in payload) {
            payload.rental_frequency = 'monthly';
        }

        const onSaved = () => (addAnother ? reset() : onClose());
        if (!property) {
            save('post', '/properties', photo ? { ...payload, photo } : payload, onSaved);
        } else if (photo) {
            // Files can only be sent with POST.
            save('post', `/properties/${property.id}`, { ...payload, photo, _method: 'PUT' }, onSaved);
        } else {
            save('put', `/properties/${property.id}`, payload, onSaved);
        }
    };

    const set = (key: Field, value: string) => setData((prev) => ({ ...prev, [key]: value }));

    const control = (key: Field) => ({
        value: data[key],
        onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
            set(key, e.target.value),
        className: recordInputClass,
    });

    const text = (
        key: Field,
        label: string,
        props: React.InputHTMLAttributes<HTMLInputElement> = {},
        hint?: string,
    ) => (
        <FormField label={label} required={props.required} error={errors[key]} hint={hint}>
            <input type="text" maxLength={255} {...props} {...control(key)} />
        </FormField>
    );

    const number = (key: Field, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) =>
        text(key, label, { type: 'number', min: 0, step: 'any', maxLength: undefined, ...props });

    const date = (key: Field, label: string) => text(key, label, { type: 'date', maxLength: undefined });

    const select = (key: Field, label: string, options: Record<string, string>, empty?: string) => (
        <FormField label={label} error={errors[key]}>
            <select {...control(key)}>
                {empty !== undefined && <option value="">{empty}</option>}
                {Object.entries(options).map(([value, name]) => (
                    <option key={value} value={value}>
                        {name}
                    </option>
                ))}
                {/* A value saved earlier under another name stays selectable. */}
                {data[key] && !(data[key] in options) && <option value={data[key]}>{data[key]}</option>}
            </select>
        </FormField>
    );

    const pick = (key: Field, label: string, items: Array<{ id: number; name: string }>, empty: string) => (
        <FormField label={label} error={errors[key]}>
            <select {...control(key)}>
                <option value="">{empty}</option>
                {items.map((item) => (
                    <option key={item.id} value={item.id}>
                        {item.name}
                    </option>
                ))}
            </select>
        </FormField>
    );

    const contact = (key: Field, label: string, empty = 'None') => (
        <div role="group" aria-label={label}>
            <span className="mb-1 block text-[13px] font-medium leading-[18px] text-[var(--crm-text)]">{label}</span>
            <SearchableContactSelect
                contacts={contacts}
                value={data[key]}
                onChange={(value) => set(key, value)}
                placeholder="Search contacts..."
                emptyOptionLabel={empty}
                ariaLabel={label}
            />
            {errors[key] && <p className="mt-1 text-[12px] text-[#BA0517] dark:text-[#FDA29B]">{errors[key]}</p>}
        </div>
    );

    const listings: Array<[string, boolean, (on: boolean) => void, boolean]> = [
        ['For Sale', sale, setSale, saleEnabled],
        ['For Rent', rent, setRent, rentEnabled],
        ['For Lease (Long-term / Commercial)', lease, setLease, leaseEnabled],
    ];

    const presets = setup.default_amenities?.length ? setup.default_amenities : AMENITY_PRESETS;
    const deposit = number('security_deposit', `Security Deposit (${data.currency})`);

    return (
        <RecordFormModal
            open
            title={property ? 'Edit Property' : 'New Property'}
            onClose={onClose}
            onSubmit={submit}
            saving={saving}
            errors={otherErrors}
            allowSaveAndNew={!property}
        >
            <FormSection title="About">
                {text('name', 'Property Name', { required: true })}
                {text(
                    'code',
                    'Property Code',
                    { maxLength: 32 },
                    property ? undefined : 'Created for you when left empty',
                )}
                {select('property_type', 'Property Type', PROPERTY_TYPE_LABELS)}
                {select('status', 'Current Status', STATUSES)}
                {select('property_condition', 'Condition', PROPERTY_CONDITION_LABELS, '--None--')}
                {select('furnished_status', 'Furnished Status', FURNISHED_LABELS, '--None--')}
                {number('bedrooms', 'Bedrooms', { max: 99, step: 1 })}
                {number('bathrooms', 'Bathrooms', { max: 99, step: 0.5 })}
                {number('area_sqft', 'Size (sq ft)', { step: 1 })}
                {number('parking_spaces', 'Parking Spaces', { max: 99, step: 1 })}
                {number('year_built', 'Year Built', { min: 1800, max: 2100, step: 1 })}
                {text('permit_number', 'Permit / Title Deed Number', {
                    required: setup.require_permit_number ?? false,
                    maxLength: 100,
                })}
                <FormField label="Description" error={errors.notes}>
                    <textarea rows={3} {...control('notes')} className={`${recordInputClass} !h-auto py-1.5`} />
                </FormField>
                {setup.enable_photo_gallery !== false && (
                    <FormField label="Cover Photo" error={errors.photo} hint="JPG, PNG or WebP, up to 5 MB">
                        <input
                            key={photoKey}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
                            className={`${recordInputClass} py-1.5`}
                        />
                    </FormField>
                )}
                <fieldset>
                    <legend className="mb-1 text-[13px] font-medium text-[var(--crm-text)]">Amenities</legend>
                    <div className="flex flex-wrap gap-2">
                        {Array.from(new Set([...presets, ...start.amenities])).map((item) => {
                            const checked = amenities.includes(item);
                            return (
                                <label
                                    key={item}
                                    className={`inline-flex cursor-pointer items-center rounded-full border px-3 py-1 text-[13px] text-[var(--crm-text)] focus-within:ring-2 focus-within:ring-[var(--list-link)] ${
                                        checked
                                            ? 'border-[var(--list-link)] bg-[var(--list-hover)]'
                                            : 'border-[var(--list-control)] bg-[var(--crm-surface)]'
                                    }`}
                                >
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() =>
                                            setAmenities((prev) =>
                                                checked ? prev.filter((name) => name !== item) : [...prev, item],
                                            )
                                        }
                                        className="sr-only"
                                    />
                                    {checked && <span aria-hidden="true">✓&nbsp;</span>}
                                    {item}
                                </label>
                            );
                        })}
                    </div>
                </fieldset>
            </FormSection>

            <FormSection title="Location">
                {text('building_name', 'Building Name', { maxLength: 160 })}
                {text('floor_number', 'Floor Number', { maxLength: 32 })}
                {text('unit_number', 'Unit Number', { maxLength: 64 })}
                {text('address', 'Full Address')}
                {text('street', 'Street', { maxLength: 160 })}
                {text('area_community', 'Area / Community', { maxLength: 160 })}
                {text('city', 'City', { maxLength: 120 })}
                {text('state', 'State / Province', { maxLength: 120 })}
                {text('postal_code', 'Postal / ZIP Code', { maxLength: 32 })}
                {text('country', 'Country', { maxLength: 120 })}
                {text('google_maps_url', 'Google Maps Link', { type: 'url', maxLength: 500 })}
            </FormSection>

            <FormSection title="Ownership">
                {pick('owner_company_id', 'Owner / Landlord Company', companies, '--None--')}
                {contact('owner_contact_id', 'Owner / Landlord Contact')}
                {contact('tenant_contact_id', 'Current Tenant', 'Vacant / Manage via Agreements')}
                {contact('buyer_contact_id', 'Buyer')}
                {pick('agent_user_id', 'Property Manager / Agent', members, 'Unassigned')}
            </FormSection>

            <FormSection title="Listing Details">
                <fieldset>
                    <legend className="mb-1 text-[13px] font-medium text-[var(--crm-text)]">Listed</legend>
                    <div className="flex flex-wrap gap-x-6 gap-y-2">
                        {listings.map(
                            ([label, on, change, enabled]) =>
                                enabled && (
                                    <label
                                        key={label}
                                        className="flex items-center gap-2 text-[13px] text-[var(--crm-text)]"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={on}
                                            onChange={(e) => change(e.target.checked)}
                                            className="h-4 w-4 accent-[var(--crm-primary)]"
                                        />
                                        {label}
                                    </label>
                                ),
                        )}
                    </div>
                </fieldset>
                <FormField label="Currency" error={errors.currency}>
                    <input
                        type="text"
                        maxLength={10}
                        {...control('currency')}
                        onChange={(e) => set('currency', e.target.value.toUpperCase())}
                    />
                </FormField>
            </FormSection>

            {saleEnabled && sale && (
                <FormSection title="For Sale">
                    {select('sale_status', 'Sale Status', SALE_STATUS_LABELS)}
                    {number('asking_price', `Asking Price (${data.currency})`)}
                    {number('commission_rate', 'Commission (%)', { max: 100 })}
                    {date('listed_at', 'Listed Date')}
                    {date('listing_expiry_date', 'Listing Expiry Date')}
                </FormSection>
            )}

            {rentEnabled && rent && (
                <FormSection title="For Rent">
                    {number('monthly_rent', `Rent Amount (${data.currency})`)}
                    {select('rental_frequency', 'Rental Frequency', FREQUENCIES)}
                    {deposit}
                    {text(
                        'minimum_rental_period',
                        'Minimum Rental Period',
                        { maxLength: 64 },
                        'For example, 12 months',
                    )}
                    {date('available_from', 'Available From')}
                    {number('service_charge_annual', `Annual Service Charge (${data.currency})`)}
                </FormSection>
            )}

            {leaseEnabled && lease && (
                <FormSection title="For Lease">
                    {number('lease_amount', `Lease Amount (${data.currency})`)}
                    {select('lease_frequency', 'Lease Frequency', FREQUENCIES)}
                    {!(rentEnabled && rent) && deposit}
                    {number('lease_duration_months', 'Lease Duration (Months)', { min: 1, max: 600, step: 1 })}
                    {date('lease_start_date', 'Lease Start Date')}
                    {date('lease_end_date', 'Lease End Date')}
                    {text('renewal_options', 'Renewal Options', { maxLength: 2000 })}
                </FormSection>
            )}
        </RecordFormModal>
    );
}
