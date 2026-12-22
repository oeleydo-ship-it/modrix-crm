import React, { useEffect, useId, useRef } from 'react';
import Modal from '@/Components/Modal';

export const recordInputClass =
    'h-9 w-full rounded-lg border border-[var(--list-control)] bg-[var(--crm-surface)] px-2 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--list-muted)] focus:border-[var(--list-link)] focus:outline-none focus:ring-1 focus:ring-[var(--list-link)] aria-[invalid=true]:border-[#BA0517]';

export const recordButtonClass =
    'inline-flex h-9 items-center rounded-full border px-4 text-[13px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';

/** Splits a stored full name for the form: the last word group after the first word is the last name. */
export function splitName(name: string | null | undefined): {
    first_name: string;
    last_name: string;
} {
    const value = (name ?? '').trim();
    const space = value.indexOf(' ');
    return space === -1
        ? { first_name: '', last_name: value }
        : {
              first_name: value.slice(0, space),
              last_name: value.slice(space + 1).trim(),
          };
}

export function joinName(first: string, last: string): string {
    return `${first.trim()} ${last.trim()}`.trim();
}

/** Window for adding or editing a record: sections of full-width fields with the buttons always in view. */
export function RecordFormModal({
    open,
    title,
    onClose,
    onSubmit,
    saving,
    errors,
    allowSaveAndNew,
    submitLabel = 'Save',
    canSubmit = true,
    showRequiredNote = true,
    after,
    children,
}: {
    open: boolean;
    title: string;
    onClose: () => void;
    onSubmit: (addAnother: boolean) => void;
    saving: boolean;
    errors: string[];
    allowSaveAndNew: boolean;
    submitLabel?: string;
    canSubmit?: boolean;
    showRequiredNote?: boolean;
    /** Shown below the form, for parts that save on their own. */
    after?: React.ReactNode;
    children: React.ReactNode;
}) {
    const formId = useId();
    const addAnother = useRef(false);
    const wasSaving = useRef(false);
    const formRef = useRef<HTMLFormElement>(null);

    // After a save that keeps the window open, go to the first problem, or back to the first name.
    useEffect(() => {
        if (wasSaving.current && !saving && formRef.current) {
            const form = formRef.current;
            form.scrollIntoView({ block: 'start' });
            (form.querySelector<HTMLElement>('[aria-invalid="true"]') ?? form.querySelector<HTMLElement>('input'))?.focus();
        }
        wasSaving.current = saving;
    }, [saving]);

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={title}
            maxWidth="form"
            footer={
                <>
                    <button
                        type="button"
                        onClick={onClose}
                        className={`${recordButtonClass} border-[var(--list-control)] bg-[var(--crm-surface)] text-[var(--list-link)] hover:bg-[var(--list-hover)]`}
                    >
                        Cancel
                    </button>
                    {allowSaveAndNew && (
                        <button
                            type="submit"
                            form={formId}
                            disabled={saving}
                            onClick={() => {
                                addAnother.current = true;
                            }}
                            className={`${recordButtonClass} border-[var(--list-control)] bg-[var(--crm-surface)] text-[var(--list-link)] hover:bg-[var(--list-hover)]`}
                        >
                            Save &amp; New
                        </button>
                    )}
                    <button
                        type="submit"
                        form={formId}
                        disabled={saving || !canSubmit}
                        onClick={() => {
                            addAnother.current = false;
                        }}
                        className={`${recordButtonClass} border-transparent bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] hover:opacity-90`}
                    >
                        {submitLabel}
                    </button>
                </>
            }
        >
            <form
                id={formId}
                ref={formRef}
                data-record-form
                // Enter in a field saves and closes, like the Save button.
                onKeyDown={(e) => {
                    if (e.key === 'Enter') addAnother.current = false;
                }}
                onSubmit={(e) => {
                    e.preventDefault();
                    if (!saving && canSubmit) onSubmit(addAnother.current);
                }}
                className="-mx-4 -mt-1 space-y-4"
            >
                {showRequiredNote && (
                    <p className="px-2 text-right text-[12px] text-[var(--list-muted)]">
                        <span className="text-[#BA0517] dark:text-[#FDA29B]">*</span> = Required Information
                    </p>
                )}
                {errors.length > 0 && (
                    <div
                        role="alert"
                        className="rounded-lg border border-[#BA0517] px-3 py-2 text-[13px] text-[#BA0517] dark:border-[#FDA29B] dark:text-[#FDA29B]"
                    >
                        {errors.map((error) => (
                            <p key={error}>{error}</p>
                        ))}
                    </div>
                )}
                {children}
            </form>
            {after && <div className="mt-4 sm:px-4">{after}</div>}
        </Modal>
    );
}

export function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <section>
            <h3 className="rounded-lg bg-[var(--crm-surface-muted)] px-3 py-1 text-[18px] font-normal leading-6 text-[var(--crm-text)]">
                {title}
            </h3>
            <div className="space-y-3 px-3 pb-2 pt-3 sm:px-8">{children}</div>
        </section>
    );
}

/** Label, control and error message. The control gets the matching id. */
export function FormField({
    label,
    required,
    error,
    hint,
    children,
}: {
    label: string;
    required?: boolean;
    error?: string;
    hint?: string;
    children: React.ReactElement<Record<string, unknown>>;
}) {
    const id = useId();
    const note = error ?? hint;

    return (
        <div>
            <label htmlFor={id} className="mb-1 block text-[13px] font-medium leading-[18px] text-[var(--crm-text)]">
                {required && <span className="mr-0.5 text-[#BA0517] dark:text-[#FDA29B]">*</span>}
                {label}
            </label>
            {React.cloneElement(children, {
                id,
                required,
                'aria-invalid': error ? true : undefined,
                'aria-describedby': note ? `${id}-note` : undefined,
            })}
            {note && (
                <p
                    id={`${id}-note`}
                    className={`mt-1 text-[12px] ${error ? 'text-[#BA0517] dark:text-[#FDA29B]' : 'text-[var(--list-muted)]'}`}
                >
                    {note}
                </p>
            )}
        </div>
    );
}

const SALUTATIONS = ['Mr.', 'Ms.', 'Mrs.', 'Dr.', 'Prof.', 'Mx.'];

export function SalutationOptions({ value }: { value: string }) {
    // An imported salutation that is not in the list stays selectable.
    const options = value && !SALUTATIONS.includes(value) ? [...SALUTATIONS, value] : SALUTATIONS;

    return (
        <>
            <option value="">--None--</option>
            {options.map((option) => (
                <option key={option} value={option}>
                    {option}
                </option>
            ))}
        </>
    );
}

export function NameFields({
    salutation,
    first,
    last,
    onChange,
    error,
}: {
    salutation: string;
    first: string;
    last: string;
    onChange: (key: 'salutation' | 'first_name' | 'last_name', value: string) => void;
    error?: string;
}) {
    return (
        <fieldset className="space-y-3">
            <legend className="text-[13px] font-semibold text-[var(--crm-text)]">
                <span className="mr-0.5 text-[#BA0517] dark:text-[#FDA29B]">*</span>
                Name
            </legend>
            <FormField label="Salutation">
                <select
                    value={salutation}
                    onChange={(e) => onChange('salutation', e.target.value)}
                    className={recordInputClass}
                >
                    <SalutationOptions value={salutation} />
                </select>
            </FormField>
            <FormField label="First Name">
                <input
                    type="text"
                    value={first}
                    onChange={(e) => onChange('first_name', e.target.value)}
                    placeholder="First Name"
                    maxLength={120}
                    className={recordInputClass}
                />
            </FormField>
            <FormField label="Last Name" required error={error}>
                <input
                    type="text"
                    value={last}
                    onChange={(e) => onChange('last_name', e.target.value)}
                    placeholder="Last Name"
                    maxLength={130}
                    className={recordInputClass}
                />
            </FormField>
        </fieldset>
    );
}

export function ListPicker({
    lists,
    selected,
    onChange,
}: {
    lists: Array<{ id: number; name: string; color?: string | null }>;
    selected: number[];
    onChange: (ids: number[]) => void;
}) {
    if (lists.length === 0) return null;

    return (
        <fieldset>
            <legend className="mb-1 text-[13px] font-medium text-[var(--crm-text)]">
                Contact Groups / Marketing Lists
            </legend>
            <div className="flex flex-wrap gap-2">
                {lists.map((list) => {
                    const checked = selected.includes(list.id);
                    return (
                        <label
                            key={list.id}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] text-[var(--crm-text)] focus-within:ring-2 focus-within:ring-[var(--list-link)] ${
                                checked
                                    ? 'border-[var(--list-link)] bg-[var(--list-hover)]'
                                    : 'border-[var(--list-control)] bg-[var(--crm-surface)]'
                            }`}
                        >
                            <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                    onChange(checked ? selected.filter((id) => id !== list.id) : [...selected, list.id])
                                }
                                className="sr-only"
                            />
                            <span
                                aria-hidden="true"
                                className="h-2 w-2 rounded-full"
                                style={{
                                    backgroundColor: list.color || '#008060',
                                }}
                            />
                            {list.name}
                        </label>
                    );
                })}
            </div>
        </fieldset>
    );
}
