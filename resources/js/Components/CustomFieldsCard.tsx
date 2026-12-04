import React, { useEffect, useMemo, useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Check,
    ExternalLink,
    Loader2,
    Mail,
    Phone,
    Plus,
    Save,
    SlidersHorizontal,
    X,
} from 'lucide-react';
import type { PageProps } from '@/types';
import type {
    CustomFieldDefinition,
    CustomFieldEntityType,
    CustomFieldType,
} from '@/types/forms';

interface CustomFieldsCardProps {
    entityType: CustomFieldEntityType;
    entityId: number;
    canEdit?: boolean;
}

const parseMultiValue = (raw: string): string[] => {
    if (!raw) return [];
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
        try {
            const parsed = JSON.parse(trimmed);
            return Array.isArray(parsed) ? parsed.map(String) : [];
        } catch {
            return [];
        }
    }
    return trimmed
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
};

export default function CustomFieldsCard({
    entityType,
    entityId,
    canEdit = false,
}: CustomFieldsCardProps) {
    const { currentRole } = usePage<PageProps>().props;
    const isAdmin = currentRole === 'owner' || currentRole === 'admin';

    const [definitions, setDefinitions] = useState<CustomFieldDefinition[]>([]);
    const [values, setValues] = useState<Record<string, string>>({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [savedNotice, setSavedNotice] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Inline quick-add field state
    const [addingField, setAddingField] = useState(false);
    const [newFieldName, setNewFieldName] = useState('');
    const [newFieldSection, setNewFieldSection] = useState('');
    const [newFieldType, setNewFieldType] = useState<CustomFieldType>('text');
    const [newFieldOptions, setNewFieldOptions] = useState('');
    const [newFieldRequired, setNewFieldRequired] = useState(false);
    const [creatingField, setCreatingField] = useState(false);
    const [justAddedId, setJustAddedId] = useState<number | null>(null);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError(null);

        axios
            .get<{
                definitions: CustomFieldDefinition[];
                values: Record<string, string | null>;
            }>('/custom-fields/values', {
                params: { entity_type: entityType, entity_id: entityId },
            })
            .then((res) => {
                if (cancelled) return;
                setDefinitions(res.data.definitions ?? []);
                const initial: Record<string, string> = {};
                for (const def of res.data.definitions ?? []) {
                    const raw = res.data.values?.[String(def.id)];
                    initial[String(def.id)] =
                        raw !== null && raw !== undefined ? String(raw) : '';
                }
                setValues(initial);
            })
            .catch(() => {
                if (!cancelled) {
                    setError('Unable to load custom fields.');
                }
            })
            .finally(() => {
                if (!cancelled) {
                    setLoading(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [entityType, entityId]);

    const groupedDefinitions = useMemo(() => {
        const groups: Array<{ section: string | null; items: CustomFieldDefinition[] }> = [];
        const map = new Map<string, CustomFieldDefinition[]>();

        for (const def of definitions) {
            const sec = def.section?.trim() || '__default__';
            if (!map.has(sec)) {
                map.set(sec, []);
                groups.push({
                    section: sec === '__default__' ? null : sec,
                    items: map.get(sec)!,
                });
            }
            map.get(sec)!.push(def);
        }

        return groups;
    }, [definitions]);

    const handleChange = (defId: number, val: string) => {
        setSavedNotice(false);
        setError(null);
        setValues((prev) => ({
            ...prev,
            [String(defId)]: val,
        }));
    };

    const handleMultiToggle = (defId: number, option: string) => {
        const current = parseMultiValue(values[String(defId)] ?? '');
        const next = current.includes(option)
            ? current.filter((item) => item !== option)
            : [...current, option];
        handleChange(defId, next.length > 0 ? JSON.stringify(next) : '');
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canEdit) return;

        setSaving(true);
        setError(null);
        setSavedNotice(false);

        try {
            const res = await axios.post<{
                message: string;
                values: Record<string, string | null>;
            }>('/custom-fields/values', {
                entity_type: entityType,
                entity_id: entityId,
                values,
            });

            const refreshed: Record<string, string> = {};
            for (const def of definitions) {
                const raw = res.data.values?.[String(def.id)];
                refreshed[String(def.id)] =
                    raw !== null && raw !== undefined ? String(raw) : '';
            }
            setValues(refreshed);
            setSavedNotice(true);
            setTimeout(() => setSavedNotice(false), 3000);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const errors = err.response?.data?.errors as
                    | Record<string, string[]>
                    | undefined;
                const firstError = errors
                    ? Object.values(errors).flat()[0]
                    : undefined;
                setError(
                    firstError ||
                        err.response?.data?.message ||
                        'Failed to save custom fields.',
                );
            } else {
                setError('Failed to save custom fields.');
            }
        } finally {
            setSaving(false);
        }
    };

    const handleCreateField = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isAdmin || !newFieldName.trim()) return;

        setCreatingField(true);
        setError(null);

        const options =
            newFieldType === 'select' || newFieldType === 'multiselect'
                ? newFieldOptions
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean)
                : null;

        try {
            const res = await axios.post<{
                definition: CustomFieldDefinition;
            }>('/custom-fields', {
                entity_type: entityType,
                section: newFieldSection.trim() || null,
                name: newFieldName.trim(),
                field_type: newFieldType,
                options,
                required: newFieldRequired,
                position: definitions.length + 1,
            });
            const created = res.data.definition;
            setDefinitions((prev) => [...prev, created]);
            setValues((prev) => ({
                ...prev,
                [String(created.id)]: created.field_type === 'boolean' ? '0' : '',
            }));
            setJustAddedId(created.id);
            setTimeout(() => setJustAddedId(null), 500);
            setNewFieldName('');
            setNewFieldSection('');
            setNewFieldOptions('');
            setNewFieldRequired(false);
            setNewFieldType('text');
            setAddingField(false);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const errors = err.response?.data?.errors as
                    | Record<string, string[]>
                    | undefined;
                const firstError = errors
                    ? Object.values(errors).flat()[0]
                    : undefined;
                setError(
                    firstError ||
                        err.response?.data?.message ||
                        'Failed to add custom field.',
                );
            } else {
                setError('Failed to add custom field.');
            }
        } finally {
            setCreatingField(false);
        }
    };

    const renderFieldInput = (def: CustomFieldDefinition) => {
        const val = values[String(def.id)] ?? '';
        const inputId = `cf-${entityType}-${def.id}`;
        const placeholder =
            def.placeholder || `Enter ${def.name.toLowerCase()}...`;

        if (def.field_type === 'boolean') {
            const checked = val === '1' || val === 'true';
            return (
                <label
                    key={def.id}
                    htmlFor={inputId}
                    className="flex items-center justify-between gap-2.5 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1.5 text-xs"
                >
                    <div>
                        <span className="font-medium text-[var(--crm-text)]">
                            {def.name}
                            {def.required && (
                                <span className="ml-1 text-[#8E1F0B] dark:text-rose-400">
                                    *
                                </span>
                            )}
                        </span>
                        {def.description && (
                            <p className="text-[10px] text-[var(--crm-text-muted)]">
                                {def.description}
                            </p>
                        )}
                    </div>
                    <input
                        id={inputId}
                        type="checkbox"
                        disabled={!canEdit}
                        checked={checked}
                        onChange={(e) =>
                            handleChange(def.id, e.target.checked ? '1' : '0')
                        }
                        className="h-3.5 w-3.5 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)] disabled:opacity-60"
                    />
                </label>
            );
        }

        const selectedMulti =
            def.field_type === 'multiselect' ? parseMultiValue(val) : [];

        return (
            <div
                key={def.id}
                className={`transition-all duration-200 ${
                    justAddedId === def.id
                        ? 'crm-live-enter -m-1.5 rounded-md p-1.5 ring-1 ring-[var(--crm-accent)]/60'
                        : ''
                }`}
            >
                <div className="mb-0.5 flex items-center justify-between gap-1">
                    <label
                        htmlFor={inputId}
                        className="block text-[11px] font-medium text-[var(--crm-text-muted)]"
                    >
                        {def.name}
                        {def.required && (
                            <span className="ml-1 text-[#8E1F0B] dark:text-rose-400">
                                *
                            </span>
                        )}
                    </label>
                    {val && def.field_type === 'url' && (
                        <a
                            href={val}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-[10px] text-[var(--crm-accent)] hover:underline"
                        >
                            Open <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                    )}
                    {val && def.field_type === 'email' && (
                        <a
                            href={`mailto:${val}`}
                            className="inline-flex items-center gap-0.5 text-[10px] text-[var(--crm-accent)] hover:underline"
                        >
                            <Mail className="h-2.5 w-2.5" /> Email
                        </a>
                    )}
                    {val && def.field_type === 'phone' && (
                        <a
                            href={`tel:${val}`}
                            className="inline-flex items-center gap-0.5 text-[10px] text-[var(--crm-accent)] hover:underline"
                        >
                            <Phone className="h-2.5 w-2.5" /> Call
                        </a>
                    )}
                </div>

                {def.field_type === 'select' ? (
                    <select
                        id={inputId}
                        disabled={!canEdit}
                        required={def.required}
                        value={val}
                        onChange={(e) => handleChange(def.id, e.target.value)}
                        className="w-full rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-60"
                    >
                        <option value="">Select...</option>
                        {(def.options ?? []).map((opt) => (
                            <option key={opt} value={opt}>
                                {opt}
                            </option>
                        ))}
                    </select>
                ) : def.field_type === 'multiselect' ? (
                    <div className="flex flex-wrap gap-1.5 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-2">
                        {(def.options ?? []).map((opt) => {
                            const active = selectedMulti.includes(opt);
                            return (
                                <button
                                    key={opt}
                                    type="button"
                                    disabled={!canEdit}
                                    onClick={() => handleMultiToggle(def.id, opt)}
                                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition disabled:opacity-60 ${
                                        active
                                            ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)] text-white'
                                            : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text)] hover:border-[var(--crm-border-strong)]'
                                    }`}
                                >
                                    {opt}
                                </button>
                            );
                        })}
                    </div>
                ) : def.field_type === 'textarea' ? (
                    <textarea
                        id={inputId}
                        rows={2}
                        disabled={!canEdit}
                        required={def.required}
                        value={val}
                        onChange={(e) => handleChange(def.id, e.target.value)}
                        placeholder={placeholder}
                        className="w-full rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-60"
                    />
                ) : (
                    <input
                        id={inputId}
                        type={
                            def.field_type === 'number' ||
                            def.field_type === 'currency'
                                ? 'number'
                                : def.field_type === 'date'
                                  ? 'date'
                                  : def.field_type === 'datetime'
                                    ? 'datetime-local'
                                    : def.field_type === 'email'
                                      ? 'email'
                                      : def.field_type === 'url'
                                        ? 'url'
                                        : def.field_type === 'phone'
                                          ? 'tel'
                                          : 'text'
                        }
                        step={
                            def.field_type === 'number' ||
                            def.field_type === 'currency'
                                ? 'any'
                                : undefined
                        }
                        min={
                            def.validation_rules?.min !== undefined &&
                            def.validation_rules?.min !== null
                                ? def.validation_rules.min
                                : undefined
                        }
                        max={
                            def.validation_rules?.max !== undefined &&
                            def.validation_rules?.max !== null
                                ? def.validation_rules.max
                                : undefined
                        }
                        disabled={!canEdit}
                        required={def.required}
                        value={val}
                        onChange={(e) => handleChange(def.id, e.target.value)}
                        placeholder={placeholder}
                        className="w-full rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-xs text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-60"
                    />
                )}

                {def.description && (
                    <p className="mt-0.5 text-[10px] text-[var(--crm-text-muted)]">
                        {def.description}
                    </p>
                )}
            </div>
        );
    };

    return (
        <div className="polaris-card p-3.5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                    <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--crm-accent)]" />
                    <h3 className="truncate text-xs font-semibold text-[var(--crm-text)]">
                        Custom Fields
                    </h3>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {isAdmin && canEdit && (
                        <button
                            type="button"
                            onClick={() => setAddingField((v) => !v)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            {addingField ? (
                                <>
                                    <X className="h-3 w-3" />
                                    Close
                                </>
                            ) : (
                                <>
                                    <Plus className="h-3 w-3" />
                                    Add Field
                                </>
                            )}
                        </button>
                    )}
                    <Link
                        href="/custom-fields"
                        className="text-[11px] font-medium text-[var(--crm-accent)] hover:underline"
                    >
                        Configure
                    </Link>
                </div>
            </div>

            {addingField && isAdmin && (
                <form
                    onSubmit={handleCreateField}
                    className="crm-live-enter mb-4 space-y-2 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] p-3"
                >
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                            type="text"
                            required
                            value={newFieldName}
                            onChange={(e) => setNewFieldName(e.target.value)}
                            placeholder="Field name (e.g. Account Tier)"
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                        <select
                            value={newFieldType}
                            onChange={(e) =>
                                setNewFieldType(e.target.value as CustomFieldType)
                            }
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        >
                            <option value="text">Text</option>
                            <option value="textarea">Multi-Line Text</option>
                            <option value="number">Number</option>
                            <option value="currency">Currency</option>
                            <option value="select">Dropdown Select</option>
                            <option value="multiselect">Multi-Select</option>
                            <option value="date">Date</option>
                            <option value="datetime">Date &amp; Time</option>
                            <option value="boolean">Yes / No Toggle</option>
                            <option value="email">Email</option>
                            <option value="phone">Phone</option>
                            <option value="url">URL</option>
                        </select>
                    </div>
                    <input
                        type="text"
                        value={newFieldSection}
                        onChange={(e) => setNewFieldSection(e.target.value)}
                        placeholder="Section group (optional, e.g. Billing)"
                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                    />
                    {(newFieldType === 'select' ||
                        newFieldType === 'multiselect') && (
                        <input
                            type="text"
                            required
                            value={newFieldOptions}
                            onChange={(e) => setNewFieldOptions(e.target.value)}
                            placeholder="Options (comma-separated: Gold, Silver, Bronze)"
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    )}
                    <div className="flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--crm-text-muted)]">
                            <input
                                type="checkbox"
                                checked={newFieldRequired}
                                onChange={(e) =>
                                    setNewFieldRequired(e.target.checked)
                                }
                                className="rounded border-[var(--crm-border-strong)]"
                            />
                            Required
                        </label>
                        <button
                            type="submit"
                            disabled={creatingField}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[11px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            <Plus className="h-3 w-3" />
                            {creatingField ? 'Adding...' : 'Add Live'}
                        </button>
                    </div>
                </form>
            )}

            {loading ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs text-[var(--crm-text-muted)]">
                    <Loader2 className="h-4 w-4 animate-spin text-[var(--crm-accent)]" />
                    Loading fields...
                </div>
            ) : definitions.length === 0 ? (
                <p className="py-4 text-center text-xs text-[var(--crm-text-muted)]">
                    No custom fields configured for {entityType}s yet.
                </p>
            ) : (
                <form onSubmit={handleSave} className="space-y-3">
                    {groupedDefinitions.map((group, idx) => (
                        <div key={group.section ?? `default-${idx}`} className="space-y-2">
                            {group.section && (
                                <div className="border-b border-[var(--crm-border)] pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    {group.section}
                                </div>
                            )}
                            {group.items.map((def) => renderFieldInput(def))}
                        </div>
                    ))}

                    {error && (
                        <p className="text-xs text-[#8E1F0B] dark:text-rose-400">
                            {error}
                        </p>
                    )}

                    {canEdit && (
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                            {savedNotice ? (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0C5132] dark:text-emerald-400">
                                    <Check className="h-3.5 w-3.5" />
                                    Saved
                                </span>
                            ) : (
                                <span />
                            )}
                            <button
                                type="submit"
                                disabled={saving}
                                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--crm-primary)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                            >
                                <Save className="h-3 w-3" />
                                {saving ? 'Saving...' : 'Save Fields'}
                            </button>
                        </div>
                    )}
                </form>
            )}
        </div>
    );
}
