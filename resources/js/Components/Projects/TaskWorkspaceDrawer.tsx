import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import {
    AlertCircle,
    ArrowRight,
    AtSign,
    Check,
    CheckCircle2,
    Clock,
    Download,
    ExternalLink,
    File as FileIcon,
    FileText,
    Image as ImageIcon,
    Link2,
    Loader2,
    Lock,
    Maximize2,
    MessageSquare,
    Minimize2,
    Paperclip,
    RotateCcw,
    Send,
    Trash2,
    Upload,
    Users,
    X,
} from 'lucide-react';
import { Badge, type BadgeVariant, PriorityBadge } from '@/Components/Badge';
import type { FileAttachmentRecord } from '@/types/records';
import type {
    Milestone,
    PriorityLevel,
    Task,
    TaskComment,
    TaskStatus,
    User,
} from '@/types';

export type ExtendedTaskStatus =
    | 'backlog'
    | 'planned'
    | 'todo'
    | 'in_progress'
    | 'review'
    | 'testing'
    | 'client_review'
    | 'done'
    | 'blocked'
    | 'cancelled';

export type DependencyType = 'FS' | 'SS' | 'FF' | 'SF';

export interface TaskDependencyItem {
    id: string;
    taskId: number;
    predecessorId: number;
    type: DependencyType;
}

export interface TaskReviewHistoryItem {
    id: number;
    from?: string | null;
    to?: string | null;
    display_status?: string | null;
    reason?: string | null;
    reviewer_id?: number | null;
    reviewer_name?: string | null;
    attached_files: string[];
    actor: {
        id: number;
        name: string;
        avatar_color?: string | null;
    } | null;
    created_at: string | null;
}

interface TaskWorkspacePayload {
    task: Task;
    files: FileAttachmentRecord[];
    comments: TaskComment[];
    reviewHistory: TaskReviewHistoryItem[];
}

interface TaskStatusOption {
    status: ExtendedTaskStatus;
    backendStatus: TaskStatus;
    label: string;
    accent: string;
    badgeVariant: BadgeVariant;
}

interface TaskWorkspaceDrawerProps {
    task: Task | null;
    effectiveStatus: ExtendedTaskStatus;
    pendingTargetStatus?: ExtendedTaskStatus | null;
    onClearPendingTargetStatus?: () => void;
    statuses: TaskStatusOption[];
    members: User[];
    milestones: Milestone[];
    allTasks: Task[];
    topLevelTasks: Task[];
    subtasks: Task[];
    parsedHourlyRate: number;
    canEdit: boolean;
    dependencies: {
        incoming: TaskDependencyItem[];
        blocking: Array<{
            dep: TaskDependencyItem;
            predecessor: Task;
            reason: string;
        }>;
        isLocked: boolean;
    };
    dependencyLabels: Record<DependencyType, string>;
    onClose: () => void;
    onDeleteTask: (taskId: number) => void;
    onSaveTaskDetails: (payload: {
        title: string;
        description: string;
        status: ExtendedTaskStatus;
        priority: PriorityLevel;
        assignee_id: string;
        milestone_id: string;
        due_date: string;
        estimated_hours: string;
        is_billable: boolean;
        hourly_rate: string;
        fixed_amount: string;
        tags_text: string;
    }) => void;
    savingTaskDetails?: boolean;
    onTaskStageTransitioned: (
        updatedTask: Task,
        newExtendedStatus: ExtendedTaskStatus,
    ) => void;
    onTaskFilesOrCommentsUpdated?: (updatedTask: Task) => void;
    onAddDependency: (predecessorId: number, type: DependencyType) => void;
    onRemoveDependency: (depId: string) => void;
    onToggleSubtask: (subtaskId: number, nextDone: boolean) => void;
    onAddSubtask: (title: string) => void;
    onLogTaskTime: (hours: string, note: string) => void;
}

const REVIEW_GATED_STATUSES = new Set<ExtendedTaskStatus>([
    'review',
    'testing',
    'client_review',
    'done',
    'blocked',
]);

const STAGE_TRANSITION_TEMPLATES: Partial<
    Record<ExtendedTaskStatus, string[]>
> = {
    review: [
        'Deliverable completed & ready for peer/manager review',
        'Screenshots & files attached — please review against acceptance criteria',
        'Customer follow-up completed — ready for sign-off',
    ],
    testing: [
        'Implementation complete — ready for QA functional testing',
        'Bug fixes verified locally — ready for test pass',
    ],
    client_review: [
        'Internal QA passed — ready for client review & feedback',
        'Updated deliverable uploaded for client approval',
    ],
    done: [
        'Reviewed & approved — all acceptance criteria satisfied',
        'Client approved final deliverable — marking complete',
    ],
    in_progress: [
        'Changes requested during review — returning to In Progress',
        'Resuming active work on feedback items',
    ],
    blocked: [
        'Blocked waiting on client assets / external feedback',
        'Blocked by technical dependency — escalated to team',
    ],
};

function initials(name?: string | null): string {
    if (!name) return '?';
    return name
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
}

function formatDateTime(dateStr?: string | null): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

function formatBytes(bytes: number): string {
    if (!bytes || bytes < 1024) return `${Math.max(0, bytes || 0)} B`;
    const units = ['KB', 'MB', 'GB'];
    let value = bytes / 1024;
    let idx = 0;
    while (value >= 1024 && idx < units.length - 1) {
        value /= 1024;
        idx += 1;
    }
    return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[idx]}`;
}

export default function TaskWorkspaceDrawer({
    task,
    effectiveStatus,
    pendingTargetStatus = null,
    onClearPendingTargetStatus,
    statuses,
    members,
    milestones,
    topLevelTasks,
    subtasks,
    parsedHourlyRate,
    canEdit,
    dependencies,
    dependencyLabels,
    onClose,
    onDeleteTask,
    onSaveTaskDetails,
    savingTaskDetails = false,
    onTaskStageTransitioned,
    onTaskFilesOrCommentsUpdated,
    onAddDependency,
    onRemoveDependency,
    onToggleSubtask,
    onAddSubtask,
    onLogTaskTime,
}: TaskWorkspaceDrawerProps) {
    const [centeredWideMode, setCenteredWideMode] = useState(false);
    const [rightPaneTab, setRightPaneTab] = useState<'comments' | 'files'>('comments');
    const [loadingWorkspace, setLoadingWorkspace] = useState(false);

    const [files, setFiles] = useState<FileAttachmentRecord[]>(task?.files ?? []);
    const [comments, setComments] = useState<TaskComment[]>(task?.comments ?? []);
    const [reviewHistory, setReviewHistory] = useState<TaskReviewHistoryItem[]>([]);
    const [toast, setToast] = useState<string | null>(null);

    // Editable Task Fields state
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [priority, setPriority] = useState<PriorityLevel>('medium');
    const [assigneeId, setAssigneeId] = useState('');
    const [milestoneId, setMilestoneId] = useState('');
    const [dueDate, setDueDate] = useState('');
    const [estimatedHours, setEstimatedHours] = useState('0');
    const [isBillable, setIsBillable] = useState(true);
    const [hourlyRate, setHourlyRate] = useState('');
    const [fixedAmount, setFixedAmount] = useState('');
    const [tagsText, setTagsText] = useState('');

    // Subtask, Dependency & Time inputs
    const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
    const [newDepPredecessorId, setNewDepPredecessorId] = useState('');
    const [newDepType, setNewDepType] = useState<DependencyType>('FS');
    const [logHours, setLogHours] = useState('1.0');
    const [logNote, setLogNote] = useState('');

    // Review / Stage-Move Gate state
    const [gateTargetStatus, setGateTargetStatus] =
        useState<ExtendedTaskStatus | null>(null);
    const [gateReviewerId, setGateReviewerId] = useState('');
    const [gateReason, setGateReason] = useState('');
    const [gateFiles, setGateFiles] = useState<File[]>([]);
    const [gateError, setGateError] = useState<string | null>(null);
    const [submittingGate, setSubmittingGate] = useState(false);
    const gateFileInputRef = useRef<HTMLInputElement | null>(null);

    // Comment composer + @mention + inline files
    const [commentBody, setCommentBody] = useState('');
    const [commentFiles, setCommentFiles] = useState<File[]>([]);
    const [postingComment, setPostingComment] = useState(false);
    const [mentionQuery, setMentionQuery] = useState<string | null>(null);
    const [mentionStartIdx, setMentionStartIdx] = useState(-1);
    const commentInputRef = useRef<HTMLTextAreaElement | null>(null);
    const commentFileInputRef = useRef<HTMLInputElement | null>(null);

    // Dedicated File Upload tab state
    const [uploadFilesList, setUploadFilesList] = useState<File[]>([]);
    const [uploadDescription, setUploadDescription] = useState('');
    const [uploadComment, setUploadComment] = useState('');
    const [uploadVisibleToClient, setUploadVisibleToClient] = useState(false);
    const [draggingDropzone, setDraggingDropzone] = useState(false);
    const [uploadingFiles, setUploadingFiles] = useState(false);
    const dropzoneInputRef = useRef<HTMLInputElement | null>(null);

    const flashToast = (msg: string) => {
        setToast(msg);
        setTimeout(() => {
            setToast((cur) => (cur === msg ? null : cur));
        }, 3200);
    };

    const fetchTaskWorkspace = useCallback(async (taskId: number) => {
        setLoadingWorkspace(true);
        try {
            const res = await axios.get<TaskWorkspacePayload>(
                `/tasks/${taskId}/workspace`,
            );
            setFiles(res.data.files ?? []);
            setComments(res.data.comments ?? []);
            setReviewHistory(res.data.reviewHistory ?? []);
        } finally {
            setLoadingWorkspace(false);
        }
    }, []);

    useEffect(() => {
        if (!task) return;
        setTitle(task.title ?? '');
        setDescription(task.description ?? '');
        setPriority(task.priority ?? 'medium');
        setAssigneeId(task.assignee_id ? String(task.assignee_id) : '');
        setMilestoneId(task.milestone_id ? String(task.milestone_id) : '');
        setDueDate(task.due_date ? task.due_date.slice(0, 10) : '');
        setEstimatedHours(String(task.estimated_hours ?? 0));
        setIsBillable(task.is_billable !== false);
        setHourlyRate(task.hourly_rate != null ? String(task.hourly_rate) : '');
        setFixedAmount(task.fixed_amount != null ? String(task.fixed_amount) : '');
        setTagsText((task.tags ?? []).join(', '));
        setFiles(task.files ?? []);
        setComments(task.comments ?? []);
        void fetchTaskWorkspace(task.id);
    }, [task?.id, fetchTaskWorkspace]);

    // Sync pending stage transition (from Kanban drag or card select)
    useEffect(() => {
        if (task && pendingTargetStatus && pendingTargetStatus !== effectiveStatus) {
            setGateTargetStatus(pendingTargetStatus);
            setGateError(null);
            setGateReason('');
            setGateFiles([]);
        } else if (!pendingTargetStatus) {
            setGateTargetStatus(null);
        }
    }, [task, pendingTargetStatus, effectiveStatus]);

    // Close on Escape
    useEffect(() => {
        if (!task) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [task, onClose]);

    const filteredMentions = useMemo(() => {
        if (mentionQuery === null) return [];
        const q = mentionQuery.trim().toLowerCase();
        return members
            .filter(
                (m) =>
                    !q ||
                    m.name.toLowerCase().includes(q) ||
                    (m.email ?? '').toLowerCase().includes(q),
            )
            .slice(0, 8);
    }, [members, mentionQuery]);

    if (!task) return null;

    const currentStatusMeta =
        statuses.find((s) => s.status === effectiveStatus) ?? statuses[2];

    const isCurrentlyInReview =
        effectiveStatus === 'review' ||
        effectiveStatus === 'testing' ||
        effectiveStatus === 'client_review';

    const requiresReviewGate = (nextStatus: ExtendedTaskStatus): boolean => {
        if (nextStatus === effectiveStatus) return false;
        if (REVIEW_GATED_STATUSES.has(nextStatus)) return true;
        if (isCurrentlyInReview && nextStatus === 'in_progress') return true;
        return false;
    };

    const handleSelectStagePill = async (nextStatus: ExtendedTaskStatus) => {
        if (!canEdit || nextStatus === effectiveStatus) return;
        if (requiresReviewGate(nextStatus)) {
            setGateTargetStatus(nextStatus);
            setGateError(null);
            return;
        }

        // Non-review early stage change (e.g. Backlog -> To Do -> In Progress)
        const meta = statuses.find((s) => s.status === nextStatus) ?? statuses[2];
        const res = await axios.post<TaskWorkspacePayload & { message?: string }>(
            `/tasks/${task.id}/transition`,
            {
                status: meta.backendStatus,
                display_status: nextStatus,
            },
        );
        setFiles(res.data.files ?? []);
        setComments(res.data.comments ?? []);
        setReviewHistory(res.data.reviewHistory ?? []);
        onTaskStageTransitioned(res.data.task, nextStatus);
        flashToast(res.data.message || `Moved to ${meta.label}.`);
    };

    const cancelGate = () => {
        setGateTargetStatus(null);
        setGateReviewerId('');
        setGateReason('');
        setGateFiles([]);
        setGateError(null);
        onClearPendingTargetStatus?.();
    };

    const handleSubmitStageGate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canEdit || !gateTargetStatus) return;

        const trimmedReason = gateReason.trim();
        const targetMeta =
            statuses.find((s) => s.status === gateTargetStatus) ?? statuses[2];

        if (!trimmedReason) {
            setGateError(
                `Please explain why this task is moving to ${targetMeta.label} (what was completed, what needs review, or feedback).`,
            );
            return;
        }

        setSubmittingGate(true);
        setGateError(null);
        try {
            const fd = new FormData();
            fd.append('status', targetMeta.backendStatus);
            fd.append('display_status', gateTargetStatus);
            fd.append('reason', trimmedReason);
            fd.append('enforce_gate', '1');
            if (gateReviewerId) {
                fd.append('reviewer_id', gateReviewerId);
            }
            gateFiles.forEach((f) => fd.append('files[]', f));

            const res = await axios.post<TaskWorkspacePayload & { message?: string }>(
                `/tasks/${task.id}/transition`,
                fd,
                { headers: { 'Content-Type': 'multipart/form-data' } },
            );

            setFiles(res.data.files ?? []);
            setComments(res.data.comments ?? []);
            setReviewHistory(res.data.reviewHistory ?? []);
            onTaskStageTransitioned(res.data.task, gateTargetStatus);
            flashToast(res.data.message || `Moved to ${targetMeta.label}.`);
            cancelGate();
            setRightPaneTab('comments');
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const msg =
                    err.response?.data?.errors?.reason?.[0] ||
                    err.response?.data?.message ||
                    'Unable to update task stage.';
                setGateError(msg);
            } else {
                setGateError('Unable to update task stage.');
            }
        } finally {
            setSubmittingGate(false);
        }
    };

    const handleInsertMention = (memberName: string) => {
        let next = commentBody;
        if (mentionStartIdx >= 0 && mentionQuery !== null) {
            const before = commentBody.slice(0, mentionStartIdx);
            const after = commentBody.slice(mentionStartIdx + 1 + mentionQuery.length);
            next = `${before}@${memberName} ${after.replace(/^\s+/, '')}`;
        } else {
            const sep = commentBody && !commentBody.endsWith(' ') ? ' ' : '';
            next = `${commentBody}${sep}@${memberName} `;
        }
        setCommentBody(next);
        setMentionQuery(null);
        setMentionStartIdx(-1);
        setTimeout(() => commentInputRef.current?.focus(), 10);
    };

    const handlePostComment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canEdit || (!commentBody.trim() && commentFiles.length === 0)) return;

        setPostingComment(true);
        try {
            const fd = new FormData();
            if (commentBody.trim()) {
                fd.append('body', commentBody.trim());
            }
            commentFiles.forEach((f) => fd.append('files[]', f));

            const res = await axios.post<TaskWorkspacePayload & { message?: string }>(
                `/tasks/${task.id}/comments`,
                fd,
                { headers: { 'Content-Type': 'multipart/form-data' } },
            );

            setFiles(res.data.files ?? []);
            setComments(res.data.comments ?? []);
            setReviewHistory(res.data.reviewHistory ?? []);
            onTaskFilesOrCommentsUpdated?.(res.data.task);
            setCommentBody('');
            setCommentFiles([]);
            if (commentFileInputRef.current) commentFileInputRef.current.value = '';
            flashToast('Comment posted.');
        } finally {
            setPostingComment(false);
        }
    };

    const handleDeleteComment = async (commentId: number) => {
        if (!canEdit) return;
        const res = await axios.delete<TaskWorkspacePayload>(
            `/task-comments/${commentId}`,
        );
        if (res.data?.comments) {
            setComments(res.data.comments);
            if (res.data.task) onTaskFilesOrCommentsUpdated?.(res.data.task);
        }
    };

    const handleUploadDeliverables = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canEdit || uploadFilesList.length === 0) return;

        setUploadingFiles(true);
        try {
            const fd = new FormData();
            uploadFilesList.forEach((f) => fd.append('files[]', f));
            if (uploadDescription.trim()) {
                fd.append('description', uploadDescription.trim());
            }
            if (uploadComment.trim()) {
                fd.append('comment', uploadComment.trim());
            }
            fd.append('visible_to_client', uploadVisibleToClient ? '1' : '0');

            const res = await axios.post<TaskWorkspacePayload & { message?: string }>(
                `/tasks/${task.id}/files`,
                fd,
                { headers: { 'Content-Type': 'multipart/form-data' } },
            );

            setFiles(res.data.files ?? []);
            setComments(res.data.comments ?? []);
            onTaskFilesOrCommentsUpdated?.(res.data.task);
            setUploadFilesList([]);
            setUploadDescription('');
            setUploadComment('');
            setUploadVisibleToClient(false);
            if (dropzoneInputRef.current) dropzoneInputRef.current.value = '';
            flashToast(res.data.message || 'Files uploaded.');
        } finally {
            setUploadingFiles(false);
        }
    };

    const handleDeleteFile = async (fileId: number) => {
        if (!canEdit || !window.confirm('Delete this attached file?')) return;
        const res = await axios.delete<TaskWorkspacePayload>(
            `/tasks/${task.id}/files/${fileId}`,
        );
        setFiles(res.data.files ?? []);
        onTaskFilesOrCommentsUpdated?.(res.data.task);
        flashToast('File removed.');
    };

    const corePipelineSteps: ExtendedTaskStatus[] = [
        'backlog',
        'todo',
        'in_progress',
        'review',
        'client_review',
        'done',
    ];

    const subtasksDoneCount = subtasks.filter((s) => s.status === 'done').length;

    return (
        <div
            className={`fixed inset-0 z-50 flex ${
                centeredWideMode
                    ? 'items-center justify-center p-3 sm:p-5'
                    : 'justify-end'
            }`}
            role="dialog"
            aria-modal="true"
        >
            <div
                className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1.5px]"
                onClick={onClose}
            />

            <aside
                className={`relative z-10 flex flex-col overflow-hidden border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-2xl transition-all ${
                    centeredWideMode
                        ? 'h-[92vh] w-[96vw] max-w-[1280px] rounded-2xl'
                        : 'h-full w-full max-w-5xl border-l'
                }`}
            >
                {/* ==================== 1. HEADER & REVIEW PIPELINE BAR ==================== */}
                <div className="shrink-0 border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/55 px-5 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={currentStatusMeta.badgeVariant} size="sm" dot>
                                {currentStatusMeta.label}
                            </Badge>
                            <PriorityBadge priority={priority} />
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--crm-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--crm-text-muted)]">
                                <Paperclip className="h-3 w-3" />
                                {files.length} file{files.length === 1 ? '' : 's'}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--crm-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--crm-text-muted)]">
                                <MessageSquare className="h-3 w-3" />
                                {comments.length} comment{comments.length === 1 ? '' : 's'}
                            </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                            {/* Quick Review Workflow Action Buttons */}
                            {canEdit && !isCurrentlyInReview && effectiveStatus !== 'done' && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setGateTargetStatus('review');
                                        setGateError(null);
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-[12px] font-bold text-white shadow-2xs transition hover:bg-amber-700"
                                >
                                    Submit for Review
                                    <ArrowRight className="h-3.5 w-3.5" />
                                </button>
                            )}

                            {canEdit && isCurrentlyInReview && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setGateTargetStatus('done');
                                            setGateError(null);
                                        }}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[12px] font-bold text-white shadow-2xs transition hover:bg-emerald-700"
                                    >
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        Approve &amp; Mark Done
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setGateTargetStatus('in_progress');
                                            setGateError(null);
                                        }}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[12px] font-semibold text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
                                    >
                                        <RotateCcw className="h-3.5 w-3.5" />
                                        Request Changes
                                    </button>
                                </>
                            )}

                            <button
                                type="button"
                                onClick={() => setCenteredWideMode((v) => !v)}
                                className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] transition hover:text-[var(--crm-text)]"
                                title={
                                    centeredWideMode
                                        ? 'Dock to right panel'
                                        : 'Expand to wide centered window'
                                }
                            >
                                {centeredWideMode ? (
                                    <Minimize2 className="h-4 w-4" />
                                ) : (
                                    <Maximize2 className="h-4 w-4" />
                                )}
                            </button>

                            {canEdit && (
                                <button
                                    type="button"
                                    onClick={() => onDeleteTask(task.id)}
                                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] transition hover:bg-rose-500/10 hover:text-rose-600"
                                    title="Delete task"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={onClose}
                                className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                    </div>

                    {/* Clickable Stage Pipeline Pills */}
                    <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                        {corePipelineSteps.map((stKey) => {
                            const stMeta =
                                statuses.find((s) => s.status === stKey) ?? statuses[0];
                            const isCurrent = effectiveStatus === stKey;
                            const isPending = gateTargetStatus === stKey;
                            return (
                                <button
                                    key={stKey}
                                    type="button"
                                    disabled={!canEdit}
                                    onClick={() => handleSelectStagePill(stKey)}
                                    className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11.5px] font-semibold transition ${
                                        isCurrent
                                            ? 'border-[#102D84] bg-[#102D84] text-white shadow-2xs'
                                            : isPending
                                              ? 'border-2 border-amber-500 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                                              : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:border-[#102D84] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    {isCurrent && <Check className="h-3 w-3 shrink-0" />}
                                    <span className="truncate">{stMeta.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {toast && (
                    <div className="flex shrink-0 items-center gap-2 border-b border-emerald-500/30 bg-emerald-500/10 px-5 py-2 text-[12.5px] font-semibold text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>{toast}</span>
                    </div>
                )}

                {/* ==================== 2. REVIEW / STAGE TRANSITION GATE BANNER ==================== */}
                {gateTargetStatus && gateTargetStatus !== effectiveStatus && (
                    <form
                        onSubmit={handleSubmitStageGate}
                        className="shrink-0 border-b-2 border-amber-500 bg-gradient-to-r from-amber-50/90 via-orange-50/60 to-blue-50/70 px-5 py-4 dark:from-slate-900 dark:via-amber-950/25 dark:to-slate-900"
                    >
                        {(() => {
                            const targetMeta =
                                statuses.find((s) => s.status === gateTargetStatus) ??
                                statuses[2];
                            const templates =
                                STAGE_TRANSITION_TEMPLATES[gateTargetStatus] ?? [];
                            return (
                                <div className="space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#102D84] px-2.5 py-1 text-[11.5px] font-bold text-white">
                                                {currentStatusMeta.label}
                                                <ArrowRight className="h-3.5 w-3.5" />
                                                {targetMeta.label}
                                            </span>
                                            <span className="text-[12.5px] font-semibold text-[var(--crm-text)]">
                                                Explain why this task is moving to{' '}
                                                <strong>{targetMeta.label}</strong> &amp; attach any deliverable files for review.
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={cancelGate}
                                            className="text-[12px] font-semibold text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                        >
                                            Cancel
                                        </button>
                                    </div>

                                    {templates.length > 0 && (
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="text-[11px] font-semibold text-[var(--crm-text-muted)]">
                                                Quick reason:
                                            </span>
                                            {templates.map((tpl) => (
                                                <button
                                                    key={tpl}
                                                    type="button"
                                                    onClick={() => {
                                                        setGateReason(tpl);
                                                        setGateError(null);
                                                    }}
                                                    className="rounded-full border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--crm-text)] transition hover:border-[#102D84] hover:text-[#102D84]"
                                                >
                                                    + {tpl}
                                                </button>
                                            ))}
                                        </div>
                                    )}

                                    {gateError && (
                                        <div className="flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300">
                                            <AlertCircle className="h-4 w-4 shrink-0" />
                                            <span>{gateError}</span>
                                        </div>
                                    )}

                                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                                        <div className="lg:col-span-6">
                                            <label className="mb-1 block text-[11.5px] font-bold text-[var(--crm-text)]">
                                                Why move to {targetMeta.label}? (Summary / Review Notes) *
                                            </label>
                                            <textarea
                                                rows={2}
                                                required
                                                value={gateReason}
                                                onChange={(e) => setGateReason(e.target.value)}
                                                placeholder="What work was completed, what needs to be reviewed, or why are changes needed?"
                                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-2 text-[12.5px] text-[var(--crm-text)] focus:border-[#102D84] focus:outline-none"
                                            />
                                        </div>

                                        <div className="space-y-2 lg:col-span-3">
                                            <label className="block text-[11.5px] font-bold text-[var(--crm-text)]">
                                                Assign Reviewer (Notifies Teammate)
                                            </label>
                                            <select
                                                value={gateReviewerId}
                                                onChange={(e) =>
                                                    setGateReviewerId(e.target.value)
                                                }
                                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12.5px] text-[var(--crm-text)]"
                                            >
                                                <option value="">Optional reviewer...</option>
                                                {members.map((m) => (
                                                    <option key={m.id} value={m.id}>
                                                        {m.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className="flex flex-col justify-between gap-2 lg:col-span-3">
                                            <div>
                                                <input
                                                    ref={gateFileInputRef}
                                                    type="file"
                                                    multiple
                                                    className="hidden"
                                                    onChange={(e) => {
                                                        if (e.target.files) {
                                                            setGateFiles(
                                                                Array.from(e.target.files),
                                                            );
                                                        }
                                                    }}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        gateFileInputRef.current?.click()
                                                    }
                                                    className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[11.5px] font-semibold text-[var(--crm-text)] hover:border-[#102D84]"
                                                >
                                                    <Upload className="h-3.5 w-3.5 text-[#102D84]" />
                                                    {gateFiles.length > 0
                                                        ? `${gateFiles.length} file(s) attached`
                                                        : 'Upload Deliverable Files'}
                                                </button>
                                            </div>

                                            <button
                                                type="submit"
                                                disabled={submittingGate}
                                                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[12.5px] font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                                            >
                                                {submittingGate ? (
                                                    <>
                                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                        Submitting...
                                                    </>
                                                ) : (
                                                    <>
                                                        <CheckCircle2 className="h-4 w-4" />
                                                        Confirm &amp; Move to {targetMeta.label}
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}
                    </form>
                )}

                {/* ==================== 3. 2-COLUMN WORKSPACE BODY ==================== */}
                <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
                    {/* LEFT PANE (5 cols): TASK DETAILS, SUBTASKS, DEPENDENCIES & TIME */}
                    <div className="min-h-0 space-y-5 overflow-y-auto border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/25 p-5 lg:col-span-5 lg:border-r lg:border-b-0">
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                onSaveTaskDetails({
                                    title,
                                    description,
                                    status: effectiveStatus,
                                    priority,
                                    assignee_id: assigneeId,
                                    milestone_id: milestoneId,
                                    due_date: dueDate,
                                    estimated_hours: estimatedHours,
                                    is_billable: isBillable,
                                    hourly_rate: hourlyRate,
                                    fixed_amount: fixedAmount,
                                    tags_text: tagsText,
                                });
                            }}
                            className="space-y-3"
                        >
                            <div>
                                <label className="mb-1 block text-[11.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Task Title
                                </label>
                                <input
                                    type="text"
                                    disabled={!canEdit}
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] font-semibold text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                />
                            </div>

                            <div>
                                <label className="mb-1 block text-[11.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Description &amp; Acceptance Criteria
                                </label>
                                <textarea
                                    rows={3}
                                    disabled={!canEdit}
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    placeholder="Describe scope, acceptance checklist, and deliverables..."
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                    <label className="mb-1 block text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                        Stage / Status
                                    </label>
                                    <select
                                        disabled={!canEdit}
                                        value={effectiveStatus}
                                        onChange={(e) =>
                                            void handleSelectStagePill(
                                                e.target.value as ExtendedTaskStatus,
                                            )
                                        }
                                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                    >
                                        {statuses.map((c) => (
                                            <option key={c.status} value={c.status}>
                                                {c.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="mb-1 block text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                        Priority
                                    </label>
                                    <select
                                        disabled={!canEdit}
                                        value={priority}
                                        onChange={(e) =>
                                            setPriority(e.target.value as PriorityLevel)
                                        }
                                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                    >
                                        <option value="low">Low</option>
                                        <option value="medium">Medium</option>
                                        <option value="high">High</option>
                                        <option value="urgent">Urgent</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="mb-1 block text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                        Assignee
                                    </label>
                                    <select
                                        disabled={!canEdit}
                                        value={assigneeId}
                                        onChange={(e) => setAssigneeId(e.target.value)}
                                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)]"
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
                                    <label className="mb-1 block text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                        Milestone
                                    </label>
                                    <select
                                        disabled={!canEdit}
                                        value={milestoneId}
                                        onChange={(e) => setMilestoneId(e.target.value)}
                                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)]"
                                    >
                                        <option value="">None</option>
                                        {milestones.map((m) => (
                                            <option key={m.id} value={m.id}>
                                                {m.title}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="mb-1 block text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                        Due Date
                                    </label>
                                    <input
                                        type="date"
                                        disabled={!canEdit}
                                        value={dueDate}
                                        onChange={(e) => setDueDate(e.target.value)}
                                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)]"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1 block text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                        Estimated Hours
                                    </label>
                                    <input
                                        type="number"
                                        step="0.5"
                                        min="0"
                                        disabled={!canEdit}
                                        value={estimatedHours}
                                        onChange={(e) => setEstimatedHours(e.target.value)}
                                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] tabular-nums text-[var(--crm-text)]"
                                    />
                                </div>
                            </div>

                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3">
                                <label className="flex items-center gap-2 text-[12.5px] font-semibold text-[var(--crm-text)]">
                                    <input
                                        type="checkbox"
                                        disabled={!canEdit}
                                        checked={isBillable}
                                        onChange={(e) => setIsBillable(e.target.checked)}
                                        className="h-4 w-4 rounded accent-emerald-600"
                                    />
                                    Billable Task
                                </label>
                                {isBillable && (
                                    <div className="mt-2 grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="block text-[11px] text-[var(--crm-text-muted)]">
                                                Hourly Rate
                                            </label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                disabled={!canEdit}
                                                placeholder={`Default (${parsedHourlyRate})`}
                                                value={hourlyRate}
                                                onChange={(e) =>
                                                    setHourlyRate(e.target.value)
                                                }
                                                className="mt-0.5 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[12.5px]"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] text-[var(--crm-text-muted)]">
                                                Fixed Price
                                            </label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                disabled={!canEdit}
                                                placeholder="0.00"
                                                value={fixedAmount}
                                                onChange={(e) =>
                                                    setFixedAmount(e.target.value)
                                                }
                                                className="mt-0.5 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[12.5px]"
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>

                            {canEdit && (
                                <button
                                    type="submit"
                                    disabled={savingTaskDetails}
                                    className="w-full rounded-lg bg-[#102D84] py-2 text-[13px] font-semibold text-white transition hover:bg-[#0B2060] disabled:opacity-50"
                                >
                                    {savingTaskDetails ? 'Saving...' : 'Save Task Details'}
                                </button>
                            )}
                        </form>

                        {/* Subtasks Checklist */}
                        <div className="border-t border-[var(--crm-border)] pt-4">
                            <div className="mb-2 flex items-center justify-between">
                                <h4 className="text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Subtasks ({subtasksDoneCount}/{subtasks.length})
                                </h4>
                            </div>
                            <div className="space-y-1.5">
                                {subtasks.map((st) => {
                                    const isDone = st.status === 'done';
                                    return (
                                        <div
                                            key={st.id}
                                            className="flex items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1.5"
                                        >
                                            <button
                                                type="button"
                                                disabled={!canEdit}
                                                onClick={() =>
                                                    onToggleSubtask(st.id, !isDone)
                                                }
                                                className="flex items-center gap-2 text-left text-[13px]"
                                            >
                                                <span
                                                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                                        isDone
                                                            ? 'border-emerald-600 bg-emerald-600 text-white'
                                                            : 'border-[var(--crm-border-strong)]'
                                                    }`}
                                                >
                                                    {isDone && <Check className="h-3 w-3" />}
                                                </span>
                                                <span
                                                    className={
                                                        isDone
                                                            ? 'line-through text-[var(--crm-text-muted)]'
                                                            : 'text-[var(--crm-text)]'
                                                    }
                                                >
                                                    {st.title}
                                                </span>
                                            </button>
                                            {canEdit && (
                                                <button
                                                    type="button"
                                                    onClick={() => onDeleteTask(st.id)}
                                                    className="text-[var(--crm-text-muted)] hover:text-rose-600"
                                                >
                                                    <Trash2 className="h-3 w-3" />
                                                </button>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                            {canEdit && (
                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        if (!newSubtaskTitle.trim()) return;
                                        onAddSubtask(newSubtaskTitle.trim());
                                        setNewSubtaskTitle('');
                                    }}
                                    className="mt-2 flex gap-1.5"
                                >
                                    <input
                                        type="text"
                                        value={newSubtaskTitle}
                                        onChange={(e) => setNewSubtaskTitle(e.target.value)}
                                        placeholder="Add checklist item..."
                                        className="flex-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12.5px]"
                                    />
                                    <button
                                        type="submit"
                                        disabled={!newSubtaskTitle.trim()}
                                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-semibold hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                    >
                                        Add
                                    </button>
                                </form>
                            )}
                        </div>

                        {/* Dependencies */}
                        <div className="border-t border-[var(--crm-border)] pt-4">
                            <h4 className="mb-2 flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                <Link2 className="h-3.5 w-3.5" />
                                Dependencies ({dependencies.incoming.length})
                            </h4>
                            <div className="space-y-1.5">
                                {dependencies.incoming.map((dep) => {
                                    const pred = topLevelTasks.find(
                                        (t) => t.id === dep.predecessorId,
                                    );
                                    const isBlocking = dependencies.blocking.some(
                                        (b) => b.dep.id === dep.id,
                                    );
                                    return (
                                        <div
                                            key={dep.id}
                                            className="flex items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px]"
                                        >
                                            <span className="flex min-w-0 items-center gap-1.5">
                                                {isBlocking ? (
                                                    <Lock className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                                                ) : (
                                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                                )}
                                                <span className="rounded bg-[#EEF4FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#102D84]">
                                                    {dependencyLabels[dep.type]}
                                                </span>
                                                <span className="truncate font-medium">
                                                    {pred?.title ?? `#${dep.predecessorId}`}
                                                </span>
                                            </span>
                                            {canEdit && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        onRemoveDependency(dep.id)
                                                    }
                                                    className="text-[var(--crm-text-muted)] hover:text-rose-600"
                                                >
                                                    <Trash2 className="h-3 w-3" />
                                                </button>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                            {canEdit && (
                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        if (!newDepPredecessorId) return;
                                        onAddDependency(
                                            Number(newDepPredecessorId),
                                            newDepType,
                                        );
                                        setNewDepPredecessorId('');
                                    }}
                                    className="mt-2 flex gap-1.5"
                                >
                                    <select
                                        value={newDepPredecessorId}
                                        onChange={(e) =>
                                            setNewDepPredecessorId(e.target.value)
                                        }
                                        className="min-w-0 flex-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1.5 text-[12px]"
                                    >
                                        <option value="">Link predecessor task...</option>
                                        {topLevelTasks
                                            .filter((t) => t.id !== task.id)
                                            .map((t) => (
                                                <option key={t.id} value={t.id}>
                                                    {t.title}
                                                </option>
                                            ))}
                                    </select>
                                    <select
                                        value={newDepType}
                                        onChange={(e) =>
                                            setNewDepType(e.target.value as DependencyType)
                                        }
                                        className="w-20 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-1.5 py-1.5 text-[12px]"
                                    >
                                        <option value="FS">FS</option>
                                        <option value="SS">SS</option>
                                        <option value="FF">FF</option>
                                        <option value="SF">SF</option>
                                    </select>
                                    <button
                                        type="submit"
                                        disabled={!newDepPredecessorId}
                                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-semibold disabled:opacity-50"
                                    >
                                        Link
                                    </button>
                                </form>
                            )}
                        </div>

                        {/* Time Logs */}
                        <div className="border-t border-[var(--crm-border)] pt-4">
                            <div className="mb-2 flex items-center justify-between">
                                <h4 className="flex items-center gap-1 text-[12px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    <Clock className="h-3.5 w-3.5" />
                                    Time Logs
                                </h4>
                                <span className="text-[12px] font-bold text-[#102D84] dark:text-sky-400">
                                    {Number(task.logged_hours || 0).toFixed(2)}h
                                </span>
                            </div>
                            {canEdit && (
                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        onLogTaskTime(logHours, logNote);
                                        setLogNote('');
                                    }}
                                    className="flex gap-1.5"
                                >
                                    <input
                                        type="number"
                                        step="0.25"
                                        min="0.25"
                                        max="24"
                                        value={logHours}
                                        onChange={(e) => setLogHours(e.target.value)}
                                        className="w-18 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1.5 text-[12.5px]"
                                    />
                                    <input
                                        type="text"
                                        value={logNote}
                                        onChange={(e) => setLogNote(e.target.value)}
                                        placeholder="Work note..."
                                        className="min-w-0 flex-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12.5px]"
                                    />
                                    <button
                                        type="submit"
                                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-semibold hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        Log
                                    </button>
                                </form>
                            )}
                        </div>
                    </div>

                    {/* RIGHT PANE (7 cols): COMMENTS, REVIEW NOTES & FILE UPLOADS */}
                    <div className="flex min-h-0 flex-col lg:col-span-7">
                        {/* Right Pane Tab Switcher */}
                        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 px-5 py-2.5">
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setRightPaneTab('comments')}
                                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-bold transition ${
                                        rightPaneTab === 'comments'
                                            ? 'bg-[#102D84] text-white shadow-2xs'
                                            : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    <MessageSquare className="h-3.5 w-3.5" />
                                    Comments &amp; Review History ({comments.length})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setRightPaneTab('files')}
                                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-bold transition ${
                                        rightPaneTab === 'files'
                                            ? 'bg-[#102D84] text-white shadow-2xs'
                                            : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    <Paperclip className="h-3.5 w-3.5" />
                                    Upload Files &amp; Deliverables ({files.length})
                                </button>
                            </div>

                            {loadingWorkspace && (
                                <Loader2 className="h-4 w-4 animate-spin text-[var(--crm-text-muted)]" />
                            )}
                        </div>

                        {/* TAB 1: COMMENTS & REVIEW HISTORY */}
                        {rightPaneTab === 'comments' ? (
                            <div className="flex min-h-0 flex-1 flex-col">
                                {/* Top Inline Comment + File Composer */}
                                {canEdit && (
                                    <form
                                        onSubmit={handlePostComment}
                                        className="shrink-0 border-b border-[var(--crm-border)] bg-[var(--crm-surface)] p-4"
                                    >
                                        <div className="relative">
                                            <textarea
                                                ref={commentInputRef}
                                                rows={2}
                                                value={commentBody}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    setCommentBody(val);
                                                    const pos =
                                                        e.target.selectionStart ??
                                                        val.length;
                                                    const before = val.slice(0, pos);
                                                    const m = before.match(
                                                        /(?:^|\s)@([a-zA-Z0-9_.-]*)$/,
                                                    );
                                                    if (m) {
                                                        setMentionQuery(m[1] ?? '');
                                                        setMentionStartIdx(
                                                            before.lastIndexOf('@'),
                                                        );
                                                    } else {
                                                        setMentionQuery(null);
                                                        setMentionStartIdx(-1);
                                                    }
                                                }}
                                                placeholder="Write a task comment, review note, or @mention a teammate..."
                                                className="w-full rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-3 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                            />

                                            {/* Floating @Mention Dropdown */}
                                            {mentionQuery !== null &&
                                                filteredMentions.length > 0 && (
                                                    <div className="absolute left-0 top-full z-30 mt-1 max-h-48 w-full max-w-xs overflow-y-auto rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1 shadow-xl">
                                                        {filteredMentions.map((m) => (
                                                            <button
                                                                key={m.id}
                                                                type="button"
                                                                onClick={() =>
                                                                    handleInsertMention(
                                                                        m.name,
                                                                    )
                                                                }
                                                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] hover:bg-[var(--crm-surface-muted)]"
                                                            >
                                                                <span
                                                                    className="flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold text-white"
                                                                    style={{
                                                                        backgroundColor:
                                                                            m.avatar_color ||
                                                                            '#102D84',
                                                                    }}
                                                                >
                                                                    {initials(m.name)}
                                                                </span>
                                                                <span className="font-semibold text-[var(--crm-text)]">
                                                                    {m.name}
                                                                </span>
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}
                                        </div>

                                        {commentFiles.length > 0 && (
                                            <div className="mt-2 flex flex-wrap gap-1.5">
                                                {commentFiles.map((f, idx) => (
                                                    <span
                                                        key={`${f.name}-${idx}`}
                                                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text)]"
                                                    >
                                                        <Paperclip className="h-3 w-3 text-[#102D84]" />
                                                        <span className="max-w-[160px] truncate">
                                                            {f.name}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setCommentFiles((prev) =>
                                                                    prev.filter(
                                                                        (_, i) => i !== idx,
                                                                    ),
                                                                )
                                                            }
                                                            className="text-[var(--crm-text-muted)] hover:text-rose-600"
                                                        >
                                                            ×
                                                        </button>
                                                    </span>
                                                ))}
                                            </div>
                                        )}

                                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <input
                                                    ref={commentFileInputRef}
                                                    type="file"
                                                    multiple
                                                    className="hidden"
                                                    onChange={(e) => {
                                                        if (e.target.files) {
                                                            setCommentFiles(
                                                                Array.from(e.target.files),
                                                            );
                                                        }
                                                    }}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        commentFileInputRef.current?.click()
                                                    }
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <Paperclip className="h-3.5 w-3.5 text-[#102D84]" />
                                                    Attach File
                                                </button>
                                                {members.slice(0, 3).map((m) => (
                                                    <button
                                                        key={m.id}
                                                        type="button"
                                                        onClick={() =>
                                                            handleInsertMention(m.name)
                                                        }
                                                        className="inline-flex items-center gap-0.5 rounded-full bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                    >
                                                        <AtSign className="h-2.5 w-2.5" />
                                                        {m.name.split(' ')[0]}
                                                    </button>
                                                ))}
                                            </div>

                                            <button
                                                type="submit"
                                                disabled={
                                                    postingComment ||
                                                    (!commentBody.trim() &&
                                                        commentFiles.length === 0)
                                                }
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#102D84] px-3.5 py-1.5 text-[12px] font-semibold text-white transition hover:bg-[#0B2060] disabled:opacity-50"
                                            >
                                                {postingComment ? (
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                ) : (
                                                    <Send className="h-3.5 w-3.5" />
                                                )}
                                                Post Comment
                                            </button>
                                        </div>
                                    </form>
                                )}

                                {/* Scrollable Comments & Review Notes Feed */}
                                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
                                    {comments.length === 0 && reviewHistory.length === 0 ? (
                                        <div className="rounded-xl border border-dashed border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/30 p-10 text-center">
                                            <MessageSquare className="mx-auto h-7 w-7 text-[var(--crm-text-muted)]/60" />
                                            <h4 className="mt-2 text-[13.5px] font-bold text-[var(--crm-text)]">
                                                No comments or review notes yet
                                            </h4>
                                            <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                                                Post updates, attach deliverable screenshots, or click <strong>Submit for Review</strong> when ready for sign-off.
                                            </p>
                                        </div>
                                    ) : (
                                        comments.map((c) => {
                                            const isReviewCard =
                                                c.body.startsWith('🔍') ||
                                                c.body.startsWith('✅') ||
                                                c.body.startsWith('↩️') ||
                                                c.body.startsWith('⛔');

                                            return (
                                                <div
                                                    key={c.id}
                                                    className={`rounded-xl border p-3.5 ${
                                                        isReviewCard
                                                            ? 'border-amber-500/35 bg-amber-500/8'
                                                            : 'border-[var(--crm-border)] bg-[var(--crm-surface)]'
                                                    }`}
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <div className="flex items-center gap-2">
                                                            <span
                                                                className="flex h-6 w-6 items-center justify-center rounded-full text-[9.5px] font-bold text-white"
                                                                style={{
                                                                    backgroundColor:
                                                                        c.author
                                                                            ?.avatar_color ||
                                                                        '#102D84',
                                                                }}
                                                            >
                                                                {initials(c.author?.name)}
                                                            </span>
                                                            <span className="text-[13px] font-bold text-[var(--crm-text)]">
                                                                {c.author?.name ??
                                                                    'Team Member'}
                                                            </span>
                                                            {isReviewCard && (
                                                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                                                    Stage &amp; Review Log
                                                                </span>
                                                            )}
                                                            <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                                {formatDateTime(
                                                                    c.created_at,
                                                                )}
                                                            </span>
                                                        </div>
                                                        {canEdit && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    void handleDeleteComment(
                                                                        c.id,
                                                                    )
                                                                }
                                                                className="rounded p-1 text-[var(--crm-text-muted)] hover:text-rose-600"
                                                                title="Delete comment"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                    </div>
                                                    <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-[var(--crm-text)]">
                                                        {c.body}
                                                    </p>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        ) : (
                            /* TAB 2: UPLOAD FILES & DELIVERABLES */
                            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
                                {canEdit && (
                                    <form
                                        onSubmit={handleUploadDeliverables}
                                        className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4"
                                    >
                                        <div
                                            onDragOver={(e) => {
                                                e.preventDefault();
                                                setDraggingDropzone(true);
                                            }}
                                            onDragLeave={() => setDraggingDropzone(false)}
                                            onDrop={(e) => {
                                                e.preventDefault();
                                                setDraggingDropzone(false);
                                                if (e.dataTransfer.files?.length) {
                                                    setUploadFilesList(
                                                        Array.from(e.dataTransfer.files),
                                                    );
                                                }
                                            }}
                                            onClick={() =>
                                                dropzoneInputRef.current?.click()
                                            }
                                            className={`cursor-pointer rounded-xl border-2 border-dashed p-5 text-center transition ${
                                                draggingDropzone
                                                    ? 'border-[#102D84] bg-[#EEF4FF]/60'
                                                    : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/35 hover:border-[#102D84]'
                                            }`}
                                        >
                                            <input
                                                ref={dropzoneInputRef}
                                                type="file"
                                                multiple
                                                className="hidden"
                                                onChange={(e) => {
                                                    if (e.target.files) {
                                                        setUploadFilesList(
                                                            Array.from(e.target.files),
                                                        );
                                                    }
                                                }}
                                            />
                                            <Upload className="mx-auto h-6 w-6 text-[#102D84]" />
                                            <div className="mt-1.5 text-[13px] font-bold text-[var(--crm-text)]">
                                                Click to select or drag &amp; drop task files here
                                            </div>
                                            <p className="mt-0.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                Upload deliverables, mockups, PDFs, spreadsheets, or review screenshots (up to 50MB per file)
                                            </p>
                                        </div>

                                        {uploadFilesList.length > 0 && (
                                            <div className="mt-3 space-y-2.5">
                                                <div className="flex flex-wrap gap-1.5">
                                                    {uploadFilesList.map((f, i) => (
                                                        <span
                                                            key={`${f.name}-${i}`}
                                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] px-2.5 py-1 text-[12px] font-medium"
                                                        >
                                                            <Paperclip className="h-3 w-3 text-[#102D84]" />
                                                            {f.name} ({formatBytes(f.size)})
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setUploadFilesList(
                                                                        (prev) =>
                                                                            prev.filter(
                                                                                (_, idx) =>
                                                                                    idx !==
                                                                                    i,
                                                                            ),
                                                                    )
                                                                }
                                                                className="text-[var(--crm-text-muted)] hover:text-rose-600"
                                                            >
                                                                ×
                                                            </button>
                                                        </span>
                                                    ))}
                                                </div>

                                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                                    <input
                                                        type="text"
                                                        value={uploadDescription}
                                                        onChange={(e) =>
                                                            setUploadDescription(
                                                                e.target.value,
                                                            )
                                                        }
                                                        placeholder="File label / version (e.g. Final v2 Mockup)..."
                                                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px]"
                                                    />
                                                    <input
                                                        type="text"
                                                        value={uploadComment}
                                                        onChange={(e) =>
                                                            setUploadComment(e.target.value)
                                                        }
                                                        placeholder="Optional comment for the team..."
                                                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px]"
                                                    />
                                                </div>

                                                <div className="flex items-center justify-between pt-1">
                                                    <label className="inline-flex items-center gap-2 text-[12px] font-medium text-[var(--crm-text)]">
                                                        <input
                                                            type="checkbox"
                                                            checked={uploadVisibleToClient}
                                                            onChange={(e) =>
                                                                setUploadVisibleToClient(
                                                                    e.target.checked,
                                                                )
                                                            }
                                                            className="h-3.5 w-3.5 rounded accent-[#102D84]"
                                                        />
                                                        Share in Client Portal
                                                    </label>

                                                    <button
                                                        type="submit"
                                                        disabled={uploadingFiles}
                                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#102D84] px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#0B2060] disabled:opacity-50"
                                                    >
                                                        {uploadingFiles ? (
                                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                        ) : (
                                                            <Upload className="h-3.5 w-3.5" />
                                                        )}
                                                        Upload {uploadFilesList.length}{' '}
                                                        File(s)
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </form>
                                )}

                                {/* Attached Files List */}
                                {files.length === 0 ? (
                                    <div className="rounded-xl border border-dashed border-[var(--crm-border)] p-8 text-center text-[13px] text-[var(--crm-text-muted)]">
                                        No files uploaded to this task yet.
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {files.map((file) => {
                                            const isImage = (
                                                file.mime_type ?? ''
                                            ).startsWith('image/');
                                            const FIcon = isImage
                                                ? ImageIcon
                                                : (file.mime_type ?? '').includes('pdf')
                                                  ? FileText
                                                  : FileIcon;

                                            return (
                                                <div
                                                    key={file.id}
                                                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3"
                                                >
                                                    <div className="flex min-w-0 items-center gap-3">
                                                        {isImage && file.preview_url ? (
                                                            <img
                                                                src={file.preview_url}
                                                                alt={file.original_name}
                                                                className="h-11 w-11 shrink-0 rounded-lg border border-[var(--crm-border)] object-cover"
                                                            />
                                                        ) : (
                                                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EEF4FF] text-[#102D84]">
                                                                <FIcon className="h-5 w-5" />
                                                            </span>
                                                        )}
                                                        <div className="min-w-0">
                                                            <div className="truncate text-[13px] font-bold text-[var(--crm-text)]">
                                                                {file.original_name}
                                                            </div>
                                                            <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                                {formatBytes(
                                                                    file.size_bytes,
                                                                )}{' '}
                                                                ·{' '}
                                                                {file.uploader?.name ??
                                                                    'Team'}{' '}
                                                                ·{' '}
                                                                {formatDateTime(
                                                                    file.created_at,
                                                                )}
                                                            </div>
                                                            {file.description && (
                                                                <div className="mt-0.5 text-[11.5px] text-[var(--crm-accent)]">
                                                                    {file.description}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <div className="flex shrink-0 items-center gap-1">
                                                        {file.preview_url && (
                                                            <a
                                                                href={file.preview_url}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="rounded-lg border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                                title="Preview file"
                                                            >
                                                                <ExternalLink className="h-3.5 w-3.5" />
                                                            </a>
                                                        )}
                                                        <a
                                                            href={
                                                                file.download_url ||
                                                                `/files/${file.id}/download`
                                                            }
                                                            className="rounded-lg border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:text-[#102D84]"
                                                            title="Download file"
                                                        >
                                                            <Download className="h-3.5 w-3.5" />
                                                        </a>
                                                        {canEdit && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    void handleDeleteFile(
                                                                        file.id,
                                                                    )
                                                                }
                                                                className="rounded-lg border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:text-rose-600"
                                                                title="Delete file"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </aside>
        </div>
    );
}
