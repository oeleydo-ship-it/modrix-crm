import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    ArrowRight,
    Briefcase,
    Building2,
    Calendar,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    ChevronUp,
    Clock,
    Edit2,
    ExternalLink,
    FileSignature,
    FileText,
    FolderKanban,
    FolderPlus,
    Home,
    Loader2,
    Mail,
    MessageSquare,
    MoreHorizontal,
    Phone,
    Plus,
    Receipt,
    Send,
    Sparkles,
    User as UserIcon,
    Video,
    X,
} from 'lucide-react';
import { openAiCopilot } from '@/Layouts/AppLayout';
import type { ActivityType, Deal, DealStage } from '@/types';

export interface DealWorkspaceActivity {
    id: number;
    type: ActivityType;
    subject: string;
    body: string | null;
    actor: {
        id: number;
        name: string;
        avatar_color?: string | null;
    } | null;
    created_at: string | null;
}

export interface DealWorkspaceComment {
    id: number;
    kind: 'comment' | 'stage_transition';
    body: string;
    stage?: DealStage | null;
    from_stage?: DealStage | null;
    to_stage?: DealStage | null;
    activity_type?: ActivityType | null;
    activity_subject?: string | null;
    actor: {
        id: number;
        name: string;
        avatar_color?: string | null;
    } | null;
    created_at: string | null;
}

export interface DealWorkspaceData {
    deal: Deal;
    activities: DealWorkspaceActivity[];
    comments: DealWorkspaceComment[];
    quotes: Array<{
        id: number;
        number: string;
        title?: string | null;
        status: string;
        total: number | string;
        currency?: string;
        valid_until?: string | null;
    }>;
    contracts: Array<{
        id: number;
        number: string;
        title: string;
        status: string;
        value: number | string;
        start_date?: string | null;
        end_date?: string | null;
    }>;
    projects: Array<{
        id: number;
        name: string;
        status: string;
        priority: string;
        budget: number | string;
        due_date?: string | null;
        tasks_count?: number;
    }>;
    invoices: Array<{
        id: number;
        number: string;
        title?: string | null;
        status: string;
        total: number | string;
        amount_paid?: number | string;
        currency?: string;
        due_date?: string | null;
    }>;
    events: Array<{
        id: number;
        title: string;
        type: string;
        starts_at: string;
        ends_at?: string | null;
        meeting_url?: string | null;
    }>;
}

interface DealWorkspaceModalProps {
    deal: Deal | null;
    pendingStageMove?: {
        targetStage: DealStage;
        beforeId: number | null;
    } | null;
    onClearPendingStageMove?: () => void;
    onClose: () => void;
    onEditDeal: (deal: Deal) => void;
    onDealUpdated: (updatedDeal: Deal) => void;
    onCreateQuote: (dealId: number) => void;
    onConvertToProject: (dealId: number) => void;
    onRunAiScore: (dealId: number) => void;
    canMutate: boolean;
    propertiesEnabled: boolean;
}

const STAGE_META: Array<{
    key: DealStage;
    label: string;
    prob: number;
    dot: string;
}> = [
    { key: 'lead', label: 'Lead', prob: 20, dot: 'bg-slate-400' },
    { key: 'qualified', label: 'Qualified', prob: 40, dot: 'bg-blue-500' },
    { key: 'proposal', label: 'Proposal', prob: 60, dot: 'bg-indigo-500' },
    { key: 'negotiation', label: 'Negotiation', prob: 80, dot: 'bg-amber-500' },
    { key: 'won', label: 'Won', prob: 100, dot: 'bg-emerald-500' },
    { key: 'lost', label: 'Lost', prob: 0, dot: 'bg-rose-500' },
];

const STAGE_OUTCOME_PRESETS: Record<
    DealStage,
    Array<{
        label: string;
        type: ActivityType;
        subject: string;
        reason: string;
    }>
> = {
    lead: [
        {
            label: 'Initial inquiry logged',
            type: 'note',
            subject: 'Initial inquiry & research logged',
            reason: 'Returning to Lead stage while early contact & discovery outreach begins.',
        },
        {
            label: 'Introductory outreach sent',
            type: 'email',
            subject: 'Sent introductory discovery email',
            reason: 'Reached out to prospect to schedule initial discovery call.',
        },
    ],
    qualified: [
        {
            label: 'Discovery call — budget & need confirmed',
            type: 'call',
            subject: 'Discovery call completed with prospect',
            reason: 'Confirmed pain points, budget range, decision authority, and target timeline.',
        },
        {
            label: 'Qualification meeting held',
            type: 'meeting',
            subject: 'Qualification & requirements alignment meeting',
            reason: 'Technical & business fit validated; ready to scope formal solution.',
        },
    ],
    proposal: [
        {
            label: 'Solution demo completed — sending proposal',
            type: 'meeting',
            subject: 'Product walkthrough & scope demo completed',
            reason: 'Stakeholders approved solution fit during demo and requested formal pricing proposal.',
        },
        {
            label: 'Proposal emailed to buyer',
            type: 'email',
            subject: 'Sent tailored commercial proposal & quote',
            reason: 'Formal quote and scope document delivered to buying committee for review.',
        },
    ],
    negotiation: [
        {
            label: 'Proposal reviewed — negotiating terms',
            type: 'call',
            subject: 'Commercial & pricing review call',
            reason: 'Buyer confirmed intent to proceed; reviewing final commercial terms, discounts, and SOW redlines.',
        },
        {
            label: 'Procurement & legal alignment',
            type: 'meeting',
            subject: 'Contract & procurement review meeting',
            reason: 'Working with legal/procurement on final agreement before signature.',
        },
    ],
    won: [
        {
            label: 'Signed agreement / PO received',
            type: 'note',
            subject: 'Signed contract / purchase order received',
            reason: 'Customer signed the agreement and approved kickoff. Deal closed won!',
        },
        {
            label: 'Closing call & kickoff scheduled',
            type: 'call',
            subject: 'Final closing confirmation call',
            reason: 'Verbal and written sign-off completed; ready for invoicing and delivery handoff.',
        },
    ],
    lost: [
        {
            label: 'Lost — Budget constraints',
            type: 'call',
            subject: 'Decision call — budget frozen',
            reason: 'Prospect paused purchase due to internal budget constraints this quarter.',
        },
        {
            label: 'Lost — Timing deferred',
            type: 'email',
            subject: 'Prospect deferred project timeline',
            reason: 'Initiative postponed to a future quarter; follow-up scheduled for re-engagement.',
        },
        {
            label: 'Lost — Selected competitor',
            type: 'note',
            subject: 'Closed lost — competitor selected',
            reason: 'Prospect chose an alternative vendor for this cycle.',
        },
    ],
};

const ACTIVITY_ICONS: Record<ActivityType, React.ComponentType<{ className?: string }>> = {
    call: Phone,
    email: Mail,
    meeting: Video,
    note: FileText,
};

const ACTIVITY_BADGE_CLS: Record<ActivityType, string> = {
    call: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    email: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
    meeting: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
    note: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
};

const formatMoney = (value: number | string | null | undefined, currency = 'USD') => {
    const num = Number(value ?? 0);
    try {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: currency || 'USD',
            maximumFractionDigits: 0,
        }).format(Number.isNaN(num) ? 0 : num);
    } catch {
        return `$${num.toLocaleString()}`;
    }
};

const formatDateTime = (iso: string | null | undefined) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
};

const formatShortDate = (iso: string | null | undefined) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
};

const getStageLabel = (stage?: string | null) =>
    STAGE_META.find((s) => s.key === stage)?.label ?? (stage ? stage.toUpperCase() : '—');

export default function DealWorkspaceModal({
    deal,
    pendingStageMove = null,
    onClearPendingStageMove,
    onClose,
    onEditDeal,
    onDealUpdated,
    onCreateQuote,
    onConvertToProject,
    onRunAiScore,
    canMutate,
    propertiesEnabled,
}: DealWorkspaceModalProps) {
    const [loading, setLoading] = useState(false);
    const [workspace, setWorkspace] = useState<DealWorkspaceData | null>(null);
    const [activeTab, setActiveTab] = useState<'all' | 'activities' | 'comments' | 'records'>('all');
    const [composerMode, setComposerMode] = useState<'activity' | 'comment' | null>(null);
    const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
    const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

    // Stage transition gate state (collapsed by default)
    const [stageGateExpanded, setStageGateExpanded] = useState(false);
    const [targetStage, setTargetStage] = useState<DealStage | null>(null);
    const [targetBeforeId, setTargetBeforeId] = useState<number | null>(null);
    const [gateActivityType, setGateActivityType] = useState<ActivityType>('call');
    const [gateActivitySubject, setGateActivitySubject] = useState('');
    const [gateActivityBody, setGateActivityBody] = useState('');
    const [gateScheduledAt, setGateScheduledAt] = useState('');
    const [gateReason, setGateReason] = useState('');
    const [gateNextTaskTitle, setGateNextTaskTitle] = useState('');
    const [gateNextTaskDue, setGateNextTaskDue] = useState('');
    const [gateError, setGateError] = useState<string | null>(null);
    const [submittingStage, setSubmittingStage] = useState(false);

    // Quick Activity / Comment composer state
    const [actType, setActType] = useState<ActivityType>('call');
    const [actSubject, setActSubject] = useState('');
    const [actBody, setActBody] = useState('');
    const [actScheduledAt, setActScheduledAt] = useState('');
    const [submittingActivity, setSubmittingActivity] = useState(false);

    const [commentBody, setCommentBody] = useState('');
    const [submittingComment, setSubmittingComment] = useState(false);
    const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

    const dialogRef = useRef<HTMLDivElement>(null);
    const actionsMenuRef = useRef<HTMLDivElement>(null);

    const flashFeedback = (msg: string) => {
        setFeedbackBanner(msg);
        setTimeout(() => {
            setFeedbackBanner((cur) => (cur === msg ? null : cur));
        }, 3200);
    };

    const fetchWorkspace = useCallback(async (dealId: number) => {
        setLoading(true);
        try {
            const res = await axios.get<DealWorkspaceData>(`/deals/${dealId}/workspace`);
            setWorkspace(res.data);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!deal) {
            setWorkspace(null);
            setTargetStage(null);
            setStageGateExpanded(false);
            setGateError(null);
            setComposerMode(null);
            setActionsMenuOpen(false);
            setExpandedIds({});
            return;
        }
        void fetchWorkspace(deal.id);
    }, [deal?.id, fetchWorkspace]);

    // Sync incoming drag-and-drop or external stage transition request
    useEffect(() => {
        if (deal && pendingStageMove && pendingStageMove.targetStage !== deal.stage) {
            const st = pendingStageMove.targetStage;
            setTargetStage(st);
            setTargetBeforeId(pendingStageMove.beforeId);
            setStageGateExpanded(true);
            setGateError(null);
            const defaultPreset = STAGE_OUTCOME_PRESETS[st]?.[0];
            if (defaultPreset) {
                setGateActivityType(defaultPreset.type);
                setGateActivitySubject('');
                setGateActivityBody('');
                setGateReason('');
            }
        } else if (!pendingStageMove) {
            setTargetStage(null);
            setTargetBeforeId(null);
            setStageGateExpanded(false);
        }
    }, [deal, pendingStageMove]);

    // Close Actions dropdown on outside click
    useEffect(() => {
        if (!actionsMenuOpen) return;
        const onClick = (e: MouseEvent) => {
            if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target as Node)) {
                setActionsMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', onClick);
        return () => document.removeEventListener('mousedown', onClick);
    }, [actionsMenuOpen]);

    // Close on Escape (only if topmost dialog) & lock background scroll
    useEffect(() => {
        if (!deal) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (actionsMenuOpen) {
                    setActionsMenuOpen(false);
                    return;
                }
                const dialogs = document.querySelectorAll('[role="dialog"]');
                if (
                    dialogs.length > 0 &&
                    dialogRef.current &&
                    dialogs[dialogs.length - 1] !== dialogRef.current
                ) {
                    return;
                }
                onClose();
            }
        };
        window.addEventListener('keydown', onKey);
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            window.removeEventListener('keydown', onKey);
            document.body.style.overflow = prevOverflow;
        };
    }, [deal, onClose, actionsMenuOpen]);

    const currentDeal = workspace?.deal ?? deal;
    const activities = workspace?.activities ?? [];
    const comments = workspace?.comments ?? [];
    const quotes = workspace?.quotes ?? [];
    const contracts = workspace?.contracts ?? [];
    const projects = workspace?.projects ?? [];
    const invoices = workspace?.invoices ?? [];
    const events = workspace?.events ?? [];

    const unifiedTimeline = useMemo(() => {
        const items: Array<
            | { itemKind: 'activity'; sortTime: number; data: DealWorkspaceActivity }
            | { itemKind: 'comment'; sortTime: number; data: DealWorkspaceComment }
        > = [
            ...activities.map((a) => ({
                itemKind: 'activity' as const,
                sortTime: a.created_at ? new Date(a.created_at).getTime() : 0,
                data: a,
            })),
            ...comments.map((c) => ({
                itemKind: 'comment' as const,
                sortTime: c.created_at ? new Date(c.created_at).getTime() : 0,
                data: c,
            })),
        ];
        return items.sort((a, b) => b.sortTime - a.sortTime);
    }, [activities, comments]);

    if (!deal || !currentDeal) return null;

    const currentStageIdx = STAGE_META.findIndex((s) => s.key === currentDeal.stage);
    const nextLogicalStage: DealStage | null =
        currentDeal.stage === 'lead'
            ? 'qualified'
            : currentDeal.stage === 'qualified'
              ? 'proposal'
              : currentDeal.stage === 'proposal'
                ? 'negotiation'
                : currentDeal.stage === 'negotiation'
                  ? 'won'
                  : null;

    const effectiveTargetStage = targetStage ?? nextLogicalStage;

    const initiateStageMove = (nextStage: DealStage) => {
        if (!canMutate || nextStage === currentDeal.stage) return;
        setTargetStage(nextStage);
        setTargetBeforeId(null);
        setStageGateExpanded(true);
        setGateError(null);
        const firstPreset = STAGE_OUTCOME_PRESETS[nextStage]?.[0];
        if (firstPreset) {
            setGateActivityType(firstPreset.type);
        }
    };

    const toggleStageGate = () => {
        if (!canMutate || !effectiveTargetStage) return;
        if (stageGateExpanded) {
            setStageGateExpanded(false);
            setGateError(null);
        } else {
            if (!targetStage) {
                setTargetStage(effectiveTargetStage);
                const firstPreset = STAGE_OUTCOME_PRESETS[effectiveTargetStage]?.[0];
                if (firstPreset) {
                    setGateActivityType(firstPreset.type);
                }
            }
            setStageGateExpanded(true);
            setGateError(null);
        }
    };

    const cancelStageMove = () => {
        setStageGateExpanded(false);
        setTargetStage(null);
        setTargetBeforeId(null);
        setGateError(null);
        setGateActivitySubject('');
        setGateActivityBody('');
        setGateScheduledAt('');
        setGateReason('');
        setGateNextTaskTitle('');
        setGateNextTaskDue('');
        onClearPendingStageMove?.();
    };

    const handleApplyStagePreset = (preset: {
        type: ActivityType;
        subject: string;
        reason: string;
    }) => {
        setGateActivityType(preset.type);
        setGateActivitySubject(preset.subject);
        setGateReason(preset.reason);
        setGateError(null);
    };

    const handleConfirmStageMove = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canMutate || !effectiveTargetStage || submittingStage) return;

        const trimmedReason = gateReason.trim();
        const trimmedSubject = gateActivitySubject.trim();

        if (!trimmedReason) {
            setGateError(
                `Please explain why this deal is moving to ${getStageLabel(effectiveTargetStage)}.`,
            );
            return;
        }
        if (!trimmedSubject && activities.length === 0) {
            setGateError(
                'This opportunity has no logged activities yet. Please enter an Activity Summary before moving stages.',
            );
            return;
        }

        setSubmittingStage(true);
        setGateError(null);
        try {
            const res = await axios.patch<{
                deal: Deal;
                workspace: DealWorkspaceData;
                message: string;
            }>(`/deals/${currentDeal.id}/stage`, {
                stage: effectiveTargetStage,
                before_id: targetBeforeId,
                reason: trimmedReason,
                activity_type: gateActivityType,
                activity_subject: trimmedSubject || null,
                activity_body: gateActivityBody.trim() || null,
                scheduled_at: gateScheduledAt || null,
                next_task_title: gateNextTaskTitle.trim() || null,
                next_task_due_date: gateNextTaskDue || null,
            });

            setWorkspace(res.data.workspace);
            onDealUpdated(res.data.deal);
            flashFeedback(res.data.message || `Moved to ${getStageLabel(effectiveTargetStage)}.`);
            cancelStageMove();
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const errors = err.response?.data?.errors as Record<string, string[]> | undefined;
                const firstErr =
                    errors?.reason?.[0] ||
                    errors?.activity_subject?.[0] ||
                    err.response?.data?.message ||
                    'Could not update stage. Please verify activity and reason.';
                setGateError(firstErr);
            } else {
                setGateError('Could not update stage.');
            }
        } finally {
            setSubmittingStage(false);
        }
    };

    const handleLogActivity = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canMutate || !actSubject.trim() || submittingActivity) return;
        setSubmittingActivity(true);
        try {
            const res = await axios.post<DealWorkspaceData & { message?: string }>(
                `/deals/${currentDeal.id}/activities`,
                {
                    type: actType,
                    subject: actSubject.trim(),
                    body: actBody.trim() || null,
                    scheduled_at: actScheduledAt || null,
                },
            );
            setWorkspace(res.data);
            onDealUpdated(res.data.deal);
            setActSubject('');
            setActBody('');
            setActScheduledAt('');
            setComposerMode(null);
            flashFeedback(res.data.message || 'Activity logged.');
        } finally {
            setSubmittingActivity(false);
        }
    };

    const handlePostComment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canMutate || !commentBody.trim() || submittingComment) return;
        setSubmittingComment(true);
        try {
            const res = await axios.post<DealWorkspaceData & { message?: string }>(
                `/deals/${currentDeal.id}/comments`,
                {
                    body: commentBody.trim(),
                },
            );
            setWorkspace(res.data);
            onDealUpdated(res.data.deal);
            setCommentBody('');
            setComposerMode(null);
            flashFeedback('Comment posted.');
        } finally {
            setSubmittingComment(false);
        }
    };

    const toggleExpandItem = (key: string) => {
        setExpandedIds((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    const totalLinkedRecords =
        quotes.length + contracts.length + invoices.length + projects.length;
    const weightedVal =
        Number(currentDeal.value ?? 0) * ((currentDeal.probability ?? 0) / 100);

    if (typeof document === 'undefined') return null;

    return createPortal(
        <div className="fixed inset-0 z-[45] flex items-center justify-center p-3 sm:p-6">
            <div
                className="fixed inset-0 bg-black/35 backdrop-blur-[6px] transition-opacity"
                onClick={onClose}
                aria-hidden="true"
            />

            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-label={`Opportunity workspace: ${currentDeal.title}`}
                onClick={(e) => e.stopPropagation()}
                className="crm-main-canvas crm-live-enter relative z-10 flex h-[85vh] max-h-[85vh] w-[96vw] max-w-[1100px] flex-col overflow-hidden rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-xl"
            >
                {/* ==================== 1. COMPACT FIXED HEADER ==================== */}
                <div className="shrink-0 border-b border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3 sm:px-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1 rounded bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--crm-primary)] dark:text-sky-300">
                                    <Briefcase className="h-3 w-3" />
                                    OPPORTUNITY #{currentDeal.id}
                                </span>
                                <span className="inline-flex items-center gap-1 rounded bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text-muted)]">
                                    {activities.length === 0 ? (
                                        <>
                                            <AlertCircle className="h-3 w-3 text-amber-600" />
                                            0 activities
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                            {activities.length} {activities.length === 1 ? 'activity' : 'activities'} · {comments.length} {comments.length === 1 ? 'note' : 'notes'}
                                        </>
                                    )}
                                </span>
                                {currentDeal.ai_win_score !== null &&
                                    currentDeal.ai_win_score !== undefined && (
                                        <span className="inline-flex items-center gap-1 rounded bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-sky-300">
                                            AI Win: {currentDeal.ai_win_score}%
                                        </span>
                                    )}
                            </div>

                            <h2 className="mt-1 truncate text-base font-bold text-[var(--crm-text)] sm:text-lg">
                                {currentDeal.title}
                            </h2>
                        </div>

                        {/* Compact Header Toolbar */}
                        <div className="flex shrink-0 items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() =>
                                    openAiCopilot({
                                        type: 'deal',
                                        id: currentDeal.id,
                                        label: currentDeal.title,
                                        autoSummarize: true,
                                    })
                                }
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Sparkles className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                <span className="hidden sm:inline">AI Summary</span>
                            </button>

                            {canMutate && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => onRunAiScore(currentDeal.id)}
                                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        Score AI
                                    </button>

                                    <div className="relative" ref={actionsMenuRef}>
                                        <button
                                            type="button"
                                            onClick={() => setActionsMenuOpen((v) => !v)}
                                            aria-expanded={actionsMenuOpen}
                                            aria-haspopup="menu"
                                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <MoreHorizontal className="h-3.5 w-3.5" />
                                            <span>Actions</span>
                                            <ChevronDown className="h-3 w-3 text-[var(--crm-text-muted)]" />
                                        </button>

                                        {actionsMenuOpen && (
                                            <div
                                                role="menu"
                                                className="absolute right-0 top-full z-30 mt-1 w-48 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1 shadow-lg"
                                            >
                                                <button
                                                    type="button"
                                                    role="menuitem"
                                                    onClick={() => {
                                                        setActionsMenuOpen(false);
                                                        onCreateQuote(currentDeal.id);
                                                    }}
                                                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <FileText className="h-3.5 w-3.5 text-blue-600" />
                                                    New Quote
                                                </button>
                                                <button
                                                    type="button"
                                                    role="menuitem"
                                                    onClick={() => {
                                                        setActionsMenuOpen(false);
                                                        onConvertToProject(currentDeal.id);
                                                    }}
                                                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <FolderPlus className="h-3.5 w-3.5 text-emerald-600" />
                                                    Convert Project
                                                </button>
                                                <div className="my-1 border-t border-[var(--crm-border)]" />
                                                <button
                                                    type="button"
                                                    role="menuitem"
                                                    onClick={() => {
                                                        setActionsMenuOpen(false);
                                                        onEditDeal(currentDeal);
                                                    }}
                                                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <Edit2 className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                    Edit Details
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </>
                            )}

                            <button
                                type="button"
                                onClick={onClose}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                aria-label="Close workspace modal"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                    </div>

                    {/* ==================== 2. COMPACT DEAL PIPELINE ==================== */}
                    <div className="mt-2.5 flex items-center gap-1 overflow-x-auto pb-0.5">
                        {STAGE_META.map((st, idx) => {
                            const isCurrent = currentDeal.stage === st.key;
                            const isPendingTarget = stageGateExpanded && effectiveTargetStage === st.key;
                            const isPassed =
                                currentDeal.stage !== 'lost' &&
                                st.key !== 'lost' &&
                                idx < currentStageIdx;
                            const isLostActive = isCurrent && st.key === 'lost';

                            return (
                                <button
                                    key={st.key}
                                    type="button"
                                    disabled={!canMutate || isCurrent}
                                    onClick={() => initiateStageMove(st.key)}
                                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition ${
                                        isLostActive
                                            ? 'border-rose-600 bg-rose-600 text-white'
                                            : isCurrent
                                              ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                              : isPendingTarget
                                                ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                                                : isPassed
                                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-300 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                                                  : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 text-[var(--crm-text-muted)] hover:border-[var(--crm-border-strong)] hover:text-[var(--crm-text)]'
                                    } disabled:cursor-default`}
                                    title={
                                        isCurrent
                                            ? `Current stage: ${st.label} (${st.prob}%)`
                                            : `Move to ${st.label} (${st.prob}%)`
                                    }
                                >
                                    {isPassed || isCurrent ? (
                                        <Check className="h-3 w-3 shrink-0" />
                                    ) : (
                                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${st.dot}`} />
                                    )}
                                    <span>{st.label}</span>
                                    <span className="text-[10.5px] opacity-75 tabular-nums">
                                        {st.prob}%
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {/* ==================== 3. COLLAPSIBLE STAGE TRANSITION BAR ==================== */}
                    {canMutate && effectiveTargetStage && (
                        <div className="mt-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/45">
                            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                                <div className="flex items-center gap-2 text-[12px]">
                                    <span className="font-semibold text-[var(--crm-text)]">
                                        {getStageLabel(currentDeal.stage)}
                                    </span>
                                    <ArrowRight className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                    <span className="font-semibold text-blue-700 dark:text-sky-400">
                                        {getStageLabel(effectiveTargetStage)}
                                    </span>
                                    {!stageGateExpanded && (
                                        <span className="hidden text-[11.5px] text-[var(--crm-text-muted)] sm:inline">
                                            · Log qualifying activity &amp; reason to advance
                                        </span>
                                    )}
                                </div>

                                <div className="flex items-center gap-2">
                                    {stageGateExpanded ? (
                                        <button
                                            type="button"
                                            onClick={cancelStageMove}
                                            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11.5px] font-medium text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]"
                                        >
                                            Cancel Move
                                            <ChevronUp className="h-3.5 w-3.5" />
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={toggleStageGate}
                                            className="inline-flex h-7 items-center gap-1.5 rounded-md bg-[var(--crm-primary)] px-2.5 text-[11.5px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                        >
                                            <span>Update Stage</span>
                                            <ChevronDown className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                </div>
                            </div>

                            {stageGateExpanded && (
                                <form
                                    onSubmit={handleConfirmStageMove}
                                    className="space-y-3 border-t border-[var(--crm-border)] bg-[var(--crm-surface)] p-3"
                                >
                                    {/* Quick Templates */}
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                            Templates:
                                        </span>
                                        {(STAGE_OUTCOME_PRESETS[effectiveTargetStage] ?? []).map((preset) => (
                                            <button
                                                key={preset.label}
                                                type="button"
                                                onClick={() => handleApplyStagePreset(preset)}
                                                className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:text-[var(--crm-accent)]"
                                            >
                                                + {preset.label}
                                            </button>
                                        ))}
                                    </div>

                                    {gateError && (
                                        <div className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 text-[12px] font-medium text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300">
                                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                            <span>{gateError}</span>
                                        </div>
                                    )}

                                    <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                                        {/* Activity */}
                                        <div className="space-y-2 md:col-span-5">
                                            <div className="flex items-center justify-between gap-2">
                                                <label className="text-[11.5px] font-semibold text-[var(--crm-text)]">
                                                    Activity {activities.length === 0 ? '*' : '(Optional)'}
                                                </label>
                                                <div className="flex gap-1">
                                                    {(
                                                        [
                                                            { k: 'call', label: 'Call' },
                                                            { k: 'meeting', label: 'Meeting' },
                                                            { k: 'email', label: 'Email' },
                                                            { k: 'note', label: 'Note' },
                                                        ] as const
                                                    ).map((t) => (
                                                        <button
                                                            key={t.k}
                                                            type="button"
                                                            onClick={() => setGateActivityType(t.k)}
                                                            className={`rounded px-2 py-0.5 text-[11px] font-medium transition ${
                                                                gateActivityType === t.k
                                                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                                    : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                                            }`}
                                                        >
                                                            {t.label}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                            <input
                                                type="text"
                                                value={gateActivitySubject}
                                                onChange={(e) => setGateActivitySubject(e.target.value)}
                                                required={activities.length === 0}
                                                placeholder={`Completed ${gateActivityType} summary...`}
                                                className="h-8 w-full rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                            />
                                            <div className="flex gap-2">
                                                <input
                                                    type="text"
                                                    value={gateActivityBody}
                                                    onChange={(e) => setGateActivityBody(e.target.value)}
                                                    placeholder="Activity details (optional)..."
                                                    className="h-8 min-w-0 flex-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                                />
                                                <input
                                                    type="datetime-local"
                                                    value={gateScheduledAt}
                                                    onChange={(e) => setGateScheduledAt(e.target.value)}
                                                    className="h-8 w-40 shrink-0 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[11.5px] text-[var(--crm-text)]"
                                                    title="Activity date & time"
                                                />
                                            </div>
                                        </div>

                                        {/* Reason */}
                                        <div className="space-y-1.5 md:col-span-4">
                                            <label className="block text-[11.5px] font-semibold text-[var(--crm-text)]">
                                                Reason for moving to {getStageLabel(effectiveTargetStage)} *
                                            </label>
                                            <textarea
                                                rows={3}
                                                required
                                                value={gateReason}
                                                onChange={(e) => setGateReason(e.target.value)}
                                                placeholder={`Explain outcome or reason for moving to ${getStageLabel(effectiveTargetStage)}...`}
                                                className="w-full rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-2 text-[12px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                            />
                                        </div>

                                        {/* Next Task & Submit */}
                                        <div className="flex flex-col justify-between gap-2 md:col-span-3">
                                            <div className="space-y-1.5">
                                                <label className="block text-[11.5px] font-semibold text-[var(--crm-text)]">
                                                    Next Follow-Up Task (Optional)
                                                </label>
                                                <input
                                                    type="text"
                                                    value={gateNextTaskTitle}
                                                    onChange={(e) => setGateNextTaskTitle(e.target.value)}
                                                    placeholder="Follow-up task..."
                                                    className="h-8 w-full rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] text-[var(--crm-text)]"
                                                />
                                                <input
                                                    type="date"
                                                    value={gateNextTaskDue}
                                                    onChange={(e) => setGateNextTaskDue(e.target.value)}
                                                    className="h-8 w-full rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[11.5px] text-[var(--crm-text)]"
                                                />
                                            </div>

                                            <button
                                                type="submit"
                                                disabled={submittingStage}
                                                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 text-[12px] font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                                            >
                                                {submittingStage ? (
                                                    <>
                                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                        Saving...
                                                    </>
                                                ) : (
                                                    <>
                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                        Save Activity &amp; Move Stage
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                </form>
                            )}
                        </div>
                    )}
                </div>

                {/* Toast Feedback */}
                {feedbackBanner && (
                    <div className="flex shrink-0 items-center gap-2 border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-[12px] font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        {feedbackBanner}
                    </div>
                )}

                {/* ==================== 4. RESPONSIVE 2-PANE BODY ==================== */}
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
                    {/* LEFT SIDEBAR (~300px) */}
                    <aside className="shrink-0 divide-y divide-[var(--crm-border)] border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/25 lg:w-[300px] lg:overflow-y-auto lg:border-b-0 lg:border-r">
                        {/* Deal Value */}
                        <div className="p-4">
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                        Deal Value
                                    </div>
                                    <div className="mt-0.5 text-lg font-bold text-[var(--crm-text)] tabular-nums">
                                        {formatMoney(currentDeal.value)}
                                    </div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                        {currentDeal.probability}% prob.
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                        Weighted Value
                                    </div>
                                    <div className="mt-0.5 text-lg font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                                        {formatMoney(weightedVal)}
                                    </div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                        Close {formatShortDate(currentDeal.expected_close_date)}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Opportunity Record */}
                        <div className="p-4">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Opportunity Record
                                </span>
                                {canMutate && (
                                    <button
                                        type="button"
                                        onClick={() => onEditDeal(currentDeal)}
                                        className="text-[11.5px] font-semibold text-blue-700 hover:underline dark:text-sky-400"
                                    >
                                        Edit Fields
                                    </button>
                                )}
                            </div>
                            <dl className="mt-2.5 space-y-2 text-[12px]">
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-[var(--crm-text-muted)]">Owner</dt>
                                    <dd className="font-medium text-[var(--crm-text)]">
                                        {currentDeal.owner?.name ?? 'Unassigned'}
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-[var(--crm-text-muted)]">Current Stage</dt>
                                    <dd className="font-medium text-[var(--crm-text)]">
                                        {getStageLabel(currentDeal.stage)} ({currentDeal.probability}%)
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-[var(--crm-text-muted)]">Expected Close</dt>
                                    <dd className="font-medium text-[var(--crm-text)]">
                                        {formatShortDate(currentDeal.expected_close_date)}
                                    </dd>
                                </div>
                                {currentDeal.deal_type && (
                                    <div className="flex items-center justify-between gap-2">
                                        <dt className="text-[var(--crm-text-muted)]">Deal Type</dt>
                                        <dd className="font-medium capitalize text-[var(--crm-text)]">
                                            {currentDeal.deal_type.replace('_', ' ')}
                                        </dd>
                                    </div>
                                )}
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-[var(--crm-text-muted)]">Last Updated</dt>
                                    <dd className="text-[11.5px] text-[var(--crm-text-muted)]">
                                        {formatDateTime(currentDeal.updated_at)}
                                    </dd>
                                </div>
                            </dl>
                            {currentDeal.notes && (
                                <div className="mt-3 border-t border-[var(--crm-border)] pt-2.5">
                                    <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                        Deal Notes
                                    </div>
                                    <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed text-[var(--crm-text)]">
                                        {currentDeal.notes}
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* Company */}
                        <div className="p-4">
                            <div className="flex items-center justify-between">
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    <Building2 className="h-3.5 w-3.5" />
                                    Company
                                </span>
                                {currentDeal.company && (
                                    <Link
                                        href={`/companies/${currentDeal.company.id}`}
                                        className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-blue-700 hover:underline dark:text-sky-400"
                                    >
                                        Open
                                        <ExternalLink className="h-3 w-3" />
                                    </Link>
                                )}
                            </div>
                            {currentDeal.company ? (
                                <div className="mt-2">
                                    <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                        {currentDeal.company.name}
                                    </div>
                                    {(currentDeal.company.industry || currentDeal.company.domain) && (
                                        <div className="mt-0.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                            {[currentDeal.company.industry, currentDeal.company.domain]
                                                .filter(Boolean)
                                                .join(' · ')}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <p className="mt-1.5 text-[12px] text-[var(--crm-text-muted)]">
                                    No company linked yet.
                                </p>
                            )}
                        </div>

                        {/* Primary Contact */}
                        <div className="p-4">
                            <div className="flex items-center justify-between">
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    <UserIcon className="h-3.5 w-3.5" />
                                    Primary Contact
                                </span>
                                {currentDeal.contact && (
                                    <Link
                                        href={`/contacts/${currentDeal.contact.id}`}
                                        className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-blue-700 hover:underline dark:text-sky-400"
                                    >
                                        Open Contact
                                        <ExternalLink className="h-3 w-3" />
                                    </Link>
                                )}
                            </div>
                            {currentDeal.contact ? (
                                <div className="mt-2 space-y-1">
                                    <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                        {currentDeal.contact.name}
                                    </div>
                                    {currentDeal.contact.role_title && (
                                        <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                            {currentDeal.contact.role_title}
                                        </div>
                                    )}
                                    {currentDeal.contact.email && (
                                        <div className="flex items-center gap-1.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                            <Mail className="h-3 w-3 shrink-0" />
                                            <span className="truncate">{currentDeal.contact.email}</span>
                                        </div>
                                    )}
                                    {currentDeal.contact.phone && (
                                        <div className="flex items-center gap-1.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                            <Phone className="h-3 w-3 shrink-0" />
                                            <span>{currentDeal.contact.phone}</span>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <p className="mt-1.5 text-[12px] text-[var(--crm-text-muted)]">
                                    No primary contact linked yet.
                                </p>
                            )}
                        </div>

                        {/* Linked Property (when enabled) */}
                        {propertiesEnabled && currentDeal.property && (
                            <div className="p-4">
                                <div className="flex items-center justify-between">
                                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        <Home className="h-3.5 w-3.5" />
                                        Linked Property
                                    </span>
                                    <Link
                                        href={`/properties/${currentDeal.property.id}`}
                                        className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-blue-700 hover:underline dark:text-sky-400"
                                    >
                                        View
                                        <ExternalLink className="h-3 w-3" />
                                    </Link>
                                </div>
                                <div className="mt-1.5 text-[12.5px] font-semibold text-[var(--crm-text)]">
                                    {currentDeal.property.code} · {currentDeal.property.name}
                                </div>
                                {currentDeal.property.city && (
                                    <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                        {currentDeal.property.city}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Connected Records */}
                        <div className="p-4">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Connected Records ({totalLinkedRecords})
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('records')}
                                    className="text-[11.5px] font-semibold text-blue-700 hover:underline dark:text-sky-400"
                                >
                                    View All
                                </button>
                            </div>
                            <div className="mt-2 grid grid-cols-2 gap-1.5 text-[12px]">
                                {(
                                    [
                                        { label: 'Quotes', count: quotes.length },
                                        { label: 'Invoices', count: invoices.length },
                                        { label: 'Contracts', count: contracts.length },
                                        { label: 'Projects', count: projects.length },
                                    ] as const
                                ).map((rec) => (
                                    <button
                                        key={rec.label}
                                        type="button"
                                        onClick={() => setActiveTab('records')}
                                        className="flex items-center justify-between rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-left transition hover:border-[var(--crm-border-strong)]"
                                    >
                                        <span className="text-[var(--crm-text-muted)]">{rec.label}</span>
                                        <span className="font-semibold text-[var(--crm-text)] tabular-nums">
                                            {rec.count}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </aside>

                    {/* MAIN CONTENT: ACTIVITY TOOLBAR + TIMELINE */}
                    <div className="flex min-h-0 flex-1 flex-col lg:overflow-hidden">
                        {/* Activity & Comment Toolbar */}
                        {canMutate && (
                            <div className="shrink-0 border-b border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3 sm:px-5">
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setComposerMode((m) => (m === 'activity' ? null : 'activity'))
                                        }
                                        className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold transition ${
                                            composerMode === 'activity'
                                                ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                : 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] hover:opacity-90'
                                        }`}
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Log Activity
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() =>
                                            setComposerMode((m) => (m === 'comment' ? null : 'comment'))
                                        }
                                        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[12px] font-semibold transition ${
                                            composerMode === 'comment'
                                                ? 'border-[var(--crm-primary)] bg-[var(--crm-surface-muted)] text-[var(--crm-text)]'
                                                : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                        }`}
                                    >
                                        <MessageSquare className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                        Add Comment / Coaching Note
                                    </button>
                                </div>

                                {composerMode === 'activity' && (
                                    <form
                                        onSubmit={handleLogActivity}
                                        className="mt-3 space-y-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 p-3"
                                    >
                                        <div className="flex flex-wrap items-center gap-2">
                                            <select
                                                value={actType}
                                                onChange={(e) => setActType(e.target.value as ActivityType)}
                                                aria-label="Activity type"
                                                className="h-8 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-medium text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                            >
                                                <option value="call">Call</option>
                                                <option value="meeting">Meeting</option>
                                                <option value="email">Email</option>
                                                <option value="note">Note</option>
                                            </select>

                                            <input
                                                type="text"
                                                required
                                                value={actSubject}
                                                onChange={(e) => setActSubject(e.target.value)}
                                                placeholder={`Subject (e.g. Pricing review ${actType})...`}
                                                className="h-8 min-w-[180px] flex-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                            />

                                            <input
                                                type="datetime-local"
                                                value={actScheduledAt}
                                                onChange={(e) => setActScheduledAt(e.target.value)}
                                                aria-label="Activity date and time"
                                                className="h-8 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[11.5px] text-[var(--crm-text)]"
                                            />
                                        </div>

                                        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                                            <textarea
                                                rows={2}
                                                value={actBody}
                                                onChange={(e) => setActBody(e.target.value)}
                                                placeholder="Description, takeaways, or next steps..."
                                                className="min-w-0 flex-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-2 text-[12px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                            />
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => setComposerMode(null)}
                                                    className="h-8 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 text-[12px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    type="submit"
                                                    disabled={submittingActivity || !actSubject.trim()}
                                                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--crm-primary)] px-3 text-[12px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                                                >
                                                    {submittingActivity ? (
                                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                    ) : (
                                                        <Check className="h-3.5 w-3.5" />
                                                    )}
                                                    Save Activity
                                                </button>
                                            </div>
                                        </div>
                                    </form>
                                )}

                                {composerMode === 'comment' && (
                                    <form
                                        onSubmit={handlePostComment}
                                        className="mt-3 flex flex-col gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 p-3 sm:flex-row sm:items-end"
                                    >
                                        <textarea
                                            rows={2}
                                            required
                                            value={commentBody}
                                            onChange={(e) => setCommentBody(e.target.value)}
                                            placeholder="Write a comment or coaching note..."
                                            className="min-w-0 flex-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-2 text-[12px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                        />
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => setComposerMode(null)}
                                                className="h-8 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 text-[12px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                type="submit"
                                                disabled={submittingComment || !commentBody.trim()}
                                                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--crm-primary)] px-3 text-[12px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                                            >
                                                {submittingComment ? (
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                ) : (
                                                    <Send className="h-3.5 w-3.5" />
                                                )}
                                                Post Comment
                                            </button>
                                        </div>
                                    </form>
                                )}
                            </div>
                        )}

                        {/* Compact Timeline Tabs */}
                        <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/25 px-4 py-2 sm:px-5">
                            {(
                                [
                                    {
                                        id: 'all',
                                        label: `All Activity & Comments (${unifiedTimeline.length})`,
                                    },
                                    { id: 'activities', label: `Activities (${activities.length})` },
                                    {
                                        id: 'comments',
                                        label: `Comments & Stage Reasons (${comments.length})`,
                                    },
                                    {
                                        id: 'records',
                                        label: `Quotes, Invoices & Projects (${totalLinkedRecords})`,
                                    },
                                ] as const
                            ).map((t) => (
                                <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => setActiveTab(t.id)}
                                    className={`shrink-0 rounded-md px-2.5 py-1 text-[11.5px] font-semibold transition ${
                                        activeTab === t.id
                                            ? 'bg-[var(--crm-surface)] text-[var(--crm-text)] ring-1 ring-[var(--crm-border-strong)]'
                                            : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>

                        {/* Timeline / Records Body */}
                        <div className="min-h-0 flex-1 p-4 sm:p-5 lg:overflow-y-auto">
                            {loading && !workspace ? (
                                <div className="flex items-center justify-center py-12 text-[12.5px] text-[var(--crm-text-muted)]">
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Loading opportunity details...
                                </div>
                            ) : activeTab === 'records' ? (
                                <div className="space-y-4">
                                    {/* Quotes */}
                                    <div>
                                        <div className="flex items-center justify-between">
                                            <h4 className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--crm-text)]">
                                                <FileText className="h-3.5 w-3.5 text-blue-600" />
                                                Quotes ({quotes.length})
                                            </h4>
                                            {canMutate && (
                                                <button
                                                    type="button"
                                                    onClick={() => onCreateQuote(currentDeal.id)}
                                                    className="text-[11.5px] font-semibold text-blue-700 hover:underline dark:text-sky-400"
                                                >
                                                    + New Quote
                                                </button>
                                            )}
                                        </div>
                                        {quotes.length === 0 ? (
                                            <p className="mt-1.5 rounded-lg border border-dashed border-[var(--crm-border)] p-3 text-[12px] text-[var(--crm-text-muted)]">
                                                No quotes created yet.
                                            </p>
                                        ) : (
                                            <div className="mt-1.5 space-y-1.5">
                                                {quotes.map((q) => (
                                                    <Link
                                                        key={q.id}
                                                        href={`/quotes/${q.id}`}
                                                        className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12.5px] transition hover:border-[var(--crm-border-strong)]"
                                                    >
                                                        <div>
                                                            <span className="font-semibold text-[var(--crm-text)]">
                                                                {q.number}
                                                            </span>
                                                            {q.title && (
                                                                <span className="ml-2 text-[var(--crm-text-muted)]">
                                                                    {q.title}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-2.5">
                                                            <span className="rounded bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-medium capitalize text-[var(--crm-text)]">
                                                                {q.status}
                                                            </span>
                                                            <span className="font-semibold tabular-nums text-[var(--crm-text)]">
                                                                {formatMoney(q.total, q.currency)}
                                                            </span>
                                                        </div>
                                                    </Link>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Invoices */}
                                    <div>
                                        <h4 className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--crm-text)]">
                                            <Receipt className="h-3.5 w-3.5 text-emerald-600" />
                                            Invoices ({invoices.length})
                                        </h4>
                                        {invoices.length === 0 ? (
                                            <p className="mt-1.5 rounded-lg border border-dashed border-[var(--crm-border)] p-3 text-[12px] text-[var(--crm-text-muted)]">
                                                No invoices linked yet.
                                            </p>
                                        ) : (
                                            <div className="mt-1.5 space-y-1.5">
                                                {invoices.map((inv) => (
                                                    <Link
                                                        key={inv.id}
                                                        href={`/invoices/${inv.id}`}
                                                        className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12.5px] transition hover:border-[var(--crm-border-strong)]"
                                                    >
                                                        <span className="font-semibold text-[var(--crm-text)]">
                                                            {inv.number}
                                                        </span>
                                                        <div className="flex items-center gap-2.5">
                                                            <span className="rounded bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-medium capitalize text-[var(--crm-text)]">
                                                                {inv.status}
                                                            </span>
                                                            <span className="font-semibold tabular-nums text-[var(--crm-text)]">
                                                                {formatMoney(inv.total, inv.currency)}
                                                            </span>
                                                        </div>
                                                    </Link>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Contracts */}
                                    <div>
                                        <h4 className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--crm-text)]">
                                            <FileSignature className="h-3.5 w-3.5 text-indigo-600" />
                                            Contracts ({contracts.length})
                                        </h4>
                                        {contracts.length === 0 ? (
                                            <p className="mt-1.5 rounded-lg border border-dashed border-[var(--crm-border)] p-3 text-[12px] text-[var(--crm-text-muted)]">
                                                No contracts linked yet.
                                            </p>
                                        ) : (
                                            <div className="mt-1.5 space-y-1.5">
                                                {contracts.map((ctr) => (
                                                    <Link
                                                        key={ctr.id}
                                                        href={`/contracts/${ctr.id}`}
                                                        className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12.5px] transition hover:border-[var(--crm-border-strong)]"
                                                    >
                                                        <div>
                                                            <span className="font-semibold text-[var(--crm-text)]">
                                                                {ctr.number}
                                                            </span>
                                                            <span className="ml-2 text-[var(--crm-text-muted)]">
                                                                {ctr.title}
                                                            </span>
                                                        </div>
                                                        <span className="rounded bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-medium capitalize text-[var(--crm-text)]">
                                                            {ctr.status}
                                                        </span>
                                                    </Link>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Projects */}
                                    <div>
                                        <div className="flex items-center justify-between">
                                            <h4 className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--crm-text)]">
                                                <FolderKanban className="h-3.5 w-3.5 text-emerald-600" />
                                                Projects ({projects.length})
                                            </h4>
                                            {canMutate && (
                                                <button
                                                    type="button"
                                                    onClick={() => onConvertToProject(currentDeal.id)}
                                                    className="text-[11.5px] font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                                                >
                                                    + Convert Project
                                                </button>
                                            )}
                                        </div>
                                        {projects.length === 0 ? (
                                            <p className="mt-1.5 rounded-lg border border-dashed border-[var(--crm-border)] p-3 text-[12px] text-[var(--crm-text-muted)]">
                                                No projects converted yet.
                                            </p>
                                        ) : (
                                            <div className="mt-1.5 space-y-1.5">
                                                {projects.map((prj) => (
                                                    <Link
                                                        key={prj.id}
                                                        href={`/projects/${prj.id}`}
                                                        className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12.5px] transition hover:border-[var(--crm-border-strong)]"
                                                    >
                                                        <div>
                                                            <div className="font-semibold text-[var(--crm-text)]">
                                                                {prj.name}
                                                            </div>
                                                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                                {prj.tasks_count ?? 0} tasks · Due {formatShortDate(prj.due_date)}
                                                            </div>
                                                        </div>
                                                        <span className="rounded bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-medium capitalize text-[var(--crm-text)]">
                                                            {prj.status.replace('_', ' ')}
                                                        </span>
                                                    </Link>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Scheduled Meetings */}
                                    {events.length > 0 && (
                                        <div>
                                            <h4 className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--crm-text)]">
                                                <Calendar className="h-3.5 w-3.5 text-blue-600" />
                                                Scheduled Meetings ({events.length})
                                            </h4>
                                            <div className="mt-1.5 space-y-1.5">
                                                {events.map((ev) => (
                                                    <div
                                                        key={ev.id}
                                                        className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12.5px]"
                                                    >
                                                        <div>
                                                            <div className="font-semibold text-[var(--crm-text)]">
                                                                {ev.title}
                                                            </div>
                                                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                                {formatDateTime(ev.starts_at)}
                                                            </div>
                                                        </div>
                                                        {ev.meeting_url && (
                                                            <a
                                                                href={ev.meeting_url}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="rounded bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                                                            >
                                                                Join
                                                            </a>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {(() => {
                                        const visibleEntries = unifiedTimeline.filter((entry) => {
                                            if (activeTab === 'activities') {
                                                return entry.itemKind === 'activity';
                                            }
                                            if (activeTab === 'comments') {
                                                return entry.itemKind === 'comment';
                                            }
                                            return true;
                                        });

                                        if (visibleEntries.length === 0) {
                                            return (
                                                <div className="rounded-lg border border-dashed border-[var(--crm-border)] p-8 text-center">
                                                    <Clock className="mx-auto h-6 w-6 text-[var(--crm-text-muted)]" />
                                                    <h4 className="mt-2 text-[13px] font-semibold text-[var(--crm-text)]">
                                                        No records in this view
                                                    </h4>
                                                    <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                                                        Use Log Activity or Add Comment above to document touchpoints.
                                                    </p>
                                                </div>
                                            );
                                        }

                                        return visibleEntries.map((entry) => {
                                            if (entry.itemKind === 'activity') {
                                                const act = entry.data;
                                                const itemKey = `act-${act.id}`;
                                                const isExpanded = Boolean(expandedIds[itemKey]);
                                                const ActIcon = ACTIVITY_ICONS[act.type] ?? FileText;
                                                const hasDetails = Boolean(act.body && act.body.trim() !== '');

                                                return (
                                                    <div
                                                        key={itemKey}
                                                        className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3.5 py-2.5 transition hover:border-[var(--crm-border-strong)]"
                                                    >
                                                        <button
                                                            type="button"
                                                            onClick={() => hasDetails && toggleExpandItem(itemKey)}
                                                            className={`flex w-full items-center justify-between gap-2 text-left ${
                                                                hasDetails ? 'cursor-pointer' : 'cursor-default'
                                                            }`}
                                                        >
                                                            <div className="flex min-w-0 items-center gap-2">
                                                                <span
                                                                    className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] font-semibold uppercase ${
                                                                        ACTIVITY_BADGE_CLS[act.type] ?? ''
                                                                    }`}
                                                                >
                                                                    <ActIcon className="h-3 w-3" />
                                                                    {act.type}
                                                                </span>
                                                                <span className="truncate text-[12.5px] font-semibold text-[var(--crm-text)]">
                                                                    {act.subject}
                                                                </span>
                                                            </div>
                                                            <div className="flex shrink-0 items-center gap-2 text-[11px] text-[var(--crm-text-muted)]">
                                                                <span className="hidden sm:inline">
                                                                    {act.actor?.name ?? 'Team'} · {formatDateTime(act.created_at)}
                                                                </span>
                                                                <span className="sm:hidden">
                                                                    {formatShortDate(act.created_at)}
                                                                </span>
                                                                {hasDetails && (
                                                                    isExpanded ? (
                                                                        <ChevronDown className="h-3.5 w-3.5" />
                                                                    ) : (
                                                                        <ChevronRight className="h-3.5 w-3.5" />
                                                                    )
                                                                )}
                                                            </div>
                                                        </button>
                                                        {hasDetails && isExpanded && (
                                                            <p className="mt-2 border-t border-[var(--crm-border)] pt-2 whitespace-pre-wrap text-[12px] leading-relaxed text-[var(--crm-text-muted)]">
                                                                {act.body}
                                                            </p>
                                                        )}
                                                    </div>
                                                );
                                            }

                                            const com = entry.data;
                                            const itemKey = `com-${com.id}`;
                                            const isExpanded = Boolean(expandedIds[itemKey]);

                                            if (com.kind === 'stage_transition') {
                                                const hasDetails = Boolean(com.body || com.activity_subject);
                                                return (
                                                    <div
                                                        key={itemKey}
                                                        className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 px-3.5 py-2.5"
                                                    >
                                                        <button
                                                            type="button"
                                                            onClick={() => hasDetails && toggleExpandItem(itemKey)}
                                                            className="flex w-full items-center justify-between gap-2 text-left"
                                                        >
                                                            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                                                <span className="inline-flex items-center gap-1 rounded bg-[var(--crm-primary)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--crm-primary-fg)]">
                                                                    Stage: {getStageLabel(com.from_stage)}
                                                                    <ArrowRight className="h-2.5 w-2.5" />
                                                                    {getStageLabel(com.to_stage)}
                                                                </span>
                                                                {com.body && !isExpanded && (
                                                                    <span className="truncate text-[12px] text-[var(--crm-text-muted)]">
                                                                        {com.body}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="flex shrink-0 items-center gap-2 text-[11px] text-[var(--crm-text-muted)]">
                                                                <span className="hidden sm:inline">
                                                                    {com.actor?.name ?? 'System'} · {formatDateTime(com.created_at)}
                                                                </span>
                                                                {hasDetails && (
                                                                    isExpanded ? (
                                                                        <ChevronDown className="h-3.5 w-3.5" />
                                                                    ) : (
                                                                        <ChevronRight className="h-3.5 w-3.5" />
                                                                    )
                                                                )}
                                                            </div>
                                                        </button>
                                                        {isExpanded && (
                                                            <div className="mt-2 space-y-1 border-t border-[var(--crm-border)] pt-2 text-[12px]">
                                                                {com.activity_subject && (
                                                                    <div className="text-[var(--crm-text-muted)]">
                                                                        <span className="font-semibold text-[var(--crm-text)]">Activity:</span> {com.activity_subject}
                                                                    </div>
                                                                )}
                                                                <div className="text-[var(--crm-text)]">
                                                                    <span className="font-semibold text-[var(--crm-text-muted)]">Reason:</span>{' '}
                                                                    {com.body || 'Stage updated prior to stage-gate notes.'}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            }

                                            return (
                                                <div
                                                    key={itemKey}
                                                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3.5 py-2.5"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--crm-text)]">
                                                            <MessageSquare className="h-3.5 w-3.5 text-blue-600" />
                                                            {com.actor?.name ?? 'Team Member'}
                                                            {com.stage && (
                                                                <span className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--crm-text-muted)]">
                                                                    {getStageLabel(com.stage)}
                                                                </span>
                                                            )}
                                                        </span>
                                                        <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                            {formatDateTime(com.created_at)}
                                                        </span>
                                                    </div>
                                                    <p className="mt-1.5 whitespace-pre-wrap text-[12.5px] leading-relaxed text-[var(--crm-text)]">
                                                        {com.body}
                                                    </p>
                                                </div>
                                            );
                                        });
                                    })()}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    );
}
