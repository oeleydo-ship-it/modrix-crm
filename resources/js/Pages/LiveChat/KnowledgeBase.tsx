import React, { useEffect, useMemo, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    BookOpen,
    CheckCircle2,
    Clock,
    Edit2,
    ExternalLink,
    FileText,
    Globe,
    Loader2,
    Plus,
    RefreshCw,
    Search,
    Sparkles,
    Trash2,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import LiveChatNav from '@/Components/LiveChat/LiveChatNav';

interface WebsiteOption {
    id: number;
    name: string;
    url?: string | null;
    domain?: string | null;
}

interface KbArticle {
    id: number;
    website_id: number | null;
    source_type?: 'manual' | 'website_scan' | string;
    source_url?: string | null;
    title: string;
    category: string;
    summary: string | null;
    content: string;
    word_count?: number;
    status: 'published' | 'draft';
    is_public: boolean;
    views_count: number;
    last_scanned_at?: string | null;
    website?: { id: number; name: string; domain?: string | null } | null;
}

interface ScanLogEntry {
    url: string;
    title: string | null;
    status: 'created' | 'updated' | 'unchanged' | 'skipped' | 'error';
    word_count: number;
    article_id: number | null;
    error: string | null;
}

interface KbScanRecord {
    id: number;
    website_id: number | null;
    target_url: string;
    scan_mode: 'crawl' | 'sitemap' | 'single_page';
    max_pages: number;
    default_category: string;
    status: 'running' | 'completed' | 'failed';
    pages_discovered: number;
    pages_scanned: number;
    articles_created: number;
    articles_updated: number;
    articles_unchanged: number;
    pages_skipped: number;
    scan_log?: ScanLogEntry[] | null;
    error_message?: string | null;
    completed_at?: string | null;
    created_at?: string | null;
    website?: { id: number; name: string; domain?: string | null } | null;
    creator?: { id: number; name: string } | null;
}

export default function LiveChatKnowledgeBase({
    articles: initialArticles,
    websites,
    recentScans: initialScans = [],
    initialScanWebsiteId = null,
}: {
    articles: KbArticle[];
    websites: WebsiteOption[];
    recentScans?: KbScanRecord[];
    initialScanWebsiteId?: number | null;
}) {
    const [articles, setArticles] = useState<KbArticle[]>(initialArticles);
    const [scans, setScans] = useState<KbScanRecord[]>(initialScans);

    useEffect(() => {
        setArticles(initialArticles);
    }, [initialArticles]);

    useEffect(() => {
        setScans(initialScans);
    }, [initialScans]);

    // Filter state
    const [search, setSearch] = useState('');
    const [sourceFilter, setSourceFilter] = useState<'all' | 'website_scan' | 'manual'>('all');
    const [websiteFilter, setWebsiteFilter] = useState<string>('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');

    // Manual Create / Edit Modal
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<KbArticle | null>(null);
    const [title, setTitle] = useState('');
    const [category, setCategory] = useState('General');
    const [summary, setSummary] = useState('');
    const [content, setContent] = useState('');
    const [sourceUrl, setSourceUrl] = useState('');
    const [websiteId, setWebsiteId] = useState('');
    const [status, setStatus] = useState<'published' | 'draft'>('published');
    const [isPublic, setIsPublic] = useState(true);

    // Website Scanner Modal
    const [scanModalOpen, setScanModalOpen] = useState(false);
    const [scanWebsiteId, setScanWebsiteId] = useState<string>('');
    const [scanTargetUrl, setScanTargetUrl] = useState('');
    const [scanMode, setScanMode] = useState<'crawl' | 'sitemap' | 'single_page'>('crawl');
    const [scanMaxPages, setScanMaxPages] = useState<number>(10);
    const [scanCategory, setScanCategory] = useState('Auto');
    const [scanAutoPublish, setScanAutoPublish] = useState(true);
    const [scanIsPublic, setScanIsPublic] = useState(true);
    const [scanAiSummarize, setScanAiSummarize] = useState(false);
    const [scanning, setScanning] = useState(false);
    const [scanError, setScanError] = useState<string | null>(null);
    const [latestScanResult, setLatestScanResult] = useState<KbScanRecord | null>(null);

    // Per-article resync indicator
    const [resyncingId, setResyncingId] = useState<number | null>(null);
    const [expandedScanId, setExpandedScanId] = useState<number | null>(null);

    const openScanModal = (preselectWebsiteId?: number | null, customUrl?: string) => {
        const chosenSite =
            (preselectWebsiteId
                ? websites.find((w) => w.id === preselectWebsiteId)
                : websites[0]) || null;
        setScanWebsiteId(chosenSite ? String(chosenSite.id) : '');
        setScanTargetUrl(customUrl || chosenSite?.url || '');
        setScanMode('crawl');
        setScanMaxPages(10);
        setScanCategory('Auto');
        setScanAutoPublish(true);
        setScanIsPublic(true);
        setScanAiSummarize(false);
        setScanError(null);
        setLatestScanResult(null);
        setScanModalOpen(true);
    };

    useEffect(() => {
        if (initialScanWebsiteId) {
            openScanModal(initialScanWebsiteId);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialScanWebsiteId]);

    const openCreate = () => {
        setEditing(null);
        setTitle('');
        setCategory('General');
        setSummary('');
        setContent('');
        setSourceUrl('');
        setWebsiteId('');
        setStatus('published');
        setIsPublic(true);
        setModalOpen(true);
    };

    const openEdit = (art: KbArticle) => {
        setEditing(art);
        setTitle(art.title);
        setCategory(art.category);
        setSummary(art.summary || '');
        setContent(art.content);
        setSourceUrl(art.source_url || '');
        setWebsiteId(art.website_id ? String(art.website_id) : '');
        setStatus(art.status);
        setIsPublic(art.is_public);
        setModalOpen(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const payload = {
            title,
            category,
            summary,
            content,
            source_url: sourceUrl.trim() || null,
            website_id: websiteId ? Number(websiteId) : null,
            status,
            is_public: isPublic,
        };
        if (editing) {
            router.put(`/livechat/knowledge-base/${editing.id}`, payload, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        } else {
            router.post('/livechat/knowledge-base', payload, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        }
    };

    const handleRunWebsiteScan = async (e: React.FormEvent) => {
        e.preventDefault();
        if (scanning) return;
        setScanning(true);
        setScanError(null);
        setLatestScanResult(null);

        try {
            const res = await axios.post(
                '/livechat/knowledge-base/scan',
                {
                    website_id: scanWebsiteId ? Number(scanWebsiteId) : null,
                    target_url: scanTargetUrl.trim(),
                    scan_mode: scanMode,
                    max_pages: scanMode === 'single_page' ? 1 : scanMaxPages,
                    default_category: scanCategory.trim() || 'Auto',
                    auto_publish: scanAutoPublish,
                    is_public: scanIsPublic,
                    ai_summarize: scanAiSummarize,
                },
                { headers: { Accept: 'application/json' } },
            );

            if (res.data?.ok) {
                if (res.data.scan) {
                    setLatestScanResult(res.data.scan);
                    setScans((prev) => [res.data.scan, ...prev.filter((s) => s.id !== res.data.scan.id)]);
                }
                if (Array.isArray(res.data.articles)) {
                    setArticles(res.data.articles);
                }
            } else {
                setScanError(res.data?.error || 'Website scan could not complete.');
            }
        } catch (err: any) {
            const msg =
                err?.response?.data?.error ||
                err?.response?.data?.message ||
                'Failed to scan website. Verify the URL is publicly reachable.';
            setScanError(msg);
        } finally {
            setScanning(false);
        }
    };

    const handleResyncArticle = async (art: KbArticle) => {
        if (!art.source_url || resyncingId !== null) return;
        setResyncingId(art.id);
        try {
            const res = await axios.post(
                `/livechat/knowledge-base/${art.id}/resync`,
                {},
                { headers: { Accept: 'application/json' } },
            );
            if (res.data?.ok && res.data.article) {
                const updated = res.data.article as KbArticle;
                setArticles((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
            }
        } catch (err: any) {
            alert(err?.response?.data?.message || 'Could not re-sync source webpage.');
        } finally {
            setResyncingId(null);
        }
    };

    const filteredArticles = useMemo(() => {
        const q = search.trim().toLowerCase();
        return articles.filter((art) => {
            const isScanned = art.source_type === 'website_scan' || Boolean(art.source_url);
            if (sourceFilter === 'website_scan' && !isScanned) return false;
            if (sourceFilter === 'manual' && isScanned) return false;
            if (websiteFilter && String(art.website_id ?? '') !== websiteFilter) return false;
            if (statusFilter !== 'all' && art.status !== statusFilter) return false;
            if (q) {
                const hay = [
                    art.title,
                    art.category,
                    art.summary || '',
                    art.content,
                    art.source_url || '',
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [articles, search, sourceFilter, websiteFilter, statusFilter]);

    const scannedCount = useMemo(
        () => articles.filter((a) => a.source_type === 'website_scan' || Boolean(a.source_url)).length,
        [articles],
    );
    const manualCount = articles.length - scannedCount;
    const publishedCount = useMemo(
        () => articles.filter((a) => a.status === 'published').length,
        [articles],
    );

    return (
        <AppLayout
            title="Live Chat Knowledge Base"
            subtitle="Scan websites or author help articles to ground your AI Chat Assistant and public widget Help Center"
            headerIcon={<BookOpen className="h-5 w-5" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => openScanModal()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                    >
                        <Globe className="h-3.5 w-3.5" />
                        Scan Website
                    </button>
                    <button
                        type="button"
                        onClick={openCreate}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        New Article
                    </button>
                </div>
            }
        >
            <Head title="Live Chat Knowledge Base" />
            <LiveChatNav />

            {/* KPI Strip */}
            <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="polaris-card p-3.5">
                    <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                        Total KB Articles
                    </div>
                    <div className="mt-1 text-xl font-bold text-[var(--crm-text)]">
                        {articles.length}
                    </div>
                </div>
                <div className="polaris-card p-3.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-[var(--crm-text-muted)]">
                        <span>Scanned Website Pages</span>
                        <Globe className="h-3.5 w-3.5 text-emerald-600" />
                    </div>
                    <div className="mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-400">
                        {scannedCount}
                    </div>
                </div>
                <div className="polaris-card p-3.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-[var(--crm-text-muted)]">
                        <span>Manual Articles</span>
                        <FileText className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                    </div>
                    <div className="mt-1 text-xl font-bold text-[var(--crm-text)]">
                        {manualCount}
                    </div>
                </div>
                <div className="polaris-card p-3.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-[var(--crm-text-muted)]">
                        <span>Published to AI &amp; Widget</span>
                        <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                    </div>
                    <div className="mt-1 text-xl font-bold text-indigo-700 dark:text-indigo-400">
                        {publishedCount}
                    </div>
                </div>
            </div>

            {/* Website Scanner Callout Banner */}
            <div className="polaris-card mb-4 flex flex-wrap items-center justify-between gap-3 border-emerald-200/80 bg-emerald-50/40 p-4 text-xs dark:border-emerald-500/25 dark:bg-emerald-500/5">
                <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
                        <Globe className="h-4.5 w-4.5" />
                    </div>
                    <div>
                        <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                            Website Knowledge Scanner
                        </h3>
                        <p className="mt-0.5 text-[var(--crm-text-muted)]">
                            Crawl any registered website, sitemap.xml, or public documentation URL to
                            automatically extract pages into Knowledge Base articles for your AI
                            Assistant and Live Chat widget.
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {websites.slice(0, 3).map((w) => (
                        <button
                            key={w.id}
                            type="button"
                            onClick={() => openScanModal(w.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <RefreshCw className="h-3 w-3 text-emerald-600" />
                            Scan {w.name}
                        </button>
                    ))}
                    <button
                        type="button"
                        onClick={() => openScanModal()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                    >
                        <Globe className="h-3.5 w-3.5" />
                        Scan Custom URL
                    </button>
                </div>
            </div>

            {/* Filters & Search Toolbar */}
            <div className="polaris-card mb-4 flex flex-wrap items-center justify-between gap-2.5 p-3 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                    {(
                        [
                            { id: 'all', label: `All (${articles.length})` },
                            { id: 'website_scan', label: `Scanned Pages (${scannedCount})` },
                            { id: 'manual', label: `Manual (${manualCount})` },
                        ] as const
                    ).map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setSourceFilter(tab.id)}
                            className={`rounded-lg px-2.5 py-1.5 font-semibold transition ${
                                sourceFilter === tab.id
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search title, content, URL..."
                            className="h-8 w-56 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-8 pr-2.5 text-xs focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>
                    <select
                        value={websiteFilter}
                        onChange={(e) => setWebsiteFilter(e.target.value)}
                        className="h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 text-xs"
                    >
                        <option value="">All Websites</option>
                        {websites.map((w) => (
                            <option key={w.id} value={String(w.id)}>
                                {w.name}
                            </option>
                        ))}
                    </select>
                    <select
                        value={statusFilter}
                        onChange={(e) =>
                            setStatusFilter(e.target.value as 'all' | 'published' | 'draft')
                        }
                        className="h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 text-xs"
                    >
                        <option value="all">Status: All</option>
                        <option value="published">Published</option>
                        <option value="draft">Draft</option>
                    </select>
                </div>
            </div>

            {/* Articles Grid */}
            {filteredArticles.length === 0 ? (
                <div className="polaris-card p-10 text-center text-xs">
                    <BookOpen className="mx-auto h-8 w-8 text-[var(--crm-text-muted)]/60" />
                    <h3 className="mt-2 text-sm font-semibold text-[var(--crm-text)]">
                        No knowledge base articles match your filter
                    </h3>
                    <p className="mt-1 text-[var(--crm-text-muted)]">
                        Click <strong>Scan Website</strong> to crawl pages automatically or create a
                        manual help article.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {filteredArticles.map((art) => {
                        const isScanned =
                            art.source_type === 'website_scan' || Boolean(art.source_url);
                        const isResyncing = resyncingId === art.id;
                        return (
                            <div
                                key={art.id}
                                className="polaris-card flex flex-col justify-between p-4 text-xs"
                            >
                                <div>
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <Badge
                                                variant={
                                                    art.status === 'published' ? 'emerald' : 'amber'
                                                }
                                            >
                                                {art.status}
                                            </Badge>
                                            <Badge variant="neutral">{art.category}</Badge>
                                            {isScanned ? (
                                                <Badge variant="sky">Scanned Page</Badge>
                                            ) : (
                                                <Badge variant="neutral">Manual</Badge>
                                            )}
                                            {art.website && (
                                                <Badge variant="indigo">{art.website.name}</Badge>
                                            )}
                                        </div>
                                        <div className="flex shrink-0 items-center gap-1">
                                            {art.source_url && (
                                                <button
                                                    type="button"
                                                    disabled={isResyncing}
                                                    onClick={() => void handleResyncArticle(art)}
                                                    title="Re-scan & sync from source webpage"
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] px-2 py-1 text-[11px] font-medium text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] disabled:opacity-50"
                                                >
                                                    <RefreshCw
                                                        className={`h-3 w-3 ${isResyncing ? 'animate-spin' : ''}`}
                                                    />
                                                    Sync
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => openEdit(art)}
                                                title="Edit article"
                                                className="rounded-lg border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                            >
                                                <Edit2 className="h-3.5 w-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (confirm(`Delete "${art.title}"?`)) {
                                                        router.delete(
                                                            `/livechat/knowledge-base/${art.id}`,
                                                            { preserveScroll: true },
                                                        );
                                                    }
                                                }}
                                                title="Delete article"
                                                className="rounded-lg border border-[var(--crm-border)] p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </div>

                                    <h3 className="mt-2.5 text-sm font-semibold text-[var(--crm-text)]">
                                        {art.title}
                                    </h3>

                                    {art.source_url && (
                                        <a
                                            href={art.source_url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-[11px] font-medium text-[var(--crm-accent)] hover:underline"
                                        >
                                            <Globe className="h-3 w-3 shrink-0" />
                                            <span className="truncate">{art.source_url}</span>
                                            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                        </a>
                                    )}

                                    <p className="mt-1.5 line-clamp-3 whitespace-pre-line leading-relaxed text-[var(--crm-text-muted)]">
                                        {art.summary || art.content}
                                    </p>
                                </div>

                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--crm-border)] pt-2.5 text-[11px] text-[var(--crm-text-muted)]">
                                    <div className="flex items-center gap-2">
                                        {art.word_count ? (
                                            <span>{art.word_count.toLocaleString()} words</span>
                                        ) : null}
                                        <span>·</span>
                                        <span>
                                            {art.is_public ? 'Widget + AI Grounding' : 'AI Grounding Only'}
                                        </span>
                                    </div>
                                    {art.last_scanned_at && (
                                        <span className="inline-flex items-center gap-1">
                                            <Clock className="h-3 w-3" />
                                            Synced{' '}
                                            {new Date(art.last_scanned_at).toLocaleDateString([], {
                                                month: 'short',
                                                day: 'numeric',
                                                hour: '2-digit',
                                                minute: '2-digit',
                                            })}
                                        </span>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Recent Website Scans History */}
            {scans.length > 0 && (
                <div className="polaris-card mt-5 p-4 text-xs">
                    <div className="mb-3 flex items-center justify-between">
                        <div>
                            <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                Recent Website Scans ({scans.length})
                            </h3>
                            <p className="text-[11px] text-[var(--crm-text-muted)]">
                                Crawl history, indexed page counts, and one-click re-scans.
                            </p>
                        </div>
                    </div>

                    <div className="divide-y divide-[var(--crm-border)]">
                        {scans.map((sc) => {
                            const isExpanded = expandedScanId === sc.id;
                            return (
                                <div key={sc.id} className="py-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <Badge
                                                    variant={
                                                        sc.status === 'completed'
                                                            ? 'emerald'
                                                            : sc.status === 'failed'
                                                              ? 'rose'
                                                              : 'amber'
                                                    }
                                                >
                                                    {sc.status}
                                                </Badge>
                                                <span className="truncate font-semibold text-[var(--crm-text)]">
                                                    {sc.target_url}
                                                </span>
                                                <Badge variant="neutral">{sc.scan_mode}</Badge>
                                                {sc.website && (
                                                    <Badge variant="indigo">{sc.website.name}</Badge>
                                                )}
                                            </div>
                                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--crm-text-muted)]">
                                                <span>{sc.pages_scanned} scanned</span>
                                                <span>·</span>
                                                <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                                    +{sc.articles_created} created
                                                </span>
                                                <span>·</span>
                                                <span className="font-medium text-sky-700 dark:text-sky-400">
                                                    ↻ {sc.articles_updated} updated
                                                </span>
                                                <span>·</span>
                                                <span>= {sc.articles_unchanged} unchanged</span>
                                                {sc.pages_skipped > 0 && (
                                                    <>
                                                        <span>·</span>
                                                        <span>{sc.pages_skipped} skipped</span>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                            {sc.scan_log && sc.scan_log.length > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setExpandedScanId(isExpanded ? null : sc.id)
                                                    }
                                                    className="rounded-lg border border-[var(--crm-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    {isExpanded ? 'Hide Pages' : 'View Pages'}
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    openScanModal(sc.website_id, sc.target_url)
                                                }
                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1 text-[11px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <RefreshCw className="h-3 w-3" />
                                                Re-scan
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    router.delete(
                                                        `/livechat/knowledge-base/scans/${sc.id}`,
                                                        { preserveScroll: true },
                                                    )
                                                }
                                                className="rounded-lg border border-[var(--crm-border)] p-1 text-[var(--crm-text-muted)] hover:text-rose-600"
                                                title="Delete scan log"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </div>

                                    {isExpanded && sc.scan_log && (
                                        <div className="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/30 p-2.5 text-[11px]">
                                            {sc.scan_log.map((row, idx) => (
                                                <div
                                                    key={idx}
                                                    className="flex items-center justify-between gap-2"
                                                >
                                                    <div className="min-w-0 truncate">
                                                        <span className="font-medium text-[var(--crm-text)]">
                                                            {row.title || row.url}
                                                        </span>{' '}
                                                        <span className="text-[var(--crm-text-muted)]">
                                                            ({row.url})
                                                        </span>
                                                        {row.error && (
                                                            <span className="ml-1 text-rose-600">
                                                                — {row.error}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className="shrink-0 font-semibold uppercase text-[10px]">
                                                        {row.status}
                                                        {row.word_count > 0
                                                            ? ` · ${row.word_count}w`
                                                            : ''}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Website Knowledge Scanner Modal */}
            <Modal
                open={scanModalOpen}
                onClose={() => !scanning && setScanModalOpen(false)}
                title="Scan Website into Knowledge Base"
                maxWidth="lg"
            >
                <form onSubmit={handleRunWebsiteScan} className="space-y-3.5 text-xs">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block font-medium text-[var(--crm-text)]">
                                Associate with Live Chat Website
                            </label>
                            <select
                                value={scanWebsiteId}
                                onChange={(e) => {
                                    const nextId = e.target.value;
                                    setScanWebsiteId(nextId);
                                    const found = websites.find((w) => String(w.id) === nextId);
                                    if (found?.url) {
                                        setScanTargetUrl(found.url);
                                    }
                                }}
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                            >
                                <option value="">All Websites (Global Workspace KB)</option>
                                {websites.map((w) => (
                                    <option key={w.id} value={String(w.id)}>
                                        {w.name} {w.domain ? `(${w.domain})` : ''}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1 block font-medium text-[var(--crm-text)]">
                                Target Website or Page URL *
                            </label>
                            <input
                                type="text"
                                required
                                value={scanTargetUrl}
                                onChange={(e) => setScanTargetUrl(e.target.value)}
                                placeholder="https://example.com"
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="mb-1 block font-medium text-[var(--crm-text)]">
                            Scan Strategy
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                            {(
                                [
                                    {
                                        id: 'crawl',
                                        title: 'Crawl Website',
                                        desc: 'Follows internal links & sitemap.xml',
                                    },
                                    {
                                        id: 'sitemap',
                                        title: 'Sitemap XML',
                                        desc: 'Indexes pages from /sitemap.xml',
                                    },
                                    {
                                        id: 'single_page',
                                        title: 'Single URL',
                                        desc: 'Scans only the exact page above',
                                    },
                                ] as const
                            ).map((mode) => (
                                <button
                                    key={mode.id}
                                    type="button"
                                    onClick={() => setScanMode(mode.id)}
                                    className={`rounded-xl border p-2.5 text-left transition ${
                                        scanMode === mode.id
                                            ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)]/8'
                                            : 'border-[var(--crm-border)] hover:bg-[var(--crm-surface-muted)]'
                                    }`}
                                >
                                    <div className="font-semibold text-[var(--crm-text)]">
                                        {mode.title}
                                    </div>
                                    <div className="mt-0.5 text-[10.5px] text-[var(--crm-text-muted)]">
                                        {mode.desc}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="mb-1 block font-medium text-[var(--crm-text)]">
                                Max Pages to Index
                            </label>
                            <select
                                disabled={scanMode === 'single_page'}
                                value={scanMode === 'single_page' ? 1 : scanMaxPages}
                                onChange={(e) => setScanMaxPages(Number(e.target.value))}
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 disabled:opacity-60"
                            >
                                <option value={1}>1 page</option>
                                <option value={5}>Up to 5 pages</option>
                                <option value={10}>Up to 10 pages (Recommended)</option>
                                <option value={15}>Up to 15 pages</option>
                                <option value={25}>Up to 25 pages</option>
                            </select>
                        </div>

                        <div>
                            <label className="mb-1 block font-medium text-[var(--crm-text)]">
                                Article Category
                            </label>
                            <input
                                value={scanCategory}
                                onChange={(e) => setScanCategory(e.target.value)}
                                placeholder="Auto (detects Pricing, FAQ, Docs...)"
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                            />
                        </div>
                    </div>

                    <div className="space-y-1.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/30 p-3">
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                checked={scanAutoPublish}
                                onChange={(e) => setScanAutoPublish(e.target.checked)}
                            />
                            <span>
                                Publish extracted articles immediately for the{' '}
                                <strong>AI Chat Assistant</strong>
                            </span>
                        </label>
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                checked={scanIsPublic}
                                onChange={(e) => setScanIsPublic(e.target.checked)}
                            />
                            <span>
                                Show extracted articles in the public{' '}
                                <strong>Widget Help Articles</strong> tab
                            </span>
                        </label>
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                checked={scanAiSummarize}
                                onChange={(e) => setScanAiSummarize(e.target.checked)}
                            />
                            <span className="inline-flex items-center gap-1">
                                <Sparkles className="h-3 w-3 text-indigo-600" />
                                Generate concise AI summaries for each scanned page
                            </span>
                        </label>
                    </div>

                    {scanError && (
                        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{scanError}</span>
                        </div>
                    )}

                    {latestScanResult && (
                        <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/75 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5 font-semibold text-emerald-900 dark:text-emerald-200">
                                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                    Scan Complete — {latestScanResult.pages_scanned} page(s) processed
                                </div>
                                <span className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                                    +{latestScanResult.articles_created} created · ↻{' '}
                                    {latestScanResult.articles_updated} updated · ={' '}
                                    {latestScanResult.articles_unchanged} unchanged
                                </span>
                            </div>
                            {latestScanResult.scan_log && latestScanResult.scan_log.length > 0 && (
                                <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg bg-white/80 p-2 text-[11px] dark:bg-slate-900/50">
                                    {latestScanResult.scan_log.map((item, i) => (
                                        <div
                                            key={i}
                                            className="flex items-center justify-between gap-2"
                                        >
                                            <span className="truncate text-[var(--crm-text)]">
                                                {item.title || item.url}
                                            </span>
                                            <span className="shrink-0 font-mono text-[10px] uppercase text-[var(--crm-text-muted)]">
                                                {item.status}
                                                {item.word_count ? ` (${item.word_count}w)` : ''}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    <div className="flex justify-end gap-2 pt-1">
                        <button
                            type="button"
                            disabled={scanning}
                            onClick={() => setScanModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-3 py-1.5"
                        >
                            {latestScanResult ? 'Done' : 'Cancel'}
                        </button>
                        <button
                            type="submit"
                            disabled={scanning || !scanTargetUrl.trim()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                            {scanning ? (
                                <>
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    Scanning Pages...
                                </>
                            ) : (
                                <>
                                    <Globe className="h-3.5 w-3.5" />
                                    Start Website Scan
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Manual Create / Edit Article Modal */}
            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editing ? 'Edit Knowledge Base Article' : 'New Knowledge Base Article'}
                maxWidth="md"
            >
                <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                    <div>
                        <label className="mb-1 block font-medium">Article Title *</label>
                        <input
                            required
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                        />
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                        <div>
                            <label className="mb-1 block font-medium">Category *</label>
                            <input
                                required
                                value={category}
                                onChange={(e) => setCategory(e.target.value)}
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block font-medium">Website Scope</label>
                            <select
                                value={websiteId}
                                onChange={(e) => setWebsiteId(e.target.value)}
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                            >
                                <option value="">All Websites</option>
                                {websites.map((w) => (
                                    <option key={w.id} value={w.id}>
                                        {w.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block font-medium">Status</label>
                            <select
                                value={status}
                                onChange={(e) =>
                                    setStatus(e.target.value as 'published' | 'draft')
                                }
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                            >
                                <option value="published">Published</option>
                                <option value="draft">Draft</option>
                            </select>
                        </div>
                    </div>
                    <div>
                        <label className="mb-1 block font-medium">Source Webpage URL (Optional)</label>
                        <input
                            type="url"
                            value={sourceUrl}
                            onChange={(e) => setSourceUrl(e.target.value)}
                            placeholder="https://example.com/pricing"
                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                        />
                    </div>
                    <div>
                        <label className="mb-1 block font-medium">Short Summary</label>
                        <input
                            value={summary}
                            onChange={(e) => setSummary(e.target.value)}
                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                        />
                    </div>
                    <div>
                        <label className="mb-1 block font-medium">
                            Full Content (Used by Widget &amp; AI Assistant) *
                        </label>
                        <textarea
                            required
                            rows={6}
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-2.5"
                        />
                    </div>
                    <label className="flex items-center gap-2">
                        <input
                            type="checkbox"
                            checked={isPublic}
                            onChange={(e) => setIsPublic(e.target.checked)}
                        />
                        <span>Display in public website chat widget Help tab</span>
                    </label>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-3 py-1.5"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 font-semibold text-white"
                        >
                            Save Article
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
