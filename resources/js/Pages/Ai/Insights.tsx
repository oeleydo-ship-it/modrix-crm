import React, { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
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
} from 'lucide-react';
import { Badge, type BadgeVariant, ScoreBadge } from '@/Components/Badge';
import AppLayout, { openAiCopilot } from '@/Layouts/AppLayout';
import type { AiConversation, AiInsight, AiMessage, PageProps } from '@/types';

interface ConversationWithLatest extends AiConversation {
    latest_message?: AiMessage | null;
}

interface AiInsightsProps {
    insights: AiInsight[];
    conversations: ConversationWithLatest[];
}

function categoryStyle(category: string): { label: string; variant: BadgeVariant } {
    const key = category.toLowerCase();
    if (key.includes('risk') || key.includes('overdue') || key.includes('burn')) {
        return { label: category.replace(/_/g, ' '), variant: 'rose' };
    }
    if (key.includes('stale') || key.includes('follow') || key.includes('warning')) {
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
}: AiInsightsProps) {
    const { currentRole, aiQuota } = usePage<PageProps>().props;
    const canEdit = currentRole !== 'viewer';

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
                onFinish: () => setScanning(false),
            },
        );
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
            title="AI Workspace Insights"
            subtitle="Proactive anomaly detection, deal risk alerts, and delivery recommendations."
            headerIcon={
                <Sparkles className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => openAiCopilot(null)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Bot className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                        Open AI Copilot
                    </button>

                    {canEdit && (
                        <button
                            type="button"
                            disabled={scanning || (aiQuota?.remaining ?? 0) < 1}
                            onClick={handleScan}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {scanning ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Radar className="h-3.5 w-3.5" />
                            )}
                            {scanning ? 'Scanning Workspace...' : 'Scan Workspace'}
                        </button>
                    )}
                </div>
            }
        >
            {/* Compact Metric Summary Strip */}
            <div className="mb-6 grid grid-cols-1 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] md:grid-cols-3 md:divide-x md:divide-y-0">
                <div className="p-4">
                    <div className="flex items-center justify-between text-[13px] text-[var(--crm-text-muted)]">
                        <span>Active Insights</span>
                        <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    </div>
                    <p className="mt-1.5 text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                        {activeInsights.length}
                    </p>
                </div>

                <div className="p-4">
                    <div className="flex items-center justify-between text-[13px] text-[var(--crm-text-muted)]">
                        <span>Resolved / Dismissed</span>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    </div>
                    <p className="mt-1.5 text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                        {dismissedInsights.length}
                    </p>
                </div>

                <div className="p-4">
                    <div className="flex items-center justify-between text-[13px] text-[var(--crm-text-muted)]">
                        <span>AI Credit Usage</span>
                        <Sparkles className="h-4 w-4 text-[var(--crm-accent)]" />
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between">
                        <p className="text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                            {aiQuota.used} / {aiQuota.limit}
                        </p>
                        <span className="text-xs text-[var(--crm-text-muted)]">
                            {aiQuota.remaining} remaining
                        </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--crm-border)]">
                        <div
                            className={`h-full rounded-full transition-all ${
                                quotaPercent >= 90
                                    ? 'bg-rose-600 dark:bg-rose-500'
                                    : quotaPercent >= 70
                                      ? 'bg-amber-500'
                                      : 'bg-[var(--crm-accent)]'
                            }`}
                            style={{ width: `${quotaPercent}%` }}
                        />
                    </div>
                </div>
            </div>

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
