import React, { useEffect, useMemo, useState } from 'react';
import { useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowDown,
    ArrowUp,
    Briefcase,
    Building2,
    CheckCircle2,
    CheckSquare,
    Copy,
    Edit2,
    FileSignature,
    FileText,
    FolderKanban,
    Home,
    LifeBuoy,
    Plus,
    Power,
    Receipt,
    Search,
    SlidersHorizontal,
    Sparkles,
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

const DEFAULT_ENTITIES: CustomFieldEntityType[] = [
    'contact',
    'company',
    'deal',
    'project',
    'property',
    'ticket',
    'quote',
    'invoice',
    'contract',
    'task',
];

const entityMeta: Record<
    CustomFieldEntityType,
    { label: string; singular: string; icon: React.ElementType }
> = {
    contact: { label: 'Contacts & Leads', singular: 'Contact', icon: Users },
    company: { label: 'Companies', singular: 'Company', icon: Building2 },
    deal: { label: 'Deals', singular: 'Deal', icon: Briefcase },
    project: { label: 'Projects', singular: 'Project', icon: FolderKanban },
    property: { label: 'Properties', singular: 'Property', icon: Home },
    ticket: { label: 'Tickets', singular: 'Ticket', icon: LifeBuoy },
    quote: { label: 'Quotes', singular: 'Quote', icon: FileText },
    invoice: { label: 'Invoices', singular: 'Invoice', icon: Receipt },
    contract: { label: 'Contracts', singular: 'Contract', icon: FileSignature },
    task: { label: 'Tasks', singular: 'Task', icon: CheckSquare },
};

const fieldTypeLabels: Record<CustomFieldType, string> = {
    text: 'Single-Line Text',
    textarea: 'Multi-Line Text',
    number: 'Number',
    currency: 'Currency / Money',
    select: 'Select Dropdown',
    multiselect: 'Multi-Select',
    date: 'Date',
    datetime: 'Date & Time',
    boolean: 'Yes / No Toggle',
    email: 'Email Address',
    phone: 'Phone Number',
    url: 'Website URL',
};

const ENTITY_PRESETS: Partial<
    Record<
        CustomFieldEntityType,
        Array<{
            name: string;
            field_type: CustomFieldType;
            section: string;
            options?: string[];
            placeholder?: string;
        }>
    >
> = {
    contact: [
        { name: 'LinkedIn Profile', field_type: 'url', section: 'Social', placeholder: 'https://linkedin.com/in/...' },
        { name: 'Preferred Channel', field_type: 'select', section: 'Preferences', options: ['Email', 'Phone', 'WhatsApp', 'SMS'] },
        { name: 'Decision Maker', field_type: 'boolean', section: 'Qualification' },
    ],
    company: [
        { name: 'Tax / VAT ID', field_type: 'text', section: 'Billing', placeholder: 'e.g. VAT-123456' },
        { name: 'Account Tier', field_type: 'select', section: 'Segmentation', options: ['Enterprise', 'Mid-Market', 'SMB', 'Startup'] },
        { name: 'Annual Budget', field_type: 'currency', section: 'Billing', placeholder: '50000' },
    ],
    deal: [
        { name: 'Competitor', field_type: 'text', section: 'Sales Intel', placeholder: 'Primary competitor' },
        { name: 'Purchase Timeline', field_type: 'select', section: 'Sales Intel', options: ['Immediate', 'This Quarter', 'Next Quarter', '6+ Months'] },
        { name: 'Decision Criteria', field_type: 'multiselect', section: 'Sales Intel', options: ['Price', 'Features', 'Security', 'Support', 'Integrations'] },
    ],
    property: [
        { name: 'Permit / RERA Number', field_type: 'text', section: 'Compliance', placeholder: 'e.g. RERA-98421' },
        { name: 'Furnishing Status', field_type: 'select', section: 'Specifications', options: ['Furnished', 'Semi-Furnished', 'Unfurnished'] },
        { name: 'Service Charge (Annual)', field_type: 'currency', section: 'Financials', placeholder: '4500' },
    ],
    ticket: [
        { name: 'Environment', field_type: 'select', section: 'Diagnostics', options: ['Production', 'Staging', 'Sandbox'] },
        { name: 'Affected URL', field_type: 'url', section: 'Diagnostics', placeholder: 'https://...' },
        { name: 'Escalated to Engineering', field_type: 'boolean', section: 'SLA' },
    ],
    invoice: [
        { name: 'Purchase Order (PO #)', field_type: 'text', section: 'Accounting', placeholder: 'PO-2026-001' },
        { name: 'Cost Center', field_type: 'text', section: 'Accounting', placeholder: 'e.g. CC-401' },
    ],
    quote: [
        { name: 'Delivery Lead Time', field_type: 'text', section: 'Commercial Terms', placeholder: 'e.g. 2-3 weeks' },
        { name: 'Approval Contact Email', field_type: 'email', section: 'Commercial Terms', placeholder: 'procurement@client.com' },
    ],
    contract: [
        { name: 'Governing Law / Jurisdiction', field_type: 'text', section: 'Legal', placeholder: 'e.g. Delaware, USA' },
        { name: 'Notice Period (Days)', field_type: 'number', section: 'Legal', placeholder: '30' },
    ],
    project: [
        { name: 'Repository / Drive URL', field_type: 'url', section: 'Resources', placeholder: 'https://github.com/...' },
        { name: 'Delivery Risk Level', field_type: 'select', section: 'Governance', options: ['Low', 'Medium', 'High', 'Critical'] },
    ],
    task: [
        { name: 'Story Points', field_type: 'number', section: 'Agile', placeholder: '3' },
        { name: 'QA Verified', field_type: 'boolean', section: 'Quality' },
    ],
};

const inputCls =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none';

export default function CustomFieldsIndex({
    definitions = [],
    entityTypes = DEFAULT_ENTITIES,
}: CustomFieldsIndexProps) {
    const { currentRole } = usePage<PageProps>().props;
    const isAdmin = currentRole === 'owner' || currentRole === 'admin';

    const [activeTab, setActiveTab] =
        useState<CustomFieldEntityType>('contact');
    const [liveDefinitions, setLiveDefinitions] =
        useState<CustomFieldDefinition[]>(definitions);
    const [searchQuery, setSearchQuery] = useState('');
    const [typeFilter, setTypeFilter] = useState<string>('all');
    const [showInactive, setShowInactive] = useState(true);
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
        section: '',
        name: '',
        key: '',
        description: '',
        placeholder: '',
        field_type: 'text' as CustomFieldType,
        options_text: '',
        default_value: '',
        required: false,
        is_active: true,
        show_in_table: false,
        show_in_portal: false,
        min_value: '',
        max_value: '',
        position: '0',
    });

    const entityDefinitions = useMemo(
        () =>
            liveDefinitions
                .filter((d) => d.entity_type === activeTab)
                .sort((a, b) => a.position - b.position || a.id - b.id),
        [liveDefinitions, activeTab],
    );

    const filteredDefinitions = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return entityDefinitions.filter((d) => {
            if (!showInactive && d.is_active === false) return false;
            if (typeFilter !== 'all' && d.field_type !== typeFilter) return false;
            if (!q) return true;
            return (
                d.name.toLowerCase().includes(q) ||
                d.key.toLowerCase().includes(q) ||
                (d.section ?? '').toLowerCase().includes(q) ||
                (d.description ?? '').toLowerCase().includes(q)
            );
        });
    }, [entityDefinitions, searchQuery, typeFilter, showInactive]);

    const countsByEntity = useMemo(() => {
        const counts: Record<string, number> = {};
        for (const t of entityTypes) counts[t] = 0;
        for (const d of liveDefinitions) {
            counts[d.entity_type] = (counts[d.entity_type] ?? 0) + 1;
        }
        return counts;
    }, [liveDefinitions, entityTypes]);

    const openCreateModal = (preset?: {
        name: string;
        field_type: CustomFieldType;
        section?: string;
        options?: string[];
        placeholder?: string;
    }) => {
        setEditingDef(null);
        setModalError(null);
        form.clearErrors();
        form.setData({
            entity_type: activeTab,
            section: preset?.section ?? '',
            name: preset?.name ?? '',
            key: '',
            description: '',
            placeholder: preset?.placeholder ?? '',
            field_type: preset?.field_type ?? 'text',
            options_text: (preset?.options ?? []).join(', '),
            default_value: '',
            required: false,
            is_active: true,
            show_in_table: false,
            show_in_portal: false,
            min_value: '',
            max_value: '',
            position: String(entityDefinitions.length + 1),
        });
        setModalOpen(true);
    };

    const openEditModal = (def: CustomFieldDefinition) => {
        setEditingDef(def);
        setModalError(null);
        form.clearErrors();
        form.setData({
            entity_type: def.entity_type,
            section: def.section ?? '',
            name: def.name,
            key: def.key,
            description: def.description ?? '',
            placeholder: def.placeholder ?? '',
            field_type: def.field_type,
            options_text: (def.options ?? []).join(', '),
            default_value: def.default_value ?? '',
            required: def.required,
            is_active: def.is_active !== false,
            show_in_table: Boolean(def.show_in_table),
            show_in_portal: Boolean(def.show_in_portal),
            min_value:
                def.validation_rules?.min !== undefined &&
                def.validation_rules?.min !== null
                    ? String(def.validation_rules.min)
                    : '',
            max_value:
                def.validation_rules?.max !== undefined &&
                def.validation_rules?.max !== null
                    ? String(def.validation_rules.max)
                    : '',
            position: String(def.position ?? 0),
        });
        setModalOpen(true);
    };

    const openDuplicateModal = (def: CustomFieldDefinition) => {
        setEditingDef(null);
        setModalError(null);
        form.clearErrors();
        form.setData({
            entity_type: def.entity_type,
            section: def.section ?? '',
            name: `${def.name} Copy`,
            key: '',
            description: def.description ?? '',
            placeholder: def.placeholder ?? '',
            field_type: def.field_type,
            options_text: (def.options ?? []).join(', '),
            default_value: def.default_value ?? '',
            required: def.required,
            is_active: true,
            show_in_table: Boolean(def.show_in_table),
            show_in_portal: Boolean(def.show_in_portal),
            min_value:
                def.validation_rules?.min !== undefined &&
                def.validation_rules?.min !== null
                    ? String(def.validation_rules.min)
                    : '',
            max_value:
                def.validation_rules?.max !== undefined &&
                def.validation_rules?.max !== null
                    ? String(def.validation_rules.max)
                    : '',
            position: String(entityDefinitions.length + 1),
        });
        setModalOpen(true);
    };

    const needsOptions =
        form.data.field_type === 'select' ||
        form.data.field_type === 'multiselect';
    const supportsMinMax =
        form.data.field_type === 'number' ||
        form.data.field_type === 'currency';

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setModalError(null);

        const options = needsOptions
            ? form.data.options_text
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
            : null;

        const validation_rules =
            supportsMinMax && (form.data.min_value !== '' || form.data.max_value !== '')
                ? {
                      min:
                          form.data.min_value !== ''
                              ? Number(form.data.min_value)
                              : null,
                      max:
                          form.data.max_value !== ''
                              ? Number(form.data.max_value)
                              : null,
                  }
                : null;

        const payload = {
            entity_type: form.data.entity_type,
            section: form.data.section.trim() || null,
            name: form.data.name,
            key: form.data.key.trim() || undefined,
            description: form.data.description.trim() || null,
            placeholder: form.data.placeholder.trim() || null,
            field_type: form.data.field_type,
            options,
            default_value: form.data.default_value.trim() || null,
            required: form.data.required,
            is_active: form.data.is_active,
            show_in_table: form.data.show_in_table,
            show_in_portal: form.data.show_in_portal,
            validation_rules,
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

    const handleToggleActive = async (def: CustomFieldDefinition) => {
        try {
            const res = await axios.patch<{
                definition: CustomFieldDefinition;
                message: string;
            }>(`/custom-fields/${def.id}/toggle`);
            const updated = res.data.definition;
            setLiveDefinitions((prev) =>
                prev.map((d) => (d.id === updated.id ? updated : d)),
            );
            showToast(res.data.message);
        } catch {
            // ignore
        }
    };

    const handleMove = async (def: CustomFieldDefinition, direction: -1 | 1) => {
        const list = [...entityDefinitions];
        const idx = list.findIndex((d) => d.id === def.id);
        const swapIdx = idx + direction;
        if (idx < 0 || swapIdx < 0 || swapIdx >= list.length) return;

        [list[idx], list[swapIdx]] = [list[swapIdx], list[idx]];
        const updatedPositions = new Map<number, number>();
        list.forEach((item, i) => updatedPositions.set(item.id, i + 1));

        setLiveDefinitions((prev) =>
            prev.map((d) =>
                updatedPositions.has(d.id)
                    ? { ...d, position: updatedPositions.get(d.id)! }
                    : d,
            ),
        );

        try {
            await axios.post('/custom-fields/reorder', {
                entity_type: activeTab,
                ordered_ids: list.map((d) => d.id),
            });
            showToast('Field order saved.');
        } catch {
            // ignore
        }
    };

    const handleDelete = async (def: CustomFieldDefinition) => {
        if (
            !confirm(
                `Delete custom field "${def.name}"? All saved values (${def.values_count ?? 0}) for this field will also be removed.`,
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

    const presetsForTab = ENTITY_PRESETS[activeTab] ?? [];

    return (
        <AppLayout
            title="Custom Fields"
            subtitle="Define organization-wide custom properties across Contacts, Companies, Deals, Projects, Properties, Tickets, Billing, and Tasks."
            headerIcon={
                <SlidersHorizontal className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                isAdmin ? (
                    <button
                        type="button"
                        onClick={() => openCreateModal()}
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
            <div className="mb-4 flex flex-wrap gap-2">
                {entityTypes.map((type) => {
                    const meta = entityMeta[type];
                    if (!meta) return null;
                    const Icon = meta.icon;
                    const active = activeTab === type;
                    return (
                        <button
                            key={type}
                            type="button"
                            onClick={() => setActiveTab(type)}
                            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[13px] font-semibold transition ${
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

            {/* Search, Filter & Quick Presets Toolbar */}
            <div className="polaris-card mb-4 flex flex-wrap items-center justify-between gap-3 p-3.5">
                <div className="flex flex-1 flex-wrap items-center gap-2.5">
                    <div className="relative min-w-[200px] flex-1 max-w-xs">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search name, key, or section..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-3 text-xs text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>
                    <select
                        value={typeFilter}
                        onChange={(e) => setTypeFilter(e.target.value)}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                    >
                        <option value="all">All Field Types</option>
                        {(
                            Object.keys(fieldTypeLabels) as CustomFieldType[]
                        ).map((ft) => (
                            <option key={ft} value={ft}>
                                {fieldTypeLabels[ft]}
                            </option>
                        ))}
                    </select>
                    <label className="inline-flex items-center gap-1.5 text-xs text-[var(--crm-text-muted)]">
                        <input
                            type="checkbox"
                            checked={showInactive}
                            onChange={(e) => setShowInactive(e.target.checked)}
                            className="rounded border-[var(--crm-border-strong)]"
                        />
                        Show disabled
                    </label>
                </div>

                {isAdmin && presetsForTab.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--crm-text-muted)]">
                            <Sparkles className="h-3 w-3 text-[var(--crm-accent)]" />
                            Quick add:
                        </span>
                        {presetsForTab.map((preset) => (
                            <button
                                key={preset.name}
                                type="button"
                                onClick={() => openCreateModal(preset)}
                                className="rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] px-2 py-1 text-[11px] font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:text-[var(--crm-accent)]"
                            >
                                + {preset.name}
                            </button>
                        ))}
                    </div>
                )}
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
                            {entityDefinitions.length === 0
                                ? `No custom fields for ${entityMeta[activeTab].label}`
                                : 'No fields match your filter'}
                        </h3>
                        <p className="mt-1 max-w-sm text-xs text-[var(--crm-text-muted)]">
                            Create custom fields with sections, validation rules, default values, and portal visibility for {entityMeta[activeTab].label.toLowerCase()}.
                        </p>
                        {isAdmin && (
                            <button
                                type="button"
                                onClick={() => openCreateModal()}
                                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Add {entityMeta[activeTab].singular} Field
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-medium text-[var(--crm-text-muted)]">
                                <tr>
                                    <th className="px-4 py-3">Field Name &amp; Section</th>
                                    <th className="px-4 py-3">Key</th>
                                    <th className="px-4 py-3">Type</th>
                                    <th className="px-4 py-3">Rules &amp; Options</th>
                                    <th className="px-4 py-3">Records</th>
                                    <th className="px-4 py-3">Order</th>
                                    {isAdmin && (
                                        <th className="px-4 py-3 text-right">
                                            Actions
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--crm-border)] text-[13px]">
                                {filteredDefinitions.map((def, idx) => {
                                    const active = def.is_active !== false;
                                    return (
                                        <tr
                                            key={def.id}
                                            className={`transition-all duration-200 hover:bg-[var(--crm-surface-muted)]/60 ${
                                                !active ? 'opacity-60' : ''
                                            } ${
                                                highlightId === def.id
                                                    ? 'crm-live-enter bg-emerald-50/70 dark:bg-emerald-500/10'
                                                    : ''
                                            }`}
                                        >
                                            <td className="px-4 py-3">
                                                <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--crm-text)]">
                                                    <span>{def.name}</span>
                                                    {def.section && (
                                                        <span className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--crm-text-muted)]">
                                                            {def.section}
                                                        </span>
                                                    )}
                                                    {!active && (
                                                        <Badge variant="neutral">
                                                            Disabled
                                                        </Badge>
                                                    )}
                                                </div>
                                                {def.description && (
                                                    <div className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                                                        {def.description}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                <code className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] text-[var(--crm-accent)]">
                                                    {def.key}
                                                </code>
                                            </td>
                                            <td className="px-4 py-3">
                                                <Badge variant="indigo">
                                                    {fieldTypeLabels[def.field_type] ??
                                                        def.field_type}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3 text-[var(--crm-text)]">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {def.required && (
                                                        <Badge variant="amber">
                                                            Required
                                                        </Badge>
                                                    )}
                                                    {def.show_in_table && (
                                                        <Badge variant="sky">
                                                            Table
                                                        </Badge>
                                                    )}
                                                    {def.show_in_portal && (
                                                        <Badge variant="emerald">
                                                            Portal
                                                        </Badge>
                                                    )}
                                                    {def.default_value && (
                                                        <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                            Default: {def.default_value}
                                                        </span>
                                                    )}
                                                    {(def.field_type === 'select' ||
                                                        def.field_type === 'multiselect') &&
                                                        (def.options ?? []).length > 0 && (
                                                            <span className="text-xs text-[var(--crm-text-muted)]">
                                                                {(def.options ?? []).join(', ')}
                                                            </span>
                                                        )}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 tabular-nums text-xs text-[var(--crm-text-muted)]">
                                                {def.values_count ?? 0}
                                            </td>
                                            <td className="px-4 py-3 tabular-nums text-[var(--crm-text-muted)]">
                                                <div className="inline-flex items-center gap-1">
                                                    <span>{def.position}</span>
                                                    {isAdmin && searchQuery === '' && typeFilter === 'all' && (
                                                        <span className="inline-flex items-center">
                                                            <button
                                                                type="button"
                                                                disabled={idx === 0}
                                                                onClick={() => handleMove(def, -1)}
                                                                className="rounded p-0.5 hover:bg-[var(--crm-surface-muted)] disabled:opacity-30"
                                                                title="Move up"
                                                            >
                                                                <ArrowUp className="h-3 w-3" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={idx === filteredDefinitions.length - 1}
                                                                onClick={() => handleMove(def, 1)}
                                                                className="rounded p-0.5 hover:bg-[var(--crm-surface-muted)] disabled:opacity-30"
                                                                title="Move down"
                                                            >
                                                                <ArrowDown className="h-3 w-3" />
                                                            </button>
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            {isAdmin && (
                                                <td className="px-4 py-3 text-right">
                                                    <div className="inline-flex items-center gap-0.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleToggleActive(def)}
                                                            className={`rounded-lg p-1.5 transition hover:bg-[var(--crm-surface-muted)] ${
                                                                active
                                                                    ? 'text-emerald-600'
                                                                    : 'text-[var(--crm-text-muted)]'
                                                            }`}
                                                            title={active ? 'Disable field' : 'Enable field'}
                                                        >
                                                            <Power className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => openDuplicateModal(def)}
                                                            className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                            title="Duplicate field"
                                                        >
                                                            <Copy className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditModal(def)}
                                                            className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                            title="Edit field"
                                                        >
                                                            <Edit2 className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDelete(def)}
                                                            className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                                                            title="Delete field"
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

            {/* Create / Edit Custom Field Modal */}
            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editingDef ? 'Edit Custom Field' : 'Add Custom Field'}
                subtitle={`Applies to ${entityMeta[form.data.entity_type]?.label ?? form.data.entity_type}`}
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        {!editingDef && (
                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                    Module / Entity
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
                                            {entityMeta[t]?.label ?? t}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                        <div className={editingDef ? 'sm:col-span-2' : ''}>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Section Group (optional)
                            </label>
                            <input
                                type="text"
                                value={form.data.section}
                                onChange={(e) => form.setData('section', e.target.value)}
                                placeholder="e.g. Billing Details, Compliance, Specs"
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Field Label *
                            </label>
                            <input
                                type="text"
                                required
                                value={form.data.name}
                                onChange={(e) => form.setData('name', e.target.value)}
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
                                onChange={(e) => form.setData('key', e.target.value)}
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
                                    Object.keys(fieldTypeLabels) as CustomFieldType[]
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
                                onChange={(e) => form.setData('position', e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    {needsOptions && (
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Options (comma-separated) *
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

                    {supportsMinMax && (
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                    Minimum Value (optional)
                                </label>
                                <input
                                    type="number"
                                    step="any"
                                    value={form.data.min_value}
                                    onChange={(e) => form.setData('min_value', e.target.value)}
                                    placeholder="No minimum"
                                    className={inputCls}
                                />
                            </div>
                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                    Maximum Value (optional)
                                </label>
                                <input
                                    type="number"
                                    step="any"
                                    value={form.data.max_value}
                                    onChange={(e) => form.setData('max_value', e.target.value)}
                                    placeholder="No maximum"
                                    className={inputCls}
                                />
                            </div>
                        </div>
                    )}

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Placeholder (optional)
                            </label>
                            <input
                                type="text"
                                value={form.data.placeholder}
                                onChange={(e) => form.setData('placeholder', e.target.value)}
                                placeholder="Input hint text..."
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Default Value (optional)
                            </label>
                            <input
                                type="text"
                                value={form.data.default_value}
                                onChange={(e) => form.setData('default_value', e.target.value)}
                                placeholder="Pre-filled value"
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                            Help Text / Description (optional)
                        </label>
                        <input
                            type="text"
                            value={form.data.description}
                            onChange={(e) => form.setData('description', e.target.value)}
                            placeholder="Shown below the field to guide team members"
                            className={inputCls}
                        />
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                        <label className="flex items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 px-3 py-2 text-xs text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={form.data.required}
                                onChange={(e) => form.setData('required', e.target.checked)}
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)]"
                            />
                            <span>Required field</span>
                        </label>
                        <label className="flex items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 px-3 py-2 text-xs text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={form.data.is_active}
                                onChange={(e) => form.setData('is_active', e.target.checked)}
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)]"
                            />
                            <span>Active (visible on records)</span>
                        </label>
                        <label className="flex items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 px-3 py-2 text-xs text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={form.data.show_in_table}
                                onChange={(e) => form.setData('show_in_table', e.target.checked)}
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)]"
                            />
                            <span>Show in table &amp; exports</span>
                        </label>
                        <label className="flex items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 px-3 py-2 text-xs text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={form.data.show_in_portal}
                                onChange={(e) => form.setData('show_in_portal', e.target.checked)}
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)]"
                            />
                            <span>Visible in Client Portal</span>
                        </label>
                    </div>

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
