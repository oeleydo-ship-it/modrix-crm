import React, { useState } from 'react';
import CustomFieldsCard from '@/Components/CustomFieldsCard';
import { FormField, FormSection, RecordFormModal, recordButtonClass, recordInputClass } from '@/Components/RecordForm';
import SearchableContactSelect from '@/Components/SearchableContactSelect';
import { useRecordSave } from '@/lib/useRecordSave';
import type { Company, Contact, Deal, DealStage, Property, User } from '@/types';

const DEAL_TYPES = {
    lease: 'Lease',
    sale: 'Sale / Purchase',
    renewal: 'Lease Renewal',
    property_management: 'Property Management',
};

type Stage = { key: DealStage; label: string; defaultProb: number };

/** New Deal, or Edit Deal when a deal is given. Render it only while it is open. */
export default function DealFormModal({
    deal,
    stage = 'lead',
    stages,
    companies,
    contacts,
    properties,
    members,
    propertiesEnabled,
    currentUserId,
    onMoveStage,
    onClose,
}: {
    deal: Deal | null;
    /** Stage a new deal starts in. */
    stage?: DealStage;
    stages: Stage[];
    companies: Company[];
    contacts: Contact[];
    properties: Array<Pick<Property, 'id' | 'code' | 'name'>>;
    members: Array<Pick<User, 'id' | 'name'>>;
    propertiesEnabled: boolean;
    currentUserId?: number;
    /** A deal that exists changes stage in its workspace, where the reason is recorded. */
    onMoveStage: (deal: Deal) => void;
    onClose: () => void;
}) {
    const probabilityOf = (key: DealStage) => String(stages.find((item) => item.key === key)?.defaultProb ?? 20);

    const initial = () => ({
        title: deal?.title ?? '',
        value: String(deal?.value ?? ''),
        stage: deal?.stage ?? stage,
        probability: deal ? String(deal.probability ?? 0) : probabilityOf(stage),
        expected_close_date: deal?.expected_close_date?.slice(0, 10) ?? '',
        owner_id: String((deal ? deal.owner_id : currentUserId) ?? ''),
        notes: deal?.notes ?? '',
        company_id: String(deal?.company_id ?? ''),
        contact_id: String(deal?.contact_id ?? ''),
        property_id: String(deal?.property_id ?? ''),
        deal_type: deal?.deal_type ?? '',
    });

    const [data, setData] = useState(initial);
    type Field = keyof typeof data;
    const { saving, errors, otherErrors, save } = useRecordSave(
        Object.keys(data).filter((key) => propertiesEnabled || !['property_id', 'deal_type'].includes(key)),
    );

    const submit = (addAnother: boolean) => {
        const { property_id, deal_type, ...rest } = data;
        save(
            deal ? 'put' : 'post',
            deal ? `/deals/${deal.id}` : '/deals',
            {
                ...rest,
                value: Number(rest.value || 0),
                probability: Number(rest.probability || 0),
                ...(propertiesEnabled ? { property_id, deal_type } : {}),
            },
            () => (addAnother ? setData(initial()) : onClose()),
        );
    };

    const control = (key: Field) => ({
        value: data[key],
        onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
            setData((prev) => ({ ...prev, [key]: e.target.value })),
        className: recordInputClass,
    });

    const contactsOf = (companyId: string) =>
        contacts.filter((contact) => String(contact.company_id ?? '') === companyId);
    const linked = data.company_id ? contactsOf(data.company_id) : [];
    // A contact saved with the deal stays selectable after it moved to another company.
    const saved = contacts.find((contact) => String(contact.id) === data.contact_id);
    const choices = saved && !linked.includes(saved) ? [saved, ...linked] : linked;

    return (
        <RecordFormModal
            open
            title={deal ? 'Edit Deal' : 'New Deal'}
            onClose={onClose}
            onSubmit={submit}
            saving={saving}
            errors={otherErrors}
            allowSaveAndNew={!deal}
            after={deal && <CustomFieldsCard entityType="deal" entityId={deal.id} canEdit />}
        >
            <FormSection title="About">
                <FormField label="Deal Name" required error={errors.title}>
                    <input type="text" maxLength={255} {...control('title')} />
                </FormField>
                <FormField label="Amount (USD)" required error={errors.value}>
                    <input type="number" min={0} step="any" {...control('value')} />
                </FormField>
                {deal ? (
                    <div>
                        <span className="mb-1 block text-[13px] font-medium leading-[18px]">Stage</span>
                        <div className="flex items-center gap-3 text-[13px]">
                            {stages.find((item) => item.key === deal.stage)?.label ?? deal.stage}
                            <button
                                type="button"
                                onClick={() => onMoveStage(deal)}
                                className={`${recordButtonClass} border-[var(--list-control)] bg-[var(--crm-surface)] text-[var(--list-link)] hover:bg-[var(--list-hover)]`}
                            >
                                Change Stage
                            </button>
                        </div>
                    </div>
                ) : (
                    <FormField label="Stage" error={errors.stage}>
                        <select
                            {...control('stage')}
                            onChange={(e) => {
                                const next = e.target.value as DealStage;
                                setData((prev) => ({ ...prev, stage: next, probability: probabilityOf(next) }));
                            }}
                        >
                            {stages.map((item) => (
                                <option key={item.key} value={item.key}>
                                    {item.label}
                                </option>
                            ))}
                        </select>
                    </FormField>
                )}
                <FormField label="Probability (%)" error={errors.probability}>
                    <input type="number" min={0} max={100} step={1} {...control('probability')} />
                </FormField>
                <FormField label="Close Date" error={errors.expected_close_date}>
                    <input type="date" {...control('expected_close_date')} />
                </FormField>
                <FormField label="Deal Owner" error={errors.owner_id}>
                    <select {...control('owner_id')}>
                        {deal && <option value="">Unassigned</option>}
                        {members.map((member) => (
                            <option key={member.id} value={member.id}>
                                {member.name}
                            </option>
                        ))}
                    </select>
                </FormField>
                <FormField label="Description" error={errors.notes}>
                    <textarea rows={3} {...control('notes')} className={`${recordInputClass} !h-auto py-1.5`} />
                </FormField>
            </FormSection>

            <FormSection title="Linked Records">
                <div>
                    <span className="mb-1 block text-[13px] font-medium leading-[18px]">Company</span>
                    <SearchableContactSelect
                        contacts={companies}
                        noun="companies"
                        value={data.company_id}
                        onChange={(company_id) =>
                            setData((prev) => ({
                                ...prev,
                                company_id,
                                contact_id: company_id ? String(contactsOf(company_id)[0]?.id ?? '') : '',
                            }))
                        }
                        placeholder="Search companies..."
                        emptyOptionLabel="None"
                        ariaLabel="Company"
                    />
                    {errors.company_id && (
                        <p className="mt-1 text-[12px] text-[#BA0517] dark:text-[#FDA29B]">{errors.company_id}</p>
                    )}
                </div>
                <FormField
                    label="Primary Contact"
                    error={errors.contact_id}
                    hint={
                        !data.company_id
                            ? 'Choose a company first'
                            : choices.length === 0
                              ? 'This company has no contacts yet'
                              : undefined
                    }
                >
                    <select {...control('contact_id')} disabled={choices.length === 0}>
                        <option value="">--None--</option>
                        {choices.map((contact) => (
                            <option key={contact.id} value={contact.id}>
                                {contact.role_title ? `${contact.name} (${contact.role_title})` : contact.name}
                            </option>
                        ))}
                    </select>
                </FormField>
                {propertiesEnabled && (
                    <>
                        <FormField label="Property" error={errors.property_id}>
                            <select {...control('property_id')}>
                                <option value="">--None--</option>
                                {properties.map((property) => (
                                    <option key={property.id} value={property.id}>
                                        {`${property.code}: ${property.name}`}
                                    </option>
                                ))}
                            </select>
                        </FormField>
                        <FormField label="Property Deal Type" error={errors.deal_type}>
                            <select {...control('deal_type')}>
                                <option value="">Standard</option>
                                {Object.entries(DEAL_TYPES).map(([value, label]) => (
                                    <option key={value} value={value}>
                                        {label}
                                    </option>
                                ))}
                            </select>
                        </FormField>
                    </>
                )}
            </FormSection>
        </RecordFormModal>
    );
}
