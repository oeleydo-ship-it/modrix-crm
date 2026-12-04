import React, { useEffect, useMemo, useState } from 'react';
import { useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Briefcase,
    Building2,
    CheckCircle2,
    Edit2,
    FolderKanban,
    Plus,
    SlidersHorizontal,
    Trash2,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { PageProps } from '@/types';
import type {
    CustomFieldDefinition,
    CustomFieldEntityType,
    CustomFieldType,
} from '@/types/forms';

interface CustomFieldsIndexProps {
    definitions: CustomFieldDefinition[];
    entityTypes: CustomFieldEntityType[];
}

const entityMeta: Record<
    CustomFieldEntityType,
    { label: string; icon: React.ElementType }
> = {
    contact: { label: 'Contacts', icon: Users },
    company: { label: 'Companies', icon: Building2 },
    deal: { label: 'Deals', icon: Briefcase },
    project: { label: 'Projects', icon: FolderKanban },
};

const fieldTypeLabels: Record<CustomFieldType, string> = {
    text: 'Text',
    number: 'Number',
    select: 'Select Dropdown',
    date: 'Date',
    boolean: 'Checkbox (Boolean)',
};

const inputCls =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none';

export default function CustomFieldsIndex({
    definitions = [],
    entityTypes = ['contact', 'company', 'deal', 'project'],
}: CustomFieldsIndexProps) {
    const { currentRole } = usePage<PageProps>().props;
    const isAdmin = currentRole === 'owner' || currentRole === 'admin';

    const [activeTab, setActiveTab] =
        useState<CustomFieldEntityType>('contact');
    const [liveDefinitions, setLiveDefinitions] =
        useState<CustomFieldDefinition[]>(definitions);
    const [modalOpen, setModalOpen] = useState(false);
    const [editingDef, setEditingDef] =
        useState<CustomFieldDefinition | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [modalError, setModalError] = useState<string | null>(null);
    const [liveToast, setLiveToast] = useState<string | null>(null);
    const [highlightId, setHighlightId] = useState<number | null>(null);

    useEffect(() => {
        setLiveDefinitions(definitions);
    }, [definitions]);

    const showToast = (message: string) => {
        setLiveToast(message);
        setTimeout(() => {
            setLiveToast((cur) => (cur === message ? null : cur));
        }, 3000);
    };

    const form = useForm({
        entity_type: 'contact' as CustomFieldEntityType,
        name: '',
        key: '',
        field_type: 'text' as CustomFieldType,
        options_text: '',
        required: false,
        position: '0',
    });

    const filteredDefinitions = useMemo(
        () =>
            liveDefinitions
                .filter((d) => d.entity_type === activeTab)
                .sort((a, b) => a.position - b.position || a.id - b.id),
        [liveDefinitions, activeTab],
    );

    const countsByEntity = useMemo(() => {
        const counts: Record<string, number> = {};
        for (const t of entityTypes) counts[t] = 0;
        for (const d of liveDefinitions) {
            counts[d.entity_type] = (counts[d.entity_type] ?? 0) + 1;
        }
        return counts;
    }, [liveDefinitions, entityTypes]);

    const openCreateModal = () => {
        setEditingDef(null);
        setModalError(null);
        form.clearErrors();
        form.setData({
            entity_type: activeTab,
            name: '',
            key: '',
            field_type: 'text',
            options_text: '',
            required: false,
            position: String(filteredDefinitions.length + 1),
        });
        setModalOpen(true);
    };

    const openEditModal = (def: CustomFieldDefinition) => {
        setEditingDef(def);
        setModalError(null);
        form.clearErrors();
        form.setData({
            entity_type: def.entity_type,
            name: def.name,
            key: def.key,
            field_type: def.field_type,
            options_text: (def.options ?? []).join(', '),
            required: def.required,
            position: String(def.position ?? 0),
        });
        setModalOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setModalError(null);

        const options =
            form.data.field_type === 'select'
                ? form.data.options_text
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean)
                : null;

        const payload = {
            entity_type: form.data.entity_type,
            name: form.data.name,
            key: form.data.key.trim() || undefined,
            field_type: form.data.field_type,
            options,
            required: form.data.required,
            position: Number(form.data.position || 0),
        };

        try {
            if (editingDef) {
                const res = await axios.put<{
                    definition: CustomFieldDefinition;
                    message: string;
                }>(`/custom-fields/${editingDef.id}`, payload);
                const updated = res.data.definition;
                setLiveDefinitions((prev) =>
                    prev.map((d) => (d.id === updated.id ? updated : d)),
                );
                setHighlightId(updated.id);
                setTimeout(() => setHighlightId(null), 500);
                setModalOpen(false);
                showToast(res.data.message || 'Custom field updated.');
            } else {
                const res = await axios.post<{
                    definition: CustomFieldDefinition;
                    message: string;
                }>('/custom-fields', payload);
                const created = res.data.definition;
                setLiveDefinitions((prev) => [...prev, created]);
                setActiveTab(created.entity_type);
                setHighlightId(created.id);
                setTimeout(() => setHighlightId(null), 500);
                setModalOpen(false);
                showToast(res.data.message || 'Custom field added.');
            }
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const errors = err.response?.data?.errors as
                    | Record<string, string[]>
                    | undefined;
                const firstError = errors
                    ? Object.values(errors).flat()[0]
                    : undefined;
                setModalError(
                    firstError ||
                        err.response?.data?.message ||
                        'Failed to save custom field.',
                );
            } else {
                setModalError('Failed to save custom field.');
            }
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (def: CustomFieldDefinition) => {
        if (
            !confirm(
                `Delete custom field "${def.name}"? All saved values for this field will also be removed.`,
            )
        ) {
            return;
        }
        const snapshot = liveDefinitions;
        setLiveDefinitions((prev) => prev.filter((d) => d.id !== def.id));
        try {
            const res = await axios.delete<{ message?: string }>(
                `/custom-fields/${def.id}`,
            );
            showToast(res.data?.message || `Deleted "${def.name}".`);
        } catch {
            setLiveDefinitions(snapshot);
        }
    };

    return (
        <AppLayout
            title="Custom Fields"
            subtitle="Define organization-wide custom properties across Contacts, Companies, Deals, and Projects."
            headerIcon={
                <SlidersHorizontal className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                isAdmin ? (
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Plus className="h-4 w-4" />
                        Add Custom Field
                    </button>
                ) : null
            }
        >
            {liveToast && (
                <div className="crm-live-enter mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {liveToast}
                </div>
            )}

            {/* Entity Type Tabs */}
            <div className="mb-5 flex flex-wrap gap-2">
                {entityTypes.map((type) => {
                    const meta = entityMeta[type];
                    const Icon = meta.icon;
                    const active = activeTab === type;
                    return (
                        <button
                            key={type}
                            type="button"
                            onClick={() => setActiveTab(type)}
                            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-1.5 text-[13px] font-semibold transition ${
                                active
                                    ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                            }`}
                        >
                            <Icon className="h-3.5 w-3.5" />
                            <span>{meta.label}</span>
                            <span
                                className={`rounded-full px-2 py-0.5 text-[10px] tabular-nums ${
                                    active
                                        ? 'bg-white/20 text-[var(--crm-primary-fg)]'
                                        : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                }`}
                            >
                                {countsByEntity[type] ?? 0}
                            </span>
                        </button>
                    );
                })}
            </div>

            {!isAdmin && (
                <div className="polaris-card mb-4 px-4 py-3 text-xs text-[var(--crm-text-muted)]">
                    Only organization{' '}
                    <span className="font-semibold text-[var(--crm-text)]">
                        Admins
                    </span>{' '}
                    and{' '}
                    <span className="font-semibold text-[var(--crm-text)]">
                        Owners
                    </span>{' '}
                    can create, edit, or delete custom field definitions.
                </div>
            )}

            {/* Definitions Table */}
            <div className="polaris-card overflow-hidden">
                {filteredDefinitions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]">
                            <SlidersHorizontal className="h-5 w-5" />
                        </div>
                        <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                            No custom fields for {entityMeta[activeTab].label}
                        </h3>
                        <p className="mt-1 max-w-sm text-xs text-[var(--crm-text-muted)]">
                            Create custom fields to capture specialized attributes and sync matching keys from Lead Forms automatically.
                        </p>
                        {isAdmin && (
                            <button
                                type="button"
                                onClick={openCreateModal}
                                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Add {entityMeta[activeTab].label.slice(0, -1)} Field
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                <tr>
                                    <th className="px-5 py-3">Field Name</th>
                                    <th className="px-5 py-3">Key</th>
                                    <th className="px-5 py-3">Type</th>
                                    <th className="px-5 py-3">Options / Rules</th>
                                    <th className="px-5 py-3">Order</th>
                                    {isAdmin && (
                                        <th className="px-5 py-3 text-right">
                                            Actions
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--crm-border)] text-[14px]">
                                {filteredDefinitions.map((def) => (
                                    <tr
                                        key={def.id}
                                        className={`transition-all duration-200 hover:bg-[var(--crm-surface-muted)]/60 ${
                                            highlightId === def.id
                                                ? 'crm-live-enter bg-emerald-50/70 dark:bg-emerald-500/10'
                                                : ''
                                        }`}
                                    >
                                        <td className="px-5 py-3 font-semibold text-[var(--crm-text)]">
                                            {def.name}
                                        </td>
                                        <td className="px-5 py-3">
                                            <code className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] text-[var(--crm-accent)]">
                                                {def.key}
                                            </code>
                                        </td>
                                        <td className="px-5 py-3">
                                            <Badge variant="indigo">
                                                {fieldTypeLabels[def.field_type] ??
                                                    def.field_type}
                                            </Badge>
                                        </td>
                                        <td className="px-5 py-3 text-[var(--crm-text)]">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                {def.required && (
                                                    <Badge variant="amber">
                                                        Required
                                                    </Badge>
                                                )}
                                                {def.field_type === 'select' &&
                                                (def.options ?? []).length >
                                                    0 ? (
                                                    <span className="text-xs text-[var(--crm-text-muted)]">
                                                        {(def.options ?? []).join(
                                                            ', ',
                                                        )}
                                                    </span>
                                                ) : !def.required ? (
                                                    <span className="text-xs text-[var(--crm-text-muted)]">
                                                        Optional
                                                    </span>
                                                ) : null}
                                            </div>
                                        </td>
                                        <td className="px-5 py-3 tabular-nums text-[var(--crm-text-muted)]">
                                            {def.position}
                                        </td>
                                        {isAdmin && (
                                            <td className="px-5 py-3 text-right">
                                                <div className="inline-flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            openEditModal(def)
                                                        }
                                                        className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                        title="Edit field"
                                                    >
                                                        <Edit2 className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleDelete(def)
                                                        }
                                                        className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                                                        title="Delete field"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Create / Edit Custom Field Modal */}
            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editingDef ? 'Edit Custom Field' : 'Add Custom Field'}
                subtitle={`Applies to ${entityMeta[form.data.entity_type].label}`}
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    {!editingDef && (
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Entity Type
                            </label>
                            <select
                                value={form.data.entity_type}
                                onChange={(e) =>
                                    form.setData(
                                        'entity_type',
                                        e.target.value as CustomFieldEntityType,
                                    )
                                }
                                className={inputCls}
                            >
                                {entityTypes.map((t) => (
                                    <option key={t} value={t}>
                                        {entityMeta[t].label}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Field Label *
                            </label>
                            <input
                                type="text"
                                required
                                value={form.data.name}
                                onChange={(e) =>
                                    form.setData('name', e.target.value)
                                }
                                placeholder="e.g. Company Size"
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Key (snake_case)
                            </label>
                            <input
                                type="text"
                                value={form.data.key}
                                onChange={(e) =>
                                    form.setData('key', e.target.value)
                                }
                                placeholder="auto-generated if blank"
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Field Type
                            </label>
                            <select
                                value={form.data.field_type}
                                onChange={(e) =>
                                    form.setData(
                                        'field_type',
                                        e.target.value as CustomFieldType,
                                    )
                                }
                                className={inputCls}
                            >
                                {(
                                    Object.keys(
                                        fieldTypeLabels,
                                    ) as CustomFieldType[]
                                ).map((ft) => (
                                    <option key={ft} value={ft}>
                                        {fieldTypeLabels[ft]}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Display Order
                            </label>
                            <input
                                type="number"
                                min={0}
                                value={form.data.position}
                                onChange={(e) =>
                                    form.setData('position', e.target.value)
                                }
                                className={inputCls}
                            />
                        </div>
                    </div>

                    {form.data.field_type === 'select' && (
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Dropdown Options (comma-separated) *
                            </label>
                            <input
                                type="text"
                                required
                                value={form.data.options_text}
                                onChange={(e) =>
                                    form.setData('options_text', e.target.value)
                                }
                                placeholder="e.g. 1-10, 11-50, 51-250, 1000+"
                                className={inputCls}
                            />
                        </div>
                    )}

                    <label className="flex items-center gap-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 px-3.5 py-2.5 text-xs text-[var(--crm-text)]">
                        <input
                            type="checkbox"
                            checked={form.data.required}
                            onChange={(e) =>
                                form.setData('required', e.target.checked)
                            }
                            className="h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)] focus:ring-[var(--crm-accent)]"
                        />
                        <span>Require this field when saving values</span>
                    </label>

                    {modalError && (
                        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                            {modalError}
                        </div>
                    )}

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {submitting
                                ? 'Saving...'
                                : editingDef
                                  ? 'Save Field'
                                  : 'Create Field'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
