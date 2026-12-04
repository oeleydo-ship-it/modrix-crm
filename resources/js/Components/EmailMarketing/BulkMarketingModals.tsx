import React, { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import { FolderPlus, Mail, Plus, Send, Sparkles, Tag, Users } from 'lucide-react';
import Modal from '@/Components/Modal';
import type { ContactListAudienceType, ContactListRecord } from '@/types/emailMarketing';

export interface EmailTemplateOption {
    id: number;
    name: string;
    subject: string;
    body: string;
    category?: string | null;
}

const MERGE_TAGS = [
    { label: 'Contact Name', tag: '{{contact.name}}' },
    { label: 'Company Name', tag: '{{company.name}}' },
    { label: 'Sender Name', tag: '{{user.name}}' },
    { label: 'Workspace Name', tag: '{{organization.name}}' },
];

const LIST_COLOR_PRESETS = [
    '#008060',
    '#2563EB',
    '#7C3AED',
    '#DB2777',
    '#EA580C',
    '#0F766E',
    '#475569',
];

const inputCls =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelCls = 'mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]';

interface SendMarketingEmailModalProps {
    open: boolean;
    onClose: () => void;
    selectedIds: number[];
    selectedPreview?: Array<{ id: number; name: string; email?: string | null }>;
    contactLists: ContactListRecord[];
    emailTemplates: EmailTemplateOption[];
    defaultListId?: number | '';
    entityLabel?: string;
    onSuccess?: () => void;
}

export function SendMarketingEmailModal({
    open,
    onClose,
    selectedIds,
    selectedPreview = [],
    contactLists,
    emailTemplates,
    defaultListId = '',
    entityLabel = 'recipients',
    onSuccess,
}: SendMarketingEmailModalProps) {
    const [targetMode, setTargetMode] = useState<'selected' | 'list'>(
        selectedIds.length > 0 ? 'selected' : 'list',
    );
    const [contactListId, setContactListId] = useState<string>(
        defaultListId ? String(defaultListId) : contactLists[0] ? String(contactLists[0].id) : '',
    );
    const [templateId, setTemplateId] = useState<string>('');
    const [campaignName, setCampaignName] = useState<string>('');
    const [subject, setSubject] = useState<string>('');
    const [body, setBody] = useState<string>('');
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        setTargetMode(selectedIds.length > 0 ? 'selected' : 'list');
        if (defaultListId) {
            setContactListId(String(defaultListId));
        } else if (!contactListId && contactLists[0]) {
            setContactListId(String(contactLists[0].id));
        }
        setError(null);
    }, [open, selectedIds.length, defaultListId, contactLists]);

    const handleTemplateChange = (id: string) => {
        setTemplateId(id);
        const tpl = emailTemplates.find((t) => String(t.id) === id);
        if (tpl) {
            setSubject(tpl.subject);
            setBody(tpl.body);
            if (!campaignName) {
                setCampaignName(`${tpl.name} Broadcast`);
            }
        }
    };

    const insertMergeTag = (tag: string) => {
        setBody((prev) => (prev ? `${prev}${prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' '}${tag}` : tag));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!subject.trim() || !body.trim()) {
            setError('Please enter both an email subject and message body.');
            return;
        }
        if (targetMode === 'selected' && selectedIds.length === 0) {
            setError(`Please select at least one ${entityLabel} or switch to a Group / List.`);
            return;
        }
        if (targetMode === 'list' && !contactListId) {
            setError('Please choose a contact group or list.');
            return;
        }

        setSending(true);
        setError(null);

        router.post(
            '/email-marketing/quick-send',
            {
                campaign_name: campaignName.trim() || subject.trim(),
                subject: subject.trim(),
                body: body.trim(),
                email_template_id: templateId ? Number(templateId) : null,
                contact_list_id: targetMode === 'list' ? Number(contactListId) : null,
                contact_ids: targetMode === 'selected' ? selectedIds : [],
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setSubject('');
                    setBody('');
                    setCampaignName('');
                    setTemplateId('');
                    onSuccess?.();
                    onClose();
                },
                onError: (errs) => {
                    const first = Object.values(errs)[0];
                    setError(typeof first === 'string' ? first : 'Failed to send marketing email.');
                },
                onFinish: () => setSending(false),
            },
        );
    };

    const selectedList = contactLists.find((l) => String(l.id) === contactListId);

    return (
        <Modal
            open={open}
            onClose={onClose}
            title="Send Marketing Email"
            subtitle="Deliver a tracked campaign message with personalization variables and automatic unsubscribe footer."
            maxWidth="xl"
            footer={
                <div className="flex items-center justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={sending}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-2 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        form="quick-send-marketing-form"
                        disabled={sending}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-95 disabled:opacity-60"
                    >
                        <Send className="h-3.5 w-3.5" />
                        {sending ? 'Sending...' : 'Send Marketing Email'}
                    </button>
                </div>
            }
        >
            <form id="quick-send-marketing-form" onSubmit={handleSubmit} className="space-y-4">
                {error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                        {error}
                    </div>
                )}

                {/* Audience Target Switch */}
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3">
                    <div className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                        Target Audience
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={() => setTargetMode('selected')}
                            disabled={selectedIds.length === 0}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium transition ${
                                targetMode === 'selected'
                                    ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] disabled:opacity-50'
                            }`}
                        >
                            <Users className="h-3.5 w-3.5" />
                            Selected {entityLabel} ({selectedIds.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setTargetMode('list')}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium transition ${
                                targetMode === 'list'
                                    ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)]'
                            }`}
                        >
                            <Tag className="h-3.5 w-3.5" />
                            Contact Group / List
                        </button>
                    </div>

                    {targetMode === 'selected' && selectedPreview.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {selectedPreview.slice(0, 6).map((c) => (
                                <span
                                    key={c.id}
                                    className="inline-flex items-center gap-1 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] text-[var(--crm-text)]"
                                >
                                    {c.name}
                                    {c.email ? (
                                        <span className="text-[var(--crm-text-muted)]">
                                            ({c.email})
                                        </span>
                                    ) : null}
                                </span>
                            ))}
                            {selectedIds.length > 6 && (
                                <span className="inline-flex items-center rounded-full bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text-muted)]">
                                    +{selectedIds.length - 6} more
                                </span>
                            )}
                        </div>
                    )}

                    {targetMode === 'list' && (
                        <div className="mt-2.5">
                            <select
                                value={contactListId}
                                onChange={(e) => setContactListId(e.target.value)}
                                className={inputCls}
                            >
                                <option value="">Choose a contact group or list...</option>
                                {contactLists.map((list) => (
                                    <option key={list.id} value={list.id}>
                                        {list.name} ({list.subscribed_contacts_count ?? list.contacts_count ?? 0}{' '}
                                        subscribed)
                                    </option>
                                ))}
                            </select>
                            {selectedList?.description && (
                                <p className="mt-1 text-[11px] text-[var(--crm-text-muted)]">
                                    {selectedList.description}
                                </p>
                            )}
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                        <label className={labelCls}>Campaign Label (internal)</label>
                        <input
                            type="text"
                            value={campaignName}
                            onChange={(e) => setCampaignName(e.target.value)}
                            placeholder="e.g. Q4 Product Launch"
                            className={inputCls}
                        />
                    </div>
                    <div>
                        <label className={labelCls}>Load Email Template (optional)</label>
                        <select
                            value={templateId}
                            onChange={(e) => handleTemplateChange(e.target.value)}
                            className={inputCls}
                        >
                            <option value="">Start from blank message...</option>
                            {emailTemplates.map((tpl) => (
                                <option key={tpl.id} value={tpl.id}>
                                    {tpl.name}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                <div>
                    <label className={labelCls}>Email Subject *</label>
                    <input
                        type="text"
                        required
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="e.g. {{contact.name}}, exclusive update from {{organization.name}}"
                        className={inputCls}
                    />
                </div>

                <div>
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                        <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                            Email Message *
                        </label>
                        <div className="flex flex-wrap items-center gap-1">
                            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--crm-text-muted)]">
                                <Sparkles className="h-3 w-3" />
                                Insert variable:
                            </span>
                            {MERGE_TAGS.map((item) => (
                                <button
                                    key={item.tag}
                                    type="button"
                                    onClick={() => insertMergeTag(item.tag)}
                                    className="rounded border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                >
                                    {item.label}
                                </button>
                            ))}
                        </div>
                    </div>
                    <textarea
                        required
                        rows={7}
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        placeholder="Hi {{contact.name}},&#10;&#10;We wanted to share our latest update with the team at {{company.name}}..."
                        className={inputCls}
                    />
                    <p className="mt-1 text-[11px] text-[var(--crm-text-muted)]">
                        Unsubscribed recipients are automatically skipped, and every delivery includes open tracking & a 1-click unsubscribe footer.
                    </p>
                </div>
            </form>
        </Modal>
    );
}

interface AssignContactGroupModalProps {
    open: boolean;
    onClose: () => void;
    selectedIds: number[];
    contactLists: ContactListRecord[];
    defaultAudienceType?: ContactListAudienceType;
    onSuccess?: () => void;
}

export function AssignContactGroupModal({
    open,
    onClose,
    selectedIds,
    contactLists,
    defaultAudienceType = 'all',
    onSuccess,
}: AssignContactGroupModalProps) {
    const [mode, setMode] = useState<'existing' | 'create'>(
        contactLists.length > 0 ? 'existing' : 'create',
    );
    const [selectedListId, setSelectedListId] = useState<string>(
        contactLists[0] ? String(contactLists[0].id) : '',
    );
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [color, setColor] = useState(LIST_COLOR_PRESETS[0]);
    const [audienceType, setAudienceType] = useState<ContactListAudienceType>(defaultAudienceType);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        setMode(contactLists.length > 0 ? 'existing' : 'create');
        if (!selectedListId && contactLists[0]) {
            setSelectedListId(String(contactLists[0].id));
        }
        setAudienceType(defaultAudienceType);
        setError(null);
    }, [open, contactLists, defaultAudienceType]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (selectedIds.length === 0) {
            setError('Please select at least one record first.');
            return;
        }

        setSaving(true);
        setError(null);

        if (mode === 'existing') {
            if (!selectedListId) {
                setSaving(false);
                setError('Please choose a group or list.');
                return;
            }
            router.post(
                `/contact-lists/${selectedListId}/members`,
                { contact_ids: selectedIds },
                {
                    preserveScroll: true,
                    onSuccess: () => {
                        onSuccess?.();
                        onClose();
                    },
                    onError: (errs) => {
                        const first = Object.values(errs)[0];
                        setError(typeof first === 'string' ? first : 'Failed to assign group.');
                    },
                    onFinish: () => setSaving(false),
                },
            );
            return;
        }

        if (!name.trim()) {
            setSaving(false);
            setError('Please enter a name for the new contact group.');
            return;
        }

        router.post(
            '/contact-lists',
            {
                name: name.trim(),
                description: description.trim() || null,
                color,
                audience_type: audienceType,
                contact_ids: selectedIds,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setName('');
                    setDescription('');
                    onSuccess?.();
                    onClose();
                },
                onError: (errs) => {
                    const first = Object.values(errs)[0];
                    setError(typeof first === 'string' ? first : 'Failed to create group.');
                },
                onFinish: () => setSaving(false),
            },
        );
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            title="Add to Contact Group / List"
            subtitle={`Organize ${selectedIds.length} selected ${selectedIds.length === 1 ? 'record' : 'records'} into an existing or new marketing list.`}
            maxWidth="md"
            footer={
                <div className="flex items-center justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-2 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        form="assign-contact-group-form"
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-95 disabled:opacity-60"
                    >
                        {mode === 'existing' ? (
                            <FolderPlus className="h-3.5 w-3.5" />
                        ) : (
                            <Plus className="h-3.5 w-3.5" />
                        )}
                        {saving
                            ? 'Saving...'
                            : mode === 'existing'
                              ? 'Add to Group'
                              : 'Create Group & Add'}
                    </button>
                </div>
            }
        >
            <form id="assign-contact-group-form" onSubmit={handleSubmit} className="space-y-4">
                {error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                        {error}
                    </div>
                )}

                <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-1">
                    <button
                        type="button"
                        onClick={() => setMode('existing')}
                        className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
                            mode === 'existing'
                                ? 'bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-sm'
                                : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                        }`}
                    >
                        Existing Group ({contactLists.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setMode('create')}
                        className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
                            mode === 'create'
                                ? 'bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-sm'
                                : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                        }`}
                    >
                        + New Group / List
                    </button>
                </div>

                {mode === 'existing' ? (
                    contactLists.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-[var(--crm-border-strong)] p-4 text-center text-[13px] text-[var(--crm-text-muted)]">
                            No contact groups exist yet. Switch to "+ New Group / List" to create your first group.
                        </div>
                    ) : (
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                            {contactLists.map((list) => {
                                const active = String(list.id) === selectedListId;
                                return (
                                    <label
                                        key={list.id}
                                        className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2.5 transition ${
                                            active
                                                ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)]'
                                                : 'border-[var(--crm-border)] hover:bg-[var(--crm-surface-muted)]'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2.5">
                                            <input
                                                type="radio"
                                                name="contact_list_choice"
                                                value={list.id}
                                                checked={active}
                                                onChange={() => setSelectedListId(String(list.id))}
                                                className="accent-[var(--crm-primary)]"
                                            />
                                            <span
                                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                                style={{ backgroundColor: list.color || '#008060' }}
                                            />
                                            <div>
                                                <div className="text-[13px] font-medium text-[var(--crm-text)]">
                                                    {list.name}
                                                </div>
                                                {list.description && (
                                                    <div className="text-[11px] text-[var(--crm-text-muted)] line-clamp-1">
                                                        {list.description}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        <span className="rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text-muted)]">
                                            {list.contacts_count ?? 0} members
                                        </span>
                                    </label>
                                );
                            })}
                        </div>
                    )
                ) : (
                    <div className="space-y-3">
                        <div>
                            <label className={labelCls}>Group / List Name *</label>
                            <input
                                type="text"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. VIP Customers, Newsletter Subscribers, Q4 Webinar Leads"
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Audience Scope</label>
                            <select
                                value={audienceType}
                                onChange={(e) =>
                                    setAudienceType(e.target.value as ContactListAudienceType)
                                }
                                className={inputCls}
                            >
                                <option value="all">Both Contacts & Leads</option>
                                <option value="contacts">Contacts Only</option>
                                <option value="leads">Leads Only</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Description</label>
                            <textarea
                                rows={2}
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Describe who belongs in this list..."
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Badge Color</label>
                            <div className="flex flex-wrap items-center gap-2">
                                {LIST_COLOR_PRESETS.map((preset) => (
                                    <button
                                        key={preset}
                                        type="button"
                                        onClick={() => setColor(preset)}
                                        className={`h-7 w-7 rounded-full border-2 transition ${
                                            color === preset
                                                ? 'scale-110 border-[var(--crm-text)]'
                                                : 'border-transparent'
                                        }`}
                                        style={{ backgroundColor: preset }}
                                        aria-label={`Select color ${preset}`}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </form>
        </Modal>
    );
}
