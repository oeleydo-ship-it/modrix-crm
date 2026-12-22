import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { usePage } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import CompanyFormModal from '@/Components/Companies/CompanyFormModal';
import { FormField, recordInputClass } from '@/Components/RecordForm';
import type { Company, PageProps } from '@/types';

const NEW_COMPANY = 'new';

/** Company list of a lead or contact form, with a second window to add a company that is not in it yet. */
export default function CompanyField({
    companies,
    value,
    onChange,
    error,
    enteredName,
}: {
    companies: Array<Pick<Company, 'id' | 'name'>>;
    value: string;
    onChange: (companyId: string) => void;
    error?: string;
    /** Company name typed or imported earlier, without a company record. */
    enteredName?: string | null;
}) {
    const { moduleSetup } = usePage<PageProps>().props;
    const [adding, setAdding] = useState(false);
    const unlinkedName = value ? '' : (enteredName ?? '');

    return (
        <div className="relative">
            <FormField label="Company" error={error} hint={unlinkedName ? `Entered as "${unlinkedName}"` : undefined}>
                <select
                    value={value}
                    onChange={(e) => (e.target.value === NEW_COMPANY ? setAdding(true) : onChange(e.target.value))}
                    className={recordInputClass}
                >
                    <option value="">--None--</option>
                    <option value={NEW_COMPANY}>+ New Company</option>
                    {companies.map((company) => (
                        <option key={company.id} value={company.id}>
                            {company.name}
                        </option>
                    ))}
                </select>
            </FormField>
            <button
                type="button"
                onClick={() => setAdding(true)}
                className="absolute right-0 top-0 inline-flex items-center gap-1 text-[13px] font-semibold leading-[18px] text-[var(--list-link)] hover:underline"
            >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New Company
            </button>
            {adding &&
                createPortal(
                    // React passes events on to the form this field is in: saving the company must not save that too.
                    <div onSubmit={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                        <CompanyFormModal
                            company={null}
                            defaultName={unlinkedName}
                            showEntityType={moduleSetup?.modules?.properties !== false}
                            onCreated={(id) => onChange(String(id))}
                            onClose={() => setAdding(false)}
                        />
                    </div>,
                    document.body,
                )}
        </div>
    );
}
