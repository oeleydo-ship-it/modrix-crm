import React, { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertTriangle,
    ArrowUpRight,
    Bot,
    CheckCircle2,
    EyeOff,
    Loader2,
    MessageSquare,
    Radar,
    Sparkles,
    TrendingUp,
    Wrench,
    Zap,
} from 'lucide-react';
import { Badge, type BadgeVariant, ScoreBadge } from '@/Components/Badge';
import type { WorkspaceRadarData } from '@/Components/AiCopilotDrawer';
import AppLayout, { openAiCopilot } from '@/Layouts/AppLayout';
import type { AiConversation, AiInsight, AiMessage, PageProps } from '@/types';

interface ConversationWithLatest extends AiConversation {
    latest_message?: AiMessage | null;
}

interface AiInsightsProps {
    insights: AiInsight[];
    conversations: ConversationWithLatest[];
    radar?: WorkspaceRadarData;
}

function categoryStyle(category: string): { label: string; variant: BadgeVariant } {
    const key = category.toLowerCase();
    if (key.includes('risk') || key.includes('overdue') || key.includes('burn')) {
        return { label: category.replace(/_/g, ' '), variant: 'rose' };
    }
    if (key.includes('stale') || key.includes('follow') || key.includes('warning') || key.includes('pending')) {
        return { label: category.replace(/_/g, ' '), variant: 'amber' };
    }
    if (key.includes('opportunity') || key.includes('lead') || key.includes('upsell')) {
        return { label: category.replace(/_/g, ' '), variant: 'emerald' };
    }
    if (key.includes('deal') || key.includes('pipeline')) {
        return { label: category.replace(/_/g, ' '), variant: 'indigo' };
    }
    return { label: category.replace(/_/g, ' '), variant: 'sky' };
}

function entityLink(entityType: string, entityId: number | null): { href: string; label: string } | null {
    const type = entityType.toLowerCase();
    if (type === 'project' && entityId) {
        return { href: `/projects/${entityId}`, label: `View Project #${entityId}` };
    }
    if (type === 'contact' && entityId) {
        return { href: `/contacts/${entityId}`, label: `View Contact #${entityId}` };
    }
    if (type === 'company' && entityId) {
        return { href: `/companies/${entityId}`, label: `View Company #${entityId}` };
    }
    if (type === 'invoice' && entityId) {
        return { href: `/invoices/${entityId}`, label: `View Invoice #${entityId}` };
    }
    if (type === 'quote' && entityId) {
        return { href: `/quotes/${entityId}`, label: `View Quote #${entityId}` };
    }
    if (type === 'ticket' && entityId) {
        return { href: `/tickets/${entityId}`, label: `View Ticket #${entityId}` };
    }
    if (type === 'deal') {
        return { href: '/deals', label: entityId ? `Open Deals (#${entityId})` : 'Open Deals' };
    }
    if (type === 'task') {
        return { href: '/tasks', label: 'Open My Tasks' };
    }
    return null;
}

function formatDateTime(value?: string): string {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

export default function AiInsights({
    insights = [],
    conversations = [],
    radar: initialRadar,
}: AiInsightsProps) {
    const { currentRole, aiQuota } = usePage<PageProps>().props;
    const canEdit = currentRole !== 'viewer';

    const [radar, setRadar] = useState<WorkspaceRadarData | undefined>(initialRadar);
    const [severityTab, setSeverityTab] = useState<'all' | 'overdue' | 'pending' | 'attention' | 'recommendation'>('all');
    const [moduleFilter, setModuleFilter] = useState<string>('all');
    const [executingId, setExecutingId] = useState<string | null>(null);
    const [executedMap, setExecutedMap] = useState<Record<string, string>>({});
    const [filterTab, setFilterTab] = useState<'active' | 'dismissed' | 'all'>('active');
    const [scanning, setScanning] = useState(false);
    const [dismissingId, setDismissingId] = useState<number | null>(null);
    const [expandedConvId, setExpandedConvId] = useState<number | null>(null);

    const activeInsights = useMemo(
        () => insights.filter((i) => !i.dismissed),
        [insights],
    );
    const dismissedInsights = useMemo(
        () => insights.filter((i) => i.dismissed),
        [insights],
    );

    const visibleInsights = useMemo(() => {
        if (filterTab === 'active') return activeInsights;
        if (filterTab === 'dismissed') return dismissedInsights;
        return insights;
    }, [filterTab, activeInsights, dismissedInsights, insights]);

    const filteredRadarItems = useMemo(() => {
        const list = radar?.items ?? [];
        return list.filter((it) => {
            if (severityTab !== 'all' && it.severity !== severityTab) return false;
            if (moduleFilter !== 'all' && it.module !== moduleFilter) return false;
            return true;
        });
    }, [radar, severityTab, moduleFilter]);

    const quotaPercent = useMemo(() => {
        if (!aiQuota || aiQuota.limit <= 0) return 0;
        return Math.min(100, Math.round((aiQuota.used / aiQuota.limit) * 100));
    }, [aiQuota]);

    const handleScan = () => {
        if (!canEdit || scanning) return;
        setScanning(true);
        router.post(
            '/ai/insights/scan',
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    axios.get<WorkspaceRadarData>('/ai/radar').then((r) => setRadar(r.data)).catch(() => {});
                },
                onFinish: () => setScanning(false),
            },
        );
    };

    const handleExecuteRadarAction = async (
        id: string,
        actionType: string,
        targetId?: number | null,
        payload?: Record<string, any>,
    ) => {
        if (!canEdit || executingId) return;
        setExecutingId(id);
        try {
            const res = await axios.post('/ai/execute-action', {
                action_type: actionType,
                target_id: targetId ?? null,
                payload: payload ?? {},
            });
            const msg = (res.data?.message as string) || 'Modified.';
            setExecutedMap((prev) => ({ ...prev, [id]: msg }));
            if (res.data?.radar) {
                setRadar(res.data.radar as WorkspaceRadarData);
            }
            router.reload();
        } finally {
            setExecutingId(null);
        }
    };

    const handleDismiss = (insightId: number) => {
        if (!canEdit) return;
        setDismissingId(insightId);
        router.patch(
            `/ai/insights/${insightId}/dismiss`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setDismissingId(null),
            },
        );
    };

    return (
        <AppLayout
            title="AI Workspace Radar & Action Hub"
            subtitle="Omniscient workspace scanner across Deals, Leads, Contacts, Invoices, Quotations, Sales, Marketing, Delivery & Settings."
            headerIcon={
                <Sparkles className="h-4 w-4 text-white" />
            }
            headerActions={
                <div className="inline-flex items-center divide-x divide-[#747474] overflow-hidden rounded-full border border-[#747474] bg-white shadow-2xs">
                    <button
                        type="button"
                        onClick={() => openAiCopilot(null)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-semibold text-[#102D84] transition hover:bg-[#EEF4FF]"
                    >
                        <Bot className="h-3.5 w-3.5 text-[#102D84]" />
                        Ask AI Copilot
                    </button>

                    {canEdit && (radar?.summary?.overdue_count ?? 0) > 0 && (
                        <button
                            type="button"
                            disabled={executingId === 'batch-all'}
                            onClick={() =>
                                void handleExecuteRadarAction(
                                    'batch-all',
                                    'batch.fix_all_overdue',
                                )
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-semibold text-[#BA0517] transition hover:bg-[#FEE8EB]"
                        >
                            {executingId === 'batch-all' ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Zap className="h-3.5 w-3.5" />
                            )}
                            Fix All Overdue ({radar?.summary?.overdue_count})
                        </button>
                    )}

                    {canEdit && (
                        <button
                            type="button"
                            disabled={scanning || (aiQuota?.remaining ?? 0) < 1}
                            onClick={handleScan}
                            className="inline-flex items-center gap-1.5 bg-[#102D84] px-4 py-1.5 text-[12.5px] font-semibold text-white transition hover:bg-[#0B2060] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {scanning ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Radar className="h-3.5 w-3.5" />
                            )}
                            {scanning ? 'Scanning Everything...' : 'Full Workspace Scan'}
                        </button>
                    )}
                </div>
            }
        >
            {/* 6-Column Omniscient Telemetry Strip */}
            <div className="mb-5 grid grid-cols-2 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-2xs sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
                <div className="p-4">
                    <div className="text-[12px] font-medium text-[#8E1F0B]">
                        Overdue Items
                    </div>
                    <p className="mt-1 text-[20px] font-bold tabular-nums text-[#BA0517]">
                        {radar?.summary?.overdue_count ?? 0}
                    </p>
                </div>

                <div className="p-4">
                    <div className="text-[12px] font-medium text-[#66460D]">
                        Pending Dispatch / Action
                    </div>
                    <p className="mt-1 text-[20px] font-bold tabular-nums text-[#DD7A01]">
                        {radar?.summary?.pending_count ?? 0}
                    </p>
                </div>

                <div className="p-4">
                    <div className="text-[12px] font-medium text-[#102D84]">
                        Requires Attention
                    </div>
                    <p className="mt-1 text-[20px] font-bold tabular-nums text-[#102D84]">
                        {radar?.summary?.attention_count ?? 0}
                    </p>
                </div>

                <div className="p-4">
                    <div className="text-[12px] font-medium text-[#0C5132]">
                        AI Recommendations
                    </div>
                    <p className="mt-1 text-[20px] font-bold tabular-nums text-[#2E844A]">
                        {radar?.summary?.recommendation_count ?? 0}
                    </p>
                </div>

                <div className="p-4">
                    <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                        Overdue Invoice Balance
                    </div>
                    <p className="mt-1 text-[17px] font-bold tabular-nums text-[#BA0517]">
                        {radar?.summary?.currency ?? 'USD'}{' '}
                        {(radar?.summary?.overdue_invoices_total ?? 0).toLocaleString()}
                    </p>
                </div>

                <div className="p-4">
                    <div className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                        Pending Quote Value
                    </div>
                    <p className="mt-1 text-[17px] font-bold tabular-nums text-[var(--crm-text)]">
                        {radar?.summary?.currency ?? 'USD'}{' '}
                        {(radar?.summary?.pending_quotes_total ?? 0).toLocaleString()}
                    </p>
                </div>
            </div>

            {/* Omniscient Workspace Attention & Modification Radar Card */}
            {radar && (
                <div className="polaris-card mb-6 overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] bg-[#FAFAFB] px-5 py-3.5">
                        <div>
                            <h2 className="text-[16px] font-bold text-[#181818]">
                                Live Workspace Attention &amp; Modification Queue ({filteredRadarItems.length})
                            </h2>
                            <p className="text-[12px] text-[#444444]">
                                Real-time scan across Invoices, Quotations, Deals, Leads, Contacts, Sales, Marketing, Delivery &amp; Settings—click any action to modify immediately.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                            {(
                                [
                                    { key: 'all', label: `All (${radar.summary.total_actionable})` },
                                    { key: 'overdue', label: `Overdue (${radar.summary.overdue_count})` },
                                    { key: 'pending', label: `Pending (${radar.summary.pending_count})` },
                                    { key: 'attention', label: `Attention (${radar.summary.attention_count})` },
                                    { key: 'recommendation', label: `Recommendations (${radar.summary.recommendation_count})` },
                                ] as const
                            ).map((t) => (
                                <button
                                    key={t.key}
                                    type="button"
                                    onClick={() => setSeverityTab(t.key)}
                                    className={`rounded-full px-3 py-1 text-[12px] font-semibold transition ${
                                        severityTab === t.key
                                            ? 'bg-[#102D84] text-white'
                                            : 'border border-[#D8DDE6] bg-white text-[#444444] hover:text-[#181818]'
                                    }`}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Module Filter Strip */}
                    <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E5E7EB] px-5 py-2.5">
                        {[
                            { key: 'all', label: 'All Modules' },
                            { key: 'invoices', label: 'Invoices' },
                            { key: 'quotes', label: 'Quotations' },
                            { key: 'deals', label: 'Deals' },
                            { key: 'leads', label: 'Leads' },
                            { key: 'contacts', label: 'Contacts' },
                            { key: 'sales', label: 'Sales' },
                            { key: 'marketing', label: 'Marketing' },
                            { key: 'delivery', label: 'Tasks & Tickets' },
                            { key: 'settings', label: 'Settings' },
                        ].map((m) => (
                            <button
                                key={m.key}
                                type="button"
                                onClick={() => setModuleFilter(m.key)}
                                className={`rounded-lg px-2.5 py-1 text-[11.5px] font-medium transition ${
                                    moduleFilter === m.key
                                        ? 'bg-[#EEF4FF] font-semibold text-[#102D84] ring-1 ring-[#102D84]/30'
                                        : 'text-[#444444] hover:bg-[#F3F3F3]'
                                }`}
                            >
                                {m.label}
                            </button>
                        ))}
                    </div>

                    {filteredRadarItems.length === 0 ? (
                        <div className="px-6 py-10 text-center">
                            <CheckCircle2 className="mx-auto h-7 w-7 text-[#2E844A]" />
                            <p className="mt-2 text-[14px] font-semibold text-[#181818]">
                                No overdue or pending items in this filter
                            </p>
                        </div>
                    ) : (
                        <div className="divide-y divide-[#E5E7EB]">
                            {filteredRadarItems.map((item) => {
                                const appliedMsg = executedMap[item.id];
                                const running = executingId === item.id;
                                const badgeVariant: BadgeVariant =
                                    item.severity === 'overdue'
                                        ? 'rose'
                                        : item.severity === 'pending'
                                          ? 'amber'
                                          : item.severity === 'attention'
                                            ? 'indigo'
                                            : 'emerald';

                                return (
                                    <div
                                        key={item.id}
                                        className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-[#FAFAFB]"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <Badge variant={badgeVariant} size="sm">
                                                    {item.severity.toUpperCase()}
                                                </Badge>
                                                <span className="rounded bg-[#F3F3F3] px-2 py-0.5 text-[10.5px] font-semibold uppercase text-[#444444]">
                                                    {item.module}
                                                </span>
                                                <span className="text-[14px] font-semibold text-[#181818]">
                                                    {item.title}
                                                </span>
                                            </div>
                                            <p className="mt-1 text-[12.5px] text-[#444444]">
                                                {item.description}
                                            </p>
                                        </div>

                                        <div className="flex shrink-0 items-center gap-2">
                                            {item.href && (
                                                <Link
                                                    href={item.href}
                                                    className="inline-flex items-center gap-1 rounded-full border border-[#747474] bg-white px-3 py-1 text-[12px] font-semibold text-[#102D84] hover:bg-[#EEF4FF]"
                                                >
                                                    <span>View</span>
                                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                                </Link>
                                            )}

                                            {item.action && canEdit && (
                                                appliedMsg ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#CDFEE1] px-3 py-1 text-[12px] font-semibold text-[#0C5132]">
                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                        {appliedMsg}
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        disabled={running}
                                                        onClick={() =>
                                                            void handleExecuteRadarAction(
                                                                item.id,
                                                                item.action!.action_type,
                                                                item.action!.target_id,
                                                                item.action!.payload,
                                                            )
                                                        }
                                                        className="inline-flex items-center gap-1.5 rounded-full bg-[#102D84] px-4 py-1 text-[12px] font-semibold text-white transition hover:bg-[#0B2060] disabled:opacity-50"
                                                    >
                                                        {running ? (
                                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                        ) : (
                                                            <Wrench className="h-3.5 w-3.5" />
                                                        )}
                                                        <span>{item.action.label}</span>
                                                    </button>
                                                )
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
                {/* Insights Column */}
                <div className="space-y-4 xl:col-span-2">
                    <div className="flex items-center justify-between">
                        <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1">
                            {(
                                [
                                    { key: 'active', label: `Active (${activeInsights.length})` },
                                    {
                                        key: 'dismissed',
                                        label: `Dismissed (${dismissedInsights.length})`,
                                    },
                                    { key: 'all', label: `All (${insights.length})` },
                                ] as const
                            ).map((tab) => (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => setFilterTab(tab.key)}
                                    className={`rounded-md px-3 py-1.5 text-[13px] font-semibold transition ${
                                        filterTab === tab.key
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {visibleInsights.length === 0 ? (
                        <div className="polaris-card border-dashed px-6 py-14 text-center">
                            <TrendingUp className="mx-auto h-9 w-9 text-[var(--crm-text-muted)]" />
                            <h3 className="mt-3 text-sm font-semibold text-[var(--crm-text)]">
                                {filterTab === 'active'
                                    ? 'No active insights right now'
                                    : 'No insights in this view'}
                            </h3>
                            <p className="mt-1 text-xs text-[var(--crm-text-muted)]">
                                Run a workspace scan to detect stale deals, overdue deliverables, and
                                budget risks.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {visibleInsights.map((insight) => {
                                const cat = categoryStyle(insight.category);
                                const link = entityLink(insight.entity_type, insight.entity_id);
                                return (
                                    <div
                                        key={insight.id}
                                        className={`polaris-card p-5 transition ${
                                            insight.dismissed
                                                ? 'opacity-70'
                                                : 'hover:border-[var(--crm-border-strong)]'
                                        }`}
                                    >
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <Badge variant={cat.variant} dot>
                                                    <span className="capitalize">{cat.label}</span>
                                                </Badge>
                                                <ScoreBadge
                                                    score={insight.confidence}
                                                    suffix="% confidence"
                                                />
                                                <Badge variant="neutral">
                                                    <span className="capitalize">
                                                        {insight.entity_type}
                                                    </span>
                                                </Badge>
                                            </div>

                                            {canEdit && !insight.dismissed && (
                                                <button
                                                    type="button"
                                                    disabled={dismissingId === insight.id}
                                                    onClick={() => handleDismiss(insight.id)}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                                >
                                                    <EyeOff className="h-3 w-3" />
                                                    Dismiss
                                                </button>
                                            )}
                                        </div>

                                        <h3 className="mt-3 text-[15px] font-semibold text-[var(--crm-text)]">
                                            {insight.title}
                                        </h3>
                                        <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--crm-text-muted)]">
                                            {insight.summary}
                                        </p>

                                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--crm-border)] pt-3">
                                            <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                Detected {formatDateTime(insight.created_at)}
                                            </span>

                                            <div className="flex items-center gap-3">
                                                {(insight.entity_type === 'contact' ||
                                                    insight.entity_type === 'deal' ||
                                                    insight.entity_type === 'project') &&
                                                    insight.entity_id && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openAiCopilot({
                                                                    type: insight.entity_type as
                                                                        | 'contact'
                                                                        | 'deal'
                                                                        | 'project',
                                                                    id: insight.entity_id!,
                                                                    label: insight.title,
                                                                })
                                                            }
                                                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--crm-accent)] hover:underline"
                                                        >
                                                            <Sparkles className="h-3 w-3" />
                                                            Ask Copilot
                                                        </button>
                                                    )}

                                                {link && (
                                                    <Link
                                                        href={link.href}
                                                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                    >
                                                        {link.label}
                                                        <ArrowUpRight className="h-3.5 w-3.5" />
                                                    </Link>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Recent AI Conversations Viewer */}
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--crm-text)]">
                            <MessageSquare className="h-4 w-4 text-[var(--crm-accent)]" />
                            Recent AI Conversations
                        </h2>
                        <span className="text-xs tabular-nums text-[var(--crm-text-muted)]">
                            {conversations.length}
                        </span>
                    </div>

                    {conversations.length === 0 ? (
                        <div className="polaris-card border-dashed p-6 text-center text-xs text-[var(--crm-text-muted)]">
                            No Copilot conversations yet. Click &ldquo;Open AI Copilot&rdquo; to
                            start your first thread.
                        </div>
                    ) : (
                        <div className="space-y-2.5">
                            {conversations.map((conv) => {
                                const msgList = conv.messages ?? [];
                                const latestMsg =
                                    conv.latest_message ??
                                    (msgList.length > 0 ? msgList[msgList.length - 1] : null);
                                const isExpanded = expandedConvId === conv.id;

                                return (
                                    <div
                                        key={conv.id}
                                        className="polaris-card p-4"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <h3 className="truncate text-xs font-semibold text-[var(--crm-text)]">
                                                    {conv.title || `Conversation #${conv.id}`}
                                                </h3>
                                                <div className="mt-1 flex items-center gap-2">
                                                    {conv.context_type ? (
                                                        <Badge variant="indigo">
                                                            <span className="capitalize">
                                                                {conv.context_type}
                                                                {conv.context_id
                                                                    ? ` #${conv.context_id}`
                                                                    : ''}
                                                            </span>
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant="neutral">Workspace</Badge>
                                                    )}
                                                    <span className="text-[10px] text-[var(--crm-text-muted)]">
                                                        {formatDateTime(conv.updated_at)}
                                                    </span>
                                                </div>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setExpandedConvId(isExpanded ? null : conv.id)
                                                }
                                                className="shrink-0 text-[11px] font-medium text-[var(--crm-accent)] hover:underline"
                                            >
                                                {isExpanded ? 'Hide' : 'Preview'}
                                            </button>
                                        </div>

                                        {latestMsg && !isExpanded && (
                                            <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[var(--crm-text-muted)]">
                                                {latestMsg.content}
                                            </p>
                                        )}

                                        {isExpanded && (
                                            <div className="mt-3 space-y-2 border-t border-[var(--crm-border)] pt-3">
                                                {msgList.length > 0 ? (
                                                    msgList.slice(-4).map((m) => (
                                                        <div
                                                            key={m.id}
                                                            className={`rounded-lg px-2.5 py-2 text-[11px] leading-relaxed ${
                                                                m.role === 'user'
                                                                    ? 'border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] font-medium text-[var(--crm-text)]'
                                                                    : 'bg-[var(--crm-surface-muted)]/60 text-[var(--crm-text-muted)]'
                                                            }`}
                                                        >
                                                            <span className="mr-1.5 font-semibold uppercase text-[var(--crm-text-muted)]">
                                                                {m.role}:
                                                            </span>
                                                            {m.content}
                                                        </div>
                                                    ))
                                                ) : latestMsg ? (
                                                    <div className="rounded-lg bg-[var(--crm-surface-muted)] px-2.5 py-2 text-[11px] text-[var(--crm-text)]">
                                                        {latestMsg.content}
                                                    </div>
                                                ) : (
                                                    <p className="text-[11px] text-[var(--crm-text-muted)]">
                                                        No message preview available.
                                                    </p>
                                                )}

                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        openAiCopilot(
                                                            (conv.context_type === 'contact' ||
                                                                conv.context_type === 'deal' ||
                                                                conv.context_type === 'project') &&
                                                                conv.context_id
                                                                ? {
                                                                      type: conv.context_type,
                                                                      id: conv.context_id,
                                                                      label:
                                                                          conv.title ??
                                                                          `${conv.context_type} #${conv.context_id}`,
                                                                  }
                                                                : null,
                                                        )
                                                    }
                                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--crm-accent)] hover:underline"
                                                >
                                                    <Sparkles className="h-3 w-3" />
                                                    Continue in Copilot
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </AppLayout>
    );
}
