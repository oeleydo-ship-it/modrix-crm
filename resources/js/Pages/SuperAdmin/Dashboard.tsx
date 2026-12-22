import React from 'react';
import { Link, router } from '@inertiajs/react';
import {
    Activity,
    ArrowUpRight,
    Briefcase,
    Building2,
    CheckCircle2,
    Cloud,
    CreditCard,
    Database,
    FolderKanban,
    Globe,
    LayoutDashboard,
    LifeBuoy,
    LogIn,
    Mail,
    Server,
    Settings,
    ShieldCheck,
    Sparkles,
    TrendingUp,
    Users,
} from 'lucide-react';
import SuperAdminLayout from '@/Layouts/SuperAdminLayout';
import Badge, { PlanBadge } from '@/Components/Badge';
import type { OrganizationPlan } from '@/types';
import type { SuperAdminDashboardProps } from '@/types/superadmin';

const planColors: Record<OrganizationPlan, string> = {
    free: 'bg-[#8C9196]',
    pro: 'bg-[#4F46E5]',
    enterprise: 'bg-[#7C3AED]',
};

function formatDate(iso: string | null | undefined): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

export default function SuperAdminDashboard({
    kpis,
    planBreakdown = [],
    growthSeries = [],
    systemHealth,
    recentWorkspaces = [],
    recentUsers = [],
    recentAuditLogs = [],
}: SuperAdminDashboardProps) {
    const aiUsed = Number(kpis?.total_ai_credits_used ?? 0);
    const aiLimit = Number(kpis?.total_ai_credits_limit ?? 0);
    const aiPct = aiLimit > 0 ? Math.min(100, Math.round((aiUsed / aiLimit) * 100)) : 0;

    const totalWorkspacesForPlans = Math.max(
        1,
        planBreakdown.reduce((acc, item) => acc + Number(item.count || 0), 0),
    );

    const handleEnterWorkspace = (orgId: number) => {
        router.post(`/superadmin/workspaces/${orgId}/switch`);
    };

    return (
        <SuperAdminLayout
            title="Platform Overview"
            subtitle="Monitor tenants, users, domains, AI credit consumption, and platform health."
            headerIcon={<LayoutDashboard className="h-5 w-5" />}
            headerActions={
                <div className="flex flex-wrap items-center">
                    <Link
                        href="/superadmin/workspaces"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-2 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Building2 className="h-3.5 w-3.5" />
                        Manage Workspaces
                    </Link>
                    <Link
                        href="/superadmin/settings"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Settings className="h-3.5 w-3.5" />
                        Platform Settings
                    </Link>
                </div>
            }
        >
            {/* Top KPI Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="polaris-card p-5">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Total Workspaces
                        </span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E8F0FE] text-[#1E40AF] dark:bg-indigo-500/15 dark:text-indigo-300">
                            <Building2 className="h-4 w-4" />
                        </span>
                    </div>
                    <div className="mt-3 text-2xl font-semibold tabular-nums text-[var(--crm-text)]">
                        {kpis?.total_workspaces ?? 0}
                    </div>
                    <div className="mt-2 flex items-center gap-2 text-xs">
                        <Badge variant="emerald" size="sm">
                            {kpis?.active_workspaces ?? 0} active
                        </Badge>
                        {(kpis?.suspended_workspaces ?? 0) > 0 && (
                            <Badge variant="rose" size="sm">
                                {kpis.suspended_workspaces} suspended
                            </Badge>
                        )}
                    </div>
                </div>

                <div className="polaris-card p-5">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Active Users
                        </span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#CDFEE1] text-[#0C5132] dark:bg-emerald-500/15 dark:text-emerald-300">
                            <Users className="h-4 w-4" />
                        </span>
                    </div>
                    <div className="mt-3 text-2xl font-semibold tabular-nums text-[var(--crm-text)]">
                        {kpis?.active_users ?? 0}
                        <span className="ml-1.5 text-sm font-normal text-[var(--crm-text-muted)]">
                            / {kpis?.total_users ?? 0}
                        </span>
                    </div>
                    <div className="mt-2 flex items-center gap-2 text-xs">
                        <Badge variant="amber" size="sm">
                            {kpis?.superadmin_users ?? 0} superadmins
                        </Badge>
                        {(kpis?.suspended_users ?? 0) > 0 && (
                            <Badge variant="rose" size="sm">
                                {kpis.suspended_users} suspended
                            </Badge>
                        )}
                    </div>
                </div>

                <div className="polaris-card p-5">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Verified Custom Domains
                        </span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F3E8FF] text-[#6B21A8] dark:bg-violet-500/15 dark:text-violet-300">
                            <Globe className="h-4 w-4" />
                        </span>
                    </div>
                    <div className="mt-3 text-2xl font-semibold tabular-nums text-[var(--crm-text)]">
                        {kpis?.verified_custom_domains ?? 0}
                    </div>
                    <div className="mt-2 flex items-center gap-2 text-xs text-[var(--crm-text-muted)]">
                        <Badge variant="sky" size="sm">
                            {kpis?.active_subdomains ?? 0} active subdomains
                        </Badge>
                    </div>
                </div>

                <div className="polaris-card p-5">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                            AI Credits Usage
                        </span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FFF1D0] text-[#66460D] dark:bg-amber-500/15 dark:text-amber-300">
                            <Sparkles className="h-4 w-4" />
                        </span>
                    </div>
                    <div className="mt-3 text-2xl font-semibold tabular-nums text-[var(--crm-text)]">
                        {aiUsed.toLocaleString()}
                        <span className="ml-1.5 text-sm font-normal text-[var(--crm-text-muted)]">
                            / {aiLimit.toLocaleString()}
                        </span>
                    </div>
                    <div className="mt-2.5">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                            <div
                                className="h-full rounded-full bg-[var(--crm-accent)] transition-all"
                                style={{ width: `${aiPct}%` }}
                            />
                        </div>
                        <div className="mt-1 text-[11px] text-[var(--crm-text-muted)]">
                            {aiPct}% of allocated tenant credits consumed
                        </div>
                    </div>
                </div>
            </div>

            {/* Platform Telemetry & CRM Volume Strip */}
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                <div className="polaris-card p-3.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-[var(--crm-text-muted)]">
                        <span>Est. MRR</span>
                        <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
                    </div>
                    <div className="mt-1.5 text-lg font-semibold tabular-nums text-[var(--crm-text)]">
                        ${Number(kpis?.estimated_mrr ?? 0).toLocaleString()}
                    </div>
                    <div className="text-[10.5px] text-[var(--crm-text-muted)]">
                        +{kpis?.new_workspaces_30d ?? 0} workspaces / 30d
                    </div>
                </div>
                <div className="polaris-card p-3.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-[var(--crm-text-muted)]">
                        <span>Contacts</span>
                        <Users className="h-3.5 w-3.5 text-sky-500" />
                    </div>
                    <div className="mt-1.5 text-lg font-semibold tabular-nums text-[var(--crm-text)]">
                        {(kpis?.total_contacts ?? 0).toLocaleString()}
                    </div>
                    <div className="text-[10.5px] text-[var(--crm-text-muted)]">
                        +{kpis?.new_users_30d ?? 0} users / 30d
                    </div>
                </div>
                <div className="polaris-card p-3.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-[var(--crm-text-muted)]">
                        <span>Deals</span>
                        <Briefcase className="h-3.5 w-3.5 text-indigo-500" />
                    </div>
                    <div className="mt-1.5 text-lg font-semibold tabular-nums text-[var(--crm-text)]">
                        {(kpis?.total_deals ?? 0).toLocaleString()}
                    </div>
                    <div className="text-[10.5px] text-[var(--crm-text-muted)]">
                        ${Math.round(Number(kpis?.total_pipeline_value ?? 0)).toLocaleString()} pipeline
                    </div>
                </div>
                <div className="polaris-card p-3.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-[var(--crm-text-muted)]">
                        <span>Projects</span>
                        <FolderKanban className="h-3.5 w-3.5 text-violet-500" />
                    </div>
                    <div className="mt-1.5 text-lg font-semibold tabular-nums text-[var(--crm-text)]">
                        {(kpis?.total_projects ?? 0).toLocaleString()}
                    </div>
                    <div className="text-[10.5px] text-[var(--crm-text-muted)]">
                        Across all tenants
                    </div>
                </div>
                <div className="polaris-card p-3.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-[var(--crm-text-muted)]">
                        <span>Tickets</span>
                        <LifeBuoy className="h-3.5 w-3.5 text-amber-500" />
                    </div>
                    <div className="mt-1.5 text-lg font-semibold tabular-nums text-[var(--crm-text)]">
                        {(kpis?.total_tickets ?? 0).toLocaleString()}
                    </div>
                    <div className="text-[10.5px] text-[var(--crm-text-muted)]">
                        Support volume
                    </div>
                </div>
                <div className="polaris-card p-3.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-[var(--crm-text-muted)]">
                        <span>System</span>
                        <Server className={`h-3.5 w-3.5 ${systemHealth?.db_healthy ? 'text-emerald-500' : 'text-rose-500'}`} />
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-[var(--crm-text)]">
                        <span className={`h-2 w-2 rounded-full ${systemHealth?.db_healthy ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                        {systemHealth?.db_healthy ? 'Healthy' : 'Degraded'}
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-[var(--crm-text-muted)]">
                        {systemHealth?.failed_jobs ?? 0} failed jobs
                    </div>
                </div>
            </div>

            {/* Plan Distribution + Quick Actions */}
            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="polaris-card p-5 lg:col-span-2">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                Plan Distribution
                            </h2>
                            <p className="text-xs text-[var(--crm-text-muted)]">
                                Workspace breakdown across subscription tiers
                            </p>
                        </div>
                        <Link
                            href="/superadmin/settings?tab=payment"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--crm-accent)] hover:underline"
                        >
                            Configure plans
                            <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>

                    <div className="mt-4 space-y-3.5">
                        {planBreakdown.length === 0 ? (
                            <p className="py-6 text-center text-xs text-[var(--crm-text-muted)]">
                                No workspace plan data available yet.
                            </p>
                        ) : (
                            planBreakdown.map((row) => {
                                const pct = Math.round(
                                    (Number(row.count || 0) / totalWorkspacesForPlans) * 100,
                                );
                                return (
                                    <div key={row.plan} className="space-y-1.5">
                                        <div className="flex items-center justify-between text-xs">
                                            <div className="flex items-center gap-2">
                                                <PlanBadge plan={row.plan} />
                                                <span className="font-medium text-[var(--crm-text)]">
                                                    {row.count} workspace
                                                    {row.count === 1 ? '' : 's'}
                                                </span>
                                            </div>
                                            <span className="tabular-nums text-[var(--crm-text-muted)]">
                                                {pct}%
                                            </span>
                                        </div>
                                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                            <div
                                                className={`h-full rounded-full transition-all ${
                                                    planColors[row.plan] ?? 'bg-[var(--crm-accent)]'
                                                }`}
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Quick Actions */}
                <div className="polaris-card p-5">
                    <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                        Quick Actions
                    </h2>
                    <p className="text-xs text-[var(--crm-text-muted)]">
                        Jump directly to common platform tasks
                    </p>
                    <div className="mt-4 grid grid-cols-1 gap-2">
                        <Link
                            href="/superadmin/workspaces"
                            className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2.5 text-xs font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <span className="flex items-center gap-2">
                                <Building2 className="h-4 w-4 text-[var(--crm-accent)]" />
                                Workspaces &amp; Tenants
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        </Link>
                        <Link
                            href="/superadmin/users"
                            className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2.5 text-xs font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <span className="flex items-center gap-2">
                                <ShieldCheck className="h-4 w-4 text-[var(--crm-accent)]" />
                                Users &amp; Superadmins
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        </Link>
                        <Link
                            href="/superadmin/settings?tab=smtp"
                            className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2.5 text-xs font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <span className="flex items-center gap-2">
                                <Mail className="h-4 w-4 text-[var(--crm-accent)]" />
                                Configure SMTP &amp; Test Mail
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        </Link>
                        <Link
                            href="/superadmin/settings?tab=payment"
                            className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2.5 text-xs font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <span className="flex items-center gap-2">
                                <CreditCard className="h-4 w-4 text-[var(--crm-accent)]" />
                                Payment Gateways &amp; Pricing
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        </Link>
                        <Link
                            href="/superadmin/settings?tab=cloudflare"
                            className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2.5 text-xs font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <span className="flex items-center gap-2">
                                <Cloud className="h-4 w-4 text-[var(--crm-accent)]" />
                                Cloudflare &amp; Wildcard SSL
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        </Link>
                        <Link
                            href="/superadmin/settings?tab=ai"
                            className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2.5 text-xs font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <span className="flex items-center gap-2">
                                <Sparkles className="h-4 w-4 text-[var(--crm-accent)]" />
                                AI API &amp; Multi-Provider LLMs
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        </Link>
                        <Link
                            href="/superadmin/settings?tab=ads"
                            className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2.5 text-xs font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <span className="flex items-center gap-2">
                                <Globe className="h-4 w-4 text-[var(--crm-accent)]" />
                                Meta &amp; Google Ads API Config
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        </Link>
                    </div>
                </div>
            </div>

            {/* Recent Workspaces & Recent Users */}
            <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-2">
                {/* Recent Workspaces */}
                <div className="polaris-card overflow-hidden">
                    <div className="flex items-center justify-between border-b border-[var(--crm-border)] px-5 py-4">
                        <div>
                            <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                Recent Workspaces
                            </h2>
                            <p className="text-xs text-[var(--crm-text-muted)]">
                                Latest provisioned tenant organizations
                            </p>
                        </div>
                        <Link
                            href="/superadmin/workspaces"
                            className="text-xs font-medium text-[var(--crm-accent)] hover:underline"
                        >
                            View all
                        </Link>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead>
                                <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    <th className="px-4 py-2.5">Workspace</th>
                                    <th className="px-4 py-2.5">Plan</th>
                                    <th className="px-4 py-2.5">Status</th>
                                    <th className="px-4 py-2.5 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--crm-border)]">
                                {recentWorkspaces.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={4}
                                            className="px-4 py-8 text-center text-[var(--crm-text-muted)]"
                                        >
                                            No workspaces found.
                                        </td>
                                    </tr>
                                ) : (
                                    recentWorkspaces.map((ws) => (
                                        <tr
                                            key={ws.id}
                                            className="transition hover:bg-[var(--crm-surface-muted)]/40"
                                        >
                                            <td className="px-4 py-3">
                                                <div className="font-medium text-[var(--crm-text)]">
                                                    {ws.name}
                                                </div>
                                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                    {ws.custom_domain ||
                                                        ws.subdomain ||
                                                        ws.slug}{' '}
                                                    · {ws.users_count} user
                                                    {ws.users_count === 1 ? '' : 's'}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <PlanBadge plan={ws.plan} />
                                            </td>
                                            <td className="px-4 py-3">
                                                <Badge
                                                    variant={
                                                        ws.status === 'active'
                                                            ? 'emerald'
                                                            : 'rose'
                                                    }
                                                    dot
                                                >
                                                    {ws.status}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleEnterWorkspace(ws.id)
                                                    }
                                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <LogIn className="h-3 w-3" />
                                                    Enter
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Recent Users */}
                <div className="polaris-card overflow-hidden">
                    <div className="flex items-center justify-between border-b border-[var(--crm-border)] px-5 py-4">
                        <div>
                            <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                Recent Users
                            </h2>
                            <p className="text-xs text-[var(--crm-text-muted)]">
                                Latest registered accounts across the platform
                            </p>
                        </div>
                        <Link
                            href="/superadmin/users"
                            className="text-xs font-medium text-[var(--crm-accent)] hover:underline"
                        >
                            View all
                        </Link>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead>
                                <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    <th className="px-4 py-2.5">User</th>
                                    <th className="px-4 py-2.5">Role</th>
                                    <th className="px-4 py-2.5">Status</th>
                                    <th className="px-4 py-2.5 text-right">Joined</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--crm-border)]">
                                {recentUsers.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={4}
                                            className="px-4 py-8 text-center text-[var(--crm-text-muted)]"
                                        >
                                            No users found.
                                        </td>
                                    </tr>
                                ) : (
                                    recentUsers.map((u) => (
                                        <tr
                                            key={u.id}
                                            className="transition hover:bg-[var(--crm-surface-muted)]/40"
                                        >
                                            <td className="px-4 py-3">
                                                <div className="flex items-center gap-2.5">
                                                    <div
                                                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[10px] font-semibold text-white"
                                                        style={{
                                                            backgroundColor:
                                                                u.avatar_color ||
                                                                '#008060',
                                                        }}
                                                    >
                                                        {u.name
                                                            .split(' ')
                                                            .map((p) => p[0])
                                                            .slice(0, 2)
                                                            .join('')
                                                            .toUpperCase()}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="truncate font-medium text-[var(--crm-text)]">
                                                            {u.name}
                                                        </div>
                                                        <div className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                                            {u.email}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                {u.is_superadmin ? (
                                                    <Badge variant="amber">
                                                        Superadmin
                                                    </Badge>
                                                ) : (
                                                    <Badge variant="neutral">
                                                        {u.organizations_count} org
                                                        {u.organizations_count === 1
                                                            ? ''
                                                            : 's'}
                                                    </Badge>
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                <Badge
                                                    variant={
                                                        u.status === 'active'
                                                            ? 'emerald'
                                                            : 'rose'
                                                    }
                                                    dot
                                                >
                                                    {u.status}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3 text-right text-[var(--crm-text-muted)]">
                                                {formatDate(u.created_at)}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* 6-Month Growth + System Health & Audit Trail */}
            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
                {/* 6-Month Growth Chart */}
                <div className="polaris-card p-5">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                6-Month Platform Growth
                            </h2>
                            <p className="text-xs text-[var(--crm-text-muted)]">
                                New workspaces &amp; user signups
                            </p>
                        </div>
                        <TrendingUp className="h-4 w-4 text-[var(--crm-accent)]" />
                    </div>
                    <div className="mt-5 flex h-36 items-end gap-2.5">
                        {(() => {
                            const maxVal = Math.max(
                                1,
                                ...growthSeries.map((g) => Math.max(g.workspaces, g.users)),
                            );
                            return growthSeries.map((pt) => {
                                const wsH = Math.max(6, Math.round((pt.workspaces / maxVal) * 100));
                                const usrH = Math.max(6, Math.round((pt.users / maxVal) * 100));
                                return (
                                    <div key={pt.month} className="flex flex-1 flex-col items-center gap-1.5">
                                        <div className="flex h-28 w-full items-end justify-center gap-1">
                                            <div
                                                className="w-3 rounded-t bg-[#4F46E5] transition-all"
                                                style={{ height: `${wsH}%` }}
                                                title={`${pt.month}: ${pt.workspaces} workspaces`}
                                            />
                                            <div
                                                className="w-3 rounded-t bg-[#10B981] transition-all"
                                                style={{ height: `${usrH}%` }}
                                                title={`${pt.month}: ${pt.users} users`}
                                            />
                                        </div>
                                        <span className="text-[10px] font-medium text-[var(--crm-text-muted)]">
                                            {pt.short_month}
                                        </span>
                                    </div>
                                );
                            });
                        })()}
                    </div>
                    <div className="mt-3 flex items-center justify-center gap-4 text-[11px] text-[var(--crm-text-muted)]">
                        <span className="inline-flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-sm bg-[#4F46E5]" />
                            Workspaces
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-sm bg-[#10B981]" />
                            Users
                        </span>
                    </div>
                </div>

                {/* System Health & Integrations */}
                <div className="polaris-card p-5">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                System Health &amp; Readiness
                            </h2>
                            <p className="text-xs text-[var(--crm-text-muted)]">
                                Runtime, queue &amp; integration status
                            </p>
                        </div>
                        <Link
                            href="/superadmin/audit"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--crm-accent)] hover:underline"
                        >
                            Details
                            <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>
                    <div className="mt-4 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between rounded-lg bg-[var(--crm-surface-muted)]/60 px-3 py-2">
                            <span className="flex items-center gap-2 text-[var(--crm-text-muted)]">
                                <Database className="h-3.5 w-3.5" />
                                Database
                            </span>
                            <Badge variant={systemHealth?.db_healthy ? 'emerald' : 'rose'} size="sm" dot>
                                {systemHealth?.db_healthy ? 'Connected' : 'Error'}
                            </Badge>
                        </div>
                        <div className="flex items-center justify-between rounded-lg bg-[var(--crm-surface-muted)]/60 px-3 py-2">
                            <span className="text-[var(--crm-text-muted)]">
                                Runtime (PHP / Laravel)
                            </span>
                            <span className="font-mono font-medium text-[var(--crm-text)]">
                                {systemHealth?.php_version ?? '—'} / {systemHealth?.laravel_version ?? '—'}
                            </span>
                        </div>
                        <div className="flex items-center justify-between rounded-lg bg-[var(--crm-surface-muted)]/60 px-3 py-2">
                            <span className="text-[var(--crm-text-muted)]">
                                Queue ({systemHealth?.queue_connection ?? 'sync'})
                            </span>
                            <span className="font-medium tabular-nums text-[var(--crm-text)]">
                                {systemHealth?.pending_jobs ?? 0} pending ·{' '}
                                <span className={(systemHealth?.failed_jobs ?? 0) > 0 ? 'text-rose-600' : ''}>
                                    {systemHealth?.failed_jobs ?? 0} failed
                                </span>
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 pt-1">
                            {[
                                { key: 'smtp', label: 'SMTP Mail', ok: systemHealth?.integrations?.smtp },
                                { key: 'ai', label: 'AI Provider', ok: systemHealth?.integrations?.ai },
                                { key: 'cloudflare', label: 'Cloudflare', ok: systemHealth?.integrations?.cloudflare },
                                { key: 'payments', label: 'Payments', ok: systemHealth?.integrations?.payments },
                            ].map((item) => (
                                <div
                                    key={item.key}
                                    className="flex items-center justify-between rounded-md border border-[var(--crm-border)] px-2.5 py-1.5 text-[11px]"
                                >
                                    <span className="text-[var(--crm-text)]">{item.label}</span>
                                    <CheckCircle2
                                        className={`h-3.5 w-3.5 ${
                                            item.ok ? 'text-emerald-500' : 'text-[var(--crm-text-muted)]/40'
                                        }`}
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Recent Platform Audit Activity */}
                <div className="polaris-card p-5">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                Recent Platform Activity
                            </h2>
                            <p className="text-xs text-[var(--crm-text-muted)]">
                                Cross-tenant audit log stream
                            </p>
                        </div>
                        <Link
                            href="/superadmin/audit"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--crm-accent)] hover:underline"
                        >
                            View all
                            <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>
                    <div className="mt-4 space-y-2.5">
                        {recentAuditLogs.length === 0 ? (
                            <p className="py-6 text-center text-xs text-[var(--crm-text-muted)]">
                                No audit activity recorded yet.
                            </p>
                        ) : (
                            recentAuditLogs.map((log) => (
                                <div
                                    key={log.id}
                                    className="flex items-start justify-between gap-2 rounded-lg border border-[var(--crm-border)] px-3 py-2 text-xs"
                                >
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <Activity className="h-3 w-3 shrink-0 text-[var(--crm-accent)]" />
                                            <span className="truncate font-mono text-[11px] font-semibold text-[var(--crm-text)]">
                                                {log.action}
                                            </span>
                                        </div>
                                        <div className="mt-0.5 truncate text-[11px] text-[var(--crm-text-muted)]">
                                            {log.actor?.name ?? 'System'} · {log.org_name}
                                        </div>
                                    </div>
                                    <span className="shrink-0 text-[10.5px] text-[var(--crm-text-muted)]">
                                        {formatDate(log.created_at)}
                                    </span>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </SuperAdminLayout>
    );
}
