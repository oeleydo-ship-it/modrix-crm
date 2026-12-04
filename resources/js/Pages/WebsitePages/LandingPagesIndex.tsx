import React, { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    Check,
    Copy,
    Edit3,
    ExternalLink,
    Globe,
    LayoutTemplate,
    Plus,
    Power,
    Search,
    Sparkles,
    Trash2,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import { STARTER_PAGE_TEMPLATES } from '@/Components/PageBuilder/blockCatalog';
import type { PageProps, User } from '@/types';
import type { WebsitePageRecord } from '@/types/websites';

interface LandingPagesIndexProps {
    pages: WebsitePageRecord[];
    summary: {
        total: number;
        published: number;
        views: number;
        conversions: number;
        conversion_rate: number;
    };
    members?: Array<Pick<User, 'id' | 'name' | 'email'>>;
    builderEnabled?: boolean;
}

export default function LandingPagesIndex({
    pages = [],
    summary,
    members = [],
    builderEnabled = true,
}: LandingPagesIndexProps) {
    const { currentOrg, currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<
        'all' | 'published' | 'draft'
    >('all');
    const [createOpen, setCreateOpen] = useState(false);
    const [newTitle, setNewTitle] = useState('');
    const [selectedTemplate, setSelectedTemplate] = useState('saas_launch');
    const [assignToId, setAssignToId] = useState('');
    const [createDeal, setCreateDeal] = useState(true);
    const [creating, setCreating] = useState(false);
    const [copiedId, setCopiedId] = useState<number | null>(null);

    const filteredPages = useMemo(() => {
        const q = search.trim().toLowerCase();
        return pages.filter((p) => {
            if (statusFilter !== 'all' && p.status !== statusFilter) {
                return false;
            }
            if (!q) return true;
            return (
                p.title.toLowerCase().includes(q) ||
                p.slug.toLowerCase().includes(q)
            );
        });
    }, [pages, search, statusFilter]);

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTitle.trim()) return;
        setCreating(true);

        const tpl =
            STARTER_PAGE_TEMPLATES.find((t) => t.key === selectedTemplate) ??
            STARTER_PAGE_TEMPLATES[0];

        router.post(
            '/website-pages',
            {
                title: newTitle.trim(),
                page_type: 'landing_page',
                template_key: tpl.key,
                blocks: tpl.buildBlocks(currentOrg?.name || 'ModrixCRM') as any,
                theme: { primaryColor: tpl.accent, ...(tpl.theme ?? {}) },
                assign_to_id: assignToId ? Number(assignToId) : null,
                create_deal_on_submit: createDeal,
                open_builder: builderEnabled,
            },
            {
                onFinish: () => {
                    setCreating(false);
                    setCreateOpen(false);
                },
            },
        );
    };

    const copyPublicUrl = (page: WebsitePageRecord) => {
        const fullUrl = `${window.location.origin}/p/${page.slug}`;
        navigator.clipboard?.writeText(fullUrl);
        setCopiedId(page.id);
        setTimeout(() => setCopiedId(null), 1800);
    };

    return (
        <AppLayout
            title="Website Landing Pages"
            subtitle="Launch high-converting marketing & campaign landing pages connected directly to CRM leads and deals."
            headerIcon={
                <Globe className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                <div className="flex items-center gap-2">
                    {builderEnabled && (
                        <Link
                            href="/page-builder"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <LayoutTemplate className="h-3.5 w-3.5" />
                            Page Builder Studio
                        </Link>
                    )}
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => {
                                setNewTitle('');
                                setSelectedTemplate('saas_launch');
                                setCreateOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                        >
                            <Plus className="h-4 w-4" />
                            New Landing Page
                        </button>
                    )}
                </div>
            }
        >
            <div className="space-y-4">
                {/* KPI Strip */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {[
                        ['Total Pages', summary.total],
                        ['Published Live', summary.published],
                        ['Total Views', summary.views.toLocaleString()],
                        ['Leads Captured', summary.conversions.toLocaleString()],
                        ['Avg. Conversion', `${summary.conversion_rate}%`],
                    ].map(([label, val]) => (
                        <div
                            key={String(label)}
                            className="polaris-card px-3.5 py-2.5"
                        >
                            <div className="text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                {label}
                            </div>
                            <div className="mt-0.5 text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                                {val}
                            </div>
                        </div>
                    ))}
                </div>

                {/* Filters */}
                <div className="polaris-card flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5">
                    <div className="relative min-w-[220px] flex-1 max-w-sm">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search landing page title or slug..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-3 text-[12.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>
                    <div className="flex items-center gap-1.5">
                        {(['all', 'published', 'draft'] as const).map((st) => (
                            <button
                                key={st}
                                type="button"
                                onClick={() => setStatusFilter(st)}
                                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold capitalize transition ${
                                    statusFilter === st
                                        ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                        : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                }`}
                            >
                                {st}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Pages Table */}
                <div className="polaris-card overflow-hidden">
                    {filteredPages.length === 0 ? (
                        <div className="px-6 py-14 text-center">
                            <Globe className="mx-auto h-9 w-9 text-[var(--crm-text-muted)] opacity-60" />
                            <h3 className="mt-3 text-sm font-semibold text-[var(--crm-text)]">
                                No landing pages created yet
                            </h3>
                            <p className="mx-auto mt-1 max-w-md text-xs text-[var(--crm-text-muted)]">
                                Choose a ready-made design template (SaaS Launch, Agency, Real Estate, or Webinar) and customize every block with drag and drop.
                            </p>
                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={() => setCreateOpen(true)}
                                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    Create First Landing Page
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[13px]">
                                <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[11.5px] font-semibold text-[var(--crm-text-muted)]">
                                    <tr>
                                        <th className="px-4 py-2.5">Page</th>
                                        <th className="px-4 py-2.5">Type</th>
                                        <th className="px-4 py-2.5">Status</th>
                                        <th className="px-4 py-2.5">Blocks</th>
                                        <th className="px-4 py-2.5">Views</th>
                                        <th className="px-4 py-2.5">Leads</th>
                                        <th className="px-4 py-2.5">Conv. Rate</th>
                                        <th className="px-4 py-2.5 text-right">
                                            Actions
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {filteredPages.map((pg) => {
                                        const conv =
                                            pg.views_count > 0
                                                ? (
                                                      (pg.conversions_count /
                                                          pg.views_count) *
                                                      100
                                                  ).toFixed(1)
                                                : '0.0';
                                        return (
                                            <tr
                                                key={pg.id}
                                                className="transition hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="px-4 py-2.5">
                                                    <div className="font-semibold text-[var(--crm-text)]">
                                                        {pg.title}
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--crm-text-muted)]">
                                                        <code>
                                                            /p/{pg.slug}
                                                        </code>
                                                        {pg.custom_domain && (
                                                            <span
                                                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                                    pg.domain_status ===
                                                                    'active'
                                                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                                                                        : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                                                                }`}
                                                            >
                                                                <Globe className="h-2.5 w-2.5" />
                                                                {pg.custom_domain}
                                                            </span>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                copyPublicUrl(
                                                                    pg,
                                                                )
                                                            }
                                                            className="inline-flex items-center gap-0.5 text-[var(--crm-accent)] hover:underline"
                                                        >
                                                            {copiedId ===
                                                            pg.id ? (
                                                                <>
                                                                    <Check className="h-3 w-3" />{' '}
                                                                    Copied
                                                                </>
                                                            ) : (
                                                                'Copy URL'
                                                            )}
                                                        </button>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <Badge
                                                        variant="indigo"
                                                        size="sm"
                                                    >
                                                        {pg.page_type ===
                                                        'website_page'
                                                            ? 'Website Page'
                                                            : 'Landing Page'}
                                                    </Badge>
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <Badge
                                                        variant={
                                                            pg.status ===
                                                            'published'
                                                                ? 'emerald'
                                                                : 'amber'
                                                        }
                                                        size="sm"
                                                        dot
                                                    >
                                                        {pg.status ===
                                                        'published'
                                                            ? 'Published'
                                                            : 'Draft'}
                                                    </Badge>
                                                </td>
                                                <td className="px-4 py-2.5 tabular-nums text-[var(--crm-text-muted)]">
                                                    {(pg.blocks || []).length}{' '}
                                                    blocks
                                                </td>
                                                <td className="px-4 py-2.5 tabular-nums">
                                                    {pg.views_count}
                                                </td>
                                                <td className="px-4 py-2.5 font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                                                    {pg.conversions_count}
                                                </td>
                                                <td className="px-4 py-2.5 tabular-nums">
                                                    {conv}%
                                                </td>
                                                <td className="px-4 py-2.5 text-right">
                                                    <div className="inline-flex items-center gap-1">
                                                        {builderEnabled && (
                                                            <Link
                                                                href={`/page-builder/${pg.id}`}
                                                                className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-xs font-semibold text-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                                                                title="Edit in Drag & Drop Page Builder"
                                                            >
                                                                <Edit3 className="h-3 w-3" />
                                                                Builder
                                                            </Link>
                                                        )}
                                                        <a
                                                            href={`/p/${pg.slug}?preview=1`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="rounded-md p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                            title="Open page"
                                                        >
                                                            <ExternalLink className="h-3.5 w-3.5" />
                                                        </a>
                                                        {canMutate && (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        router.patch(
                                                                            `/website-pages/${pg.id}/toggle`,
                                                                        )
                                                                    }
                                                                    className="rounded-md p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-emerald-600"
                                                                    title={
                                                                        pg.status ===
                                                                        'published'
                                                                            ? 'Unpublish'
                                                                            : 'Publish'
                                                                    }
                                                                >
                                                                    <Power className="h-3.5 w-3.5" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        router.post(
                                                                            `/website-pages/${pg.id}/duplicate`,
                                                                        )
                                                                    }
                                                                    className="rounded-md p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                                                    title="Duplicate"
                                                                >
                                                                    <Copy className="h-3.5 w-3.5" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        if (
                                                                            confirm(
                                                                                `Delete "${pg.title}"?`,
                                                                            )
                                                                        ) {
                                                                            router.delete(
                                                                                `/website-pages/${pg.id}`,
                                                                            );
                                                                        }
                                                                    }}
                                                                    className="rounded-md p-1.5 text-[var(--crm-text-muted)] hover:bg-rose-500/10 hover:text-rose-600"
                                                                    title="Delete"
                                                                >
                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {/* Create Landing Page Modal */}
            <Modal
                open={createOpen}
                onClose={() => setCreateOpen(false)}
                title="Create Website Landing Page"
                subtitle="Pick a ready-made block template and open it in the Drag-and-Drop Page Builder."
            >
                <form onSubmit={handleCreate} className="space-y-4">
                    <div>
                        <label className="mb-1 block text-xs font-semibold text-[var(--crm-text)]">
                            Landing Page Title *
                        </label>
                        <input
                            type="text"
                            required
                            value={newTitle}
                            onChange={(e) => setNewTitle(e.target.value)}
                            placeholder="e.g. Q4 Enterprise Launch Offer"
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-semibold text-[var(--crm-text)]">
                            Choose Ready Design Template
                        </label>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                            {STARTER_PAGE_TEMPLATES.map((tpl) => {
                                const active = selectedTemplate === tpl.key;
                                return (
                                    <button
                                        key={tpl.key}
                                        type="button"
                                        onClick={() =>
                                            setSelectedTemplate(tpl.key)
                                        }
                                        className={`rounded-xl border p-3 text-left transition ${
                                            active
                                                ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/10 ring-1 ring-[var(--crm-accent)]'
                                                : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 hover:border-[var(--crm-border-strong)]'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-bold text-[var(--crm-text)]">
                                                {tpl.name}
                                            </span>
                                            <span
                                                className="h-3 w-3 rounded-full"
                                                style={{
                                                    backgroundColor: tpl.accent,
                                                }}
                                            />
                                        </div>
                                        <p className="mt-1 text-[11px] text-[var(--crm-text-muted)]">
                                            {tpl.description}
                                        </p>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-xs font-semibold text-[var(--crm-text)]">
                                Lead Owner (optional)
                            </label>
                            <select
                                value={assignToId}
                                onChange={(e) => setAssignToId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="">Default (Creator)</option>
                                {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <label className="flex items-center gap-2 self-end rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 px-3 py-2 text-xs text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={createDeal}
                                onChange={(e) =>
                                    setCreateDeal(e.target.checked)
                                }
                                className="rounded border-[var(--crm-border-strong)]"
                            />
                            <span>Auto-create Deal on submit</span>
                        </label>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setCreateOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] px-4 py-2 text-xs font-medium text-[var(--crm-text)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={creating}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            <Sparkles className="h-3.5 w-3.5" />
                            {creating
                                ? 'Creating...'
                                : builderEnabled
                                  ? 'Create & Open Builder'
                                  : 'Create Landing Page'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
