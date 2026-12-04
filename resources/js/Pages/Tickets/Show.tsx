import React, { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft,
    Check,
    CheckCircle2,
    CheckSquare,
    Clock,
    Copy,
    LifeBuoy,
    Lock,
    MessageSquare,
    Save,
    Send,
    Sparkles,
    Star,
    Trash2,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, PriorityBadge, type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import CustomFieldsCard from '@/Components/CustomFieldsCard';
import { TICKET_CATEGORY_META, TICKET_STATUS_META } from '@/Pages/Tickets/Index';
import {
    TicketAiIntelligenceCard,
    TicketEnterpriseBottomPanels,
    TicketSmartHeader,
} from '@/Components/Tickets/TicketEnterprisePanels';
import type {
    AiQuota,
    Company,
    Contact,
    PageProps,
    PriorityLevel,
    Project,
    User,
} from '@/types';
import type { Ticket, TicketCategory, TicketStatus } from '@/types/tickets';

interface TicketShowProps {
    ticket: Ticket;
    companies: Array<Pick<Company, 'id' | 'name'>>;
    contacts: Array<Pick<Contact, 'id' | 'company_id' | 'name' | 'email'>>;
    projects: Array<Pick<Project, 'id' | 'company_id' | 'name' | 'status'>>;
    members: User[];
    csatSurveyUrl?: string | null;
}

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

function formatDateTime(dateStr: string | null | undefined): string {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

function toDateTimeLocal(dateStr: string | null | undefined): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getSlaBadge(ticket: Ticket): {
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
    const span =
        hours >= 24
            ? `${Math.floor(hours / 24)}d ${hours % 24}h`
            : hours > 0
              ? `${hours}h ${mins}m`
              : `${mins}m`;

    if (diffMs < 0) {
        return { label: `SLA Breached (${span} overdue)`, variant: 'rose' };
    }
    if (diffMs <= 4 * 3600 * 1000) {
        return { label: `SLA At Risk (${span} left)`, variant: 'amber' };
    }
    return { label: `SLA Due in ${span}`, variant: 'sky' };
}

export default function TicketShow({
    ticket,
    companies = [],
    contacts = [],
    projects = [],
    members = [],
    csatSurveyUrl = null,
}: TicketShowProps) {
    const [copiedCsat, setCopiedCsat] = useState(false);
    const { currentRole, moduleSetup } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const predefinedReplies = moduleSetup?.support?.predefined_replies ?? [];
    const requireResolution =
        moduleSetup?.support?.require_resolution_on_resolved !== false;

    // Sidebar metadata state
    const [status, setStatus] = useState<TicketStatus>(ticket.status);
    const [priority, setPriority] = useState<PriorityLevel>(ticket.priority);
    const [category, setCategory] = useState<TicketCategory>(ticket.category);
    const [assigneeId, setAssigneeId] = useState(
        ticket.assignee_id ? String(ticket.assignee_id) : '',
    );
    const [companyId, setCompanyId] = useState(
        ticket.company_id ? String(ticket.company_id) : '',
    );
    const [contactId, setContactId] = useState(
        ticket.contact_id ? String(ticket.contact_id) : '',
    );
    const [projectId, setProjectId] = useState(
        ticket.project_id ? String(ticket.project_id) : '',
    );
    const [slaDueAt, setSlaDueAt] = useState(toDateTimeLocal(ticket.sla_due_at));
    const [resolution, setResolution] = useState(ticket.resolution ?? '');
    const [savingMeta, setSavingMeta] = useState(false);

    // Resolution prompt modal when transitioning to 'resolved'
    const [resolveModalOpen, setResolveModalOpen] = useState(false);
    const [previousStatus, setPreviousStatus] = useState<TicketStatus>(
        ticket.status,
    );
    const [resolveDraft, setResolveDraft] = useState(ticket.resolution ?? '');
    const [postResolutionReply, setPostResolutionReply] = useState(false);
    const [resolveError, setResolveError] = useState<string | null>(null);

    // Reply composer state
    const [replyBody, setReplyBody] = useState('');
    const [isInternal, setIsInternal] = useState(false);
    const [postingReply, setPostingReply] = useState(false);

    // AI Draft Reply state
    const [draftingAi, setDraftingAi] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);

    // Convert to Project Task modal
    const [convertOpen, setConvertOpen] = useState(false);
    const [taskProjectId, setTaskProjectId] = useState(
        ticket.project_id
            ? String(ticket.project_id)
            : projects[0]
              ? String(projects[0].id)
              : '',
    );
    const [taskTitle, setTaskTitle] = useState(
        `[${ticket.number}] ${ticket.subject}`,
    );
    const [taskPriority, setTaskPriority] = useState<PriorityLevel>(
        ticket.priority,
    );
    const [taskAssigneeId, setTaskAssigneeId] = useState(
        ticket.assignee_id ? String(ticket.assignee_id) : '',
    );
    const [taskDueDate, setTaskDueDate] = useState('');
    const [converting, setConverting] = useState(false);

    // Delete modal
    const [deleteOpen, setDeleteOpen] = useState(false);

    const statusMeta = TICKET_STATUS_META[ticket.status];
    const catMeta = TICKET_CATEGORY_META[ticket.category];
    const slaBadge = getSlaBadge(ticket);

    const filteredContacts = useMemo(() => {
        if (!companyId) return contacts;
        return contacts.filter(
            (c) => !c.company_id || String(c.company_id) === companyId,
        );
    }, [contacts, companyId]);

    const submitMetadataUpdate = (
        nextStatus: TicketStatus,
        nextResolution: string,
        postPublicReply = false,
        onSuccessExtra?: () => void,
    ) => {
        setSavingMeta(true);
        router.put(
            `/tickets/${ticket.id}`,
            {
                status: nextStatus,
                priority,
                category,
                assignee_id: assigneeId ? Number(assigneeId) : null,
                company_id: companyId ? Number(companyId) : null,
                contact_id: contactId ? Number(contactId) : null,
                project_id: projectId ? Number(projectId) : null,
                sla_due_at: slaDueAt || null,
                resolution: nextResolution.trim() || null,
                post_public_reply: postPublicReply,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    onSuccessExtra?.();
                },
                onFinish: () => setSavingMeta(false),
            },
        );
    };

    const handleStatusSelectChange = (nextStatus: TicketStatus) => {
        if (nextStatus === 'resolved' && requireResolution && !resolution.trim()) {
            setPreviousStatus(status);
            setStatus('resolved');
            setResolveDraft('');
            setPostResolutionReply(false);
            setResolveError(null);
            setResolveModalOpen(true);
            return;
        }
        setStatus(nextStatus);
    };

    const handleSaveMetadata = (e: React.FormEvent) => {
        e.preventDefault();
        if (status === 'resolved' && requireResolution && !resolution.trim()) {
            setPreviousStatus(ticket.status);
            setResolveDraft('');
            setResolveError(
                'Please enter a resolution summary before marking this ticket as resolved.',
            );
            setResolveModalOpen(true);
            return;
        }
        submitMetadataUpdate(status, resolution);
    };

    const handleConfirmResolve = (e: React.FormEvent) => {
        e.preventDefault();
        if (!resolveDraft.trim()) {
            setResolveError('Resolution summary is required.');
            return;
        }
        setResolveError(null);
        const trimmed = resolveDraft.trim();
        submitMetadataUpdate('resolved', trimmed, postResolutionReply, () => {
            setResolution(trimmed);
            setStatus('resolved');
            setResolveModalOpen(false);
        });
    };

    const handleCancelResolve = () => {
        setResolveModalOpen(false);
        setResolveError(null);
        if (!resolution.trim() && status === 'resolved') {
            setStatus(previousStatus);
        }
    };

    const handlePostReply = (e: React.FormEvent) => {
        e.preventDefault();
        if (!replyBody.trim()) return;
        setPostingReply(true);
        router.post(
            `/tickets/${ticket.id}/replies`,
            {
                body: replyBody,
                is_internal: isInternal,
            },
            {
                preserveScroll: true,
                onSuccess: () => setReplyBody(''),
                onFinish: () => setPostingReply(false),
            },
        );
    };

    const handleAiDraft = async () => {
        setDraftingAi(true);
        setAiError(null);
        try {
            const res = await axios.post<{ draft: string; aiQuota: AiQuota }>(
                `/tickets/${ticket.id}/ai-draft`,
            );
            setIsInternal(false);
            setReplyBody(res.data.draft);
            router.reload({ only: ['aiQuota'] });
        } catch (err: unknown) {
            const msg =
                axios.isAxiosError(err) && err.response?.data?.message
                    ? String(err.response.data.message)
                    : 'Failed to generate AI draft reply.';
            setAiError(msg);
        } finally {
            setDraftingAi(false);
        }
    };

    const handleConvertToTask = (e: React.FormEvent) => {
        e.preventDefault();
        setConverting(true);
        router.post(
            `/tickets/${ticket.id}/convert-task`,
            {
                project_id: taskProjectId ? Number(taskProjectId) : null,
                title: taskTitle,
                priority: taskPriority,
                assignee_id: taskAssigneeId ? Number(taskAssigneeId) : null,
                due_date: taskDueDate || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => setConvertOpen(false),
                onFinish: () => setConverting(false),
            },
        );
    };

    const handleDelete = () => {
        router.delete(`/tickets/${ticket.id}`);
    };

    return (
        <AppLayout
            title={`${ticket.number}: ${ticket.subject}`}
            subtitle={
                ticket.company?.name
                    ? `${ticket.company.name}${ticket.contact ? ` · ${ticket.contact.name}` : ''}`
                    : 'Customer Support Ticket'
            }
            headerIcon={<LifeBuoy className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href="/tickets"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Tickets
                    </Link>

                    {slaBadge && (
                        <Badge variant={slaBadge.variant} size="md">
                            <Clock className="h-3.5 w-3.5" />
                            {slaBadge.label}
                        </Badge>
                    )}

                    {csatSurveyUrl && (
                        <button
                            type="button"
                            onClick={() => {
                                navigator.clipboard?.writeText(csatSurveyUrl);
                                setCopiedCsat(true);
                                setTimeout(() => setCopiedCsat(false), 1800);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            title="Copy public CSAT survey link for customer"
                        >
                            {copiedCsat ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                                <Star className="h-3.5 w-3.5 text-amber-500" />
                            )}
                            {copiedCsat ? 'Copied CSAT Link' : 'CSAT Survey Link'}
                        </button>
                    )}

                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => setConvertOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                        >
                            <CheckSquare className="h-3.5 w-3.5" />
                            Convert to Project Task
                        </button>
                    )}

                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => setDeleteOpen(true)}
                            className="inline-flex items-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] transition hover:border-[#FBC7CE] hover:text-[#8E1F0B] dark:hover:border-rose-500/40 dark:hover:text-rose-400"
                            title="Delete ticket"
                        >
                            <Trash2 className="h-4 w-4" />
                        </button>
                    )}
                </div>
            }
        >
            <div className="mb-6">
                <TicketSmartHeader ticket={ticket} />
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                {/* Main Thread & Composer */}
                <div className="space-y-5 lg:col-span-2">
                    <TicketAiIntelligenceCard
                        ticket={ticket}
                        onInsertReply={(text) => setReplyBody(text)}
                    />

                    {/* Ticket Summary Card */}
                    <div className="polaris-card p-5">
                        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--crm-border)] pb-3.5">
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

                        <h2 className="mt-3.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {ticket.subject}
                        </h2>

                        <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed text-[var(--crm-text-muted)]">
                            {ticket.description || 'No description provided.'}
                        </p>

                        {ticket.resolution && (
                            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-semibold text-emerald-800 dark:text-emerald-300">
                                    <span className="inline-flex items-center gap-1.5">
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        Resolution Summary
                                    </span>
                                    {ticket.resolved_at && (
                                        <span className="font-normal text-emerald-700 dark:text-emerald-300/80">
                                            {ticket.resolved_by_user?.name ??
                                            ticket.resolvedBy?.name
                                                ? `Resolved by ${ticket.resolved_by_user?.name ?? ticket.resolvedBy?.name} on `
                                                : 'Resolved on '}
                                            {formatDateTime(ticket.resolved_at)}
                                        </span>
                                    )}
                                </div>
                                <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-emerald-950 dark:text-emerald-100">
                                    {ticket.resolution}
                                </p>
                            </div>
                        )}
                    </div>

                    {/* Replies Timeline */}
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="flex items-center gap-2 text-[14px] font-semibold text-[var(--crm-text)]">
                                <MessageSquare className="h-4 w-4 text-[var(--crm-accent)]" />
                                Conversation ({ticket.replies?.length ?? 0})
                            </h3>
                        </div>

                        {(!ticket.replies || ticket.replies.length === 0) && (
                            <div className="polaris-card border-dashed p-6 text-center text-[13px] text-[var(--crm-text-muted)]">
                                No replies or internal notes yet.
                            </div>
                        )}

                        {ticket.replies?.map((reply) => {
                            const senderName =
                                reply.contact?.name ??
                                reply.author?.name ??
                                'Support Team';
                            const isCustomer = Boolean(reply.contact_id);
                            return (
                                <div
                                    key={reply.id}
                                    className={`rounded-[var(--crm-radius)] border p-4 shadow-[0_1px_0_rgba(0,0,0,0.04)] ${
                                        reply.is_internal
                                            ? 'border-[#FDE2A1] bg-[#FFF8E6] dark:border-amber-500/30 dark:bg-amber-500/5'
                                            : isCustomer
                                              ? 'border-[#BAE6FD] bg-[#F0F9FF] dark:border-sky-500/30 dark:bg-sky-500/5'
                                              : 'border-[var(--crm-border)] bg-[var(--crm-surface)]'
                                    }`}
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                {senderName}
                                            </span>
                                            {reply.is_internal ? (
                                                <Badge variant="amber">
                                                    <Lock className="h-3 w-3" />
                                                    Internal Note
                                                </Badge>
                                            ) : isCustomer ? (
                                                <Badge variant="sky">Customer</Badge>
                                            ) : (
                                                <Badge variant="indigo">
                                                    Public Reply
                                                </Badge>
                                            )}
                                        </div>
                                        <span className="text-[12px] text-[var(--crm-text-muted)]">
                                            {formatDateTime(reply.created_at)}
                                        </span>
                                    </div>
                                    <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed text-[var(--crm-text)]">
                                        {reply.body}
                                    </p>
                                </div>
                            );
                        })}
                    </div>

                    {/* Composer */}
                    {canMutate && (
                        <form
                            onSubmit={handlePostReply}
                            className="polaris-card p-5"
                        >
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <div className="inline-flex rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                                    <button
                                        type="button"
                                        onClick={() => setIsInternal(false)}
                                        className={`rounded-md px-3 py-1 text-[13px] font-medium transition ${
                                            !isInternal
                                                ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                        }`}
                                    >
                                        Public Reply
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setIsInternal(true)}
                                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[13px] font-medium transition ${
                                            isInternal
                                                ? 'bg-[#FFF1D0] text-[#66460D] dark:bg-amber-500/20 dark:text-amber-300'
                                                : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                        }`}
                                    >
                                        <Lock className="h-3 w-3" />
                                        Internal Note
                                    </button>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    {predefinedReplies.length > 0 && (
                                        <select
                                            defaultValue=""
                                            onChange={(e) => {
                                                const idx = Number(
                                                    e.target.value,
                                                );
                                                const picked =
                                                    predefinedReplies[idx];
                                                if (picked) {
                                                    setReplyBody((prev) =>
                                                        prev.trim()
                                                            ? `${prev}\n\n${picked.body}`
                                                            : picked.body,
                                                    );
                                                }
                                                e.target.value = '';
                                            }}
                                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                        >
                                            <option value="">
                                                Insert Predefined Reply...
                                            </option>
                                            {predefinedReplies.map((r, idx) => (
                                                <option
                                                    key={`${r.title}-${idx}`}
                                                    value={idx}
                                                >
                                                    {r.title}
                                                </option>
                                            ))}
                                        </select>
                                    )}

                                    <button
                                        type="button"
                                        onClick={handleAiDraft}
                                        disabled={draftingAi}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-semibold text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                    >
                                        <Sparkles className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                        {draftingAi
                                            ? 'Drafting...'
                                            : 'AI Draft Reply'}
                                    </button>
                                </div>
                            </div>

                            {aiError && (
                                <div className="mb-3 rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-3 py-2 text-[13px] text-[#8E1F0B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                                    {aiError}
                                </div>
                            )}

                            <textarea
                                rows={5}
                                required
                                value={replyBody}
                                onChange={(e) => setReplyBody(e.target.value)}
                                placeholder={
                                    isInternal
                                        ? 'Write an internal team note (not visible to customers)...'
                                        : 'Write a reply to the customer or click AI Draft Reply...'
                                }
                                className={`w-full rounded-lg border bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:outline-none focus:ring-1 ${
                                    isInternal
                                        ? 'border-[#FDE2A1] focus:border-amber-500 focus:ring-amber-500 dark:border-amber-500/40'
                                        : 'border-[var(--crm-border-strong)] focus:border-[var(--crm-accent)] focus:ring-[var(--crm-accent)]'
                                }`}
                            />

                            <div className="mt-3 flex justify-end">
                                <button
                                    type="submit"
                                    disabled={postingReply || !replyBody.trim()}
                                    className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-[13px] font-semibold transition disabled:opacity-50 ${
                                        isInternal
                                            ? 'bg-amber-600 text-white hover:bg-amber-500'
                                            : 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] hover:opacity-90'
                                    }`}
                                >
                                    <Send className="h-3.5 w-3.5" />
                                    {postingReply
                                        ? 'Sending...'
                                        : isInternal
                                          ? 'Add Internal Note'
                                          : 'Send Public Reply'}
                                </button>
                            </div>
                        </form>
                    )}
                </div>

                {/* Metadata Sidebar */}
                <aside className="space-y-6">
                    <form
                        onSubmit={handleSaveMetadata}
                        className="polaris-card space-y-4 p-5"
                    >
                        <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
                            <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                Ticket Details
                            </h3>
                            {canMutate && (
                                <button
                                    type="submit"
                                    disabled={savingMeta}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                >
                                    <Save className="h-3.5 w-3.5" />
                                    {savingMeta ? 'Saving...' : 'Save'}
                                </button>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Status
                            </label>
                            <select
                                disabled={!canMutate}
                                value={status}
                                onChange={(e) =>
                                    handleStatusSelectChange(
                                        e.target.value as TicketStatus,
                                    )
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-60"
                            >
                                {STATUS_OPTIONS.map((s) => (
                                    <option key={s} value={s}>
                                        {TICKET_STATUS_META[s].label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {(status === 'resolved' || resolution.trim() !== '') && (
                            <div>
                                <div className="mb-1 flex items-center justify-between">
                                    <label className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                        Resolution{' '}
                                        {status === 'resolved' && (
                                            <span className="text-rose-600">*</span>
                                        )}
                                    </label>
                                    {canMutate && status === 'resolved' && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setResolveDraft(resolution);
                                                setResolveError(null);
                                                setResolveModalOpen(true);
                                            }}
                                            className="text-[11px] font-medium text-[var(--crm-accent)] hover:underline"
                                        >
                                            Open modal
                                        </button>
                                    )}
                                </div>
                                <textarea
                                    rows={3}
                                    disabled={!canMutate}
                                    required={status === 'resolved'}
                                    value={resolution}
                                    onChange={(e) =>
                                        setResolution(e.target.value)
                                    }
                                    placeholder="Describe how this ticket was resolved..."
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-60"
                                />
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                    Priority
                                </label>
                                <select
                                    disabled={!canMutate}
                                    value={priority}
                                    onChange={(e) =>
                                        setPriority(
                                            e.target.value as PriorityLevel,
                                        )
                                    }
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-60"
                                >
                                    {PRIORITY_OPTIONS.map((p) => (
                                        <option key={p} value={p}>
                                            {p.charAt(0).toUpperCase() +
                                                p.slice(1)}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                    Category
                                </label>
                                <select
                                    disabled={!canMutate}
                                    value={category}
                                    onChange={(e) =>
                                        setCategory(
                                            e.target.value as TicketCategory,
                                        )
                                    }
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-60"
                                >
                                    {CATEGORY_OPTIONS.map((c) => (
                                        <option key={c} value={c}>
                                            {TICKET_CATEGORY_META[c].label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Assignee
                            </label>
                            <select
                                disabled={!canMutate}
                                value={assigneeId}
                                onChange={(e) => setAssigneeId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-60"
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
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Company
                            </label>
                            <select
                                disabled={!canMutate}
                                value={companyId}
                                onChange={(e) => setCompanyId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-60"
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
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Contact
                            </label>
                            <select
                                disabled={!canMutate}
                                value={contactId}
                                onChange={(e) => setContactId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-60"
                            >
                                <option value="">None</option>
                                {filteredContacts.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <div className="mb-1 flex items-center justify-between">
                                <label className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                    Linked Project
                                </label>
                                {ticket.project && (
                                    <Link
                                        href={`/projects/${ticket.project.id}`}
                                        className="text-[12px] font-medium text-[var(--crm-accent)] hover:underline"
                                    >
                                        Open Project
                                    </Link>
                                )}
                            </div>
                            <select
                                disabled={!canMutate}
                                value={projectId}
                                onChange={(e) => setProjectId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-60"
                            >
                                <option value="">None</option>
                                {projects.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1 block text-[13px] font-medium text-[var(--crm-text-muted)]">
                                SLA Due At
                            </label>
                            <input
                                type="datetime-local"
                                disabled={!canMutate}
                                value={slaDueAt}
                                onChange={(e) => setSlaDueAt(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-60"
                            />
                        </div>

                        <div className="space-y-1.5 border-t border-[var(--crm-border)] pt-3 text-[12px] text-[var(--crm-text-muted)]">
                            <div className="flex justify-between">
                                <span>Created</span>
                                <span className="text-[var(--crm-text)]">
                                    {formatDateTime(ticket.created_at)}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span>Resolved</span>
                                <span className="text-[var(--crm-text)]">
                                    {formatDateTime(ticket.resolved_at)}
                                </span>
                            </div>
                        </div>
                    </form>

                    <div className="mt-4">
                        <CustomFieldsCard
                            entityType="ticket"
                            entityId={ticket.id}
                            canEdit={canMutate}
                        />
                    </div>
                </aside>
            </div>

            <div className="mt-6">
                <TicketEnterpriseBottomPanels ticket={ticket} members={members} />
            </div>

            {/* Enter Resolution Modal (required before resolving) */}
            <Modal
                open={resolveModalOpen}
                onClose={handleCancelResolve}
                title={`Resolve ${ticket.number}`}
                subtitle="Enter a resolution summary before marking this ticket as resolved."
                maxWidth="md"
            >
                <form onSubmit={handleConfirmResolve} className="space-y-4">
                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Resolution Summary *
                        </label>
                        <textarea
                            rows={4}
                            required
                            autoFocus
                            value={resolveDraft}
                            onChange={(e) => {
                                setResolveDraft(e.target.value);
                                if (resolveError) setResolveError(null);
                            }}
                            placeholder="Explain the root cause, fix applied, or outcome..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                        {resolveError && (
                            <p className="mt-1 text-[12px] text-rose-600 dark:text-rose-400">
                                {resolveError}
                            </p>
                        )}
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
                        Also post this resolution as a public reply in the conversation
                    </label>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={handleCancelResolve}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={savingMeta || !resolveDraft.trim()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#008060] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#006E52] disabled:opacity-50"
                        >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {savingMeta ? 'Resolving...' : 'Confirm & Resolve'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Convert to Project Task Modal */}
            <Modal
                open={convertOpen}
                onClose={() => setConvertOpen(false)}
                title="Convert Ticket to Project Task"
                subtitle={`Create an engineering or delivery task linked to ${ticket.number}.`}
                maxWidth="md"
            >
                <form onSubmit={handleConvertToTask} className="space-y-4">
                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Target Project *
                        </label>
                        <select
                            required
                            value={taskProjectId}
                            onChange={(e) => setTaskProjectId(e.target.value)}
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        >
                            <option value="">Select a project...</option>
                            {projects.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Task Title
                        </label>
                        <input
                            type="text"
                            required
                            value={taskTitle}
                            onChange={(e) => setTaskTitle(e.target.value)}
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Priority
                            </label>
                            <select
                                value={taskPriority}
                                onChange={(e) =>
                                    setTaskPriority(
                                        e.target.value as PriorityLevel,
                                    )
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
                                Assignee
                            </label>
                            <select
                                value={taskAssigneeId}
                                onChange={(e) =>
                                    setTaskAssigneeId(e.target.value)
                                }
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
                    </div>

                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Due Date
                        </label>
                        <input
                            type="date"
                            value={taskDueDate}
                            onChange={(e) => setTaskDueDate(e.target.value)}
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setConvertOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={converting || !taskProjectId}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {converting ? 'Converting...' : 'Create Task'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Delete Confirm Modal */}
            <Modal
                open={deleteOpen}
                onClose={() => setDeleteOpen(false)}
                title={`Delete ${ticket.number}?`}
                subtitle="This permanently removes the ticket and its reply history."
                maxWidth="sm"
            >
                <div className="flex justify-end gap-2 pt-2">
                    <button
                        type="button"
                        onClick={() => setDeleteOpen(false)}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleDelete}
                        className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-rose-500"
                    >
                        Delete Ticket
                    </button>
                </div>
            </Modal>
        </AppLayout>
    );
}
