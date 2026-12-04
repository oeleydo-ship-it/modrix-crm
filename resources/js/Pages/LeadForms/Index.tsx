import React, { useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import {
    ArrowDown,
    ArrowUp,
    Check,
    ClipboardList,
    Code2,
    Copy,
    Edit2,
    ExternalLink,
    Pause,
    Play,
    Plus,
    Trash2,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { DealStage, LeadStatus, PageProps, User } from '@/types';
import type { LeadForm, LeadFormField, LeadFormFieldType } from '@/types/forms';

interface LeadFormsIndexProps {
    forms: LeadForm[];
    members: User[];
}

const defaultFields = (): LeadFormField[] => [
    {
        key: 'name',
        label: 'Full Name',
        type: 'text',
        required: true,
        placeholder: 'Jane Doe',
    },
    {
        key: 'email',
        label: 'Work Email',
        type: 'email',
        required: true,
        placeholder: 'jane@company.com',
    },
    {
        key: 'phone',
        label: 'Phone Number',
        type: 'phone',
        required: false,
        placeholder: '+1 (555) 123-4567',
    },
    {
        key: 'notes',
        label: 'Project Details',
        type: 'textarea',
        required: false,
        placeholder: 'Tell us what you are looking to accomplish...',
    },
];

const fieldTypes: { value: LeadFormFieldType; label: string }[] = [
    { value: 'text', label: 'Text' },
    { value: 'email', label: 'Email' },
    { value: 'phone', label: 'Phone' },
    { value: 'number', label: 'Number' },
    { value: 'textarea', label: 'Textarea' },
    { value: 'select', label: 'Select' },
];

const inputCls =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none';

export default function LeadFormsIndex({
    forms = [],
    members = [],
}: LeadFormsIndexProps) {
    const { currentRole, errors: pageErrors = {} } =
        usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [builderOpen, setBuilderOpen] = useState(false);
    const [editingForm, setEditingForm] = useState<LeadForm | null>(null);
    const [embedForm, setEmbedForm] = useState<LeadForm | null>(null);
    const [copiedKey, setCopiedKey] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    // Builder form state
    const [name, setName] = useState('');
    const [slug, setSlug] = useState('');
    const [headline, setHeadline] = useState('');
    const [description, setDescription] = useState('');
    const [defaultLeadStatus, setDefaultLeadStatus] =
        useState<LeadStatus>('new');
    const [createDeal, setCreateDeal] = useState(false);
    const [defaultDealStage, setDefaultDealStage] =
        useState<DealStage>('lead');
    const [assignToId, setAssignToId] = useState('');
    const [active, setActive] = useState(true);
    const [fields, setFields] = useState<LeadFormField[]>(defaultFields());

    const getPublicUrl = (formSlug: string) => {
        if (typeof window !== 'undefined') {
            return `${window.location.origin}/f/${formSlug}`;
        }
        return `/f/${formSlug}`;
    };

    const getEmbedSnippet = (form: LeadForm) =>
        `<iframe src="${getPublicUrl(form.slug)}" title="${form.name}" width="100%" height="640" style="border:0;border-radius:16px;overflow:hidden;"></iframe>`;

    const copyText = async (text: string, key: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedKey(key);
            setTimeout(() => setCopiedKey(null), 2000);
        } catch {
            // Clipboard unavailable
        }
    };

    const openCreate = () => {
        setEditingForm(null);
        setName('');
        setSlug('');
        setHeadline('');
        setDescription('');
        setDefaultLeadStatus('new');
        setCreateDeal(false);
        setDefaultDealStage('lead');
        setAssignToId('');
        setActive(true);
        setFields(defaultFields());
        setBuilderOpen(true);
    };

    const openEdit = (form: LeadForm) => {
        setEditingForm(form);
        setName(form.name);
        setSlug(form.slug);
        setHeadline(form.headline);
        setDescription(form.description ?? '');
        setDefaultLeadStatus(form.default_lead_status ?? 'new');
        setCreateDeal(Boolean(form.create_deal));
        setDefaultDealStage(form.default_deal_stage ?? 'lead');
        setAssignToId(form.assign_to_id ? String(form.assign_to_id) : '');
        setActive(Boolean(form.active));
        setFields(
            form.fields && form.fields.length > 0
                ? form.fields.map((f) => ({ ...f }))
                : defaultFields(),
        );
        setBuilderOpen(true);
    };

    const addField = () => {
        const nextIdx = fields.length + 1;
        setFields((prev) => [
            ...prev,
            {
                key: `custom_field_${nextIdx}`,
                label: `Field ${nextIdx}`,
                type: 'text',
                required: false,
                placeholder: '',
            },
        ]);
    };

    const updateField = (
        index: number,
        patch: Partial<LeadFormField>,
    ) => {
        setFields((prev) =>
            prev.map((f, idx) => (idx === index ? { ...f, ...patch } : f)),
        );
    };

    const removeField = (index: number) => {
        if (fields.length <= 1) return;
        setFields((prev) => prev.filter((_, idx) => idx !== index));
    };

    const moveField = (index: number, dir: -1 | 1) => {
        const target = index + dir;
        if (target < 0 || target >= fields.length) return;
        setFields((prev) => {
            const next = [...prev];
            [next[index], next[target]] = [next[target], next[index]];
            return next;
        });
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);

        const payload = {
            name,
            slug: slug.trim() || null,
            headline,
            description: description.trim() || null,
            fields: fields.map((f) => ({
                key: f.key.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
                label: f.label,
                type: f.type,
                required: Boolean(f.required),
                placeholder: f.placeholder || null,
                options:
                    f.type === 'select'
                        ? (f.options ?? []).filter((o) => o.trim() !== '')
                        : null,
            })),
            default_lead_status: defaultLeadStatus,
            create_deal: createDeal,
            default_deal_stage: defaultDealStage,
            assign_to_id: assignToId ? Number(assignToId) : null,
            active,
        };

        const options = {
            preserveScroll: true,
            onSuccess: () => setBuilderOpen(false),
            onFinish: () => setSubmitting(false),
        };

        if (editingForm) {
            router.put(`/lead-forms/${editingForm.id}`, payload, options);
        } else {
            router.post('/lead-forms', payload, options);
        }
    };

    const handleToggle = (form: LeadForm) => {
        router.patch(
            `/lead-forms/${form.id}/toggle`,
            {},
            { preserveScroll: true },
        );
    };

    const handleDelete = (form: LeadForm) => {
        if (!confirm(`Delete lead form "${form.name}"?`)) return;
        router.delete(`/lead-forms/${form.id}`, { preserveScroll: true });
    };

    return (
        <AppLayout
            title="Lead Capture Forms"
            subtitle="Build public intake forms that create contacts, deals, and custom field records automatically."
            headerIcon={
                <ClipboardList className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                canMutate ? (
                    <button
                        type="button"
                        onClick={openCreate}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Plus className="h-4 w-4" />
                        New Lead Form
                    </button>
                ) : null
            }
        >
            {forms.length === 0 ? (
                <div className="polaris-card flex flex-col items-center justify-center px-6 py-16 text-center">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]">
                        <ClipboardList className="h-5 w-5" />
                    </div>
                    <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                        No lead capture forms yet
                    </h3>
                    <p className="mt-1 max-w-md text-xs text-[var(--crm-text-muted)]">
                        Create a hosted form with custom fields, automatic deal creation, and instant team notifications.
                    </p>
                    {canMutate && (
                        <button
                            type="button"
                            onClick={openCreate}
                            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Create First Form
                        </button>
                    )}
                </div>
            ) : (
                <div className="grid gap-5 lg:grid-cols-2">
                    {forms.map((form) => {
                        const publicUrl = `/f/${form.slug}`;
                        const copyId = `url-${form.id}`;
                        return (
                            <div
                                key={form.id}
                                className="polaris-card flex flex-col justify-between p-5"
                            >
                                <div>
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                                    {form.name}
                                                </h3>
                                                <Badge
                                                    variant={
                                                        form.active
                                                            ? 'emerald'
                                                            : 'neutral'
                                                    }
                                                    dot
                                                >
                                                    {form.active
                                                        ? 'Active'
                                                        : 'Paused'}
                                                </Badge>
                                                {form.create_deal && (
                                                    <Badge variant="indigo">
                                                        Auto-Deal (
                                                        {form.default_deal_stage}
                                                        )
                                                    </Badge>
                                                )}
                                            </div>
                                            <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                                {form.headline}
                                            </p>
                                        </div>

                                        <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-1.5 text-right">
                                            <div className="text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                                                {form.submissions_count}
                                            </div>
                                            <div className="text-[11px] uppercase tracking-wider text-[var(--crm-text-muted)]">
                                                Submissions
                                            </div>
                                        </div>
                                    </div>

                                    {/* Meta pills */}
                                    <div className="mt-4 flex flex-wrap items-center gap-3 text-[13px] text-[var(--crm-text-muted)]">
                                        <span>
                                            Fields:{' '}
                                            <strong className="text-[var(--crm-text)]">
                                                {(form.fields ?? []).length}
                                            </strong>
                                        </span>
                                        <span>·</span>
                                        <span>
                                            Lead Status:{' '}
                                            <strong className="capitalize text-[var(--crm-text)]">
                                                {form.default_lead_status}
                                            </strong>
                                        </span>
                                        <span>·</span>
                                        <span>
                                            Assignee:{' '}
                                            <strong className="text-[var(--crm-text)]">
                                                {form.assignee?.name ??
                                                    'Unassigned'}
                                            </strong>
                                        </span>
                                    </div>

                                    {/* Public URL Box */}
                                    <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-2">
                                        <code className="truncate text-xs font-medium text-[var(--crm-accent)]">
                                            {publicUrl}
                                        </code>
                                        <div className="flex shrink-0 items-center gap-1">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    copyText(
                                                        getPublicUrl(form.slug),
                                                        copyId,
                                                    )
                                                }
                                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface)]"
                                                title="Copy public link"
                                            >
                                                {copiedKey === copyId ? (
                                                    <>
                                                        <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                                        <span className="text-emerald-600 dark:text-emerald-400">
                                                            Copied
                                                        </span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Copy className="h-3 w-3" />
                                                        <span>Copy URL</span>
                                                    </>
                                                )}
                                            </button>
                                            <a
                                                href={publicUrl}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="rounded-md p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]"
                                                title="Open public form"
                                            >
                                                <ExternalLink className="h-3.5 w-3.5" />
                                            </a>
                                        </div>
                                    </div>
                                </div>

                                {/* Footer Actions */}
                                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--crm-border)] pt-3">
                                    <button
                                        type="button"
                                        onClick={() => setEmbedForm(form)}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        <Code2 className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                        Embed Snippet
                                    </button>

                                    {canMutate && (
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleToggle(form)
                                                }
                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                {form.active ? (
                                                    <>
                                                        <Pause className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                                                        Pause
                                                    </>
                                                ) : (
                                                    <>
                                                        <Play className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                                        Activate
                                                    </>
                                                )}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openEdit(form)}
                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                title="Edit form"
                                            >
                                                <Edit2 className="h-3.5 w-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleDelete(form)
                                                }
                                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                                                title="Delete form"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Form Builder Modal */}
            <Modal
                open={builderOpen}
                onClose={() => setBuilderOpen(false)}
                title={editingForm ? `Edit: ${editingForm.name}` : 'Create Lead Capture Form'}
                subtitle="Configure public intake fields, CRM routing, and live preview."
                maxWidth="2xl"
            >
                <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Form Name *
                            </label>
                            <input
                                type="text"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. Enterprise Demo Request"
                                className={inputCls}
                            />
                            {pageErrors.name && (
                                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                                    {pageErrors.name}
                                </p>
                            )}
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Public Slug
                            </label>
                            <input
                                type="text"
                                value={slug}
                                onChange={(e) => setSlug(e.target.value)}
                                placeholder="auto-generated if blank"
                                className={inputCls}
                            />
                            {pageErrors.slug && (
                                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                                    {pageErrors.slug}
                                </p>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                            Public Headline *
                        </label>
                        <input
                            type="text"
                            required
                            value={headline}
                            onChange={(e) => setHeadline(e.target.value)}
                            placeholder="e.g. Book a Tailored Walkthrough"
                            className={inputCls}
                        />
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                            Description
                        </label>
                        <textarea
                            rows={2}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Brief instructions shown on the public form..."
                            className={inputCls}
                        />
                    </div>

                    {/* CRM Routing Settings */}
                    <div className="grid gap-4 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-4 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[var(--crm-text)]">
                                Default Lead Status
                            </label>
                            <select
                                value={defaultLeadStatus}
                                onChange={(e) =>
                                    setDefaultLeadStatus(
                                        e.target.value as LeadStatus,
                                    )
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="new">New</option>
                                <option value="contacted">Contacted</option>
                                <option value="qualified">Qualified</option>
                                <option value="customer">Customer</option>
                            </select>
                        </div>

                        <div>
                            <label className="mb-1 block text-xs font-medium text-[var(--crm-text)]">
                                Assign Leads To
                            </label>
                            <select
                                value={assignToId}
                                onChange={(e) => setAssignToId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="">Unassigned</option>
                                {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1 block text-xs font-medium text-[var(--crm-text)]">
                                Deal Stage (if enabled)
                            </label>
                            <select
                                disabled={!createDeal}
                                value={defaultDealStage}
                                onChange={(e) =>
                                    setDefaultDealStage(
                                        e.target.value as DealStage,
                                    )
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-50"
                            >
                                <option value="lead">Lead</option>
                                <option value="qualified">Qualified</option>
                                <option value="proposal">Proposal</option>
                                <option value="negotiation">Negotiation</option>
                            </select>
                        </div>

                        <label className="flex items-center gap-2 text-xs text-[var(--crm-text)] sm:col-span-2">
                            <input
                                type="checkbox"
                                checked={createDeal}
                                onChange={(e) =>
                                    setCreateDeal(e.target.checked)
                                }
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)] focus:ring-[var(--crm-accent)]"
                            />
                            <span>
                                Automatically create a Deal on submission
                            </span>
                        </label>

                        <label className="flex items-center gap-2 text-xs text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={active}
                                onChange={(e) => setActive(e.target.checked)}
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)] focus:ring-[var(--crm-accent)]"
                            />
                            <span>Form Active</span>
                        </label>
                    </div>

                    {/* Live Field Configurator */}
                    <div>
                        <div className="mb-2 flex items-center justify-between">
                            <label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Form Fields ({fields.length})
                            </label>
                            <button
                                type="button"
                                onClick={addField}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Add Field
                            </button>
                        </div>

                        <div className="space-y-2.5">
                            {fields.map((field, idx) => (
                                <div
                                    key={`${idx}-${field.key}`}
                                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3"
                                >
                                    <div className="grid gap-2.5 sm:grid-cols-12">
                                        <div className="sm:col-span-4">
                                            <input
                                                type="text"
                                                required
                                                value={field.label}
                                                onChange={(e) =>
                                                    updateField(idx, {
                                                        label: e.target.value,
                                                    })
                                                }
                                                placeholder="Label"
                                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                            />
                                        </div>
                                        <div className="sm:col-span-3">
                                            <input
                                                type="text"
                                                required
                                                value={field.key}
                                                onChange={(e) =>
                                                    updateField(idx, {
                                                        key: e.target.value,
                                                    })
                                                }
                                                placeholder="key (snake_case)"
                                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--crm-accent)] focus:border-[var(--crm-accent)] focus:outline-none"
                                            />
                                        </div>
                                        <div className="sm:col-span-3">
                                            <select
                                                value={field.type}
                                                onChange={(e) =>
                                                    updateField(idx, {
                                                        type: e.target
                                                            .value as LeadFormFieldType,
                                                    })
                                                }
                                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                            >
                                                {fieldTypes.map((ft) => (
                                                    <option
                                                        key={ft.value}
                                                        value={ft.value}
                                                    >
                                                        {ft.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="flex items-center justify-end gap-1 sm:col-span-2">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    moveField(idx, -1)
                                                }
                                                disabled={idx === 0}
                                                className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] disabled:opacity-30"
                                                title="Move up"
                                            >
                                                <ArrowUp className="h-3.5 w-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    moveField(idx, 1)
                                                }
                                                disabled={
                                                    idx === fields.length - 1
                                                }
                                                className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] disabled:opacity-30"
                                                title="Move down"
                                            >
                                                <ArrowDown className="h-3.5 w-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => removeField(idx)}
                                                disabled={fields.length <= 1}
                                                className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-30"
                                                title="Remove field"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </div>

                                    <div className="mt-2 flex flex-wrap items-center gap-3">
                                        <input
                                            type="text"
                                            value={field.placeholder ?? ''}
                                            onChange={(e) =>
                                                updateField(idx, {
                                                    placeholder: e.target.value,
                                                })
                                            }
                                            placeholder="Placeholder text (optional)"
                                            className="min-w-[180px] flex-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                        />
                                        {field.type === 'select' && (
                                            <input
                                                type="text"
                                                value={(field.options ?? []).join(
                                                    ', ',
                                                )}
                                                onChange={(e) =>
                                                    updateField(idx, {
                                                        options: e.target.value
                                                            .split(',')
                                                            .map((s) =>
                                                                s.trim(),
                                                            ),
                                                    })
                                                }
                                                placeholder="Options: A, B, C"
                                                className="min-w-[180px] flex-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                            />
                                        )}
                                        <label className="flex items-center gap-1.5 text-xs text-[var(--crm-text)]">
                                            <input
                                                type="checkbox"
                                                checked={field.required}
                                                onChange={(e) =>
                                                    updateField(idx, {
                                                        required:
                                                            e.target.checked,
                                                    })
                                                }
                                                className="h-3.5 w-3.5 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)]"
                                            />
                                            Required
                                        </label>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Live Preview */}
                    <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-4">
                        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Live Public Form Preview
                        </div>
                        <div className="text-sm font-semibold text-[var(--crm-text)]">
                            {headline || 'Your Headline Here'}
                        </div>
                        {description && (
                            <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                {description}
                            </p>
                        )}
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                            {fields.map((f, i) => (
                                <div
                                    key={`preview-${i}-${f.key}`}
                                    className={
                                        f.type === 'textarea'
                                            ? 'sm:col-span-2'
                                            : ''
                                    }
                                >
                                    <div className="mb-1 text-[11px] font-medium text-[var(--crm-text-muted)]">
                                        {f.label}
                                        {f.required && (
                                            <span className="ml-0.5 text-rose-600 dark:text-rose-400">
                                                *
                                            </span>
                                        )}
                                    </div>
                                    <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text-muted)]">
                                        {f.placeholder || f.type}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setBuilderOpen(false)}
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
                                : editingForm
                                  ? 'Update Form'
                                  : 'Create Form'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Embed Iframe Snippet Modal */}
            <Modal
                open={Boolean(embedForm)}
                onClose={() => setEmbedForm(null)}
                title={`Embed: ${embedForm?.name ?? ''}`}
                subtitle="Paste this iframe snippet into your marketing site or landing page."
            >
                {embedForm && (
                    <div className="space-y-4">
                        <pre className="overflow-x-auto rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3.5 text-xs text-[var(--crm-accent)]">
                            {getEmbedSnippet(embedForm)}
                        </pre>
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setEmbedForm(null)}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                onClick={() =>
                                    copyText(
                                        getEmbedSnippet(embedForm),
                                        `embed-${embedForm.id}`,
                                    )
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                            >
                                {copiedKey === `embed-${embedForm.id}` ? (
                                    <>
                                        <Check className="h-3.5 w-3.5" />
                                        Copied!
                                    </>
                                ) : (
                                    <>
                                        <Copy className="h-3.5 w-3.5" />
                                        Copy Snippet
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                )}
            </Modal>
        </AppLayout>
    );
}
