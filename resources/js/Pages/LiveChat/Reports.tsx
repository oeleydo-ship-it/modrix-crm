import React from 'react';
import { Head, router } from '@inertiajs/react';
import { BarChart3, Star } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import LiveChatNav, { formatDuration } from '@/Components/LiveChat/LiveChatNav';

interface ReportsProps {
    conversationStats: {
        total: number;
        open: number;
        resolved: number;
        unanswered: number;
        avg_first_response_seconds: number;
        avg_resolution_seconds: number;
    };
    agentPerformance: Array<{
        id: number;
        name: string;
        handled: number;
        resolved: number;
        avg_response_seconds: number;
        avg_resolution_seconds: number;
        csat_score: number | null;
        active_workload: number;
    }>;
    visitorAnalytics: {
        total_visitors: number;
        unique_visitors: number;
        returning_visitors: number;
        converted_leads: number;
        conversion_rate: number;
        by_website: Array<{
            id: number;
            name: string;
            domain: string;
            visitors_count: number;
            conversations_count: number;
        }>;
        by_page: Array<{ current_page_url: string; total: number }>;
    };
    websites: Array<{ id: number; name: string }>;
    departments: Array<{ id: number; name: string }>;
    agents: Array<{ id: number; name: string }>;
    filters: {
        days: number;
        website_id: number | null;
        department_id: number | null;
        agent_id: number | null;
        status: string;
    };
}

export default function LiveChatReports({
    conversationStats,
    agentPerformance,
    visitorAnalytics,
    websites,
    departments,
    agents,
    filters,
}: ReportsProps) {
    const applyFilter = (patch: Partial<ReportsProps['filters']>) => {
        const next = { ...filters, ...patch };
        router.get(
            '/livechat/reports',
            {
                days: next.days,
                website_id: next.website_id || undefined,
                department_id: next.department_id || undefined,
                agent_id: next.agent_id || undefined,
                status: next.status || undefined,
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    return (
        <AppLayout
            title="Live Chat Reports & Analytics"
            subtitle="Conversation metrics, agent SLAs, customer satisfaction, and visitor conversion"
            headerIcon={<BarChart3 className="h-5 w-5" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                        value={filters.days}
                        onChange={(e) => applyFilter({ days: Number(e.target.value) })}
                        className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                    >
                        <option value={7}>Last 7 Days</option>
                        <option value={30}>Last 30 Days</option>
                        <option value={90}>Last 90 Days</option>
                        <option value={365}>Last 12 Months</option>
                    </select>
                    <select
                        value={filters.website_id ?? ''}
                        onChange={(e) =>
                            applyFilter({
                                website_id: e.target.value ? Number(e.target.value) : null,
                            })
                        }
                        className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                    >
                        <option value="">All Websites</option>
                        {websites.map((w) => (
                            <option key={w.id} value={w.id}>
                                {w.name}
                            </option>
                        ))}
                    </select>
                    <select
                        value={filters.department_id ?? ''}
                        onChange={(e) =>
                            applyFilter({
                                department_id: e.target.value
                                    ? Number(e.target.value)
                                    : null,
                            })
                        }
                        className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                    >
                        <option value="">All Departments</option>
                        {departments.map((d) => (
                            <option key={d.id} value={d.id}>
                                {d.name}
                            </option>
                        ))}
                    </select>
                    <select
                        value={filters.agent_id ?? ''}
                        onChange={(e) =>
                            applyFilter({
                                agent_id: e.target.value ? Number(e.target.value) : null,
                            })
                        }
                        className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                    >
                        <option value="">All Agents</option>
                        {agents.map((a) => (
                            <option key={a.id} value={a.id}>
                                {a.name}
                            </option>
                        ))}
                    </select>
                </div>
            }
        >
            <Head title="Live Chat Reports" />
            <LiveChatNav />

            {/* Conversation Summary Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[
                    ['Total Conversations', conversationStats.total],
                    ['Open Conversations', conversationStats.open],
                    ['Resolved', conversationStats.resolved],
                    ['Unanswered', conversationStats.unanswered],
                    [
                        'Avg First Response',
                        formatDuration(conversationStats.avg_first_response_seconds),
                    ],
                    [
                        'Avg Resolution Time',
                        formatDuration(conversationStats.avg_resolution_seconds),
                    ],
                ].map(([lbl, val]) => (
                    <div key={String(lbl)} className="polaris-card p-3.5">
                        <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                            {lbl}
                        </div>
                        <div className="mt-1 text-lg font-bold text-[var(--crm-text)]">
                            {val}
                        </div>
                    </div>
                ))}
            </div>

            {/* Agent Performance Leaderboard */}
            <div className="polaris-card mt-4 p-4">
                <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                    Agent Performance
                </h3>
                <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="border-b border-[var(--crm-border)] text-[11px] uppercase text-[var(--crm-text-muted)]">
                            <tr>
                                <th className="py-2 px-3">Agent</th>
                                <th className="py-2 px-3">Handled</th>
                                <th className="py-2 px-3">Resolved</th>
                                <th className="py-2 px-3">Avg First Response</th>
                                <th className="py-2 px-3">Avg Resolution</th>
                                <th className="py-2 px-3">CSAT</th>
                                <th className="py-2 px-3">Active Workload</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--crm-border)]">
                            {agentPerformance.map((ag) => (
                                <tr key={ag.id}>
                                    <td className="py-2.5 px-3 font-semibold text-[var(--crm-text)]">
                                        {ag.name}
                                    </td>
                                    <td className="py-2.5 px-3">{ag.handled}</td>
                                    <td className="py-2.5 px-3 text-emerald-600 font-medium">
                                        {ag.resolved}
                                    </td>
                                    <td className="py-2.5 px-3">
                                        {formatDuration(ag.avg_response_seconds)}
                                    </td>
                                    <td className="py-2.5 px-3">
                                        {formatDuration(ag.avg_resolution_seconds)}
                                    </td>
                                    <td className="py-2.5 px-3">
                                        {ag.csat_score ? (
                                            <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                                                <Star className="h-3.5 w-3.5 fill-amber-400" />
                                                {ag.csat_score}
                                            </span>
                                        ) : (
                                            '—'
                                        )}
                                    </td>
                                    <td className="py-2.5 px-3">{ag.active_workload}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Visitor Analytics */}
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="polaris-card p-4 text-xs">
                    <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                        Visitor &amp; Lead Conversion Analytics
                    </h3>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                        <div className="rounded-lg border border-[var(--crm-border)] p-3">
                            <div className="text-[var(--crm-text-muted)]">Unique Visitors</div>
                            <div className="mt-1 text-base font-bold">{visitorAnalytics.unique_visitors}</div>
                        </div>
                        <div className="rounded-lg border border-[var(--crm-border)] p-3">
                            <div className="text-[var(--crm-text-muted)]">Returning Visitors</div>
                            <div className="mt-1 text-base font-bold">{visitorAnalytics.returning_visitors}</div>
                        </div>
                        <div className="rounded-lg border border-[var(--crm-border)] p-3">
                            <div className="text-[var(--crm-text-muted)]">Converted Contacts / Leads</div>
                            <div className="mt-1 text-base font-bold text-emerald-600">
                                {visitorAnalytics.converted_leads}
                            </div>
                        </div>
                        <div className="rounded-lg border border-[var(--crm-border)] p-3">
                            <div className="text-[var(--crm-text-muted)]">Visitor → Lead Conversion</div>
                            <div className="mt-1 text-base font-bold text-indigo-600">
                                {visitorAnalytics.conversion_rate}%
                            </div>
                        </div>
                    </div>

                    <h4 className="mt-4 font-semibold text-[var(--crm-text)]">
                        Traffic by Registered Website
                    </h4>
                    <div className="mt-2 space-y-1.5">
                        {visitorAnalytics.by_website.map((w) => (
                            <div
                                key={w.id}
                                className="flex items-center justify-between rounded border border-[var(--crm-border)] px-3 py-1.5"
                            >
                                <span className="font-medium">
                                    {w.name} ({w.domain})
                                </span>
                                <span>
                                    {w.visitors_count} visitors · {w.conversations_count} chats
                                </span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="polaris-card p-4 text-xs">
                    <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                        Top Pages Generating Conversations
                    </h3>
                    <div className="mt-3 space-y-2">
                        {visitorAnalytics.by_page.length === 0 ? (
                            <p className="py-8 text-center text-[var(--crm-text-muted)]">
                                No page-level conversation metrics yet.
                            </p>
                        ) : (
                            visitorAnalytics.by_page.map((p, idx) => (
                                <div
                                    key={idx}
                                    className="flex items-center justify-between gap-2 rounded border border-[var(--crm-border)] px-3 py-2"
                                >
                                    <span className="truncate font-mono text-[11px]">
                                        {p.current_page_url}
                                    </span>
                                    <span className="shrink-0 font-semibold">
                                        {p.total} chats
                                    </span>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
