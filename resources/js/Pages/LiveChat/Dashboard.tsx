import React, { useEffect } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    Activity,
    AlertCircle,
    ArrowRight,
    CheckCircle2,
    Clock,
    Globe,
    Headphones,
    Inbox,
    MessageSquare,
    Plus,
    Star,
    UserCheck,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import LiveChatNav, { formatDuration } from '@/Components/LiveChat/LiveChatNav';
import { getEchoInstance, type EchoClientConfig } from '@/lib/echo';
import type {
    LiveChatConversationSummary,
    LiveChatVisitorRecord,
} from '@/types/livechat';

interface DashboardProps {
    stats: {
        active_conversations: number;
        waiting_for_agent: number;
        unassigned_conversations: number;
        online_agents: number;
        active_visitors: number;
        avg_first_response_seconds: number;
        avg_resolution_seconds: number;
        missed_conversations: number;
    };
    activeConversations: LiveChatConversationSummary[];
    waitingQueue: LiveChatConversationSummary[];
    onlineVisitors: LiveChatVisitorRecord[];
    recentEvents: Array<{
        id: number;
        event_type: string;
        description: string;
        created_at: string;
        actor_user?: { id: number; name: string } | null;
    }>;
    performance: {
        today: number;
        this_week: number;
        avg_response_seconds: number;
        avg_resolution_seconds: number;
        csat_average: number;
        resolved_count: number;
        unanswered_count: number;
    };
    websites: Array<{
        id: number;
        name: string;
        domain: string;
        status: string;
        installation_status: string;
    }>;
    agentPresence?: { status: 'online' | 'away' | 'offline' } | null;
    filters: { website_id: number | null; days: number };
    echoConfig?: EchoClientConfig | null;
}

export default function LiveChatDashboard({
    stats,
    activeConversations,
    waitingQueue,
    onlineVisitors,
    recentEvents,
    performance,
    websites,
    agentPresence,
    filters,
    echoConfig,
}: DashboardProps) {
    const { currentOrg } = usePage().props as { currentOrg?: { id: number } | null };

    useEffect(() => {
        if (!currentOrg?.id || !echoConfig?.enabled) return;
        const echo = getEchoInstance(echoConfig);
        if (!echo) return;
        const ch = echo.private(`chat.org.${currentOrg.id}.livechat`);
        ch.listen('.livechat.event', () => {
            router.reload();
        });
        return () => {
            echo.leave(`chat.org.${currentOrg.id}.livechat`);
        };
    }, [currentOrg?.id, echoConfig]);

    const applyFilter = (patch: Partial<DashboardProps['filters']>) => {
        const next = { ...filters, ...patch };
        router.get(
            '/livechat',
            {
                website_id: next.website_id || undefined,
                days: next.days,
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    const kpis = [
        { label: 'Active Conversations', value: stats.active_conversations, icon: MessageSquare, tone: 'text-emerald-600' },
        { label: 'Waiting for Agent', value: stats.waiting_for_agent, icon: Clock, tone: 'text-amber-600' },
        { label: 'Unassigned', value: stats.unassigned_conversations, icon: Inbox, tone: 'text-indigo-600' },
        { label: 'Online Agents', value: stats.online_agents, icon: Headphones, tone: 'text-emerald-600' },
        { label: 'Active Visitors', value: stats.active_visitors, icon: Globe, tone: 'text-sky-600' },
        { label: 'Avg First Response', value: formatDuration(stats.avg_first_response_seconds), icon: UserCheck, tone: 'text-[var(--crm-text)]' },
        { label: 'Avg Resolution Time', value: formatDuration(stats.avg_resolution_seconds), icon: CheckCircle2, tone: 'text-[var(--crm-text)]' },
        { label: 'Missed Conversations', value: stats.missed_conversations, icon: AlertCircle, tone: 'text-rose-600' },
    ];

    return (
        <AppLayout
            title="Live Chat Support"
            subtitle="Real-time website visitor messaging, routing, and support queue"
            headerIcon={<Headphones className="h-5 w-5" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <select
                        value={filters.website_id ?? ''}
                        onChange={(e) =>
                            applyFilter({
                                website_id: e.target.value ? Number(e.target.value) : null,
                            })
                        }
                        className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-xs text-[var(--crm-text)]"
                    >
                        <option value="">All Websites</option>
                        {websites.map((w) => (
                            <option key={w.id} value={w.id}>
                                {w.name} ({w.domain})
                            </option>
                        ))}
                    </select>
                    <select
                        value={filters.days}
                        onChange={(e) => applyFilter({ days: Number(e.target.value) })}
                        className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-xs text-[var(--crm-text)]"
                    >
                        <option value={1}>Today</option>
                        <option value={7}>Last 7 Days</option>
                        <option value={30}>Last 30 Days</option>
                        <option value={90}>Last 90 Days</option>
                    </select>
                    <Link
                        href="/livechat/settings?section=websites"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-xs font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Add Website Widget
                    </Link>
                    <Link
                        href="/livechat/conversations"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                    >
                        Open Agent Workspace
                        <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                </div>
            }
        >
            <Head title="Live Chat Dashboard" />
            <LiveChatNav presenceStatus={agentPresence?.status ?? 'online'} />

            {/* 8 KPI Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
                {kpis.map((k) => {
                    const Icon = k.icon;
                    return (
                        <div key={k.label} className="polaris-card p-3.5">
                            <div className="flex items-center justify-between text-[11px] font-medium text-[var(--crm-text-muted)]">
                                <span className="truncate">{k.label}</span>
                                <Icon className={`h-3.5 w-3.5 shrink-0 ${k.tone}`} />
                            </div>
                            <div className={`mt-1.5 text-lg font-bold tabular-nums ${k.tone}`}>
                                {k.value}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Main Grid: Active Conversations + Waiting Queue + Online Visitors */}
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
                {/* Active Conversations */}
                <div className="polaris-card p-4 lg:col-span-2">
                    <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
                        <div>
                            <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                Active Conversations
                            </h3>
                            <p className="text-xs text-[var(--crm-text-muted)]">
                                Ongoing visitor conversations across registered websites
                            </p>
                        </div>
                        <Link
                            href="/livechat/conversations"
                            className="text-xs font-semibold text-[var(--crm-accent)] hover:underline"
                        >
                            View all →
                        </Link>
                    </div>

                    {activeConversations.length === 0 ? (
                        <div className="py-10 text-center text-xs text-[var(--crm-text-muted)]">
                            No active visitor conversations right now. Install a website widget in{' '}
                            <Link href="/livechat/settings" className="font-semibold text-[var(--crm-accent)] underline">
                                Websites &amp; Installation
                            </Link>{' '}
                            to start receiving chats.
                        </div>
                    ) : (
                        <div className="divide-y divide-[var(--crm-border)]">
                            {activeConversations.map((c) => (
                                <Link
                                    key={c.id}
                                    href={`/livechat/conversations?conversation=${c.id}`}
                                    className="flex items-center justify-between gap-3 py-3 transition hover:bg-[var(--crm-surface-muted)]/50 px-2 rounded-lg"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2">
                                            <span
                                                className={`h-2 w-2 rounded-full ${
                                                    c.visitor_online ? 'bg-emerald-500' : 'bg-slate-300'
                                                }`}
                                            />
                                            <span className="truncate text-xs font-semibold text-[var(--crm-text)]">
                                                {c.visitor_name}
                                            </span>
                                            <span className="text-[11px] font-mono text-[var(--crm-text-muted)]">
                                                {c.conversation_number}
                                            </span>
                                            {c.website_name && (
                                                <Badge variant="neutral">{c.website_name}</Badge>
                                            )}
                                            <Badge
                                                variant={
                                                    c.status === 'open'
                                                        ? 'emerald'
                                                        : c.status === 'waiting' || c.status === 'new'
                                                          ? 'amber'
                                                          : 'indigo'
                                                }
                                            >
                                                {c.status}
                                            </Badge>
                                        </div>
                                        <p className="mt-0.5 truncate text-xs text-[var(--crm-text-muted)]">
                                            {c.last_message_preview || 'Started chat'}
                                        </p>
                                    </div>
                                    <div className="shrink-0 text-right">
                                        {c.assigned_agent ? (
                                            <span className="text-[11px] font-medium text-[var(--crm-text)]">
                                                {c.assigned_agent.name}
                                            </span>
                                        ) : (
                                            <Badge variant="amber">Unassigned</Badge>
                                        )}
                                        {c.unread_for_agents > 0 && (
                                            <div className="mt-1">
                                                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[10px] font-bold text-white">
                                                    {c.unread_for_agents}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </Link>
                            ))}
                        </div>
                    )}
                </div>

                {/* Waiting Queue */}
                <div className="polaris-card p-4">
                    <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
                        <div>
                            <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                Waiting Queue
                            </h3>
                            <p className="text-xs text-[var(--crm-text-muted)]">
                                Visitors awaiting agent pickup
                            </p>
                        </div>
                        <Badge variant={waitingQueue.length > 0 ? 'amber' : 'emerald'}>
                            {waitingQueue.length} waiting
                        </Badge>
                    </div>

                    {waitingQueue.length === 0 ? (
                        <div className="py-10 text-center text-xs text-[var(--crm-text-muted)]">
                            Queue is clear — no visitors waiting.
                        </div>
                    ) : (
                        <div className="mt-2 space-y-2">
                            {waitingQueue.map((w) => (
                                <div
                                    key={w.id}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-2.5"
                                >
                                    <div className="min-w-0">
                                        <div className="truncate text-xs font-semibold text-[var(--crm-text)]">
                                            {w.visitor_name}
                                        </div>
                                        <div className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                            Waiting {formatDuration(w.waiting_seconds)} · {w.website_name}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            router.post(
                                                `/livechat/conversations/${w.id}/assign`,
                                                { action: 'assign_me' },
                                                {
                                                    onSuccess: () =>
                                                        router.visit(
                                                            `/livechat/conversations?conversation=${w.id}`,
                                                        ),
                                                },
                                            )
                                        }
                                        className="shrink-0 rounded-lg bg-[var(--crm-primary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                    >
                                        Pick Up
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Bottom Grid: Online Visitors + Performance Overview + Recent Activity */}
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
                {/* Online Visitors */}
                <div className="polaris-card p-4">
                    <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
                        <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                            Online Visitors ({onlineVisitors.length})
                        </h3>
                        <Link
                            href="/livechat/visitors?segment=active"
                            className="text-xs font-medium text-[var(--crm-accent)] hover:underline"
                        >
                            All visitors
                        </Link>
                    </div>
                    {onlineVisitors.length === 0 ? (
                        <p className="py-8 text-center text-xs text-[var(--crm-text-muted)]">
                            No live visitors browsing right now.
                        </p>
                    ) : (
                        <div className="mt-2 space-y-2">
                            {onlineVisitors.slice(0, 8).map((v) => (
                                <div
                                    key={v.id}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] px-3 py-2 text-xs"
                                >
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 font-medium text-[var(--crm-text)]">
                                            <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                            <span className="truncate">
                                                {v.name || v.email || `Visitor #${v.visitor_token.slice(-6)}`}
                                            </span>
                                        </div>
                                        <div className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                            {v.current_page_title || v.current_url || v.website?.domain}
                                        </div>
                                    </div>
                                    <span className="shrink-0 text-[10.5px] text-[var(--crm-text-muted)]">
                                        {v.browser} · {v.device_type}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Performance Overview */}
                <div className="polaris-card p-4">
                    <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
                        <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                            Performance Overview
                        </h3>
                        <Link
                            href="/livechat/reports"
                            className="text-xs font-medium text-[var(--crm-accent)] hover:underline"
                        >
                            Full reports
                        </Link>
                    </div>
                    <div className="mt-3 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between">
                            <span className="text-[var(--crm-text-muted)]">Conversations Today</span>
                            <span className="font-semibold text-[var(--crm-text)]">{performance.today}</span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-[var(--crm-text-muted)]">Conversations This Week</span>
                            <span className="font-semibold text-[var(--crm-text)]">{performance.this_week}</span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-[var(--crm-text-muted)]">Average Response Time</span>
                            <span className="font-semibold text-[var(--crm-text)]">
                                {formatDuration(performance.avg_response_seconds)}
                            </span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-[var(--crm-text-muted)]">Average Resolution Time</span>
                            <span className="font-semibold text-[var(--crm-text)]">
                                {formatDuration(performance.avg_resolution_seconds)}
                            </span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-[var(--crm-text-muted)]">Customer Satisfaction</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                                {performance.csat_average > 0 ? `${performance.csat_average} / 5.0` : '—'}
                            </span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-[var(--crm-text-muted)]">Conversations Resolved</span>
                            <span className="font-semibold text-emerald-600">{performance.resolved_count}</span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-[var(--crm-text-muted)]">Unanswered Conversations</span>
                            <span className="font-semibold text-rose-600">{performance.unanswered_count}</span>
                        </div>
                    </div>
                </div>

                {/* Recent Activity */}
                <div className="polaris-card p-4">
                    <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
                        <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                            Recent Activity
                        </h3>
                        <Activity className="h-4 w-4 text-[var(--crm-text-muted)]" />
                    </div>
                    {recentEvents.length === 0 ? (
                        <p className="py-8 text-center text-xs text-[var(--crm-text-muted)]">
                            No recent live chat activity yet.
                        </p>
                    ) : (
                        <div className="mt-2 space-y-2 max-h-64 overflow-y-auto">
                            {recentEvents.map((ev) => (
                                <div key={ev.id} className="border-b border-[var(--crm-border)] pb-2 last:border-0 text-xs">
                                    <div className="font-medium text-[var(--crm-text)]">
                                        {ev.description}
                                    </div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                        {ev.actor_user?.name || 'System'} ·{' '}
                                        {new Date(ev.created_at).toLocaleTimeString([], {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </AppLayout>
    );
}
