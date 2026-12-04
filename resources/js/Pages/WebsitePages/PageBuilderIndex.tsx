import React, { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Check,
    Copy,
    Edit3,
    ExternalLink,
    Globe,
    Layers,
    LayoutTemplate,
    Loader2,
    Plus,
    Power,
    Search,
    Sparkles,
    Trash2,
    Wand2,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import {
    READY_BLOCK_CATALOG,
    STARTER_PAGE_TEMPLATES,
} from '@/Components/PageBuilder/blockCatalog';
import type { PageProps } from '@/types';
import type {
    PageBlock,
    PageSeo,
    PageTheme,
    WebsitePageRecord,
} from '@/types/websites';

interface PageBuilderIndexProps {
    pages: WebsitePageRecord[];
}

export default function PageBuilderIndex({
    pages = [],
}: PageBuilderIndexProps) {
    const { currentOrg, currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const [creatingKey, setCreatingKey] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<
        'all' | 'published' | 'draft'
    >('all');
    const [copiedId, setCopiedId] = useState<number | null>(null);

    // AI New Page Wizard state
    const [aiOpen, setAiOpen] = useState(false);
    const [aiTitle, setAiTitle] = useState('');
    const [aiIndustry, setAiIndustry] = useState('saas');
    const [aiGoal, setAiGoal] = useState('leads');
    const [aiTone, setAiTone] = useState('Persuasive & Modern');
    const [aiPrompt, setAiPrompt] = useState('');
    const [aiBusy, setAiBusy] = useState(false);

    const kpis = useMemo(() => {
        const published = pages.filter((p) => p.status === 'published').length;
        const views = pages.reduce((acc, p) => acc + (p.views_count || 0), 0);
        const conversions = pages.reduce(
            (acc, p) => acc + (p.conversions_count || 0),
            0,
        );
        return {
            total: pages.length,
            published,
            views,
            conversions,
        };
    }, [pages]);

    const filteredPages = useMemo(() => {
        const q = search.trim().toLowerCase();
        return pages.filter((pg) => {
            if (statusFilter !== 'all' && pg.status !== statusFilter) {
                return false;
            }
            if (!q) return true;
            return (
                pg.title.toLowerCase().includes(q) ||
                pg.slug.toLowerCase().includes(q) ||
                (pg.custom_domain || '').toLowerCase().includes(q)
            );
        });
    }, [pages, search, statusFilter]);

    const quickLaunchFromTemplate = (templateKey: string, name: string) => {
        if (!canMutate) return;
        setCreatingKey(templateKey);
        const tpl =
            STARTER_PAGE_TEMPLATES.find((t) => t.key === templateKey) ??
            STARTER_PAGE_TEMPLATES[0];

        router.post(
            '/website-pages',
            {
                title: `${currentOrg?.name || 'Website'} — ${name}`,
                page_type: 'website_page',
                template_key: tpl.key,
                blocks: tpl.buildBlocks(currentOrg?.name || 'ModrixCRM') as any,
                theme: { primaryColor: tpl.accent },
                open_builder: true,
            },
            {
                onFinish: () => setCreatingKey(null),
            },
        );
    };

    const handleCreateWithAi = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canMutate) return;
        setAiBusy(true);
        try {
            const brand = currentOrg?.name || 'ModrixCRM';
            const gen = await axios.post<{
                title?: string;
                seo?: PageSeo;
                theme?: Partial<PageTheme>;
                blocks: PageBlock[];
            }>('/website-pages/ai-generate', {
                mode: 'full_page',
                industry: aiIndustry,
                goal: aiGoal,
                tone: aiTone,
                brand_name: brand,
                prompt: aiPrompt.trim(),
            });

            const pageTitle =
                aiTitle.trim() || gen.data.title || `${brand} — AI Website`;

            router.post(
                '/website-pages',
                {
                    title: pageTitle,
                    page_type: 'website_page',
                    template_key: `ai_${aiIndustry}`,
                    blocks: gen.data.blocks as any,
                    theme: gen.data.theme as any,
                    seo: gen.data.seo as any,
                    create_deal_on_submit: true,
                    open_builder: true,
                },
                {
                    onFinish: () => {
                        setAiBusy(false);
                        setAiOpen(false);
                    },
                },
            );
        } catch {
            setAiBusy(false);
        }
    };

    const copyPublicUrl = (pg: WebsitePageRecord) => {
        const url =
            pg.custom_domain && pg.domain_status === 'active'
                ? `https://${pg.custom_domain}`
                : `${window.location.origin}/p/${pg.slug}`;
        navigator.clipboard?.writeText(url);
        setCopiedId(pg.id);
        setTimeout(() => setCopiedId(null), 1600);
    };

    const inputCls =
        'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none';

    return (
        <AppLayout
            title="Website Page Builder"
            subtitle={`Visual drag-and-drop website studio with ${READY_BLOCK_CATALOG.length} ready-made design blocks, AI page generation, custom domains, and CRM lead capture.`}
            headerIcon={
                <LayoutTemplate className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                canMutate ? (
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setAiOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3.5 py-1.5 text-[12.5px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300"
                        >
                            <Wand2 className="h-4 w-4" />
                            Generate Page with AI
                        </button>
                        <button
                            type="button"
                            disabled={creatingKey !== null}
                            onClick={() =>
                                quickLaunchFromTemplate(
                                    'blank_canvas',
                                    'New Page',
                                )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            <Plus className="h-4 w-4" />
                            New Blank Website Page
                        </button>
                    </div>
                ) : null
            }
        >
            <div className="space-y-5">
                {/* KPI Strip */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                        ['Total Website Pages', kpis.total],
                        ['Published Live', kpis.published],
                        ['Total Page Views', kpis.views.toLocaleString()],
                        ['CRM Leads Captured', kpis.conversions.toLocaleString()],
                    ].map(([lbl, val]) => (
                        <div
                            key={String(lbl)}
                            className="polaris-card px-4 py-3"
                        >
                            <div className="text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                {lbl}
                            </div>
                            <div className="mt-0.5 text-[19px] font-bold tabular-nums text-[var(--crm-text)]">
                                {val}
                            </div>
                        </div>
                    ))}
                </div>

                {/* Ready Full-Page Templates */}
                <div className="polaris-card p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 className="text-sm font-bold text-[var(--crm-text)]">
                                Start with a Ready Design Template
                            </h2>
                            <p className="text-xs text-[var(--crm-text-muted)]">
                                Launch into the drag-and-drop builder with pre-built hero sections, timelines, galleries, pricing, maps, and CRM lead forms.
                            </p>
                        </div>
                        <Badge variant="indigo">
                            {READY_BLOCK_CATALOG.length} Ready Design Blocks Included
                        </Badge>
                    </div>

                    <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                        {STARTER_PAGE_TEMPLATES.map((tpl) => (
                            <div
                                key={tpl.key}
                                className="flex flex-col justify-between rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3.5 transition hover:border-[var(--crm-accent)]"
                            >
                                <div>
                                    <div
                                        className="mb-2.5 flex h-14 items-center justify-center rounded-lg text-white shadow-2xs"
                                        style={{ backgroundColor: tpl.accent }}
                                    >
                                        <Layers className="h-5 w-5 opacity-90" />
                                    </div>
                                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        {tpl.category}
                                    </div>
                                    <div className="mt-0.5 text-[13px] font-bold text-[var(--crm-text)]">
                                        {tpl.name}
                                    </div>
                                    <p className="mt-1 text-[11.5px] leading-snug text-[var(--crm-text-muted)]">
                                        {tpl.description}
                                    </p>
                                </div>

                                {canMutate && (
                                    <button
                                        type="button"
                                        disabled={creatingKey !== null}
                                        onClick={() =>
                                            quickLaunchFromTemplate(
                                                tpl.key,
                                                tpl.name,
                                            )
                                        }
                                        className="mt-3 inline-flex w-full items-center justify-center gap-1 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                    >
                                        <Sparkles className="h-3 w-3" />
                                        {creatingKey === tpl.key
                                            ? 'Opening...'
                                            : 'Use Template'}
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                </div>

                {/* Existing Pages List */}
                <div className="polaris-card p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <h2 className="text-sm font-bold text-[var(--crm-text)]">
                                Your Website &amp; Landing Pages ({filteredPages.length})
                            </h2>
                            <Link
                                href="/landing-pages"
                                className="text-xs font-semibold text-[var(--crm-accent)] hover:underline"
                            >
                                View Conversion Analytics &rarr;
                            </Link>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative min-w-[200px]">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search title, slug, domain..."
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-3 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                />
                            </div>
                            <div className="flex items-center gap-1">
                                {(['all', 'published', 'draft'] as const).map(
                                    (st) => (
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
                                    ),
                                )}
                            </div>
                        </div>
                    </div>

                    {filteredPages.length === 0 ? (
                        <p className="py-8 text-center text-xs text-[var(--crm-text-muted)]">
                            {pages.length === 0
                                ? 'Select any template above or click "Generate Page with AI" to build your first website page.'
                                : 'No pages match your current filter.'}
                        </p>
                    ) : (
                        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                            {filteredPages.map((pg) => (
                                <div
                                    key={pg.id}
                                    className="flex flex-col justify-between rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 transition hover:border-[var(--crm-border-strong)]"
                                >
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-1.5">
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
                                                    {pg.status === 'published'
                                                        ? 'Published'
                                                        : 'Draft'}
                                                </Badge>
                                                {pg.custom_domain && (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-600 dark:text-blue-300">
                                                        <Globe className="h-2.5 w-2.5" />
                                                        {pg.custom_domain}
                                                    </span>
                                                )}
                                            </div>
                                            <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                {(pg.blocks || []).length} blocks
                                            </span>
                                        </div>
                                        <h3 className="mt-2 font-bold text-[14px] text-[var(--crm-text)]">
                                            {pg.title}
                                        </h3>
                                        <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--crm-text-muted)]">
                                            <code>/p/{pg.slug}</code>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    copyPublicUrl(pg)
                                                }
                                                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--crm-accent)] hover:underline"
                                            >
                                                {copiedId === pg.id ? (
                                                    <>
                                                        <Check className="h-3 w-3" />{' '}
                                                        Copied
                                                    </>
                                                ) : (
                                                    'Copy URL'
                                                )}
                                            </button>
                                        </div>
                                        <div className="mt-2.5 flex items-center gap-3 text-[11px] text-[var(--crm-text-muted)]">
                                            <span>
                                                <strong className="text-[var(--crm-text)]">
                                                    {pg.views_count || 0}
                                                </strong>{' '}
                                                views
                                            </span>
                                            <span>•</span>
                                            <span>
                                                <strong className="text-emerald-600 dark:text-emerald-400">
                                                    {pg.conversions_count || 0}
                                                </strong>{' '}
                                                leads
                                            </span>
                                        </div>
                                    </div>

                                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--crm-border)] pt-3">
                                        <div className="flex items-center gap-1">
                                            <a
                                                href={`/p/${pg.slug}?preview=1`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1 rounded-md p-1.5 text-xs font-medium text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                title="Preview Page"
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
                                                                : 'Publish Live'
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
                                                        title="Duplicate Page"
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
                                                        title="Delete Page"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                        <Link
                                            href={`/page-builder/${pg.id}`}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                        >
                                            <Edit3 className="h-3.5 w-3.5" />
                                            Open Builder
                                        </Link>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* AI New Website Page Generator Modal */}
            <Modal
                open={aiOpen}
                onClose={() => setAiOpen(false)}
                title="Generate New Website Page with AI"
                subtitle="Describe your business or campaign — AI will build a complete multi-block page and open it directly in the Page Builder."
            >
                <form onSubmit={handleCreateWithAi} className="space-y-3.5">
                    <div>
                        <label className="mb-1 block text-xs font-semibold text-[var(--crm-text)]">
                            Page Title (optional)
                        </label>
                        <input
                            type="text"
                            value={aiTitle}
                            onChange={(e) => setAiTitle(e.target.value)}
                            placeholder="e.g. Enterprise Cloud Security Launch"
                            className={inputCls}
                        />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-xs font-semibold text-[var(--crm-text)]">
                                Industry
                            </label>
                            <select
                                value={aiIndustry}
                                onChange={(e) => setAiIndustry(e.target.value)}
                                className={inputCls}
                            >
                                <option value="saas">Software &amp; SaaS</option>
                                <option value="agency">Agency &amp; Consulting</option>
                                <option value="real_estate">Real Estate</option>
                                <option value="healthcare">Healthcare / Local</option>
                                <option value="ecommerce">E-Commerce</option>
                                <option value="finance">Finance &amp; Legal</option>
                                <option value="event">Event / Webinar</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-semibold text-[var(--crm-text)]">
                                Primary Goal
                            </label>
                            <select
                                value={aiGoal}
                                onChange={(e) => setAiGoal(e.target.value)}
                                className={inputCls}
                            >
                                <option value="leads">Lead Capture</option>
                                <option value="demo">Book Demos</option>
                                <option value="booking">Appointments</option>
                                <option value="sales">Direct Offer</option>
                                <option value="newsletter">Newsletter</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-semibold text-[var(--crm-text)]">
                                Tone
                            </label>
                            <select
                                value={aiTone}
                                onChange={(e) => setAiTone(e.target.value)}
                                className={inputCls}
                            >
                                <option value="Persuasive & Modern">Persuasive</option>
                                <option value="Executive & Enterprise">Executive</option>
                                <option value="Warm & Approachable">Warm</option>
                                <option value="High-Urgency Promotional">Urgent</option>
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="mb-1 block text-xs font-semibold text-[var(--crm-text)]">
                            Describe your product, service, or campaign
                        </label>
                        <textarea
                            rows={3}
                            value={aiPrompt}
                            onChange={(e) => setAiPrompt(e.target.value)}
                            placeholder="e.g. Boutique waterfront residences in Dubai Marina with private concierge and 60/40 payment plan..."
                            className={inputCls}
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setAiOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] px-4 py-2 text-xs font-medium text-[var(--crm-text)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={aiBusy}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {aiBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Wand2 className="h-3.5 w-3.5" />
                            )}
                            {aiBusy
                                ? 'Generating...'
                                : 'Generate & Open Builder'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
