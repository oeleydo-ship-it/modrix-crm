import React, { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    CheckCircle2,
    Clock,
    Flame,
    Kanban,
    LayoutList,
    LifeBuoy,
    MessageSquare,
    Plus,
    Search,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { useCreateFromLink } from '@/lib/createFromLink';
import { Badge, PriorityBadge, type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { Company, Contact, PageProps, PriorityLevel, Project, User } from '@/types';
import type {
    Ticket,
    TicketCategory,
    TicketKpis,
    TicketStatus,
} from '@/types/tickets';

interface TicketsIndexProps {
    tickets: Ticket[];
    kpis: TicketKpis;
    companies: Array<Pick<Company, 'id' | 'name'>>;
    contacts: Array<Pick<Contact, 'id' | 'company_id' | 'name' | 'email'>>;
    projects: Array<Pick<Project, 'id' | 'company_id' | 'name' | 'status'>>;
    members: User[];
    filters?: {
        search?: string;
        status?: string;
        priority?: string;
        category?: string;
    };
}

export const TICKET_STATUS_META: Record<
    TicketStatus,
    { label: string; variant: BadgeVariant }
> = {
    open: { label: 'Open', variant: 'sky' },
    in_progress: { label: 'In Progress', variant: 'indigo' },
    waiting_customer: { label: 'Waiting Customer', variant: 'amber' },
    resolved: { label: 'Resolved', variant: 'emerald' },
    closed: { label: 'Closed', variant: 'neutral' },
};

export const TICKET_CATEGORY_META: Record<
    TicketCategory,
    { label: string; variant: BadgeVariant }
> = {
    support: { label: 'Support', variant: 'sky' },
    bug: { label: 'Bug', variant: 'rose' },
    billing: { label: 'Billing', variant: 'amber' },
    onboarding: { label: 'Onboarding', variant: 'violet' },
    feature: { label: 'Feature', variant: 'indigo' },
};

const STATUS_OPTIONS: TicketStatus[] = [
    'open',
    'in_progress',
    'waiting_customer',
    'resolved',
    'closed',
];

const PRIORITY_OPTIONS: PriorityLevel[] = ['low', 'medium', 'high', 'urgent'];

const CATEGORY_OPTIONS: TicketCategory[] = [
    'support',
    'bug',
    'billing',
    'onboarding',
    'feature',
];

function formatSlaRelative(ticket: Ticket): {
    label: string;
    variant: BadgeVariant;
} | null {
    if (ticket.status === 'resolved' || ticket.status === 'closed') {
        return { label: 'SLA Met', variant: 'emerald' };
    }
    if (!ticket.sla_due_at) return null;
    const dueMs = new Date(ticket.sla_due_at).getTime();
    if (Number.isNaN(dueMs)) return null;
    const diffMs = dueMs - Date.now();
    const absMins = Math.round(Math.abs(diffMs) / 60000);
    const hours = Math.floor(absMins / 60);
    const mins = absMins % 60;
    const formatted =
        hours >= 24
            ? `${Math.floor(hours / 24)}d ${hours % 24}h`
            : hours > 0
              ? `${hours}h ${mins}m`
              : `${mins}m`;

    if (diffMs < 0) {
        return { label: `Breached ${formatted} ago`, variant: 'rose' };
    }
    if (diffMs <= 4 * 3600 * 1000) {
        return { label: `Due in ${formatted}`, variant: 'amber' };
    }
    return { label: `Due in ${formatted}`, variant: 'neutral' };
}

function initials(name?: string | null): string {
    if (!name) return '?';
    return name
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
}

export default function TicketsIndex({
    tickets = [],
    kpis,
    companies = [],
    contacts = [],
    projects = [],
    members = [],
    filters = {},
}: TicketsIndexProps) {
    const { auth, currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const currentUserId = auth?.user?.id;

    const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
    const [search, setSearch] = useState(filters.search ?? '');
    const [statusFilter, setStatusFilter] = useState(filters.status ?? '');
    const [priorityFilter, setPriorityFilter] = useState(filters.priority ?? '');
    const [categoryFilter, setCategoryFilter] = useState(filters.category ?? '');
    const [mineOnly, setMineOnly] = useState(Boolean((filters as { mine?: boolean }).mine));

    // Create Modal
    const [createOpen, setCreateOpen] = useState(false);
    useCreateFromLink(() => setCreateOpen(true), canMutate);
    const [submitting, setSubmitting] = useState(false);
    const [subject, setSubject] = useState('');
    const [description, setDescription] = useState('');
    const [companyId, setCompanyId] = useState('');
    const [contactId, setContactId] = useState('');
    const [projectId, setProjectId] = useState('');
    const [assigneeId, setAssigneeId] = useState('');
    const [priority, setPriority] = useState<PriorityLevel>('medium');
    const [category, setCategory] = useState<TicketCategory>('support');
    const [slaDueAt, setSlaDueAt] = useState('');

    // Resolution prompt modal when changing quick status to 'resolved'
    const [resolvingTicket, setResolvingTicket] = useState<Ticket | null>(null);
    const [resolveDraft, setResolveDraft] = useState('');
    const [postResolutionReply, setPostResolutionReply] = useState(false);
    const [resolvingSubmit, setResolvingSubmit] = useState(false);

    const filteredTickets = useMemo(() => {
        const q = search.trim().toLowerCase();
        return tickets.filter((t) => {
            if (mineOnly && currentUserId && t.assignee_id !== currentUserId) return false;
            if (statusFilter && t.status !== statusFilter) return false;
            if (priorityFilter && t.priority !== priorityFilter) return false;
            if (categoryFilter && t.category !== categoryFilter) return false;
            if (q) {
                const hit = [
                    t.number,
                    t.subject,
                    t.description ?? '',
                    t.company?.name ?? '',
                    t.contact?.name ?? '',
                    t.project?.name ?? '',
                    t.assignee?.name ?? '',
                ]
                    .join(' ')
                    .toLowerCase()
                    .includes(q);
                if (!hit) return false;
            }
            return true;
        });
    }, [tickets, search, statusFilter, priorityFilter, categoryFilter, mineOnly, currentUserId]);

    const filteredContacts = useMemo(() => {
        if (!companyId) return contacts;
        return contacts.filter(
            (c) => !c.company_id || String(c.company_id) === companyId,
        );
    }, [contacts, companyId]);

    const filteredProjects = useMemo(() => {
        if (!companyId) return projects;
        return projects.filter(
            (p) => !p.company_id || String(p.company_id) === companyId,
        );
    }, [projects, companyId]);

    const handleContactChange = (nextContactId: string) => {
        setContactId(nextContactId);
        if (!companyId && nextContactId) {
            const matched = contacts.find((c) => String(c.id) === nextContactId);
            if (matched?.company_id) {
                setCompanyId(String(matched.company_id));
            }
        }
    };

    const resetModal = () => {
        setSubject('');
        setDescription('');
        setCompanyId('');
        setContactId('');
        setProjectId('');
        setAssigneeId('');
        setPriority('medium');
        setCategory('support');
        setSlaDueAt('');
    };

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        router.post(
            '/tickets',
            {
                subject,
                description: description || null,
                company_id: companyId ? Number(companyId) : null,
                contact_id: contactId ? Number(contactId) : null,
                project_id: projectId ? Number(projectId) : null,
                assignee_id: assigneeId ? Number(assigneeId) : null,
                priority,
                category,
                sla_due_at: slaDueAt || null,
            },
            {
                onSuccess: () => {
                    setCreateOpen(false);
                    resetModal();
                },
                onFinish: () => setSubmitting(false),
            },
        );
    };

    const handleQuickStatus = (ticketId: number, nextStatus: TicketStatus) => {
        const target = tickets.find((t) => t.id === ticketId) ?? null;
        if (
            nextStatus === 'resolved' &&
            target &&
            !String(target.resolution ?? '').trim()
        ) {
            setResolvingTicket(target);
            setResolveDraft('');
            setPostResolutionReply(false);
            return;
        }
        router.patch(
            `/tickets/${ticketId}/status`,
            { status: nextStatus },
            { preserveScroll: true },
        );
    };

    const handleConfirmQuickResolve = (e: React.FormEvent) => {
        e.preventDefault();
        if (!resolvingTicket || !resolveDraft.trim()) return;
        setResolvingSubmit(true);
        router.patch(
            `/tickets/${resolvingTicket.id}/status`,
            {
                status: 'resolved',
                resolution: resolveDraft.trim(),
                post_public_reply: postResolutionReply,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setResolvingTicket(null);
                    setResolveDraft('');
                },
                onFinish: () => setResolvingSubmit(false),
            },
        );
    };

    return (
        <AppLayout
            title="Support Tickets"
            subtitle="Manage customer requests, SLA targets, and escalations to project delivery."
            headerIcon={<LifeBuoy className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                        <button
                            type="button"
                            onClick={() => setViewMode('list')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                                viewMode === 'list'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <LayoutList className="h-3.5 w-3.5" />
                            List
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('kanban')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                                viewMode === 'kanban'
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <Kanban className="h-3.5 w-3.5" />
                            Kanban
                        </button>
                    </div>
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => setCreateOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            New Ticket
                        </button>
                    )}
                </div>
            }
        >
            <div className="space-y-3">
                {/* Metric Summary Strip */}
                <div className="grid grid-cols-2 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-3 py-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                Open Tickets
                            </span>
                            <LifeBuoy className="h-3.5 w-3.5 text-[#1E40AF] dark:text-sky-400" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.open}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                            Open, in progress &amp; awaiting customer
                        </p>
                    </div>

                    <div className="px-3 py-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                Urgent Active
                            </span>
                            <Flame className="h-3.5 w-3.5 text-[#8E1F0B] dark:text-rose-400" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#8E1F0B] dark:text-rose-300">
                            {kpis.urgent}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                            Unresolved urgent-priority tickets
                        </p>
                    </div>

                    <div className="px-3 py-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                SLA At Risk
                            </span>
                            <AlertTriangle className="h-3.5 w-3.5 text-[#66460D] dark:text-amber-400" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#66460D] dark:text-amber-300">
                            {kpis.slaAtRisk}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                            Due within 4 hours or breached
                        </p>
                    </div>

                    <div className="px-3 py-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                Resolved This Week
                            </span>
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#0C5132] dark:text-emerald-400" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[#0C5132] dark:text-emerald-300">
                            {kpis.resolvedThisWeek}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                            Closed or resolved since Monday
                        </p>
                    </div>
                </div>

                {/* Filters Bar */}
                <div className="polaris-card flex flex-wrap items-center gap-2 px-3 py-2">
                    <div className="relative min-w-[220px] flex-1">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search ticket #, subject, company, contact..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-3 text-[12.5px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>

                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                    >
                        <option value="">All Statuses</option>
                        {STATUS_OPTIONS.map((s) => (
                            <option key={s} value={s}>
                                {TICKET_STATUS_META[s].label}
                            </option>
                        ))}
                    </select>

                    <select
                        value={priorityFilter}
                        onChange={(e) => setPriorityFilter(e.target.value)}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                    >
                        <option value="">All Priorities</option>
                        {PRIORITY_OPTIONS.map((p) => (
                            <option key={p} value={p} className="capitalize">
                                {p.charAt(0).toUpperCase() + p.slice(1)}
                            </option>
                        ))}
                    </select>

                    <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                    >
                        <option value="">All Categories</option>
                        {CATEGORY_OPTIONS.map((c) => (
                            <option key={c} value={c}>
                                {TICKET_CATEGORY_META[c].label}
                            </option>
                        ))}
                    </select>

                    <button
                        type="button"
                        onClick={() => {
                            if (mineOnly && (filters as { mine?: boolean }).mine) {
                                router.get('/tickets', {}, { preserveState: false });
                                return;
                            }
                            setMineOnly((v) => !v);
                        }}
                        className={`rounded-lg border px-2.5 py-1.5 text-[12.5px] font-medium transition ${
                            mineOnly
                                ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/10 text-[var(--crm-accent)]'
                                : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                        }`}
                    >
                        Assigned to Me
                    </button>

                    {(search || statusFilter || priorityFilter || categoryFilter || mineOnly) && (
                        <button
                            type="button"
                            onClick={() => {
                                if ((filters as { mine?: boolean }).mine) {
                                    router.get('/tickets', {}, { preserveState: false });
                                    return;
                                }
                                setSearch('');
                                setStatusFilter('');
                                setPriorityFilter('');
                                setCategoryFilter('');
                                setMineOnly(false);
                            }}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Reset
                        </button>
                    )}
                </div>

                {/* Content */}
                {viewMode === 'list' ? (
                    <div className="polaris-card overflow-hidden">
                        {filteredTickets.length === 0 ? (
                            <div className="px-6 py-12 text-center">
                                <LifeBuoy className="mx-auto h-8 w-8 text-[var(--crm-text-muted)] opacity-60" />
                                <p className="mt-2.5 text-[13px] font-semibold text-[var(--crm-text)]">
                                    No support tickets match your filters
                                </p>
                                <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                                    Adjust search filters or create a new customer ticket.
                                </p>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[820px] text-left text-[13px]">
                                    <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[11.5px] font-semibold text-[var(--crm-text-muted)]">
                                        <tr>
                                            <th className="px-3 py-2">Ticket</th>
                                            <th className="px-3 py-2">Customer</th>
                                            <th className="px-3 py-2">Category</th>
                                            <th className="px-3 py-2">Priority</th>
                                            <th className="px-3 py-2">Status</th>
                                            <th className="px-3 py-2">SLA</th>
                                            <th className="px-3 py-2">Assignee</th>
                                            <th className="px-3 py-2 text-right">Replies</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {filteredTickets.map((ticket) => {
                                            const statusMeta = TICKET_STATUS_META[ticket.status];
                                            const catMeta = TICKET_CATEGORY_META[ticket.category];
                                            const sla = formatSlaRelative(ticket);
                                            return (
                                                <tr
                                                    key={ticket.id}
                                                    className="transition hover:bg-[var(--crm-surface-muted)]/60"
                                                >
                                                    <td className="px-3 py-2">
                                                        <Link
                                                            href={`/tickets/${ticket.id}`}
                                                            className="group block"
                                                        >
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="font-mono text-[11px] font-semibold text-[var(--crm-accent)]">
                                                                    {ticket.number}
                                                                </span>
                                                                {ticket.sla_at_risk && (
                                                                    <span
                                                                        title="SLA at risk"
                                                                        className="inline-flex h-1.5 w-1.5 rounded-full bg-amber-500"
                                                                    />
                                                                )}
                                                            </div>
                                                            <div className="mt-0.5 text-[13px] font-semibold leading-snug text-[var(--crm-text)] group-hover:text-[var(--crm-accent)]">
                                                                {ticket.subject}
                                                            </div>
                                                        </Link>
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <div className="text-[12.5px] font-medium text-[var(--crm-text)]">
                                                            {ticket.company?.name ?? '—'}
                                                        </div>
                                                        {ticket.contact && (
                                                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                                {ticket.contact.name}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <Badge variant={catMeta.variant} size="sm">
                                                            {catMeta.label}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <PriorityBadge priority={ticket.priority} size="sm" />
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        {canMutate ? (
                                                            <select
                                                                value={ticket.status}
                                                                onChange={(e) =>
                                                                    handleQuickStatus(
                                                                        ticket.id,
                                                                        e.target.value as TicketStatus,
                                                                    )
                                                                }
                                                                className="rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-0.5 text-[12px] font-medium text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                                            >
                                                                {STATUS_OPTIONS.map((s) => (
                                                                    <option key={s} value={s}>
                                                                        {TICKET_STATUS_META[s].label}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        ) : (
                                                            <Badge variant={statusMeta.variant} size="sm" dot>
                                                                {statusMeta.label}
                                                            </Badge>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        {sla ? (
                                                            <Badge variant={sla.variant} size="sm">
                                                                <Clock className="h-3 w-3" />
                                                                {sla.label}
                                                            </Badge>
                                                        ) : (
                                                            <span className="text-[12px] text-[var(--crm-text-muted)]">
                                                                —
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        {ticket.assignee ? (
                                                            <div className="flex items-center gap-1.5">
                                                                <span
                                                                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                                                                    style={{
                                                                        backgroundColor:
                                                                            ticket.assignee
                                                                                .avatar_color ||
                                                                            '#6366f1',
                                                                    }}
                                                                >
                                                                    {initials(ticket.assignee.name)}
                                                                </span>
                                                                <span className="truncate text-[12.5px] text-[var(--crm-text)]">
                                                                    {ticket.assignee.name}
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <span className="text-[12px] text-[var(--crm-text-muted)]">
                                                                Unassigned
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2 text-right">
                                                        <span className="inline-flex items-center gap-1 text-[12.5px] tabular-nums text-[var(--crm-text-muted)]">
                                                            <MessageSquare className="h-3 w-3" />
                                                            {ticket.replies_count ?? 0}
                                                        </span>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
                        {STATUS_OPTIONS.map((colStatus) => {
                            const colMeta = TICKET_STATUS_META[colStatus];
                            const colTickets = filteredTickets.filter(
                                (t) => t.status === colStatus,
                            );
                            return (
                                <div
                                    key={colStatus}
                                    className="flex flex-col rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3"
                                >
                                    <div className="mb-3 flex items-center justify-between px-1">
                                        <Badge variant={colMeta.variant} dot size="md">
                                            {colMeta.label}
                                        </Badge>
                                        <span className="text-[13px] font-semibold tabular-nums text-[var(--crm-text-muted)]">
                                            {colTickets.length}
                                        </span>
                                    </div>

                                    <div className="space-y-2.5">
                                        {colTickets.length === 0 ? (
                                            <div className="rounded-lg border border-dashed border-[var(--crm-border)] px-3 py-6 text-center text-[12px] text-[var(--crm-text-muted)]">
                                                No tickets
                                            </div>
                                        ) : (
                                            colTickets.map((ticket) => {
                                                const sla = formatSlaRelative(ticket);
                                                const catMeta = TICKET_CATEGORY_META[ticket.category];
                                                return (
                                                    <div
                                                        key={ticket.id}
                                                        className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3 shadow-[0_1px_0_rgba(0,0,0,0.03)] transition hover:border-[var(--crm-border-strong)]"
                                                    >
                                                        <div className="flex items-center justify-between gap-2">
                                                            <Link
                                                                href={`/tickets/${ticket.id}`}
                                                                className="font-mono text-[12px] font-semibold text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                {ticket.number}
                                                            </Link>
                                                            <PriorityBadge priority={ticket.priority} />
                                                        </div>

                                                        <Link
                                                            href={`/tickets/${ticket.id}`}
                                                            className="mt-1.5 block text-[14px] font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                        >
                                                            {ticket.subject}
                                                        </Link>

                                                        {ticket.company && (
                                                            <p className="mt-1 truncate text-[12px] text-[var(--crm-text-muted)]">
                                                                {ticket.company.name}
                                                            </p>
                                                        )}

                                                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                                                            <Badge variant={catMeta.variant}>
                                                                {catMeta.label}
                                                            </Badge>
                                                            {sla && (
                                                                <Badge variant={sla.variant}>
                                                                    {sla.label}
                                                                </Badge>
                                                            )}
                                                        </div>

                                                        <div className="mt-3 flex items-center justify-between border-t border-[var(--crm-border)] pt-2">
                                                            <div className="flex items-center gap-1.5 text-[12px] text-[var(--crm-text-muted)]">
                                                                {ticket.assignee ? (
                                                                    <span
                                                                        className="flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-semibold text-white"
                                                                        style={{
                                                                            backgroundColor:
                                                                                ticket.assignee
                                                                                    .avatar_color ||
                                                                                '#6366f1',
                                                                        }}
                                                                        title={ticket.assignee.name}
                                                                    >
                                                                        {initials(ticket.assignee.name)}
                                                                    </span>
                                                                ) : (
                                                                    <span>Unassigned</span>
                                                                )}
                                                                <span className="inline-flex items-center gap-1 tabular-nums">
                                                                    <MessageSquare className="h-3 w-3" />
                                                                    {ticket.replies_count ?? 0}
                                                                </span>
                                                            </div>

                                                            {canMutate && (
                                                                <select
                                                                    value={ticket.status}
                                                                    onChange={(e) =>
                                                                        handleQuickStatus(
                                                                            ticket.id,
                                                                            e.target.value as TicketStatus,
                                                                        )
                                                                    }
                                                                    className="rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-1.5 py-0.5 text-[11px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                                                >
                                                                    {STATUS_OPTIONS.map((s) => (
                                                                        <option key={s} value={s}>
                                                                            {TICKET_STATUS_META[s].label}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Create Ticket Modal */}
            <Modal
                open={createOpen}
                onClose={() => setCreateOpen(false)}
                title="Create Support Ticket"
                subtitle="Log a customer issue, onboarding request, or escalation."
                maxWidth="xl"
            >
                <form onSubmit={handleCreate} className="space-y-4">
                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Subject *
                        </label>
                        <input
                            type="text"
                            required
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            placeholder="e.g. SAML SSO login failing for EU workspace"
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>

                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Description
                        </label>
                        <textarea
                            rows={3}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Steps to reproduce, customer impact, error details..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Company
                            </label>
                            <select
                                value={companyId}
                                onChange={(e) => setCompanyId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">None</option>
                                {companies.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Contact
                            </label>
                            <select
                                value={contactId}
                                onChange={(e) => handleContactChange(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">None</option>
                                {filteredContacts.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                        {c.email ? ` (${c.email})` : ''}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Linked Project
                            </label>
                            <select
                                value={projectId}
                                onChange={(e) => setProjectId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">None</option>
                                {filteredProjects.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Assignee
                            </label>
                            <select
                                value={assigneeId}
                                onChange={(e) => setAssigneeId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">Unassigned</option>
                                {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Priority
                            </label>
                            <select
                                value={priority}
                                onChange={(e) =>
                                    setPriority(e.target.value as PriorityLevel)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                {PRIORITY_OPTIONS.map((p) => (
                                    <option key={p} value={p}>
                                        {p.charAt(0).toUpperCase() + p.slice(1)}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Category
                            </label>
                            <select
                                value={category}
                                onChange={(e) =>
                                    setCategory(e.target.value as TicketCategory)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                {CATEGORY_OPTIONS.map((c) => (
                                    <option key={c} value={c}>
                                        {TICKET_CATEGORY_META[c].label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="sm:col-span-2">
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                SLA Target Due At (optional)
                            </label>
                            <input
                                type="datetime-local"
                                value={slaDueAt}
                                onChange={(e) => setSlaDueAt(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setCreateOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {submitting ? 'Creating...' : 'Create Ticket'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Enter Resolution Modal */}
            <Modal
                open={Boolean(resolvingTicket)}
                onClose={() => setResolvingTicket(null)}
                title={
                    resolvingTicket
                        ? `Resolve ${resolvingTicket.number}`
                        : 'Resolve Ticket'
                }
                subtitle="Enter a resolution summary before marking this ticket as resolved."
                maxWidth="md"
            >
                <form
                    onSubmit={handleConfirmQuickResolve}
                    className="space-y-4"
                >
                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Resolution Summary *
                        </label>
                        <textarea
                            rows={4}
                            required
                            autoFocus
                            value={resolveDraft}
                            onChange={(e) => setResolveDraft(e.target.value)}
                            placeholder="Explain the root cause, fix applied, or outcome..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>

                    <label className="flex items-center gap-2 text-[13px] text-[var(--crm-text-muted)]">
                        <input
                            type="checkbox"
                            checked={postResolutionReply}
                            onChange={(e) =>
                                setPostResolutionReply(e.target.checked)
                            }
                            className="rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                        />
                        Also post this resolution as a public reply
                    </label>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setResolvingTicket(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={resolvingSubmit || !resolveDraft.trim()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#008060] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#006E52] disabled:opacity-50"
                        >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {resolvingSubmit
                                ? 'Resolving...'
                                : 'Confirm & Resolve'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
