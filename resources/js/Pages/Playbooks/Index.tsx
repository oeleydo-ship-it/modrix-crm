import React, { useMemo, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    BookOpen,
    Edit2,
    Eye,
    Layers,
    Loader2,
    Pin,
    PinOff,
    Plus,
    Search,
    Sparkles,
    Trash2,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { PageProps } from '@/types';
import type {
    Playbook,
    PlaybookAiGenerateResponse,
    PlaybookCategory,
    PlaybookFilters,
} from '@/types/extras';

interface PlaybooksIndexProps {
    playbooks: Playbook[];
    filters?: PlaybookFilters;
    categories: PlaybookCategory[];
}

const CATEGORY_META: Record<
    PlaybookCategory,
    { label: string; variant: BadgeVariant }
> = {
    sales: { label: 'Sales', variant: 'emerald' },
    onboarding: { label: 'Onboarding', variant: 'indigo' },
    support: { label: 'Support', variant: 'amber' },
    engineering: { label: 'Engineering', variant: 'sky' },
    general: { label: 'General', variant: 'neutral' },
};

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass = 'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

export default function PlaybooksIndex({
    playbooks: initialPlaybooks = [],
    filters = {},
    categories = ['sales', 'onboarding', 'support', 'engineering', 'general'],
}: PlaybooksIndexProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [playbooks, setPlaybooks] = useState<Playbook[]>(initialPlaybooks);
    React.useEffect(() => {
        setPlaybooks(initialPlaybooks);
    }, [initialPlaybooks]);

    const [search, setSearch] = useState(filters.search ?? '');
    const [categoryFilter, setCategoryFilter] = useState(filters.category ?? '');

    // Reader Modal
    const [readingPlaybook, setReadingPlaybook] = useState<Playbook | null>(null);

    // Create / Edit Modal
    const [editorOpen, setEditorOpen] = useState(false);
    const [editingPlaybook, setEditingPlaybook] = useState<Playbook | null>(null);
    const [title, setTitle] = useState('');
    const [slug, setSlug] = useState('');
    const [category, setCategory] = useState<PlaybookCategory>('sales');
    const [summary, setSummary] = useState('');
    const [content, setContent] = useState('');
    const [pinned, setPinned] = useState(false);
    const [saving, setSaving] = useState(false);

    // AI Generate Modal
    const [aiOpen, setAiOpen] = useState(false);
    const [aiTopic, setAiTopic] = useState('');
    const [aiCategory, setAiCategory] = useState<PlaybookCategory>('sales');
    const [aiContext, setAiContext] = useState('');
    const [aiLoading, setAiLoading] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);

    // Delete Modal
    const [deletingPlaybook, setDeletingPlaybook] = useState<Playbook | null>(null);

    const filteredPlaybooks = useMemo(() => {
        const q = search.trim().toLowerCase();
        return playbooks.filter((pb) => {
            if (categoryFilter && pb.category !== categoryFilter) return false;
            if (q) {
                const hay = [
                    pb.title,
                    pb.summary ?? '',
                    pb.content,
                    pb.category,
                    pb.author?.name ?? '',
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [playbooks, search, categoryFilter]);

    const kpis = useMemo(() => {
        const total = playbooks.length;
        const pinnedCount = playbooks.filter((p) => p.pinned).length;
        const totalViews = playbooks.reduce(
            (acc, p) => acc + Number(p.views_count || 0),
            0,
        );
        const usedCategories = new Set(playbooks.map((p) => p.category)).size;
        return { total, pinnedCount, totalViews, usedCategories };
    }, [playbooks]);

    const applyServerFilters = (nextSearch: string, nextCat: string) => {
        const params: Record<string, string> = {};
        if (nextSearch.trim()) params.search = nextSearch.trim();
        if (nextCat) params.category = nextCat;
        router.get('/playbooks', params, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const openRead = async (pb: Playbook) => {
        setReadingPlaybook(pb);
        try {
            const res = await axios.post<{ id: number; views_count: number }>(
                `/playbooks/${pb.id}/view`,
            );
            setPlaybooks((prev) =>
                prev.map((item) =>
                    item.id === pb.id
                        ? { ...item, views_count: res.data.views_count }
                        : item,
                ),
            );
            setReadingPlaybook((prev) =>
                prev && prev.id === pb.id
                    ? { ...prev, views_count: res.data.views_count }
                    : prev,
            );
        } catch {
            // Keep reader open even if view tracking fails
        }
    };

    const openCreate = () => {
        setEditingPlaybook(null);
        setTitle('');
        setSlug('');
        setCategory('sales');
        setSummary('');
        setContent('');
        setPinned(false);
        setEditorOpen(true);
    };

    const openEdit = (pb: Playbook) => {
        setEditingPlaybook(pb);
        setTitle(pb.title);
        setSlug(pb.slug);
        setCategory(pb.category);
        setSummary(pb.summary ?? '');
        setContent(pb.content);
        setPinned(Boolean(pb.pinned));
        setEditorOpen(true);
    };

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        const payload = {
            title,
            slug: slug.trim() || null,
            category,
            summary: summary.trim() || null,
            content,
            pinned,
        };

        if (editingPlaybook) {
            router.put(`/playbooks/${editingPlaybook.id}`, payload, {
                preserveScroll: true,
                onSuccess: () => setEditorOpen(false),
                onFinish: () => setSaving(false),
            });
        } else {
            router.post('/playbooks', payload, {
                preserveScroll: true,
                onSuccess: () => setEditorOpen(false),
                onFinish: () => setSaving(false),
            });
        }
    };

    const handleTogglePin = (pb: Playbook) => {
        router.patch(
            `/playbooks/${pb.id}/pin`,
            {},
            { preserveScroll: true },
        );
    };

    const handleDelete = () => {
        if (!deletingPlaybook) return;
        router.delete(`/playbooks/${deletingPlaybook.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                if (readingPlaybook?.id === deletingPlaybook.id) {
                    setReadingPlaybook(null);
                }
                setDeletingPlaybook(null);
            },
        });
    };

    const handleAiGenerate = async (e: React.FormEvent) => {
        e.preventDefault();
        setAiLoading(true);
        setAiError(null);
        try {
            const res = await axios.post<PlaybookAiGenerateResponse>(
                '/playbooks/ai-generate',
                {
                    topic: aiTopic,
                    category: aiCategory,
                    context: aiContext || null,
                },
            );
            setAiOpen(false);
            setEditingPlaybook(null);
            setTitle(res.data.title);
            setSlug('');
            setCategory(res.data.category);
            setSummary(res.data.summary);
            setContent(res.data.content);
            setPinned(false);
            setEditorOpen(true);
        } catch (err) {
            if (axios.isAxiosError(err)) {
                setAiError(
                    err.response?.data?.message ||
                        'Failed to generate playbook.',
                );
            } else {
                setAiError('Failed to generate playbook.');
            }
        } finally {
            setAiLoading(false);
        }
    };

    return (
        <AppLayout
            title="Knowledge Base Playbooks"
            subtitle="Standard operating guides, sales battlecards, and AI-authored team playbooks."
            headerIcon={<BookOpen className="h-5 w-5" />}
            headerActions={
                canMutate ? (
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                setAiError(null);
                                setAiOpen(true);
                            }}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Sparkles className="h-4 w-4 text-[var(--crm-accent)]" />
                            AI Generate
                        </button>
                        <button
                            type="button"
                            onClick={openCreate}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 text-[13px] font-medium text-[var(--crm-primary-fg)] transition hover:opacity-90"
                        >
                            <Plus className="h-4 w-4" />
                            New Playbook
                        </button>
                    </div>
                ) : null
            }
        >
            <div className="space-y-5">
                {/* KPI Strip */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Published Playbooks</span>
                            <BookOpen className="h-4 w-4 text-[var(--crm-text-muted)]" />
                        </div>
                        <div className="mt-1.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {kpis.total}
                        </div>
                    </div>
                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Pinned Guides</span>
                            <Pin className="h-4 w-4 text-[var(--crm-accent)]" />
                        </div>
                        <div className="mt-1.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {kpis.pinnedCount}
                        </div>
                    </div>
                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Total Reads</span>
                            <Eye className="h-4 w-4 text-[var(--crm-text-muted)]" />
                        </div>
                        <div className="mt-1.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {kpis.totalViews}
                        </div>
                    </div>
                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <span>Active Categories</span>
                            <Layers className="h-4 w-4 text-[var(--crm-text-muted)]" />
                        </div>
                        <div className="mt-1.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {kpis.usedCategories}
                        </div>
                    </div>
                </div>

                {/* Filters Bar */}
                <div className="polaris-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => {
                                setCategoryFilter('');
                                applyServerFilters(search, '');
                            }}
                            className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
                                categoryFilter === ''
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            All
                        </button>
                        {categories.map((cat) => {
                            const active = categoryFilter === cat;
                            return (
                                <button
                                    key={cat}
                                    type="button"
                                    onClick={() => {
                                        setCategoryFilter(cat);
                                        applyServerFilters(search, cat);
                                    }}
                                    className={`rounded-lg px-3 py-1.5 text-[13px] font-medium capitalize transition ${
                                        active
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    {CATEGORY_META[cat]?.label ?? cat}
                                </button>
                            );
                        })}
                    </div>

                    <div className="relative w-full sm:w-72">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    applyServerFilters(search, categoryFilter);
                                }
                            }}
                            placeholder="Search playbooks..."
                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                </div>

                {/* Playbooks Grid */}
                {filteredPlaybooks.length === 0 ? (
                    <div className="polaris-card px-6 py-12 text-center">
                        <BookOpen className="mx-auto h-9 w-9 text-[var(--crm-text-muted)] opacity-60" />
                        <h3 className="mt-3 text-[15px] font-semibold text-[var(--crm-text)]">
                            No playbooks found
                        </h3>
                        <p className="mt-1 text-[14px] text-[var(--crm-text-muted)]">
                            Publish a team guide or generate one with Modrix AI.
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {filteredPlaybooks.map((pb) => {
                            const catMeta =
                                CATEGORY_META[pb.category] ??
                                CATEGORY_META.general;
                            return (
                                <div
                                    key={pb.id}
                                    className="polaris-card flex flex-col justify-between p-5 transition hover:border-[var(--crm-border-strong)]"
                                >
                                    <div>
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <Badge variant={catMeta.variant}>
                                                    {catMeta.label}
                                                </Badge>
                                                {pb.pinned && (
                                                    <Badge variant="amber">
                                                        Pinned
                                                    </Badge>
                                                )}
                                            </div>
                                            <span className="inline-flex items-center gap-1 text-[13px] text-[var(--crm-text-muted)]">
                                                <Eye className="h-3.5 w-3.5" />
                                                {pb.views_count}
                                            </span>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => openRead(pb)}
                                            className="mt-3 block text-left text-[16px] font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                        >
                                            {pb.title}
                                        </button>

                                        <p className="mt-1.5 line-clamp-2 text-[14px] leading-relaxed text-[var(--crm-text-muted)]">
                                            {pb.summary ||
                                                pb.content.slice(0, 140)}
                                        </p>
                                    </div>

                                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--crm-border)] pt-3">
                                        <div className="text-[13px] text-[var(--crm-text-muted)]">
                                            {pb.author?.name
                                                ? `By ${pb.author.name}`
                                                : 'Workspace Guide'}
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => openRead(pb)}
                                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                Read
                                            </button>
                                            {canMutate && (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleTogglePin(pb)
                                                        }
                                                        title={
                                                            pb.pinned
                                                                ? 'Unpin playbook'
                                                                : 'Pin playbook'
                                                        }
                                                        aria-label={
                                                            pb.pinned
                                                                ? `Unpin ${pb.title}`
                                                                : `Pin ${pb.title}`
                                                        }
                                                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                    >
                                                        {pb.pinned ? (
                                                            <PinOff className="h-3.5 w-3.5" />
                                                        ) : (
                                                            <Pin className="h-3.5 w-3.5" />
                                                        )}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            openEdit(pb)
                                                        }
                                                        aria-label={`Edit ${pb.title}`}
                                                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                    >
                                                        <Edit2 className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setDeletingPlaybook(
                                                                pb,
                                                            )
                                                        }
                                                        aria-label={`Delete ${pb.title}`}
                                                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[#8E1F0B]"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Reader Modal */}
            <Modal
                open={Boolean(readingPlaybook)}
                onClose={() => setReadingPlaybook(null)}
                title={readingPlaybook?.title}
                subtitle={
                    readingPlaybook
                        ? `${CATEGORY_META[readingPlaybook.category]?.label ?? readingPlaybook.category} • ${readingPlaybook.views_count} views`
                        : undefined
                }
                maxWidth="2xl"
                footer={
                    <>
                        {canMutate && readingPlaybook && (
                            <button
                                type="button"
                                onClick={() => {
                                    const target = readingPlaybook;
                                    setReadingPlaybook(null);
                                    openEdit(target);
                                }}
                                className="h-9 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                Edit Playbook
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setReadingPlaybook(null)}
                            className="h-9 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-medium text-[var(--crm-primary-fg)] hover:opacity-90"
                        >
                            Close
                        </button>
                    </>
                }
            >
                {readingPlaybook && (
                    <div className="space-y-4">
                        {readingPlaybook.summary && (
                            <p className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3.5 text-[14px] text-[var(--crm-text)]">
                                {readingPlaybook.summary}
                            </p>
                        )}
                        <div className="whitespace-pre-wrap text-[14px] leading-relaxed text-[var(--crm-text)]">
                            {readingPlaybook.content}
                        </div>
                    </div>
                )}
            </Modal>

            {/* Create / Edit Modal */}
            <Modal
                open={editorOpen}
                onClose={() => setEditorOpen(false)}
                title={editingPlaybook ? 'Edit Playbook' : 'New Playbook'}
                subtitle="Document repeatable processes, talk tracks, and checklists for your team."
                maxWidth="xl"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setEditorOpen(false)}
                            className="h-9 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="playbook-editor-form"
                            disabled={saving}
                            className="h-9 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-medium text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-60"
                        >
                            {saving
                                ? 'Saving...'
                                : editingPlaybook
                                  ? 'Save Playbook'
                                  : 'Publish Playbook'}
                        </button>
                    </>
                }
            >
                <form
                    id="playbook-editor-form"
                    onSubmit={handleSave}
                    className="space-y-4"
                >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                            <label htmlFor="pb-title" className={labelClass}>
                                Title
                            </label>
                            <input
                                id="pb-title"
                                type="text"
                                required
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="e.g., Enterprise Discovery Call Framework"
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label htmlFor="pb-category" className={labelClass}><span className="mr-0.5 text-[#BA0517] dark:text-[#FDA29B]">*</span>
                                Category
                            </label>
                            <select
                                id="pb-category"
                                value={category}
                                onChange={(e) =>
                                    setCategory(
                                        e.target.value as PlaybookCategory,
                                    )
                                }
                                className={inputClass}
                            >
                                {categories.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {CATEGORY_META[cat]?.label ?? cat}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label htmlFor="pb-slug" className={labelClass}>
                                URL Slug (auto if blank)
                            </label>
                            <input
                                id="pb-slug"
                                type="text"
                                value={slug}
                                onChange={(e) => setSlug(e.target.value)}
                                placeholder="enterprise-discovery-framework"
                                className={inputClass}
                            />
                        </div>

                        <div className="sm:col-span-2">
                            <label htmlFor="pb-summary" className={labelClass}>
                                Summary
                            </label>
                            <input
                                id="pb-summary"
                                type="text"
                                value={summary}
                                onChange={(e) => setSummary(e.target.value)}
                                placeholder="One-line overview shown on the playbook card"
                                className={inputClass}
                            />
                        </div>

                        <div className="sm:col-span-2">
                            <label htmlFor="pb-content" className={labelClass}>
                                Playbook Content
                            </label>
                            <textarea
                                id="pb-content"
                                rows={10}
                                required
                                value={content}
                                onChange={(e) => setContent(e.target.value)}
                                placeholder="Write step-by-step instructions, scripts, and checklists..."
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-3 text-[14px] leading-relaxed text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>

                        <div className="sm:col-span-2">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-[14px] text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={pinned}
                                    onChange={(e) => setPinned(e.target.checked)}
                                    className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                />
                                Pin this playbook to the top of the Knowledge Base
                            </label>
                        </div>
                    </div>
                </form>
            </Modal>

            {/* AI Generate Modal */}
            <Modal
                open={aiOpen}
                onClose={() => setAiOpen(false)}
                title="AI Generate Playbook"
                subtitle="Uses 1 AI credit to draft a structured operational playbook you can edit and publish."
                maxWidth="md"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setAiOpen(false)}
                            className="h-9 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="pb-ai-form"
                            disabled={aiLoading}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-medium text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-60"
                        >
                            {aiLoading ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Sparkles className="h-4 w-4" />
                            )}
                            {aiLoading ? 'Generating...' : 'Generate Playbook'}
                        </button>
                    </>
                }
            >
                <form
                    id="pb-ai-form"
                    onSubmit={handleAiGenerate}
                    className="space-y-4"
                >
                    {aiError && (
                        <div className="rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-3 py-2 text-[13px] text-[#8E1F0B]">
                            {aiError}
                        </div>
                    )}
                    <div>
                        <label htmlFor="pb-ai-topic" className={labelClass}>
                            Playbook Topic
                        </label>
                        <input
                            id="pb-ai-topic"
                            type="text"
                            required
                            value={aiTopic}
                            onChange={(e) => setAiTopic(e.target.value)}
                            placeholder="e.g., Enterprise Security Review & Procurement"
                            className={inputClass}
                        />
                    </div>
                    <div>
                        <label htmlFor="pb-ai-category" className={labelClass}>
                            Category
                        </label>
                        <select
                            id="pb-ai-category"
                            value={aiCategory}
                            onChange={(e) =>
                                setAiCategory(
                                    e.target.value as PlaybookCategory,
                                )
                            }
                            className={inputClass}
                        >
                            {categories.map((cat) => (
                                <option key={cat} value={cat}>
                                    {CATEGORY_META[cat]?.label ?? cat}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="pb-ai-context" className={labelClass}>
                            Additional Context (optional)
                        </label>
                        <textarea
                            id="pb-ai-context"
                            rows={3}
                            value={aiContext}
                            onChange={(e) => setAiContext(e.target.value)}
                            placeholder="Target audience, SLA expectations, or specific tools to reference..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                </form>
            </Modal>

            {/* Delete Confirmation Modal */}
            <Modal
                open={Boolean(deletingPlaybook)}
                onClose={() => setDeletingPlaybook(null)}
                title="Delete Playbook"
                subtitle={
                    deletingPlaybook
                        ? `Remove "${deletingPlaybook.title}" from the Knowledge Base?`
                        : undefined
                }
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setDeletingPlaybook(null)}
                            className="h-9 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleDelete}
                            className="h-9 rounded-lg bg-[#8E1F0B] px-4 text-[13px] font-medium text-white hover:opacity-90"
                        >
                            Delete Playbook
                        </button>
                    </>
                }
            >
                <p className="text-[14px] text-[var(--crm-text-muted)]">
                    Team members will no longer be able to view or reference this playbook.
                </p>
            </Modal>
        </AppLayout>
    );
}
