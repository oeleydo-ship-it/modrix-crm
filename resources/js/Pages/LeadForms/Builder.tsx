import React, { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    ArrowDown,
    ArrowLeft,
    ArrowUp,
    Bell,
    Check,
    ClipboardList,
    Code2,
    Copy,
    Monitor,
    Palette,
    Plus,
    Save,
    Send,
    Settings2,
    SlidersHorizontal,
    Smartphone,
    Sparkles,
    Trash2,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import {
    LEAD_FORM_DESIGN_TEMPLATES,
    LEAD_FORM_STARTER_TEMPLATES,
    type LeadFormStarterTemplate,
} from '@/Components/LeadForms/designTemplates';
import {
    LeadFormLiveTemplatePreview,
    LeadFormTemplateGallery,
    LeadFormTemplateThumbnail,
} from '@/Components/LeadForms/LeadFormTemplateThumbnail';
import type { DealStage, LeadStatus, PageProps, User } from '@/types';
import type {
    CustomFieldDefinition,
    LeadForm,
    LeadFormDesignTemplate,
    LeadFormField,
    LeadFormFieldType,
} from '@/types/forms';

interface BuilderProps {
    form: LeadForm | null;
    members: User[];
    customFields: CustomFieldDefinition[];
    initialTemplate?: string;
    leadFormsSetup?: {
        default_design_template?: LeadFormDesignTemplate;
        default_theme_color?: string;
        default_hero_badge?: string;
        default_submit_button_text?: string;
        default_success_message?: string;
        default_lead_status?: LeadStatus;
        default_create_deal?: boolean;
        default_deal_stage?: DealStage;
        default_notify_assignee?: boolean;
        show_powered_by?: boolean;
    };
}

type BuilderTab = 'fields' | 'lifecycle' | 'settings';
type PreviewDevice = 'desktop' | 'mobile';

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

const PRESET_FIELDS: { label: string; field: LeadFormField }[] = [
    {
        label: 'Company',
        field: {
            key: 'company',
            label: 'Company Name',
            type: 'text',
            required: false,
            placeholder: 'Acme Corp',
        },
    },
    {
        label: 'Job Title',
        field: {
            key: 'role_title',
            label: 'Job Title',
            type: 'text',
            required: false,
            placeholder: 'VP of Operations',
        },
    },
    {
        label: 'Budget / Deal Value',
        field: {
            key: 'budget',
            label: 'Estimated Budget (USD)',
            type: 'number',
            required: false,
            placeholder: '25000',
        },
    },
    {
        label: 'Website',
        field: {
            key: 'website',
            label: 'Company Website',
            type: 'text',
            required: false,
            placeholder: 'https://company.com',
        },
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

const THEME_SWATCHES = ['#102D84', '#008060', '#7C3AED', '#EA580C', '#0F172A'];

const inputCls =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none';

export default function LeadFormBuilder({
    form,
    members = [],
    customFields = [],
    initialTemplate = '',
    leadFormsSetup,
}: BuilderProps) {
    const { errors: pageErrors = {} } = usePage<PageProps>().props;
    const isEditing = Boolean(form);

    const matchedStarter = useMemo(
        () =>
            initialTemplate
                ? LEAD_FORM_STARTER_TEMPLATES.find((t) => t.key === initialTemplate) ?? null
                : null,
        [initialTemplate],
    );

    const [showGallery, setShowGallery] = useState<boolean>(
        !isEditing && !matchedStarter,
    );
    const [templateKey, setTemplateKey] = useState<string>(
        form?.settings?.template_key ?? matchedStarter?.key ?? '',
    );
    const [activeTab, setActiveTab] = useState<BuilderTab>('fields');
    const [previewDevice, setPreviewDevice] = useState<PreviewDevice>('desktop');
    const [submitting, setSubmitting] = useState(false);
    const [copiedEmbed, setCopiedEmbed] = useState(false);

    // Form core fields
    const [name, setName] = useState(form?.name ?? matchedStarter?.formName ?? '');
    const [slug, setSlug] = useState(form?.slug ?? '');
    const [headline, setHeadline] = useState(
        form?.headline ?? matchedStarter?.headline ?? '',
    );
    const [description, setDescription] = useState(
        form?.description ?? matchedStarter?.description ?? '',
    );
    const [fields, setFields] = useState<LeadFormField[]>(
        form?.fields && form.fields.length > 0
            ? form.fields.map((f) => ({ ...f }))
            : matchedStarter
              ? matchedStarter.fields.map((f) => ({ ...f }))
              : defaultFields(),
    );

    // CRM Lifecycle & Routing
    const [defaultLeadStatus, setDefaultLeadStatus] = useState<LeadStatus>(
        form?.default_lead_status ??
            matchedStarter?.defaultLeadStatus ??
            leadFormsSetup?.default_lead_status ??
            'new',
    );
    const [createDeal, setCreateDeal] = useState<boolean>(
        form
            ? Boolean(form.create_deal)
            : matchedStarter
              ? matchedStarter.createDeal
              : Boolean(leadFormsSetup?.default_create_deal),
    );
    const [defaultDealStage, setDefaultDealStage] = useState<DealStage>(
        form?.default_deal_stage ??
            matchedStarter?.defaultDealStage ??
            leadFormsSetup?.default_deal_stage ??
            'lead',
    );
    const [assignToId, setAssignToId] = useState<string>(
        form?.assign_to_id ? String(form.assign_to_id) : '',
    );
    const [active, setActive] = useState<boolean>(form ? Boolean(form.active) : true);

    // Submission & Branding Settings
    const [submitButtonText, setSubmitButtonText] = useState(
        form?.settings?.submit_button_text ??
            matchedStarter?.submitButtonText ??
            leadFormsSetup?.default_submit_button_text ??
            'Submit Request',
    );
    const [successMessage, setSuccessMessage] = useState(
        form?.settings?.success_message ??
            leadFormsSetup?.default_success_message ??
            'Thank you! Your submission has been received. Our team will follow up shortly.',
    );
    const [redirectUrl, setRedirectUrl] = useState(form?.settings?.redirect_url ?? '');
    const [themeColor, setThemeColor] = useState(
        form?.settings?.theme_color ??
            matchedStarter?.themeColor ??
            leadFormsSetup?.default_theme_color ??
            '#102D84',
    );
    const [designTemplate, setDesignTemplate] = useState<LeadFormDesignTemplate>(
        form?.settings?.design_template ??
            matchedStarter?.designTemplate ??
            leadFormsSetup?.default_design_template ??
            'classic',
    );
    const [heroBadge, setHeroBadge] = useState(
        form?.settings?.hero_badge ??
            matchedStarter?.heroBadge ??
            leadFormsSetup?.default_hero_badge ??
            '',
    );
    const [notifyAssignee, setNotifyAssignee] = useState<boolean>(
        form?.settings?.notify_assignee ?? leadFormsSetup?.default_notify_assignee ?? true,
    );
    const [showPoweredBy, setShowPoweredBy] = useState<boolean>(
        form?.settings?.show_powered_by ?? leadFormsSetup?.show_powered_by ?? true,
    );
    const [autoTagsRaw, setAutoTagsRaw] = useState(
        (form?.settings?.auto_tags ?? matchedStarter?.autoTags ?? []).join(', '),
    );

    const applyStarterTemplate = (tpl: LeadFormStarterTemplate) => {
        setTemplateKey(tpl.key);
        setName(tpl.formName);
        setHeadline(tpl.headline);
        setDescription(tpl.description);
        setFields(tpl.fields.map((f) => ({ ...f })));
        setSubmitButtonText(tpl.submitButtonText);
        setThemeColor(tpl.themeColor);
        setDesignTemplate(tpl.designTemplate);
        setHeroBadge(tpl.heroBadge ?? '');
        setDefaultLeadStatus(tpl.defaultLeadStatus);
        setCreateDeal(tpl.createDeal);
        setDefaultDealStage(tpl.defaultDealStage);
        setAutoTagsRaw(tpl.autoTags.join(', '));
        setShowGallery(false);
    };

    const effectiveSlug = useMemo(() => {
        if (slug.trim()) return slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
        if (name.trim()) {
            return name
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '');
        }
        return 'new-lead-form';
    }, [slug, name]);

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

    const addPresetOrCustomField = (field: LeadFormField) => {
        if (fields.some((f) => f.key === field.key)) return;
        setFields((prev) => [...prev, { ...field }]);
    };

    const mapCustomFieldType = (ft: string): LeadFormFieldType => {
        if (ft === 'number') return 'number';
        if (ft === 'select') return 'select';
        return 'text';
    };

    const updateField = (index: number, patch: Partial<LeadFormField>) => {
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

    const handleSubmit = (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        setSubmitting(true);

        const autoTags = autoTagsRaw
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);

        const payload = {
            name,
            slug: slug.trim() || null,
            headline: headline.trim() || name.trim(),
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
            settings: {
                submit_button_text: submitButtonText.trim() || 'Submit Request',
                success_message:
                    successMessage.trim() || 'Thank you! Your submission has been received.',
                redirect_url: redirectUrl.trim() || null,
                theme_color: themeColor || '#102D84',
                design_template: designTemplate,
                template_key: templateKey || null,
                hero_badge: heroBadge.trim() || null,
                notify_assignee: notifyAssignee,
                show_powered_by: showPoweredBy,
                auto_tags: autoTags,
            },
            default_lead_status: defaultLeadStatus,
            create_deal: createDeal,
            default_deal_stage: defaultDealStage,
            assign_to_id: assignToId ? Number(assignToId) : null,
            active,
        };

        const options = {
            preserveScroll: true,
            onFinish: () => setSubmitting(false),
        };

        if (form) {
            router.put(`/lead-forms/${form.id}`, payload, options);
        } else {
            router.post('/lead-forms', payload, options);
        }
    };

    const embedSnippet =
        typeof window !== 'undefined'
            ? `<iframe src="${window.location.origin}/f/${effectiveSlug}" title="${name || 'Lead Form'}" width="100%" height="640" style="border:0;border-radius:16px;overflow:hidden;"></iframe>`
            : `<iframe src="/f/${effectiveSlug}" title="${name || 'Lead Form'}" width="100%" height="640" style="border:0;border-radius:16px;overflow:hidden;"></iframe>`;

    const copyEmbed = async () => {
        try {
            await navigator.clipboard.writeText(embedSnippet);
            setCopiedEmbed(true);
            setTimeout(() => setCopiedEmbed(false), 2000);
        } catch {
            // Clipboard unavailable
        }
    };

    return (
        <AppLayout
            title={isEditing ? `Edit Form: ${form?.name}` : 'Create Lead Capture Form'}
            subtitle="Design public intake fields, CRM lifecycle routing, branding, and notifications."
            headerIcon={<ClipboardList className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href="/lead-forms"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Back to Forms
                    </Link>
                    <button
                        type="button"
                        onClick={() => setShowGallery((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Palette className="h-3.5 w-3.5 text-[#102D84]" />
                        {showGallery ? 'Open Form Studio' : 'Browse Templates'}
                    </button>
                    {!showGallery && (
                        <button
                            type="button"
                            onClick={() => handleSubmit()}
                            disabled={submitting}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                        >
                            <Save className="h-3.5 w-3.5" />
                            {submitting
                                ? 'Saving...'
                                : isEditing
                                  ? 'Save Changes'
                                  : 'Save & Publish Form'}
                        </button>
                    )}
                </div>
            }
        >
            {showGallery ? (
                <LeadFormTemplateGallery
                    activeTemplateKey={templateKey}
                    onSelectTemplate={applyStarterTemplate}
                />
            ) : (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                {/* Left Column: Full-Featured Form Builder & Settings */}
                <form
                    onSubmit={handleSubmit}
                    className="space-y-4 xl:col-span-7"
                >
                    {/* Studio Navigation Tabs */}
                    <div className="polaris-card flex flex-wrap items-center gap-1 p-1.5">
                        <button
                            type="button"
                            onClick={() => setActiveTab('fields')}
                            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition ${
                                activeTab === 'fields'
                                    ? 'bg-[#102D84] text-white'
                                    : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <ClipboardList className="h-3.5 w-3.5" />
                            1. Fields &amp; Content
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('lifecycle')}
                            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition ${
                                activeTab === 'lifecycle'
                                    ? 'bg-[#102D84] text-white'
                                    : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            2. CRM Routing &amp; Deals
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('settings')}
                            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition ${
                                activeTab === 'settings'
                                    ? 'bg-[#102D84] text-white'
                                    : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <Settings2 className="h-3.5 w-3.5" />
                            3. Branding &amp; Submission
                        </button>
                    </div>

                    {activeTab === 'fields' && (
                        <div className="space-y-4">
                            {/* Form Identity & Copy */}
                            <div className="polaris-card space-y-4 p-5">
                                <h2 className="text-[14px] font-bold text-[var(--crm-text)]">
                                    Form Identity &amp; Header Copy
                                </h2>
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
                                            <p className="mt-1 text-xs text-rose-600">
                                                {pageErrors.name}
                                            </p>
                                        )}
                                    </div>
                                    <div>
                                        <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                            Public URL Slug
                                        </label>
                                        <div className="flex items-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)]">
                                            <span className="border-r border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-2 text-xs text-[var(--crm-text-muted)]">
                                                /f/
                                            </span>
                                            <input
                                                type="text"
                                                value={slug}
                                                onChange={(e) => setSlug(e.target.value)}
                                                placeholder={effectiveSlug}
                                                className="w-full bg-transparent px-2.5 py-2 text-sm text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:outline-none"
                                            />
                                        </div>
                                        {pageErrors.slug && (
                                            <p className="mt-1 text-xs text-rose-600">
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
                                        placeholder="e.g. Book a Tailored ModrixCRM Walkthrough"
                                        className={inputCls}
                                    />
                                    {pageErrors.headline && (
                                        <p className="mt-1 text-xs text-rose-600">
                                            {pageErrors.headline}
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                        Description / Instructions
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                        placeholder="Brief instructions shown on the public form..."
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            {/* Form Fields Builder */}
                            <div className="polaris-card space-y-4 p-5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <h2 className="text-[14px] font-bold text-[var(--crm-text)]">
                                            Form Fields ({fields.length})
                                        </h2>
                                        <p className="text-[12px] text-[var(--crm-text-muted)]">
                                            Reorder, customize validation, or insert CRM &amp; custom fields.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={addField}
                                        className="inline-flex items-center gap-1 rounded-lg bg-[#102D84] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Add Field
                                    </button>
                                </div>

                                {/* Quick-Add Presets & Custom Fields */}
                                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3">
                                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        Quick-Add CRM Fields
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {PRESET_FIELDS.map((preset) => {
                                            const exists = fields.some(
                                                (f) => f.key === preset.field.key,
                                            );
                                            return (
                                                <button
                                                    key={preset.field.key}
                                                    type="button"
                                                    disabled={exists}
                                                    onClick={() =>
                                                        addPresetOrCustomField(preset.field)
                                                    }
                                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11.5px] font-medium text-[var(--crm-text)] transition hover:border-[#102D84] disabled:opacity-40"
                                                >
                                                    <Plus className="h-3 w-3" />
                                                    {preset.label}
                                                </button>
                                            );
                                        })}
                                        {customFields.map((cf) => {
                                            const exists = fields.some((f) => f.key === cf.key);
                                            return (
                                                <button
                                                    key={cf.id}
                                                    type="button"
                                                    disabled={exists}
                                                    onClick={() =>
                                                        addPresetOrCustomField({
                                                            key: cf.key,
                                                            label: cf.name,
                                                            type: mapCustomFieldType(cf.field_type),
                                                            required: Boolean(cf.required),
                                                            options: cf.options ?? undefined,
                                                        })
                                                    }
                                                    className="inline-flex items-center gap-1 rounded-md border border-[#C7DAFC] bg-[#E8F0FE] px-2 py-1 text-[11.5px] font-medium text-[#1E40AF] transition hover:opacity-90 disabled:opacity-40"
                                                >
                                                    <Plus className="h-3 w-3" />
                                                    {cf.name} ({cf.entity_type})
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="space-y-2.5">
                                    {fields.map((field, idx) => (
                                        <div
                                            key={`${idx}-${field.key}`}
                                            className="space-y-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3.5"
                                        >
                                            <div className="grid gap-2.5 sm:grid-cols-12">
                                                <div className="sm:col-span-4">
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                        Field Label
                                                    </label>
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
                                                        className={inputCls}
                                                    />
                                                </div>
                                                <div className="sm:col-span-3">
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                        Field Key
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={field.key}
                                                        onChange={(e) =>
                                                            updateField(idx, {
                                                                key: e.target.value,
                                                            })
                                                        }
                                                        placeholder="field_key"
                                                        className={`${inputCls} font-mono text-xs`}
                                                    />
                                                </div>
                                                <div className="sm:col-span-3">
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                        Input Type
                                                    </label>
                                                    <select
                                                        value={field.type}
                                                        onChange={(e) =>
                                                            updateField(idx, {
                                                                type: e.target
                                                                    .value as LeadFormFieldType,
                                                            })
                                                        }
                                                        className={inputCls}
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
                                                <div className="flex items-end justify-end gap-1 sm:col-span-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => moveField(idx, -1)}
                                                        disabled={idx === 0}
                                                        className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] disabled:opacity-30"
                                                        title="Move up"
                                                    >
                                                        <ArrowUp className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => moveField(idx, 1)}
                                                        disabled={idx === fields.length - 1}
                                                        className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] disabled:opacity-30"
                                                        title="Move down"
                                                    >
                                                        <ArrowDown className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => removeField(idx)}
                                                        disabled={fields.length <= 1}
                                                        className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-rose-500/10 hover:text-rose-600 disabled:opacity-30"
                                                        title="Remove field"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <input
                                                    type="text"
                                                    value={field.placeholder ?? ''}
                                                    onChange={(e) =>
                                                        updateField(idx, {
                                                            placeholder: e.target.value,
                                                        })
                                                    }
                                                    placeholder="Placeholder text (optional)"
                                                    className="min-w-[200px] flex-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                                />
                                                <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--crm-text)]">
                                                    <input
                                                        type="checkbox"
                                                        checked={field.required}
                                                        onChange={(e) =>
                                                            updateField(idx, {
                                                                required: e.target.checked,
                                                            })
                                                        }
                                                        className="rounded border-[var(--crm-border-strong)]"
                                                    />
                                                    Required field
                                                </label>
                                            </div>

                                            {field.type === 'select' && (
                                                <div>
                                                    <input
                                                        type="text"
                                                        value={(field.options ?? []).join(', ')}
                                                        onChange={(e) =>
                                                            updateField(idx, {
                                                                options: e.target.value
                                                                    .split(',')
                                                                    .map((s) => s.trim()),
                                                            })
                                                        }
                                                        placeholder="Dropdown options (comma-separated, e.g. Starter, Pro, Enterprise)"
                                                        className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'lifecycle' && (
                        <div className="polaris-card space-y-5 p-5">
                            <div>
                                <h2 className="text-[14px] font-bold text-[var(--crm-text)]">
                                    CRM Lifecycle &amp; Deal Automation
                                </h2>
                                <p className="text-[12px] text-[var(--crm-text-muted)]">
                                    Control how incoming submissions create Contacts, route to owners, and generate pipeline Deals.
                                </p>
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                        Default Lead Status
                                    </label>
                                    <select
                                        value={defaultLeadStatus}
                                        onChange={(e) =>
                                            setDefaultLeadStatus(e.target.value as LeadStatus)
                                        }
                                        className={inputCls}
                                    >
                                        <option value="new">New</option>
                                        <option value="contacted">Contacted</option>
                                        <option value="qualified">Qualified</option>
                                        <option value="customer">Customer</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                        Assign Leads To
                                    </label>
                                    <select
                                        value={assignToId}
                                        onChange={(e) => setAssignToId(e.target.value)}
                                        className={inputCls}
                                    >
                                        <option value="">Unassigned</option>
                                        {members.map((m) => (
                                            <option key={m.id} value={String(m.id)}>
                                                {m.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="space-y-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-4">
                                <label className="flex items-center gap-2.5 text-sm font-semibold text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        checked={createDeal}
                                        onChange={(e) => setCreateDeal(e.target.checked)}
                                        className="rounded border-[var(--crm-border-strong)]"
                                    />
                                    Automatically create a Deal on submission
                                </label>

                                {createDeal && (
                                    <div className="pl-6">
                                        <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                            Initial Deal Stage
                                        </label>
                                        <select
                                            value={defaultDealStage}
                                            onChange={(e) =>
                                                setDefaultDealStage(e.target.value as DealStage)
                                            }
                                            className={inputCls}
                                        >
                                            <option value="lead">Lead</option>
                                            <option value="qualified">Qualified</option>
                                            <option value="proposal">Proposal</option>
                                            <option value="negotiation">Negotiation</option>
                                            <option value="won">Won</option>
                                        </select>
                                    </div>
                                )}
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                    Auto-Tags (comma-separated)
                                </label>
                                <input
                                    type="text"
                                    value={autoTagsRaw}
                                    onChange={(e) => setAutoTagsRaw(e.target.value)}
                                    placeholder="e.g. inbound, demo-request, q4-campaign"
                                    className={inputCls}
                                />
                            </div>

                            <label className="flex items-center gap-2.5 text-sm font-medium text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={active}
                                    onChange={(e) => setActive(e.target.checked)}
                                    className="rounded border-[var(--crm-border-strong)]"
                                />
                                Form Active (accepting public submissions)
                            </label>
                        </div>
                    )}

                    {activeTab === 'settings' && (
                        <div className="polaris-card space-y-5 p-5">
                            <div>
                                <h2 className="text-[14px] font-bold text-[var(--crm-text)]">
                                    Submission Experience, Branding &amp; Notifications
                                </h2>
                                <p className="text-[12px] text-[var(--crm-text-muted)]">
                                    Choose a design template, customize branding, button copy, thank-you state, and alerts.
                                </p>
                            </div>

                            <div>
                                <label className="mb-2 block text-xs font-medium text-[var(--crm-text)]">
                                    Design Template
                                </label>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    {LEAD_FORM_DESIGN_TEMPLATES.map((tpl) => {
                                        const selected = designTemplate === tpl.id;
                                        return (
                                            <button
                                                key={tpl.id}
                                                type="button"
                                                onClick={() => setDesignTemplate(tpl.id)}
                                                className={`group flex flex-col rounded-xl border p-3 text-left transition ${
                                                    selected
                                                        ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/5 ring-1 ring-[var(--crm-accent)]'
                                                        : 'border-[var(--crm-border)] bg-[var(--crm-surface)] hover:border-[var(--crm-border-strong)]'
                                                }`}
                                            >
                                                <div className="mb-2.5 w-full">
                                                    <LeadFormTemplateThumbnail
                                                        designTemplate={tpl.id}
                                                        themeColor={themeColor}
                                                        headline={headline || name || tpl.name}
                                                        submitLabel={submitButtonText || 'Submit'}
                                                        compact
                                                    />
                                                </div>
                                                <div className="flex items-center justify-between gap-1">
                                                    <span className="text-xs font-semibold text-[var(--crm-text)]">
                                                        {tpl.name}
                                                    </span>
                                                    {selected && (
                                                        <Check className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                    )}
                                                </div>
                                                <span className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                                                    {tpl.description}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                    Hero / Eyebrow Badge (optional)
                                </label>
                                <input
                                    type="text"
                                    value={heroBadge}
                                    onChange={(e) => setHeroBadge(e.target.value)}
                                    placeholder="e.g. Early Access, Free Consultation, Enterprise"
                                    className={inputCls}
                                />
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                        Submit Button Text
                                    </label>
                                    <input
                                        type="text"
                                        value={submitButtonText}
                                        onChange={(e) => setSubmitButtonText(e.target.value)}
                                        placeholder="Submit Request"
                                        className={inputCls}
                                    />
                                </div>

                                <div>
                                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--crm-text)]">
                                        <Palette className="h-3.5 w-3.5" />
                                        Brand Accent Color
                                    </label>
                                    <div className="flex items-center gap-2">
                                        {THEME_SWATCHES.map((hex) => (
                                            <button
                                                key={hex}
                                                type="button"
                                                onClick={() => setThemeColor(hex)}
                                                className={`h-7 w-7 rounded-full border-2 transition ${
                                                    themeColor === hex
                                                        ? 'scale-110 border-slate-900 dark:border-white'
                                                        : 'border-transparent'
                                                }`}
                                                style={{ backgroundColor: hex }}
                                                title={hex}
                                            />
                                        ))}
                                        <input
                                            type="text"
                                            value={themeColor}
                                            onChange={(e) => setThemeColor(e.target.value)}
                                            className="w-24 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 font-mono text-xs text-[var(--crm-text)]"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                    Thank-You / Success Message
                                </label>
                                <textarea
                                    rows={3}
                                    value={successMessage}
                                    onChange={(e) => setSuccessMessage(e.target.value)}
                                    placeholder="Thank you! Your submission has been received."
                                    className={inputCls}
                                />
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                    Post-Submission Redirect URL (optional)
                                </label>
                                <input
                                    type="url"
                                    value={redirectUrl}
                                    onChange={(e) => setRedirectUrl(e.target.value)}
                                    placeholder="https://yoursite.com/thank-you"
                                    className={inputCls}
                                />
                            </div>

                            <div className="space-y-2.5 border-t border-[var(--crm-border)] pt-4">
                                <label className="flex items-center gap-2.5 text-sm text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        checked={notifyAssignee}
                                        onChange={(e) => setNotifyAssignee(e.target.checked)}
                                        className="rounded border-[var(--crm-border-strong)]"
                                    />
                                    <Bell className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                    Send instant in-app notification to assigned owner on submission
                                </label>
                                <label className="flex items-center gap-2.5 text-sm text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        checked={showPoweredBy}
                                        onChange={(e) => setShowPoweredBy(e.target.checked)}
                                        className="rounded border-[var(--crm-border-strong)]"
                                    />
                                    Show &ldquo;Powered by ModrixCRM&rdquo; footer badge
                                </label>
                            </div>
                        </div>
                    )}
                </form>

                {/* Right Column: Live Interactive Preview & Embed */}
                <div className="space-y-4 xl:col-span-5">
                    <div className="polaris-card sticky top-4 overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-4 py-2.5">
                            <div className="flex items-center gap-2">
                                <span className="text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Live Public Preview
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setShowGallery(true)}
                                    className="inline-flex items-center gap-1 rounded-full border border-[#102D84]/25 bg-[#EEF4FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#102D84] transition hover:bg-[#102D84] hover:text-white"
                                >
                                    <Palette className="h-3 w-3" />
                                    Change Template
                                </button>
                            </div>
                            <div className="inline-flex rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                                <button
                                    type="button"
                                    onClick={() => setPreviewDevice('desktop')}
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${
                                        previewDevice === 'desktop'
                                            ? 'bg-[#102D84] text-white'
                                            : 'text-[var(--crm-text-muted)]'
                                    }`}
                                >
                                    <Monitor className="h-3 w-3" />
                                    Desktop
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPreviewDevice('mobile')}
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${
                                        previewDevice === 'mobile'
                                            ? 'bg-[#102D84] text-white'
                                            : 'text-[var(--crm-text-muted)]'
                                    }`}
                                >
                                    <Smartphone className="h-3 w-3" />
                                    Mobile
                                </button>
                            </div>
                        </div>

                        <div
                            className={`flex justify-center p-5 transition-colors ${
                                designTemplate === 'dark_modern' ||
                                designTemplate === 'dark_meeting'
                                    ? 'bg-[#0B1120]'
                                    : designTemplate === 'minimal_clean'
                                      ? 'bg-white dark:bg-slate-950'
                                      : 'bg-[#F1F1F1] dark:bg-slate-900/60'
                            }`}
                            style={
                                designTemplate === 'gradient_glass'
                                    ? {
                                          background: `linear-gradient(135deg, ${themeColor} 0%, #0F172A 100%)`,
                                      }
                                    : undefined
                            }
                        >
                            <LeadFormLiveTemplatePreview
                                name={name}
                                headline={headline}
                                description={description}
                                fields={fields}
                                designTemplate={designTemplate}
                                templateKey={templateKey || undefined}
                                themeColor={themeColor}
                                heroBadge={heroBadge}
                                submitButtonText={submitButtonText}
                                showPoweredBy={showPoweredBy}
                                previewDevice={previewDevice}
                                scale="full"
                            />
                        </div>

                        {/* Embed & Public URL Footer */}
                        <div className="space-y-2 border-t border-[var(--crm-border)] p-4">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-[var(--crm-text-muted)]">
                                    Public URL:
                                </span>
                                <code className="font-semibold text-[#102D84]">
                                    /f/{effectiveSlug}
                                </code>
                            </div>
                            <div className="flex items-center justify-between pt-1">
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--crm-text-muted)]">
                                    <Code2 className="h-3.5 w-3.5" />
                                    Embed Snippet
                                </span>
                                <button
                                    type="button"
                                    onClick={copyEmbed}
                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] px-2 py-1 text-[11px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    {copiedEmbed ? (
                                        <>
                                            <Check className="h-3 w-3 text-emerald-600" />
                                            Copied
                                        </>
                                    ) : (
                                        <>
                                            <Copy className="h-3 w-3" />
                                            Copy Embed
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                        {/* Visual Thumbnail Design Banner */}
                        <div className="border-t border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 px-4 py-3">
                            <div className="mb-1.5 flex items-center justify-between text-[11px]">
                                <span className="font-semibold text-[var(--crm-text-muted)]">
                                    Card Thumbnail Preview
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setShowGallery(true)}
                                    className="font-semibold text-[#102D84] hover:underline"
                                >
                                    Change Template &rarr;
                                </button>
                            </div>
                            <LeadFormLiveTemplatePreview
                                name={name}
                                headline={headline}
                                description={description}
                                fields={fields}
                                designTemplate={designTemplate}
                                templateKey={templateKey || undefined}
                                themeColor={themeColor}
                                heroBadge={heroBadge}
                                submitButtonText={submitButtonText}
                                showPoweredBy={showPoweredBy}
                                scale="thumbnail"
                            />
                        </div>
                    </div>
                </div>
            </div>
            )}
        </AppLayout>
    );
}
