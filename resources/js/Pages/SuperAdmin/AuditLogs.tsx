import React, { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import {
    Activity,
    CheckCircle2,
    Database,
    RefreshCw,
    Search,
    Server,
    Trash2,
} from 'lucide-react';
import SuperAdminLayout from '@/Layouts/SuperAdminLayout';
import Badge from '@/Components/Badge';
import type {
    PaginatedResult,
    SuperAdminAuditItem,
    SuperAdminSystemHealth,
} from '@/types/superadmin';

interface FailedJobRow {
    id: number;
    uuid: string;
    connection: string;
    queue: string;
    failed_at: string;
}

interface AuditLogsPageProps {
    logs: PaginatedResult<SuperAdminAuditItem>;
    organizations: Array<{ id: number; name: string }>;
    filters: {
        search?: string;
        org_id?: string;
        category?: string;
    };
    systemHealth: SuperAdminSystemHealth & {
        recent_failed_jobs?: FailedJobRow[];
    };
}

function formatDateTime(iso: string | null | undefined): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

export default function AuditLogs({
    logs,
    organizations = [],
    filters = {},
    systemHealth,
}: AuditLogsPageProps) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [orgId, setOrgId] = useState(filters.org_id ?? '');
    const [category, setCategory] = useState(filters.category ?? '');
    const [jobBusy, setJobBusy] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (
                search === (filters.search ?? '') &&
                orgId === (filters.org_id ?? '') &&
                category === (filters.category ?? '')
            ) {
                return;
            }
            router.get(
                '/superadmin/audit',
                {
                    search: search || undefined,
                    org_id: orgId || undefined,
                    category: category || undefined,
                },
                { preserveState: true, replace: true },
            );
        }, 250);

        return () => clearTimeout(timer);
    }, [search, orgId, category]);

    const handleRetryFailed = () => {
        setJobBusy(true);
        router.post('/superadmin/audit/retry-failed', {}, {
            preserveScroll: true,
            onFinish: () => setJobBusy(false),
        });
    };

    const handleClearFailed = () => {
        setJobBusy(true);
        router.post('/superadmin/audit/clear-failed', {}, {
            preserveScroll: true,
            onFinish: () => setJobBusy(false),
        });
    };

    const rows = logs?.data ?? [];

    return (
        <SuperAdminLayout
            title="Audit Logs & System Health"
            subtitle="Cross-tenant activity trail, runtime diagnostics, and queue health."
            headerIcon={<Activity className="h-5 w-5" />}
        >
            {/* System Health Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="polaris-card p-4">
                    <div className="flex items-center justify-between text-xs text-[var(--crm-text-muted)]">
                        <span className="font-medium uppercase tracking-wider">Database</span>
                        <Database className="h-4 w-4 text-[var(--crm-accent)]" />
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                        <Badge variant={systemHealth.db_healthy ? 'emerald' : 'rose'} dot>
                            {systemHealth.db_healthy ? 'Connected' : 'Unreachable'}
                        </Badge>
                    </div>
                </div>

                <div className="polaris-card p-4">
                    <div className="flex items-center justify-between text-xs text-[var(--crm-text-muted)]">
                        <span className="font-medium uppercase tracking-wider">Runtime</span>
                        <Server className="h-4 w-4 text-[var(--crm-accent)]" />
                    </div>
                    <div className="mt-2 font-mono text-sm font-semibold text-[var(--crm-text)]">
                        PHP {systemHealth.php_version} · Laravel {systemHealth.laravel_version}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                        Cache: {systemHealth.cache_driver} · Queue: {systemHealth.queue_connection}
                    </div>
                </div>

                <div className="polaris-card p-4">
                    <div className="flex items-center justify-between text-xs text-[var(--crm-text-muted)]">
                        <span className="font-medium uppercase tracking-wider">Queue Jobs</span>
                        <RefreshCw className="h-4 w-4 text-[var(--crm-accent)]" />
                    </div>
                    <div className="mt-2 flex items-center gap-3 text-sm font-semibold tabular-nums text-[var(--crm-text)]">
                        <span>{systemHealth.pending_jobs} pending</span>
                        <span className={systemHealth.failed_jobs > 0 ? 'text-rose-600' : 'text-emerald-600'}>
                            {systemHealth.failed_jobs} failed
                        </span>
                    </div>
                    {systemHealth.failed_jobs > 0 && (
                        <div className="mt-2 flex items-center gap-2">
                            <button
                                type="button"
                                disabled={jobBusy}
                                onClick={handleRetryFailed}
                                className="rounded border border-[var(--crm-border-strong)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                            >
                                Retry All
                            </button>
                            <button
                                type="button"
                                disabled={jobBusy}
                                onClick={handleClearFailed}
                                className="inline-flex items-center gap-1 rounded border border-rose-500/40 px-2 py-0.5 text-[11px] font-medium text-rose-600 hover:bg-rose-500/10 disabled:opacity-50"
                            >
                                <Trash2 className="h-3 w-3" />
                                Flush
                            </button>
                        </div>
                    )}
                </div>

                <div className="polaris-card p-4">
                    <div className="text-xs font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                        Integrations
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                        {[
                            { label: 'SMTP', ok: systemHealth.integrations.smtp },
                            { label: 'AI', ok: systemHealth.integrations.ai },
                            { label: 'Cloudflare', ok: systemHealth.integrations.cloudflare },
                            { label: 'Payments', ok: systemHealth.integrations.payments },
                        ].map((item) => (
                            <div key={item.label} className="flex items-center gap-1.5 text-[var(--crm-text)]">
                                <CheckCircle2
                                    className={`h-3.5 w-3.5 ${
                                        item.ok ? 'text-emerald-500' : 'text-[var(--crm-text-muted)]/40'
                                    }`}
                                />
                                <span>{item.label}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Filters */}
            <div className="polaris-card mt-5 mb-4 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search action, resource, or actor..."
                            className="h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[13.5px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>
                    <select
                        value={orgId}
                        onChange={(e) => setOrgId(e.target.value)}
                        className="h-10 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none sm:w-52"
                    >
                        <option value="">All Workspaces</option>
                        {organizations.map((org) => (
                            <option key={org.id} value={String(org.id)}>
                                {org.name}
                            </option>
                        ))}
                    </select>
                    <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="h-10 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none sm:w-44"
                    >
                        <option value="">All Categories</option>
                        <option value="auth.">Auth</option>
                        <option value="deal.">Deals</option>
                        <option value="project.">Projects</option>
                        <option value="ticket.">Tickets</option>
                        <option value="user.">Users</option>
                        <option value="settings.">Settings</option>
                    </select>
                </div>
            </div>

            {/* Audit Log Table */}
            <div className="polaris-card overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead>
                            <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                <th className="px-4 py-3">Action</th>
                                <th className="px-4 py-3">Workspace</th>
                                <th className="px-4 py-3">Actor</th>
                                <th className="px-4 py-3">Resource</th>
                                <th className="px-4 py-3 text-right">Timestamp</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--crm-border)]">
                            {rows.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={5}
                                        className="px-4 py-12 text-center text-sm text-[var(--crm-text-muted)]"
                                    >
                                        No audit log entries match your filters.
                                    </td>
                                </tr>
                            ) : (
                                rows.map((log) => (
                                    <tr key={log.id} className="transition hover:bg-[var(--crm-surface-muted)]/40">
                                        <td className="px-4 py-3 font-mono text-[11.5px] font-semibold text-[var(--crm-text)]">
                                            {log.action}
                                        </td>
                                        <td className="px-4 py-3 text-[var(--crm-text)]">
                                            {log.org_name}
                                        </td>
                                        <td className="px-4 py-3">
                                            {log.actor ? (
                                                <div>
                                                    <div className="font-medium text-[var(--crm-text)]">
                                                        {log.actor.name}
                                                    </div>
                                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                        {log.actor.email}
                                                    </div>
                                                </div>
                                            ) : (
                                                <span className="text-[var(--crm-text-muted)]">System</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                            {log.resource_type}
                                            {log.resource_id ? ` #${log.resource_id}` : ''}
                                        </td>
                                        <td className="px-4 py-3 text-right text-[var(--crm-text-muted)]">
                                            {formatDateTime(log.created_at)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {logs.links && logs.links.length > 3 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--crm-border)] px-4 py-3 text-xs">
                        <span className="text-[var(--crm-text-muted)]">
                            Showing {logs.from ?? 0}–{logs.to ?? 0} of {logs.total}
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                            {logs.links.map((link, idx) => (
                                <button
                                    key={idx}
                                    type="button"
                                    disabled={!link.url || link.active}
                                    onClick={() => link.url && router.visit(link.url, { preserveScroll: true })}
                                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                                        link.active
                                            ? 'bg-[var(--crm-accent)] text-white'
                                            : 'border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-40'
                                    }`}
                                    dangerouslySetInnerHTML={{ __html: link.label }}
                                />
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </SuperAdminLayout>
    );
}
