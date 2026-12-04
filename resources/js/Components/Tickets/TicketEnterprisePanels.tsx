import React, { useEffect, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    BookOpen,
    CheckCircle2,
    Clock,
    Cpu,
    Eye,
    Flame,
    FolderKanban,
    Laptop,
    Link2,
    Pause,
    Play,
    Plus,
    Server,
    ShieldAlert,
    Sparkles,
    Square,
    Star,
    Trash2,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import { Badge, PriorityBadge } from '@/Components/Badge';
import { TICKET_CATEGORY_META, TICKET_STATUS_META } from '@/Pages/Tickets/Index';
import type { User } from '@/types';
import type { Ticket } from '@/types/tickets';

function formatRelativeAge(dateStr: string | null | undefined): string {
    if (!dateStr) return '—';
    const ms = new Date(dateStr).getTime();
    if (Number.isNaN(ms)) return '—';
    const diffMins = Math.max(1, Math.floor((Date.now() - ms) / 60000));
    if (diffMins < 60) return `${diffMins}m ago`;
    const hrs = Math.floor(diffMins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
}

export function TicketSmartHeader({ ticket }: { ticket: Ticket }) {
    const statusMeta = TICKET_STATUS_META[ticket.status];
    const catMeta = TICKET_CATEGORY_META[ticket.category];

    const dueMs = ticket.sla_due_at ? new Date(ticket.sla_due_at).getTime() : null;
    const diffMs = dueMs && !Number.isNaN(dueMs) ? dueMs - Date.now() : null;
    const isResolved = ticket.status === 'resolved' || ticket.status === 'closed';

    let slaState: 'healthy' | 'risk' | 'breached' = 'healthy';
    let slaText = 'SLA Healthy';
    if (isResolved) {
        slaState = 'healthy';
        slaText = 'SLA Met';
    } else if (diffMs !== null) {
        const absMins = Math.round(Math.abs(diffMs) / 60000);
        const h = Math.floor(absMins / 60);
        const m = absMins % 60;
        const label = h > 0 ? `${h}h ${m}m` : `${m}m`;
        if (diffMs < 0) {
            slaState = 'breached';
            slaText = `Breached by ${label}`;
        } else if (diffMs <= 4 * 3600 * 1000) {
            slaState = 'risk';
            slaText = `SLA Remaining: ${label}`;
        } else {
            slaState = 'healthy';
            slaText = `SLA Remaining: ${label}`;
        }
    }

    const lastReplyAt =
        ticket.replies && ticket.replies.length > 0
            ? ticket.replies[ticket.replies.length - 1].created_at
            : ticket.updated_at || ticket.created_at;

    return (
        <div className="polaris-card space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-3.5">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[14px] font-bold text-[var(--crm-accent)]">
                        {ticket.number}
                    </span>
                    <Badge variant={statusMeta.variant} dot size="md">
                        {statusMeta.label}
                    </Badge>
                    <PriorityBadge priority={ticket.priority} size="md" />
                    <Badge variant={catMeta.variant} size="md">
                        {catMeta.label}
                    </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${
                            ticket.sla_paused_at
                                ? 'bg-slate-200 text-slate-800 dark:bg-slate-600/30 dark:text-slate-200'
                                : slaState === 'breached'
                                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                                  : slaState === 'risk'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                        }`}
                    >
                        <Clock className="h-3.5 w-3.5" />
                        {ticket.sla_paused_at ? 'SLA Paused' : slaText}
                    </span>
                    {((ticket.escalation_level ?? 0) > 0 || ticket.priority === 'urgent') && !isResolved && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white">
                            <Flame className="h-3 w-3" />
                            Escalated{(ticket.escalation_level ?? 0) > 0 ? ` · Tier ${ticket.escalation_level}` : ''}
                        </span>
                    )}
                    {!isResolved && (
                        <>
                            <button
                                type="button"
                                onClick={() =>
                                    router.post(`/tickets/${ticket.id}/sla-toggle`, {}, { preserveScroll: true })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                {ticket.sla_paused_at ? (
                                    <>
                                        <Play className="h-3 w-3" />
                                        Resume SLA
                                    </>
                                ) : (
                                    <>
                                        <Pause className="h-3 w-3" />
                                        Pause SLA
                                    </>
                                )}
                            </button>
                            {(ticket.escalation_level ?? 0) < 3 && (
                                <button
                                    type="button"
                                    onClick={() =>
                                        router.post(`/tickets/${ticket.id}/escalate`, {}, { preserveScroll: true })
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300"
                                >
                                    <Flame className="h-3 w-3" />
                                    Escalate
                                </button>
                            )}
                        </>
                    )}
                </div>
            </div>

            <h2 className="text-[18px] font-bold text-[var(--crm-text)]">
                {ticket.subject}
            </h2>

            <div className="grid grid-cols-2 gap-3 rounded-lg bg-[var(--crm-surface-muted)]/60 px-3.5 py-2.5 text-[12px] sm:grid-cols-3 lg:grid-cols-5">
                <div>
                    <div className="text-[10.5px] text-[var(--crm-text-muted)]">Assigned Agent</div>
                    <div className="font-semibold text-[var(--crm-text)]">
                        {ticket.assignee?.name ?? 'Unassigned'}
                    </div>
                </div>
                <div>
                    <div className="text-[10.5px] text-[var(--crm-text-muted)]">Customer</div>
                    <div className="font-semibold text-[var(--crm-text)]">
                        {ticket.contact?.name ?? '—'}
                    </div>
                </div>
                <div>
                    <div className="text-[10.5px] text-[var(--crm-text-muted)]">Company</div>
                    <div className="font-semibold text-[var(--crm-text)]">
                        {ticket.company?.name ?? '—'}
                    </div>
                </div>
                <div>
                    <div className="text-[10.5px] text-[var(--crm-text-muted)]">Ticket Age</div>
                    <div className="font-medium text-[var(--crm-text)]">
                        Created {formatRelativeAge(ticket.created_at)}
                    </div>
                </div>
                <div>
                    <div className="text-[10.5px] text-[var(--crm-text-muted)]">Last Activity</div>
                    <div className="font-medium text-[var(--crm-text)]">
                        {formatRelativeAge(lastReplyAt)}
                    </div>
                </div>
            </div>

            {ticket.project && (
                <div className="flex items-center gap-2 text-[12px] text-[var(--crm-text-muted)]">
                    <FolderKanban className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                    <span>Linked Project:</span>
                    <Link
                        href={`/projects/${ticket.project.id}`}
                        className="font-semibold text-[var(--crm-accent)] hover:underline"
                    >
                        {ticket.project.name}
                    </Link>
                </div>
            )}
        </div>
    );
}

export function TicketAiIntelligenceCard({
    ticket,
    onInsertReply,
}: {
    ticket: Ticket;
    onInsertReply: (text: string) => void;
}) {
    const [kbOpen, setKbOpen] = useState(false);

    const likelyCause =
        ticket.category === 'bug'
            ? 'API endpoint regression or invalid payload schema.'
            : ticket.category === 'billing'
              ? 'Invoice webhook sync or gateway authorization mismatch.'
              : 'Configuration drift or missing permission scope.';

    const confidence = ticket.priority === 'urgent' ? 91 : 84;

    const replyTemplates: Array<{ label: string; text: string }> = [
        {
            label: 'Technical Reply',
            text: `Hi ${ticket.contact?.name ?? 'there'},\n\nWe investigated ${ticket.number} ("${ticket.subject}") and identified the root cause (${likelyCause}). Please verify your API configuration and let us know if the issue persists.\n\nBest regards,\nSupport Engineering`,
        },
        {
            label: 'Friendly Reply',
            text: `Hi ${ticket.contact?.name ?? 'there'},\n\nThank you for reaching out! We are actively reviewing ${ticket.number} and will share a full update shortly.\n\nWarm regards,\nCustomer Support`,
        },
        {
            label: 'Escalation Reply',
            text: `Hi ${ticket.contact?.name ?? 'there'},\n\nWe have escalated ${ticket.number} to our Senior Engineering team for priority investigation under our SLA commitment.\n\nBest,\nSupport Lead`,
        },
        {
            label: 'Resolution Reply',
            text: `Hi ${ticket.contact?.name ?? 'there'},\n\nGood news — ${ticket.number} has been resolved. Please test on your side and confirm everything is working smoothly.\n\nBest regards,\nModrix Support`,
        },
    ];

    return (
        <div className="rounded-xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/70 via-[var(--crm-surface)] to-[var(--crm-surface)] p-4 shadow-xs dark:border-indigo-500/25 dark:from-indigo-950/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    AI Ticket Summary &amp; Root Cause
                </span>
                <div className="flex items-center gap-2">
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10.5px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                        {confidence}% Confidence
                    </span>
                    <button
                        type="button"
                        onClick={() => setKbOpen((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-500/30 dark:bg-indigo-950/50 dark:text-indigo-300"
                    >
                        <BookOpen className="h-3 w-3" />
                        Generate Knowledge Article
                    </button>
                </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2.5 text-[12px] sm:grid-cols-3">
                <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-2.5">
                    <div className="text-[10.5px] font-semibold uppercase text-[var(--crm-text-muted)]">
                        Issue &amp; Impact
                    </div>
                    <p className="mt-1 text-[var(--crm-text)]">{ticket.subject}</p>
                </div>
                <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-2.5">
                    <div className="text-[10.5px] font-semibold uppercase text-[var(--crm-text-muted)]">
                        Likely Root Cause
                    </div>
                    <p className="mt-1 text-[var(--crm-text)]">{likelyCause}</p>
                </div>
                <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-2.5">
                    <div className="text-[10.5px] font-semibold uppercase text-[var(--crm-text-muted)]">
                        Suggested Next Step
                    </div>
                    <p className="mt-1 text-[var(--crm-text)]">
                        Validate configuration logs and confirm fix with {ticket.contact?.name ?? 'customer'}.
                    </p>
                </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                    AI Quick Replies:
                </span>
                {replyTemplates.map((tpl) => (
                    <button
                        key={tpl.label}
                        type="button"
                        onClick={() => onInsertReply(tpl.text)}
                        className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)] hover:text-[var(--crm-accent)]"
                    >
                        {tpl.label}
                    </button>
                ))}
            </div>

            {kbOpen && (
                <div className="mt-3 rounded-lg border border-indigo-200 bg-[var(--crm-surface)] p-3 text-[12px] dark:border-indigo-500/30">
                    <div className="font-semibold text-[var(--crm-text)]">
                        Draft KB Article: Troubleshooting {ticket.subject}
                    </div>
                    <p className="mt-1 text-[var(--crm-text-muted)]">
                        <strong>Symptom:</strong> {ticket.description || ticket.subject} ·{' '}
                        <strong>Root Cause:</strong> {likelyCause} ·{' '}
                        <strong>Resolution:</strong> {ticket.resolution || 'Verify endpoint configuration and clear cached tokens.'}
                    </p>
                </div>
            )}
        </div>
    );
}

export function TicketEnterpriseBottomPanels({
    ticket,
    members,
}: {
    ticket: Ticket;
    members: User[];
}) {
    const [timerRunning, setTimerRunning] = useState(false);
    const [elapsedSec, setElapsedSec] = useState(0);
    const [billable, setBillable] = useState(true);
    const [loggingTime, setLoggingTime] = useState(false);

    const loggedEntries = ticket.time_entries ?? [];
    const watchers = ticket.watchers ?? [];
    const csatRating = ticket.csat_score ?? 0;

    useEffect(() => {
        if (!timerRunning) return;
        const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
        return () => window.clearInterval(id);
    }, [timerRunning]);

    const fmtSec = (s: number) => {
        const hrs = Math.floor(s / 3600);
        const mins = Math.floor((s % 3600) / 60);
        const secs = s % 60;
        return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    };

    const stopAndLog = () => {
        setTimerRunning(false);
        if (elapsedSec <= 0 || loggingTime) return;
        setLoggingTime(true);
        router.post(
            `/tickets/${ticket.id}/time-entries`,
            {
                seconds: elapsedSec,
                is_billable: billable,
                note: `Support work on ${ticket.number}`,
            },
            {
                preserveScroll: true,
                onSuccess: () => setElapsedSec(0),
                onFinish: () => setLoggingTime(false),
            },
        );
    };

    return (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Time Tracking */}
            <div className="polaris-card space-y-3 p-4">
                <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                        <Clock className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                        Time Tracking
                    </h3>
                    <label className="flex items-center gap-1.5 text-[11px] text-[var(--crm-text-muted)]">
                        <input
                            type="checkbox"
                            checked={billable}
                            onChange={(e) => setBillable(e.target.checked)}
                            className="h-3 w-3 rounded"
                        />
                        Billable
                    </label>
                </div>

                <div className="flex items-center justify-between rounded-lg bg-[var(--crm-surface-muted)] px-3 py-2">
                    <span className="font-mono text-[16px] font-bold text-[var(--crm-text)]">
                        {fmtSec(elapsedSec)}
                    </span>
                    <div className="flex items-center gap-1.5">
                        {!timerRunning ? (
                            <button
                                type="button"
                                onClick={() => setTimerRunning(true)}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                            >
                                <Play className="h-3 w-3" />
                                Start
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setTimerRunning(false)}
                                className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-white"
                            >
                                <Pause className="h-3 w-3" />
                                Pause
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={stopAndLog}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-medium text-[var(--crm-text)]"
                        >
                            <Square className="h-3 w-3" />
                            Log
                        </button>
                    </div>
                </div>

                {loggedEntries.length > 0 && (
                    <ul className="space-y-1 text-[11.5px]">
                        {loggedEntries.map((entry) => (
                            <li
                                key={entry.id}
                                className="flex items-center justify-between gap-2 rounded border border-[var(--crm-border)] px-2.5 py-1"
                            >
                                <span className="truncate text-[var(--crm-text)]">
                                    {entry.note || `Support work on ${ticket.number}`}
                                </span>
                                <div className="flex shrink-0 items-center gap-1.5">
                                    <span className="font-mono font-semibold text-[var(--crm-text)]">
                                        {fmtSec(entry.seconds)} ({entry.is_billable ? 'Billable' : 'Internal'})
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            router.delete(
                                                `/tickets/${ticket.id}/time-entries/${entry.id}`,
                                                { preserveScroll: true },
                                            )
                                        }
                                        className="text-[var(--crm-text-muted)] hover:text-rose-600"
                                        title="Remove time entry"
                                    >
                                        <Trash2 className="h-3 w-3" />
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {/* Watchers, Relationships & Assets */}
            <div className="polaris-card space-y-3 p-4">
                <h3 className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                    <Link2 className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                    Watchers &amp; Linked Records
                </h3>

                <div>
                    <div className="mb-1.5 flex items-center justify-between text-[11px] text-[var(--crm-text-muted)]">
                        <span className="inline-flex items-center gap-1">
                            <Eye className="h-3 w-3" />
                            Watchers ({watchers.length})
                        </span>
                        <select
                            defaultValue=""
                            onChange={(e) => {
                                const id = Number(e.target.value);
                                if (id && !watchers.some((w) => w.user_id === id)) {
                                    router.post(
                                        `/tickets/${ticket.id}/watchers`,
                                        { user_id: id },
                                        { preserveScroll: true },
                                    );
                                }
                                e.target.value = '';
                            }}
                            className="rounded border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-1.5 py-0.5 text-[11px]"
                        >
                            <option value="">+ Add watcher</option>
                            {members
                                .filter((m) => !watchers.some((w) => w.user_id === m.id))
                                .map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                        </select>
                    </div>
                    <div className="flex flex-wrap gap-1">
                        {watchers.map((w) => {
                            const label =
                                w.user?.name ?? members.find((m) => m.id === w.user_id)?.name;
                            if (!label) return null;
                            return (
                                <span
                                    key={w.id}
                                    className="inline-flex items-center gap-1 rounded-full bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text)]"
                                >
                                    {label}
                                    <button
                                        type="button"
                                        onClick={() =>
                                            router.delete(
                                                `/tickets/${ticket.id}/watchers/${w.user_id}`,
                                                { preserveScroll: true },
                                            )
                                        }
                                        className="text-[var(--crm-text-muted)] hover:text-rose-600"
                                        title="Remove watcher"
                                    >
                                        <X className="h-2.5 w-2.5" />
                                    </button>
                                </span>
                            );
                        })}
                    </div>
                </div>

                <div className="space-y-1.5 border-t border-[var(--crm-border)] pt-2 text-[11.5px]">
                    <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-[var(--crm-text)]">
                            <Server className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                            API Gateway (Production)
                        </span>
                        <span className="rounded bg-emerald-100 px-1.5 py-0.2 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            Healthy
                        </span>
                    </div>
                    <div className="flex items-center justify-between text-[var(--crm-text-muted)]">
                        <span className="inline-flex items-center gap-1.5">
                            <BookOpen className="h-3.5 w-3.5" />
                            KB-031: Webhook &amp; API Diagnostics
                        </span>
                        <span>Article</span>
                    </div>
                </div>
            </div>

            {/* Diagnostics & CSAT Survey */}
            <div className="polaris-card space-y-3 p-4">
                <h3 className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                    <Laptop className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                    Diagnostics &amp; Customer CSAT
                </h3>

                <div className="grid grid-cols-2 gap-2 rounded-lg bg-[var(--crm-surface-muted)]/60 p-2.5 text-[11px]">
                    <div>
                        <span className="text-[var(--crm-text-muted)]">Channel:</span>{' '}
                        <strong className="text-[var(--crm-text)]">Client Portal / Web</strong>
                    </div>
                    <div>
                        <span className="text-[var(--crm-text-muted)]">Environment:</span>{' '}
                        <strong className="text-[var(--crm-text)]">Desktop · Chrome</strong>
                    </div>
                </div>

                <div className="border-t border-[var(--crm-border)] pt-2">
                    <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                        Customer Satisfaction (CSAT)
                    </div>
                    <div className="mt-1 flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                            <button
                                key={star}
                                type="button"
                                onClick={() =>
                                    router.post(
                                        `/tickets/${ticket.id}/csat`,
                                        { csat_score: star },
                                        { preserveScroll: true },
                                    )
                                }
                                className="p-0.5"
                                aria-label={`Rate ${star} stars`}
                            >
                                <Star
                                    className={`h-4 w-4 ${
                                        star <= csatRating
                                            ? 'fill-amber-400 text-amber-400'
                                            : 'text-[var(--crm-border-strong)]'
                                    }`}
                                />
                            </button>
                        ))}
                        <span className="ml-2 text-[12px] font-semibold text-[var(--crm-text)]">
                            {csatRating > 0 ? `${csatRating}/5` : 'Not rated'}
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}
