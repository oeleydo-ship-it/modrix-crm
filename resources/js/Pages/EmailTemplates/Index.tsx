import React, { useMemo, useRef, useState } from 'react';
import { router, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Copy,
    Edit2,
    Eye,
    Mail,
    Plus,
    Search,
    Sparkles,
    Trash2,
    Wand2,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { PageProps } from '@/types';
import type { EmailTemplate } from '@/types/reports';

interface EmailTemplatesPageProps {
    templates: EmailTemplate[];
    categories: string[];
    filters: {
        category: string;
        search: string;
    };
}

const MERGE_FIELDS = [
    { token: '{{contact.name}}', sample: 'Elena Rostova' },
    { token: '{{company.name}}', sample: 'Vanguard Cloud Systems' },
    { token: '{{deal.title}}', sample: 'Vanguard Enterprise Rollout' },
    { token: '{{user.name}}', sample: 'Alex Rivera' },
];

const CATEGORY_LABELS: Record<string, string> = {
    general: 'General',
    outreach: 'Outreach',
    follow_up: 'Follow-Up',
    proposal: 'Proposal',
    onboarding: 'Onboarding',
    renewal: 'Renewal',
};

function renderSamplePreview(text: string): string {
    return text
        .replace(/\{\{\s*contact\.name\s*\}\}/gi, 'Elena Rostova')
        .replace(/\{\{\s*company\.name\s*\}\}/gi, 'Vanguard Cloud Systems')
        .replace(/\{\{\s*deal\.title\s*\}\}/gi, 'Vanguard Enterprise Rollout')
        .replace(/\{\{\s*user\.name\s*\}\}/gi, 'Alex Rivera');
}

export default function EmailTemplatesIndex({
    templates,
    categories,
    filters,
}: EmailTemplatesPageProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [search, setSearch] = useState(filters.search || '');
    const [activeCategory, setActiveCategory] = useState(
        filters.category || '',
    );
    const [modalOpen, setModalOpen] = useState(false);
    const [editingTemplate, setEditingTemplate] =
        useState<EmailTemplate | null>(null);
    const [previewMode, setPreviewMode] = useState(false);

    // AI Improve state
    const [tone, setTone] = useState<
        'professional' | 'friendly' | 'concise' | 'persuasive'
    >('professional');
    const [aiLoading, setAiLoading] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);
    const [previousBody, setPreviousBody] = useState<string | null>(null);
    const [copiedId, setCopiedId] = useState<number | null>(null);

    const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

    const form = useForm({
        name: '',
        category: 'general',
        subject: '',
        body: '',
    });

    const filteredTemplates = useMemo(() => {
        const q = search.trim().toLowerCase();
        return templates.filter((tpl) => {
            if (activeCategory && tpl.category !== activeCategory) return false;
            if (!q) return true;
            return (
                tpl.name.toLowerCase().includes(q) ||
                tpl.subject.toLowerCase().includes(q) ||
                tpl.body.toLowerCase().includes(q)
            );
        });
    }, [templates, search, activeCategory]);

    const openCreateModal = () => {
        setEditingTemplate(null);
        setPreviewMode(false);
        setAiError(null);
        setPreviousBody(null);
        form.reset();
        form.clearErrors();
        setModalOpen(true);
    };

    const openEditModal = (tpl: EmailTemplate) => {
        setEditingTemplate(tpl);
        setPreviewMode(false);
        setAiError(null);
        setPreviousBody(null);
        form.setData({
            name: tpl.name,
            category: tpl.category || 'general',
            subject: tpl.subject,
            body: tpl.body,
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const insertMergeField = (token: string) => {
        const el = bodyTextareaRef.current;
        if (!el) {
            form.setData('body', `${form.data.body}${token}`);
            return;
        }
        const start = el.selectionStart ?? form.data.body.length;
        const end = el.selectionEnd ?? form.data.body.length;
        const next =
            form.data.body.slice(0, start) + token + form.data.body.slice(end);
        form.setData('body', next);
        requestAnimationFrame(() => {
            el.focus();
            el.setSelectionRange(start + token.length, start + token.length);
        });
    };

    const handleAiImprove = async () => {
        if (!form.data.body.trim() || aiLoading) return;
        setAiLoading(true);
        setAiError(null);

        try {
            const response = await axios.post<{
                improved_body: string;
            }>('/email-templates/ai-improve', {
                subject: form.data.subject,
                body: form.data.body,
                tone,
            });
            setPreviousBody(form.data.body);
            form.setData('body', response.data.improved_body);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setAiError(
                    err.response?.data?.message ||
                        'Could not improve template with AI.',
                );
            } else {
                setAiError('Unexpected AI error.');
            }
        } finally {
            setAiLoading(false);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editingTemplate) {
            form.put(`/email-templates/${editingTemplate.id}`, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        } else {
            form.post('/email-templates', {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        }
    };

    const handleDelete = (tpl: EmailTemplate) => {
        if (!confirm(`Delete template "${tpl.name}"?`)) return;
        router.delete(`/email-templates/${tpl.id}`, {
            preserveScroll: true,
        });
    };

    const handleCopy = async (tpl: EmailTemplate) => {
        await navigator.clipboard.writeText(
            `Subject: ${tpl.subject}\n\n${tpl.body}`,
        );
        setCopiedId(tpl.id);
        setTimeout(() => setCopiedId(null), 1800);
    };

    return (
        <AppLayout
            title="Email Templates"
            subtitle="Reusable outreach & follow-up templates with dynamic merge fields and AI copy refinement"
            headerIcon={
                <Mail className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                canMutate ? (
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Plus className="h-4 w-4" />
                        New Template
                    </button>
                ) : null
            }
        >
            <div className="space-y-5">
                {/* Search & Category Filters */}
                <div className="polaris-card flex flex-wrap items-center justify-between gap-3 p-3.5">
                    <div className="relative min-w-[220px] flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search templates by name, subject, or body..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-9 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setActiveCategory('')}
                            className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
                                activeCategory === ''
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                            }`}
                        >
                            All
                        </button>
                        {categories.map((cat) => (
                            <button
                                key={cat}
                                type="button"
                                onClick={() => setActiveCategory(cat)}
                                className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
                                    activeCategory === cat
                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                        : 'border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                }`}
                            >
                                {CATEGORY_LABELS[cat] ?? cat}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Merge Fields Reference Banner */}
                <div className="polaris-card flex flex-wrap items-center gap-2 px-4 py-2.5 text-[13px] text-[var(--crm-text-muted)]">
                    <span className="font-medium text-[var(--crm-text)]">
                        Supported Merge Fields:
                    </span>
                    {MERGE_FIELDS.map((mf) => (
                        <code
                            key={mf.token}
                            className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 font-mono text-xs font-medium text-[var(--crm-accent)]"
                        >
                            {mf.token}
                        </code>
                    ))}
                </div>

                {/* Templates Grid */}
                <div className="grid gap-4 md:grid-cols-2">
                    {filteredTemplates.map((tpl) => (
                        <div
                            key={tpl.id}
                            className="polaris-card flex flex-col justify-between p-5 transition hover:border-[var(--crm-border-strong)]"
                        >
                            <div>
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <Mail className="h-4 w-4 text-[var(--crm-accent)]" />
                                            <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                                {tpl.name}
                                            </h3>
                                        </div>
                                        <p className="mt-1 text-[13px] font-medium text-[var(--crm-text-muted)]">
                                            Subject:{' '}
                                            <span className="text-[var(--crm-text)]">
                                                {tpl.subject}
                                            </span>
                                        </p>
                                    </div>
                                    <Badge variant="indigo">
                                        {CATEGORY_LABELS[tpl.category] ??
                                            tpl.category}
                                    </Badge>
                                </div>

                                <pre className="mt-3 max-h-32 overflow-hidden whitespace-pre-wrap rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3 font-sans text-[14px] leading-relaxed text-[var(--crm-text)]">
                                    {tpl.body}
                                </pre>
                            </div>

                            <div className="mt-4 flex items-center justify-between border-t border-[var(--crm-border)] pt-3 text-xs text-[var(--crm-text-muted)]">
                                <span>
                                    {tpl.creator
                                        ? `By ${tpl.creator.name}`
                                        : 'Workspace template'}
                                </span>

                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => handleCopy(tpl)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        <Copy className="h-3 w-3" />
                                        {copiedId === tpl.id
                                            ? 'Copied'
                                            : 'Copy'}
                                    </button>
                                    {canMutate && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    openEditModal(tpl)
                                                }
                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <Edit2 className="h-3 w-3" />
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleDelete(tpl)
                                                }
                                                className="inline-flex items-center gap-1 rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-2.5 py-1 text-[11px] font-medium text-[#8E1F0B] hover:opacity-85 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                                            >
                                                <Trash2 className="h-3 w-3" />
                                                Delete
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                {filteredTemplates.length === 0 && (
                    <div className="polaris-card border-dashed p-10 text-center">
                        <Mail className="mx-auto h-8 w-8 text-[var(--crm-text-muted)]" />
                        <p className="mt-2 text-sm font-medium text-[var(--crm-text)]">
                            No email templates found
                        </p>
                        <p className="mt-1 text-xs text-[var(--crm-text-muted)]">
                            Create a reusable template with merge fields to send
                            personalized emails from contact profiles.
                        </p>
                    </div>
                )}
            </div>

            {/* Create / Edit Template Modal */}
            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={
                    editingTemplate
                        ? 'Edit Email Template'
                        : 'Create Email Template'
                }
                subtitle="Use merge tags like {{contact.name}} and {{company.name}} for dynamic personalization"
                maxWidth="2xl"
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Template Name
                            </label>
                            <input
                                type="text"
                                required
                                value={form.data.name}
                                onChange={(e) =>
                                    form.setData('name', e.target.value)
                                }
                                placeholder="e.g. Executive Follow-Up"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            />
                            {form.errors.name && (
                                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                                    {form.errors.name}
                                </p>
                            )}
                        </div>

                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Category
                            </label>
                            <select
                                value={form.data.category}
                                onChange={(e) =>
                                    form.setData('category', e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                {categories.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {CATEGORY_LABELS[cat] ?? cat}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                            Subject Line
                        </label>
                        <input
                            type="text"
                            required
                            value={form.data.subject}
                            onChange={(e) =>
                                form.setData('subject', e.target.value)
                            }
                            placeholder="e.g. Next steps on {{deal.title}} for {{company.name}}"
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                        {form.errors.subject && (
                            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                                {form.errors.subject}
                            </p>
                        )}
                    </div>

                    <div>
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                            <label className="text-xs font-medium text-[var(--crm-text)]">
                                Email Body
                            </label>
                            <div className="flex flex-wrap items-center gap-1.5">
                                {MERGE_FIELDS.map((mf) => (
                                    <button
                                        key={mf.token}
                                        type="button"
                                        onClick={() =>
                                            insertMergeField(mf.token)
                                        }
                                        className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--crm-accent)] transition hover:border-[var(--crm-accent)]"
                                    >
                                        + {mf.token}
                                    </button>
                                ))}
                                <button
                                    type="button"
                                    onClick={() =>
                                        setPreviewMode((prev) => !prev)
                                    }
                                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                                        previewMode
                                            ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/10 text-[var(--crm-accent)]'
                                            : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                    }`}
                                >
                                    <Eye className="h-3 w-3" />
                                    {previewMode ? 'Edit' : 'Preview'}
                                </button>
                            </div>
                        </div>

                        {previewMode ? (
                            <div className="space-y-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-4">
                                <p className="border-b border-[var(--crm-border)] pb-2 text-xs font-semibold text-[var(--crm-accent)]">
                                    Subject:{' '}
                                    {renderSamplePreview(form.data.subject)}
                                </p>
                                <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[var(--crm-text)]">
                                    {renderSamplePreview(form.data.body)}
                                </pre>
                            </div>
                        ) : (
                            <textarea
                                ref={bodyTextareaRef}
                                rows={8}
                                required
                                value={form.data.body}
                                onChange={(e) =>
                                    form.setData('body', e.target.value)
                                }
                                placeholder="Hi {{contact.name}},..."
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2.5 text-sm leading-relaxed text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            />
                        )}
                        {form.errors.body && (
                            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                                {form.errors.body}
                            </p>
                        )}
                    </div>

                    {/* AI Improve Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3">
                        <div className="flex items-center gap-2 text-xs text-[var(--crm-text)]">
                            <Sparkles className="h-4 w-4 text-[var(--crm-accent)]" />
                            <span className="font-medium">
                                AI Copy Assistant
                            </span>
                            <select
                                value={tone}
                                onChange={(e) =>
                                    setTone(
                                        e.target.value as
                                            | 'professional'
                                            | 'friendly'
                                            | 'concise'
                                            | 'persuasive',
                                    )
                                }
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-xs text-[var(--crm-text)] focus:outline-none"
                            >
                                <option value="professional">
                                    Professional
                                </option>
                                <option value="friendly">Friendly</option>
                                <option value="concise">Concise</option>
                                <option value="persuasive">Persuasive</option>
                            </select>
                        </div>

                        <div className="flex items-center gap-2">
                            {previousBody !== null && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        form.setData('body', previousBody);
                                        setPreviousBody(null);
                                    }}
                                    className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    Undo AI
                                </button>
                            )}
                            <button
                                type="button"
                                disabled={aiLoading || !form.data.body.trim()}
                                onClick={handleAiImprove}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                            >
                                <Wand2 className="h-3.5 w-3.5" />
                                {aiLoading ? 'Improving...' : 'AI Improve'}
                            </button>
                        </div>
                    </div>

                    {aiError && (
                        <p className="text-xs text-rose-600 dark:text-rose-400">
                            {aiError}
                        </p>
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
                            disabled={form.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {editingTemplate
                                ? 'Save Template'
                                : 'Create Template'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
