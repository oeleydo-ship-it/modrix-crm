import React, { useState } from 'react';
import { Link } from '@inertiajs/react';
import {
    ArrowLeft,
    BarChart3,
    Briefcase,
    Check,
    CheckCircle2,
    Copy,
    DollarSign,
    ExternalLink,
    Eye,
    Globe,
    Laptop,
    Percent,
    TrendingUp,
    Users,
} from 'lucide-react';
import Badge, { LeadStatusBadge } from '@/Components/Badge';
import AppLayout from '@/Layouts/AppLayout';
import type { LeadStatus } from '@/types';
import type { LeadForm } from '@/types/forms';

interface FormAnalyticsData {
    submissions_over_time: { date: string; label: string; count: number }[];
    funnel: {
        views: number;
        submissions: number;
        qualified_leads: number;
        deals_created: number;
        customers: number;
    };
    top_sources: { source: string; count: number }[];
    landing_pages: { page: string; count: number }[];
    device_breakdown: { device: string; count: number }[];
    lead_status_distribution: { status: LeadStatus; count: number }[];
    owner_distribution: { name: string; count: number }[];
    recent_submissions: {
        id: number;
        name: string;
        email: string | null;
        company_name: string | null;
        lead_status: LeadStatus;
        owner_name: string;
        deal_id: number | null;
        deal_value: number;
        submitted_at: string | null;
    }[];
}

interface LeadFormShowProps {
    form: LeadForm;
    analytics: FormAnalyticsData;
}

function formatCurrency(value: number | null | undefined): string {
    const num = Number(value ?? 0);
    if (Number.isNaN(num)) return '$0';
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(num);
}

function formatDateTime(iso: string | null | undefined): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

export default function LeadFormShow({ form, analytics }: LeadFormShowProps) {
    const [copied, setCopied] = useState(false);
    const a = form.analytics;
    const publicUrl = `/f/${form.slug}`;

    const copyUrl = async () => {
        try {
            const full =
                typeof window !== 'undefined'
                    ? `${window.location.origin}${publicUrl}`
                    : publicUrl;
            await navigator.clipboard.writeText(full);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // Clipboard unavailable
        }
    };

    const maxDailyCount = Math.max(
        1,
        ...analytics.submissions_over_time.map((d) => d.count),
    );
    const totalDevices = Math.max(
        1,
        analytics.device_breakdown.reduce((s, d) => s + d.count, 0),
    );
    const totalLeadStatus = Math.max(
        1,
        analytics.lead_status_distribution.reduce((s, d) => s + d.count, 0),
    );

    const funnelSteps = [
        { label: 'Views', value: analytics.funnel.views, color: 'bg-slate-400' },
        { label: 'Submissions', value: analytics.funnel.submissions, color: 'bg-blue-600' },
        {
            label: 'Qualified Leads',
            value: analytics.funnel.qualified_leads,
            color: 'bg-emerald-600',
        },
        { label: 'Deals Created', value: analytics.funnel.deals_created, color: 'bg-violet-600' },
        { label: 'Customers', value: analytics.funnel.customers, color: 'bg-[#102D84]' },
    ];
    const maxFunnel = Math.max(1, funnelSteps[0].value);

    return (
        <AppLayout
            title={form.name}
            subtitle={form.headline || 'Lead capture form performance and conversion funnel analytics.'}
            headerIcon={<BarChart3 className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href="/lead-forms"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        All Forms
                    </Link>
                    <button
                        type="button"
                        onClick={copyUrl}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        {copied ? (
                            <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                Copied URL
                            </>
                        ) : (
                            <>
                                <Copy className="h-3.5 w-3.5" />
                                Copy URL
                            </>
                        )}
                    </button>
                    <a
                        href={publicUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                    >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open Form
                    </a>
                </div>
            }
        >
            <div className="space-y-4">
                {/* Top Performance KPIs */}
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                    <div className="polaris-card flex items-center gap-3 px-3.5 py-3">
                        <Eye className="h-4 w-4 shrink-0 text-[var(--crm-text-muted)]" />
                        <div>
                            <p className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                Views
                            </p>
                            <p className="text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                                {a?.views ?? 0}
                            </p>
                        </div>
                    </div>
                    <div className="polaris-card flex items-center gap-3 px-3.5 py-3">
                        <TrendingUp className="h-4 w-4 shrink-0 text-blue-600" />
                        <div>
                            <p className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                Submissions
                            </p>
                            <p className="text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                                {a?.submissions ?? form.submissions_count}
                            </p>
                        </div>
                    </div>
                    <div className="polaris-card flex items-center gap-3 px-3.5 py-3">
                        <Percent className="h-4 w-4 shrink-0 text-[#102D84]" />
                        <div>
                            <p className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                Conversion Rate
                            </p>
                            <p className="text-[18px] font-bold tabular-nums text-[#102D84] dark:text-blue-300">
                                {a?.conversion_rate ?? 0}%
                            </p>
                        </div>
                    </div>
                    <div className="polaris-card flex items-center gap-3 px-3.5 py-3">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        <div>
                            <p className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                Qualified Leads
                            </p>
                            <p className="text-[18px] font-bold tabular-nums text-[#0C5132] dark:text-emerald-300">
                                {a?.qualified_leads ?? 0}
                            </p>
                        </div>
                    </div>
                    <div className="polaris-card flex items-center gap-3 px-3.5 py-3">
                        <Briefcase className="h-4 w-4 shrink-0 text-violet-600" />
                        <div>
                            <p className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                Deals Created
                            </p>
                            <p className="text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                                {a?.deals_created ?? 0}
                            </p>
                        </div>
                    </div>
                    <div className="polaris-card flex items-center gap-3 px-3.5 py-3">
                        <DollarSign className="h-4 w-4 shrink-0 text-amber-600" />
                        <div>
                            <p className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                Pipeline Generated
                            </p>
                            <p className="text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                                {formatCurrency(a?.pipeline_value ?? 0)}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Conversion Funnel & Submissions Over Time */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {/* Conversion Funnel */}
                    <div className="polaris-card p-4">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-[14px] font-bold text-[var(--crm-text)]">
                                Conversion Funnel
                            </h2>
                            <Badge variant={form.active ? 'emerald' : 'neutral'} dot>
                                {form.active ? 'Active' : 'Paused'}
                            </Badge>
                        </div>
                        <div className="space-y-3">
                            {funnelSteps.map((step, index) => {
                                const widthPct = Math.max(
                                    step.value > 0 ? 6 : 0,
                                    Math.round((step.value / maxFunnel) * 100),
                                );
                                const prevValue =
                                    index > 0 ? funnelSteps[index - 1].value : step.value;
                                const stepRate =
                                    index > 0 && prevValue > 0
                                        ? Math.round((step.value / prevValue) * 100)
                                        : null;
                                return (
                                    <div key={step.label}>
                                        <div className="mb-1 flex items-center justify-between text-[12px]">
                                            <span className="font-medium text-[var(--crm-text)]">
                                                {step.label}
                                            </span>
                                            <span className="tabular-nums text-[var(--crm-text-muted)]">
                                                <strong className="text-[var(--crm-text)]">
                                                    {step.value}
                                                </strong>
                                                {stepRate !== null && (
                                                    <span className="ml-1.5 text-[11px]">
                                                        ({stepRate}% from prev)
                                                    </span>
                                                )}
                                            </span>
                                        </div>
                                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                            <div
                                                className={`h-full rounded-full ${step.color} transition-all`}
                                                style={{ width: `${widthPct}%` }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Submissions Over Time */}
                    <div className="polaris-card p-4">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-[14px] font-bold text-[var(--crm-text)]">
                                Submissions Over Time (14 Days)
                            </h2>
                            <span className="text-[12px] text-[var(--crm-text-muted)]">
                                Daily trend
                            </span>
                        </div>
                        <div className="flex h-44 items-end gap-1.5 pt-4">
                            {analytics.submissions_over_time.map((day) => {
                                const barPct = Math.max(
                                    day.count > 0 ? 12 : 4,
                                    Math.round((day.count / maxDailyCount) * 100),
                                );
                                return (
                                    <div
                                        key={day.date}
                                        className="group flex flex-1 flex-col items-center gap-1"
                                        title={`${day.label}: ${day.count} submissions`}
                                    >
                                        <span className="text-[10px] font-semibold tabular-nums text-[var(--crm-text-muted)] opacity-0 transition group-hover:opacity-100">
                                            {day.count}
                                        </span>
                                        <div className="flex h-32 w-full items-end">
                                            <div
                                                className={`w-full rounded-t-md transition-all ${
                                                    day.count > 0
                                                        ? 'bg-[#102D84] group-hover:bg-[#1E40AF]'
                                                        : 'bg-[var(--crm-surface-muted)]'
                                                }`}
                                                style={{ height: `${barPct}%` }}
                                            />
                                        </div>
                                        <span className="text-[9.5px] text-[var(--crm-text-muted)]">
                                            {day.label.split(' ')[1]}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* Breakdown Row: Sources, Landing Pages, Devices, Lead Status & Owner Distribution */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                    {/* Top Lead Sources & Landing Pages */}
                    <div className="polaris-card p-4">
                        <div className="mb-2.5 flex items-center gap-1.5">
                            <Globe className="h-4 w-4 text-[#102D84]" />
                            <h3 className="text-[13.5px] font-bold text-[var(--crm-text)]">
                                Top Sources &amp; Landing Pages
                            </h3>
                        </div>
                        <div className="space-y-2 text-[12.5px]">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Lead Sources
                            </p>
                            {analytics.top_sources.length === 0 ? (
                                <p className="text-[var(--crm-text-muted)]">No source data yet</p>
                            ) : (
                                analytics.top_sources.map((src) => (
                                    <div
                                        key={src.source}
                                        className="flex items-center justify-between"
                                    >
                                        <span className="capitalize text-[var(--crm-text)]">
                                            {src.source.replace('_', ' ')}
                                        </span>
                                        <span className="font-semibold tabular-nums">
                                            {src.count}
                                        </span>
                                    </div>
                                ))
                            )}

                            <p className="pt-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Landing Pages
                            </p>
                            {analytics.landing_pages.length === 0 ? (
                                <p className="text-[var(--crm-text-muted)]">{publicUrl}</p>
                            ) : (
                                analytics.landing_pages.slice(0, 4).map((lp) => (
                                    <div
                                        key={lp.page}
                                        className="flex items-center justify-between gap-2"
                                    >
                                        <code className="truncate text-[11.5px] text-[#102D84]">
                                            {lp.page}
                                        </code>
                                        <span className="font-semibold tabular-nums">
                                            {lp.count}
                                        </span>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                    {/* Device Breakdown */}
                    <div className="polaris-card p-4">
                        <div className="mb-2.5 flex items-center gap-1.5">
                            <Laptop className="h-4 w-4 text-[#102D84]" />
                            <h3 className="text-[13.5px] font-bold text-[var(--crm-text)]">
                                Device Breakdown
                            </h3>
                        </div>
                        <div className="space-y-2.5">
                            {analytics.device_breakdown.map((d) => {
                                const pct = Math.round((d.count / totalDevices) * 100);
                                return (
                                    <div key={d.device}>
                                        <div className="mb-1 flex justify-between text-[12px]">
                                            <span className="font-medium text-[var(--crm-text)]">
                                                {d.device}
                                            </span>
                                            <span className="tabular-nums text-[var(--crm-text-muted)]">
                                                {d.count} ({pct}%)
                                            </span>
                                        </div>
                                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                            <div
                                                className="h-full rounded-full bg-[#102D84]"
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Lead Status Distribution */}
                    <div className="polaris-card p-4">
                        <div className="mb-2.5 flex items-center gap-1.5">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            <h3 className="text-[13.5px] font-bold text-[var(--crm-text)]">
                                Lead Status Distribution
                            </h3>
                        </div>
                        {analytics.lead_status_distribution.length === 0 ? (
                            <p className="text-[12.5px] text-[var(--crm-text-muted)]">
                                No lead status records yet.
                            </p>
                        ) : (
                            <div className="space-y-2.5">
                                {analytics.lead_status_distribution.map((row) => {
                                    const pct = Math.round((row.count / totalLeadStatus) * 100);
                                    return (
                                        <div
                                            key={row.status}
                                            className="flex items-center justify-between"
                                        >
                                            <LeadStatusBadge status={row.status} />
                                            <span className="text-[12.5px] font-semibold tabular-nums text-[var(--crm-text)]">
                                                {row.count} ({pct}%)
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Owner Distribution */}
                    <div className="polaris-card p-4">
                        <div className="mb-2.5 flex items-center gap-1.5">
                            <Users className="h-4 w-4 text-[#102D84]" />
                            <h3 className="text-[13.5px] font-bold text-[var(--crm-text)]">
                                Owner Distribution
                            </h3>
                        </div>
                        {analytics.owner_distribution.length === 0 ? (
                            <p className="text-[12.5px] text-[var(--crm-text-muted)]">
                                Assigned to: {form.assignee?.name ?? 'Unassigned'}
                            </p>
                        ) : (
                            <div className="space-y-2 text-[12.5px]">
                                {analytics.owner_distribution.map((owner) => (
                                    <div
                                        key={owner.name}
                                        className="flex items-center justify-between"
                                    >
                                        <span className="font-medium text-[var(--crm-text)]">
                                            {owner.name}
                                        </span>
                                        <span className="rounded-full bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-semibold tabular-nums">
                                            {owner.count}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Recent Submissions */}
                <div className="polaris-card overflow-hidden">
                    <div className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-4 py-2.5">
                        <h2 className="text-[13.5px] font-bold text-[var(--crm-text)]">
                            Recent Submissions ({analytics.recent_submissions.length})
                        </h2>
                    </div>
                    {analytics.recent_submissions.length === 0 ? (
                        <div className="px-4 py-8 text-center text-[13px] text-[var(--crm-text-muted)]">
                            No contact submissions recorded yet for this form.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[13px]">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] text-[12px] font-medium text-[var(--crm-text-muted)]">
                                        <th className="px-4 py-2">Lead / Contact</th>
                                        <th className="px-4 py-2">Company</th>
                                        <th className="px-4 py-2">Lead Status</th>
                                        <th className="px-4 py-2">Owner</th>
                                        <th className="px-4 py-2 text-right">Est. / Deal Value</th>
                                        <th className="px-4 py-2 text-right">Submitted</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {analytics.recent_submissions.map((sub) => (
                                        <tr
                                            key={sub.id}
                                            className="hover:bg-[var(--crm-surface-muted)]/60"
                                        >
                                            <td className="px-4 py-2">
                                                <Link
                                                    href={`/contacts/${sub.id}`}
                                                    className="font-semibold text-[var(--crm-text)] hover:text-[#102D84]"
                                                >
                                                    {sub.name}
                                                </Link>
                                                {sub.email && (
                                                    <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                        {sub.email}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-2 text-[var(--crm-text)]">
                                                {sub.company_name || '—'}
                                            </td>
                                            <td className="px-4 py-2">
                                                <LeadStatusBadge status={sub.lead_status} />
                                            </td>
                                            <td className="px-4 py-2 text-[var(--crm-text)]">
                                                {sub.owner_name}
                                            </td>
                                            <td className="px-4 py-2 text-right font-semibold tabular-nums">
                                                {formatCurrency(sub.deal_value)}
                                            </td>
                                            <td className="px-4 py-2 text-right text-[12px] text-[var(--crm-text-muted)]">
                                                {formatDateTime(sub.submitted_at)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </AppLayout>
    );
}
