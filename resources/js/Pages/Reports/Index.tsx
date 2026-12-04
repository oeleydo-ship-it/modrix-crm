import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import {
    BarChart3,
    Calendar,
    Clock,
    Download,
    Filter,
    Target,
    TrendingUp,
    Trophy,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge, { ProjectStatusBadge, StageBadge } from '@/Components/Badge';
import BarChart from '@/Components/Charts/BarChart';
import DonutChart from '@/Components/Charts/DonutChart';
import LineChart from '@/Components/Charts/LineChart';
import type { DealStage, LeadStatus } from '@/types';
import type { ReportsPageProps } from '@/types/reports';

const formatCurrency = (value: number | string | null | undefined) => {
    const num = Number(value ?? 0);
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(Number.isNaN(num) ? 0 : num);
};

const formatCompactCurrency = (value: number) => {
    if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
    if (value >= 1_000) return `$${(value / 1_000).toFixed(0)}k`;
    return `$${Math.round(value)}`;
};

const PRESETS = [
    { id: '30d', label: '30 Days' },
    { id: '90d', label: '90 Days' },
    { id: '6m', label: '6 Months' },
    { id: '12m', label: '12 Months' },
    { id: 'ytd', label: 'YTD' },
    { id: 'all', label: 'All Time' },
];

const FUNNEL_COLORS: Record<LeadStatus, string> = {
    new: '#8C9196',
    contacted: '#3B82F6',
    qualified: '#6366F1',
    customer: '#008060',
    churned: '#D72C0D',
};

export default function ReportsIndex({
    filters,
    summary,
    revenueByMonth,
    pipelineForecast,
    winLossByOwner,
    dealVelocity,
    leadFunnel,
    leadSources,
    projectHours,
    taskCompletionTrend,
}: ReportsPageProps) {
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);

    const applyPreset = (preset: string) => {
        router.get(
            '/reports',
            { preset },
            { preserveState: false, preserveScroll: true },
        );
    };

    const applyCustomRange = (e: React.FormEvent) => {
        e.preventDefault();
        router.get(
            '/reports',
            { from, to, preset: 'custom' },
            { preserveState: false, preserveScroll: true },
        );
    };

    const exportUrl = (type: 'deals' | 'revenue') =>
        `/reports/export?type=${type}&from=${encodeURIComponent(filters.from)}&to=${encodeURIComponent(filters.to)}`;

    return (
        <AppLayout
            title="Reports & Analytics"
            subtitle="Revenue velocity, weighted pipeline forecasting, team leaderboard & delivery utilization"
            headerIcon={
                <BarChart3 className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <a
                        href={exportUrl('deals')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Download className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        Export Deals CSV
                    </a>
                    <a
                        href={exportUrl('revenue')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Export Revenue CSV
                    </a>
                </div>
            }
        >
            <div className="space-y-5">
                {/* Date Range Filter Bar */}
                <form
                    onSubmit={applyCustomRange}
                    className="polaris-card flex flex-wrap items-center justify-between gap-3 p-3.5"
                >
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--crm-text-muted)]">
                            <Calendar className="h-3.5 w-3.5" />
                            Range:
                        </span>
                        {PRESETS.map((p) => (
                            <button
                                key={p.id}
                                type="button"
                                onClick={() => applyPreset(p.id)}
                                className={`rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition ${
                                    filters.preset === p.id
                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                        : 'border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                }`}
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <input
                            type="date"
                            value={from}
                            onChange={(e) => setFrom(e.target.value)}
                            aria-label="From date"
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                        <span className="text-[13px] text-[var(--crm-text-muted)]">
                            to
                        </span>
                        <input
                            type="date"
                            value={to}
                            onChange={(e) => setTo(e.target.value)}
                            aria-label="To date"
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                        <button
                            type="submit"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Filter className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                            Apply
                        </button>
                    </div>
                </form>

                {/* Compact Metric Summary Strip */}
                <div className="grid grid-cols-1 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
                    <div className="p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Won Revenue
                            </span>
                            <TrendingUp className="h-4 w-4 text-[var(--crm-accent)]" />
                        </div>
                        <p className="mt-1.5 text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                            {formatCurrency(summary.wonRevenue)}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                            Weighted open:{' '}
                            <span className="font-medium text-[var(--crm-text)]">
                                {formatCurrency(summary.weightedForecast)}
                            </span>
                        </p>
                    </div>

                    <div className="p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Win Rate & Cycle
                            </span>
                            <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                        </div>
                        <p className="mt-1.5 text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                            {summary.winRate.toFixed(1)}%
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                            Avg closed cycle: {summary.avgCycleDays} days
                        </p>
                    </div>

                    <div className="p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Lead Pool & Tasks
                            </span>
                            <Target className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        </div>
                        <p className="mt-1.5 text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                            {summary.totalContacts} contacts
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                            Task completion: {summary.taskCompletionRate}%
                        </p>
                    </div>

                    <div className="p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Delivery Hours
                            </span>
                            <Clock className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                        </div>
                        <p className="mt-1.5 text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                            {summary.totalHoursLogged}h
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                            of {summary.totalHoursEstimated}h estimated
                        </p>
                    </div>
                </div>

                {/* Row 1: Revenue Won & Pipeline Forecast */}
                <div className="grid gap-5 lg:grid-cols-2">
                    <section className="polaris-card p-5">
                        <div className="mb-4 flex items-center justify-between gap-2">
                            <div>
                                <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                    Revenue Won per Month
                                </h2>
                                <p className="text-xs text-[var(--crm-text-muted)]">
                                    Closed-won deal value across the selected
                                    period
                                </p>
                            </div>
                            <Badge variant="emerald">12 Mo View</Badge>
                        </div>
                        <BarChart
                            data={revenueByMonth.map((r) => ({
                                label: r.label,
                                value: r.revenue,
                                color: 'var(--crm-accent, #008060)',
                                hint: `${r.deals_count} won deal(s)`,
                            }))}
                            primaryLabel="Won Revenue"
                            primaryColor="var(--crm-accent, #008060)"
                            formatValue={formatCompactCurrency}
                        />
                    </section>

                    <section className="polaris-card p-5">
                        <div className="mb-4 flex items-center justify-between gap-2">
                            <div>
                                <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                    Pipeline Forecast by Close Month
                                </h2>
                                <p className="text-xs text-[var(--crm-text-muted)]">
                                    Probability-weighted forecast vs total open
                                    pipeline
                                </p>
                            </div>
                            <Badge variant="indigo">Weighted</Badge>
                        </div>
                        <BarChart
                            data={pipelineForecast.map((f) => ({
                                label: f.label,
                                value: f.weighted,
                                secondaryValue: f.unweighted,
                                hint: `${f.deals_count} open deal(s)`,
                            }))}
                            primaryLabel="Weighted Forecast"
                            secondaryLabel="Unweighted Pipeline"
                            primaryColor="#4F46E5"
                            secondaryColor="#3B82F6"
                            formatValue={formatCompactCurrency}
                        />
                    </section>
                </div>

                {/* Row 2: Task Completion Trend & Lead Funnel */}
                <div className="grid gap-5 lg:grid-cols-2">
                    <section className="polaris-card p-5">
                        <div className="mb-4 flex items-center justify-between gap-2">
                            <div>
                                <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                    Task Completion Trend
                                </h2>
                                <p className="text-xs text-[var(--crm-text-muted)]">
                                    Tasks completed vs newly created over time
                                </p>
                            </div>
                            <Badge variant="sky">Delivery</Badge>
                        </div>
                        <LineChart
                            labels={taskCompletionTrend.map((t) => t.label)}
                            series={[
                                {
                                    name: 'Completed',
                                    color: '#008060',
                                    data: taskCompletionTrend.map(
                                        (t) => t.completed,
                                    ),
                                },
                                {
                                    name: 'Created',
                                    color: '#4F46E5',
                                    data: taskCompletionTrend.map(
                                        (t) => t.created,
                                    ),
                                },
                            ]}
                            formatValue={(v) => String(Math.round(v))}
                        />
                    </section>

                    <section className="polaris-card p-5">
                        <div className="mb-4 flex items-center justify-between gap-2">
                            <div>
                                <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                    Lead Lifecycle Funnel
                                </h2>
                                <p className="text-xs text-[var(--crm-text-muted)]">
                                    Contacts distribution by lifecycle stage &
                                    top tags
                                </p>
                            </div>
                            <Badge variant="violet">
                                {summary.totalContacts} Total
                            </Badge>
                        </div>

                        <DonutChart
                            segments={leadFunnel.map((row) => ({
                                label: row.label,
                                value: row.count,
                                color: FUNNEL_COLORS[row.status] ?? '#8C9196',
                            }))}
                            centerLabel="Contacts"
                            centerValue={String(summary.totalContacts)}
                            formatValue={(v) => `${Math.round(v)}`}
                        />

                        {leadSources.length > 0 && (
                            <div className="mt-5 border-t border-[var(--crm-border)] pt-4">
                                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Top Contact Tags / Segments
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {leadSources.map((src) => (
                                        <span
                                            key={src.source}
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1 text-xs text-[var(--crm-text)]"
                                        >
                                            <span>#{src.source}</span>
                                            <span className="font-mono text-[11px] font-semibold text-[var(--crm-accent)]">
                                                {src.count}
                                            </span>
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                    </section>
                </div>

                {/* Row 3: Deal Velocity & Project Hours */}
                <div className="grid gap-5 lg:grid-cols-2">
                    <section className="polaris-card overflow-hidden p-5">
                        <div className="mb-4 flex items-center justify-between gap-2">
                            <div>
                                <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                    Deal Velocity by Stage
                                </h2>
                                <p className="text-xs text-[var(--crm-text-muted)]">
                                    Average age (days) and deal volume per
                                    pipeline stage
                                </p>
                            </div>
                            <Badge variant="amber">
                                Avg Cycle: {summary.avgCycleDays}d
                            </Badge>
                        </div>
                        <BarChart
                            data={dealVelocity.map((d) => ({
                                label: d.label,
                                value: d.avg_days,
                                color: '#D97706',
                                hint: `${d.count} deals · ${formatCurrency(d.total_value)}`,
                            }))}
                            height={210}
                            primaryLabel="Avg Days"
                            primaryColor="#D97706"
                            formatValue={(v) => `${v.toFixed(0)}d`}
                        />
                        <div className="mt-4 overflow-x-auto rounded-lg border border-[var(--crm-border)]">
                            <table className="w-full text-left">
                                <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                    <tr>
                                        <th className="px-3 py-2.5">Stage</th>
                                        <th className="px-3 py-2.5 text-right">
                                            Deals
                                        </th>
                                        <th className="px-3 py-2.5 text-right">
                                            Total Value
                                        </th>
                                        <th className="px-3 py-2.5 text-right">
                                            Avg Days
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)] text-[14px]">
                                    {dealVelocity.map((row) => (
                                        <tr
                                            key={row.stage}
                                            className="hover:bg-[var(--crm-surface-muted)]/60"
                                        >
                                            <td className="px-3 py-2">
                                                <StageBadge
                                                    stage={
                                                        row.stage as DealStage
                                                    }
                                                />
                                            </td>
                                            <td className="px-3 py-2 text-right tabular-nums text-[var(--crm-text)]">
                                                {row.count}
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--crm-text)]">
                                                {formatCurrency(row.total_value)}
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono tabular-nums font-medium text-amber-700 dark:text-amber-300">
                                                {row.avg_days.toFixed(1)}d
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    <section className="polaris-card p-5">
                        <div className="mb-4 flex items-center justify-between gap-2">
                            <div>
                                <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                    Project Hours: Logged vs Estimated
                                </h2>
                                <p className="text-xs text-[var(--crm-text-muted)]">
                                    Time tracking utilization across active &
                                    planned projects
                                </p>
                            </div>
                            <Badge variant="indigo">
                                <BarChart3 className="h-3 w-3" />
                                {projectHours.length} Projects
                            </Badge>
                        </div>

                        <BarChart
                            data={projectHours.map((p) => ({
                                label: p.project_name,
                                value: p.logged_hours,
                                secondaryValue: p.estimated_hours,
                                hint: `${p.utilization}% utilized`,
                            }))}
                            height={210}
                            primaryLabel="Logged Hours"
                            secondaryLabel="Estimated Hours"
                            primaryColor="#008060"
                            secondaryColor="#4F46E5"
                            formatValue={(v) => `${v}h`}
                        />

                        <div className="mt-4 space-y-2.5">
                            {projectHours.map((proj) => (
                                <div
                                    key={proj.project_id}
                                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3"
                                >
                                    <div className="flex items-center justify-between gap-2 text-xs">
                                        <div className="flex items-center gap-2 truncate">
                                            <span className="truncate font-medium text-[var(--crm-text)]">
                                                {proj.project_name}
                                            </span>
                                            <ProjectStatusBadge
                                                status={proj.status}
                                            />
                                        </div>
                                        <span className="shrink-0 font-mono text-[11px] text-[var(--crm-text-muted)]">
                                            <strong className="text-[var(--crm-accent)]">
                                                {proj.logged_hours}h
                                            </strong>{' '}
                                            / {proj.estimated_hours}h (
                                            {proj.utilization}%)
                                        </span>
                                    </div>
                                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--crm-border)]">
                                        <div
                                            className={`h-full rounded-full ${
                                                proj.utilization > 100
                                                    ? 'bg-rose-600 dark:bg-rose-500'
                                                    : 'bg-[var(--crm-accent)]'
                                            }`}
                                            style={{
                                                width: `${Math.min(100, proj.utilization)}%`,
                                            }}
                                        />
                                    </div>
                                </div>
                            ))}
                            {projectHours.length === 0 && (
                                <p className="text-center text-xs text-[var(--crm-text-muted)]">
                                    No projects found in this organization.
                                </p>
                            )}
                        </div>
                    </section>
                </div>

                {/* Row 4: Team Leaderboard */}
                <section className="polaris-card overflow-hidden">
                    <div className="border-b border-[var(--crm-border)] px-5 py-4">
                        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--crm-text)]">
                            <Users className="h-4 w-4 text-[var(--crm-text-muted)]" />
                            Team Leaderboard — Win/Loss by Owner
                        </h2>
                        <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                            Closed revenue, win rate, and weighted open pipeline
                            per team member
                        </p>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[13px] font-medium text-[var(--crm-text-muted)]">
                                <tr>
                                    <th className="px-5 py-2.5">Owner</th>
                                    <th className="px-4 py-2.5 text-right">
                                        Won
                                    </th>
                                    <th className="px-4 py-2.5 text-right">
                                        Lost
                                    </th>
                                    <th className="px-4 py-2.5 text-right">
                                        Open
                                    </th>
                                    <th className="px-4 py-2.5 text-right">
                                        Win Rate
                                    </th>
                                    <th className="px-4 py-2.5 text-right">
                                        Won Revenue
                                    </th>
                                    <th className="px-5 py-2.5 text-right">
                                        Weighted Pipeline
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--crm-border)] text-[14px]">
                                {winLossByOwner.map((row) => (
                                    <tr
                                        key={row.owner_id}
                                        className="transition hover:bg-[var(--crm-surface-muted)]/60"
                                    >
                                        <td className="px-5 py-3">
                                            <div className="flex items-center gap-2.5">
                                                <span
                                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                                                    style={{
                                                        backgroundColor:
                                                            row.avatar_color ||
                                                            '#008060',
                                                    }}
                                                >
                                                    {row.owner_name
                                                        .split(' ')
                                                        .map((n) => n[0])
                                                        .join('')
                                                        .slice(0, 2)
                                                        .toUpperCase()}
                                                </span>
                                                <div>
                                                    <div className="font-medium text-[var(--crm-text)]">
                                                        {row.owner_name}
                                                    </div>
                                                    {row.title && (
                                                        <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                            {row.title}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                                            {row.won_deals}
                                        </td>
                                        <td className="px-4 py-3 text-right tabular-nums text-rose-700 dark:text-rose-400">
                                            {row.lost_deals}
                                        </td>
                                        <td className="px-4 py-3 text-right tabular-nums text-[var(--crm-text)]">
                                            {row.open_deals}
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <Badge
                                                variant={
                                                    row.win_rate >= 60
                                                        ? 'emerald'
                                                        : row.win_rate >= 30
                                                          ? 'amber'
                                                          : 'neutral'
                                                }
                                            >
                                                {row.win_rate.toFixed(1)}%
                                            </Badge>
                                        </td>
                                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[var(--crm-text)]">
                                            {formatCurrency(row.won_value)}
                                        </td>
                                        <td className="px-5 py-3 text-right font-mono tabular-nums text-[var(--crm-accent)]">
                                            {formatCurrency(row.weighted_value)}
                                        </td>
                                    </tr>
                                ))}
                                {winLossByOwner.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-5 py-8 text-center text-xs text-[var(--crm-text-muted)]"
                                        >
                                            No owner metrics available for this
                                            range.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </AppLayout>
    );
}
