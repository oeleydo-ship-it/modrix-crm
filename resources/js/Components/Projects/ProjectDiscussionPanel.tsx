import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    AtSign,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Circle,
    Copy,
    Edit2,
    Hash,
    HelpCircle,
    Loader2,
    MessageSquare,
    MoreHorizontal,
    Paperclip,
    Pin,
    Reply,
    Search,
    Send,
    Trash2,
    User as UserIcon,
    Users,
    X,
} from 'lucide-react';
import type { PageProps, User } from '@/types';

export type DiscussionCategory =
    | 'general'
    | 'update'
    | 'question'
    | 'blocker'
    | 'decision';

export interface ProjectTeamChannel {
    id: number;
    name: string;
    slug: string;
    type: string;
    description?: string | null;
    members_count?: number;
}

export interface ProjectDiscussionItem {
    id: number;
    topic?: string | null;
    category: DiscussionCategory;
    body: string;
    parent_id: number | null;
    pinned: boolean;
    resolved: boolean;
    edited?: boolean;
    mention_all_team: boolean;
    mentioned_users: Array<{ id: number; name: string }>;
    mentioned_teams: Array<{ id: number; name: string; slug: string }>;
    author: {
        id: number;
        name: string;
        email?: string;
        avatar_color?: string | null;
        title?: string | null;
    } | null;
    created_at: string | null;
    replies: ProjectDiscussionItem[];
}

interface ProjectDiscussionPanelProps {
    projectId: number;
    projectName: string;
    discussions: ProjectDiscussionItem[];
    onDiscussionsChange: (next: ProjectDiscussionItem[]) => void;
    members: User[];
    teamChannels: ProjectTeamChannel[];
    currentUserId?: number;
    canEdit: boolean;
    isAdmin: boolean;
}

interface MentionOption {
    key: string;
    kind: 'all_team' | 'channel' | 'member';
    insertToken: string;
    label: string;
    sublabel: string;
    id?: number;
    avatarColor?: string | null;
}

const CATEGORY_META: Record<
    DiscussionCategory,
    { label: string; badgeCls: string; icon: React.ComponentType<{ className?: string }> }
> = {
    general: {
        label: 'Discussion',
        badgeCls: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        icon: MessageSquare,
    },
    update: {
        label: 'Status Update',
        badgeCls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
        icon: CheckCircle2,
    },
    question: {
        label: 'Question',
        badgeCls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
        icon: HelpCircle,
    },
    blocker: {
        label: 'Blocker',
        badgeCls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
        icon: AlertCircle,
    },
    decision: {
        label: 'Decision',
        badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
        icon: Check,
    },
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

function formatDateTime(iso?: string | null): string {
    if (!iso) return 'Just now';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

function formatTimeOnly(iso?: string | null): string {
    if (!iso) return 'Just now';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
    });
}

function renderBodyWithMentions(
    text: string,
    members: User[],
    teamChannels: ProjectTeamChannel[],
): React.ReactNode {
    if (!text) return null;

    const memberNames = [...members]
        .map((m) => m.name.trim())
        .filter(Boolean)
        .sort((a, b) => b.length - a.length)
        .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

    const channelSlugs = teamChannels
        .map((c) => c.slug.trim())
        .filter(Boolean)
        .sort((a, b) => b.length - a.length)
        .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

    const alternatives = [
        '@(?:all-team|everyone|team)\\b',
        ...(channelSlugs.length > 0 ? [`@#(?:${channelSlugs.join('|')})\\b`] : ['@#\\w+']),
        ...(memberNames.length > 0 ? [`@(?:${memberNames.join('|')})`] : []),
    ];

    const pattern = new RegExp(`(${alternatives.join('|')})`, 'gi');
    const parts = text.split(pattern);

    return parts.map((part, idx) => {
        if (!part) return null;
        if (/^@(all-team|everyone|team)$/i.test(part)) {
            return (
                <span
                    key={idx}
                    className="inline-flex items-center gap-0.5 rounded bg-blue-50 px-1.5 py-0.5 font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                >
                    {part}
                </span>
            );
        }
        if (/^@#/.test(part)) {
            return (
                <span
                    key={idx}
                    className="inline-flex items-center rounded bg-indigo-50 px-1.5 py-0.5 font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                >
                    {part}
                </span>
            );
        }
        if (/^@/.test(part) && alternatives.length > 2) {
            return (
                <span
                    key={idx}
                    className="inline-flex items-center rounded bg-sky-50 px-1.5 py-0.5 font-semibold text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
                >
                    {part}
                </span>
            );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
}

export default function ProjectDiscussionPanel({
    projectId,
    projectName,
    discussions,
    onDiscussionsChange,
    members,
    teamChannels,
    currentUserId,
    canEdit,
    isAdmin,
}: ProjectDiscussionPanelProps) {
    const { auth } = usePage<PageProps>().props;
    const currentUser = auth.user;

    // Filter & search state
    const [filterTab, setFilterTab] = useState<
        'all' | 'unread' | 'mentions' | 'pinned' | 'qa_blockers'
    >('all');
    const [searchQuery, setSearchQuery] = useState('');

    // Track read discussion IDs per project & user in localStorage
    const readStorageKey = `modrix_disc_read_${projectId}_${currentUserId ?? 'guest'}`;
    const [readIds, setReadIds] = useState<number[]>(() => {
        if (typeof window === 'undefined') return [];
        try {
            const raw = window.localStorage.getItem(readStorageKey);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    });

    const markDiscussionRead = (id: number) => {
        setReadIds((prev) => {
            if (prev.includes(id)) return prev;
            const next = [...prev, id];
            try {
                window.localStorage.setItem(readStorageKey, JSON.stringify(next));
            } catch {
                // ignore storage errors
            }
            return next;
        });
    };

    const isDiscussionUnread = (d: ProjectDiscussionItem): boolean => {
        if (d.author?.id === currentUserId) return false;
        return !readIds.includes(d.id);
    };

    // Compact vs Expanded Composer state
    const [composerExpanded, setComposerExpanded] = useState(false);
    const [topic, setTopic] = useState('');
    const [category, setCategory] = useState<DiscussionCategory>('general');
    const [body, setBody] = useState('');
    const [notifyTeamChannel, setNotifyTeamChannel] = useState(true);
    const [posting, setPosting] = useState(false);
    const [composerError, setComposerError] = useState<string | null>(null);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [showAllMembers, setShowAllMembers] = useState(false);

    // Attachment support (uploads to /files for project)
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [pendingFile, setPendingFile] = useState<File | null>(null);

    // Explicit mention tracking
    const [mentionedUserIds, setMentionedUserIds] = useState<number[]>([]);
    const [mentionedTeamIds, setMentionedTeamIds] = useState<number[]>([]);
    const [mentionAllTeam, setMentionAllTeam] = useState(false);

    // @mention autocomplete state
    const [mentionQuery, setMentionQuery] = useState<string | null>(null);
    const [mentionTriggerIndex, setMentionTriggerIndex] = useState<number>(-1);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const compactInputRef = useRef<HTMLInputElement>(null);

    // Thread reply state
    const [expandedThreads, setExpandedThreads] = useState<Record<number, boolean>>({});
    const [replyingToId, setReplyingToId] = useState<number | null>(null);
    const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
    const [postingReplyId, setPostingReplyId] = useState<number | null>(null);
    const [replyMentionQuery, setReplyMentionQuery] = useState<string | null>(null);
    const [replyMentionStart, setReplyMentionStart] = useState<number>(-1);
    const [replyMentionTargetId, setReplyMentionTargetId] = useState<number | null>(null);

    // Edit & More Actions state
    const [openMenuId, setOpenMenuId] = useState<number | null>(null);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [editTopic, setEditTopic] = useState('');
    const [editBody, setEditBody] = useState('');
    const [savingEdit, setSavingEdit] = useState(false);

    const flashToast = (msg: string) => {
        setToastMsg(msg);
        setTimeout(() => {
            setToastMsg((cur) => (cur === msg ? null : cur));
        }, 3200);
    };

    // Close dropdown menu on outside click
    useEffect(() => {
        if (openMenuId === null) return;
        const handleOutside = () => setOpenMenuId(null);
        document.addEventListener('click', handleOutside);
        return () => document.removeEventListener('click', handleOutside);
    }, [openMenuId]);

    const allMentionOptions = useMemo<MentionOption[]>(() => {
        return [
            {
                key: 'all-team',
                kind: 'all_team',
                insertToken: '@all-team',
                label: '@all-team',
                sublabel: `Notify all ${members.length} team members`,
            },
            ...teamChannels.map((ch) => ({
                key: `channel-${ch.id}`,
                kind: 'channel' as const,
                insertToken: `@#${ch.slug}`,
                label: `#${ch.name}`,
                sublabel: `Channel (@#${ch.slug})`,
                id: ch.id,
            })),
            ...members.map((m) => ({
                key: `member-${m.id}`,
                kind: 'member' as const,
                insertToken: `@${m.name}`,
                label: m.name,
                sublabel: m.title || m.email || 'Team Member',
                id: m.id,
                avatarColor: m.avatar_color,
            })),
        ];
    }, [members, teamChannels]);

    const filteredMentionOptions = useMemo(() => {
        if (mentionQuery === null) return [];
        const q = mentionQuery.trim().toLowerCase();
        if (!q) return allMentionOptions.slice(0, 8);
        return allMentionOptions
            .filter(
                (o) =>
                    o.label.toLowerCase().includes(q) ||
                    o.insertToken.toLowerCase().includes(q) ||
                    o.sublabel.toLowerCase().includes(q),
            )
            .slice(0, 8);
    }, [allMentionOptions, mentionQuery]);

    const filteredReplyMentionOptions = useMemo(() => {
        if (replyMentionQuery === null) return [];
        const q = replyMentionQuery.trim().toLowerCase();
        if (!q) return allMentionOptions.slice(0, 6);
        return allMentionOptions
            .filter(
                (o) =>
                    o.label.toLowerCase().includes(q) ||
                    o.insertToken.toLowerCase().includes(q),
            )
            .slice(0, 6);
    }, [allMentionOptions, replyMentionQuery]);

    const detectMentionTrigger = (
        val: string,
        cursorPos: number,
        onMatch: (query: string | null, startIdx: number) => void,
    ) => {
        const beforeCursor = val.slice(0, cursorPos);
        const match = beforeCursor.match(/(?:^|\s)@([a-zA-Z0-9_#-]*)$/);
        if (match) {
            const atPos = beforeCursor.lastIndexOf('@');
            onMatch(match[1] ?? '', atPos);
        } else {
            onMatch(null, -1);
        }
    };

    const insertMentionIntoComposer = (opt: MentionOption) => {
        if (!composerExpanded) {
            setComposerExpanded(true);
        }
        let nextBody = body;
        if (mentionTriggerIndex >= 0 && mentionQuery !== null) {
            const before = body.slice(0, mentionTriggerIndex);
            const after = body.slice(mentionTriggerIndex + 1 + mentionQuery.length);
            nextBody = `${before}${opt.insertToken} ${after.replace(/^\s+/, '')}`;
        } else {
            const sep = body.length > 0 && !body.endsWith(' ') ? ' ' : '';
            nextBody = `${body}${sep}${opt.insertToken} `;
        }

        setBody(nextBody);
        setMentionQuery(null);
        setMentionTriggerIndex(-1);

        if (opt.kind === 'all_team') {
            setMentionAllTeam(true);
        } else if (opt.kind === 'channel' && opt.id) {
            setMentionedTeamIds((prev) =>
                prev.includes(opt.id!) ? prev : [...prev, opt.id!],
            );
        } else if (opt.kind === 'member' && opt.id) {
            setMentionedUserIds((prev) =>
                prev.includes(opt.id!) ? prev : [...prev, opt.id!],
            );
        }

        setTimeout(() => {
            textareaRef.current?.focus();
        }, 20);
    };

    const insertMentionIntoReply = (threadId: number, opt: MentionOption) => {
        const current = replyDrafts[threadId] ?? '';
        let next = current;
        if (replyMentionStart >= 0 && replyMentionQuery !== null) {
            const before = current.slice(0, replyMentionStart);
            const after = current.slice(replyMentionStart + 1 + replyMentionQuery.length);
            next = `${before}${opt.insertToken} ${after.replace(/^\s+/, '')}`;
        } else {
            const sep = current.length > 0 && !current.endsWith(' ') ? ' ' : '';
            next = `${current}${sep}${opt.insertToken} `;
        }
        setReplyDrafts((prev) => ({ ...prev, [threadId]: next }));
        setReplyMentionQuery(null);
        setReplyMentionStart(-1);
        setReplyMentionTargetId(null);
    };

    const handleSubmitDiscussion = async (e?: React.FormEvent) => {
        e?.preventDefault();
        if (!canEdit || !body.trim() || posting) return;

        setPosting(true);
        setComposerError(null);
        try {
            if (pendingFile) {
                const formData = new FormData();
                formData.append('attachable_type', 'project');
                formData.append('attachable_id', String(projectId));
                formData.append('file', pendingFile);
                await axios.post('/files', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
            }

            const finalBody = pendingFile
                ? `${body.trim()}\n\n📎 Attached: ${pendingFile.name}`
                : body.trim();

            const res = await axios.post<{
                discussions: ProjectDiscussionItem[];
                message: string;
            }>(`/projects/${projectId}/discussions`, {
                topic: topic.trim() || null,
                category,
                body: finalBody,
                mentioned_user_ids: mentionedUserIds,
                mentioned_team_ids: mentionedTeamIds,
                mention_all_team: mentionAllTeam,
                notify_team_channel: notifyTeamChannel,
            });
            onDiscussionsChange(res.data.discussions);
            setTopic('');
            setBody('');
            setCategory('general');
            setMentionedUserIds([]);
            setMentionedTeamIds([]);
            setMentionAllTeam(false);
            setPendingFile(null);
            setComposerExpanded(false);
            flashToast(res.data.message || 'Discussion posted.');
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setComposerError(
                    err.response?.data?.message || 'Could not post discussion. Please try again.',
                );
            } else {
                setComposerError('Could not post discussion.');
            }
        } finally {
            setPosting(false);
        }
    };

    const handleSubmitReply = async (e: React.FormEvent, parentId: number) => {
        e.preventDefault();
        const text = (replyDrafts[parentId] ?? '').trim();
        if (!canEdit || !text || postingReplyId === parentId) return;

        setPostingReplyId(parentId);
        try {
            const res = await axios.post<{
                discussions: ProjectDiscussionItem[];
                message: string;
            }>(`/projects/${projectId}/discussions`, {
                parent_id: parentId,
                body: text,
                notify_team_channel: true,
            });
            onDiscussionsChange(res.data.discussions);
            setReplyDrafts((prev) => ({ ...prev, [parentId]: '' }));
            setExpandedThreads((prev) => ({ ...prev, [parentId]: true }));
            setReplyingToId(null);
            setReplyMentionQuery(null);
            markDiscussionRead(parentId);
            flashToast(res.data.message || 'Reply posted.');
        } finally {
            setPostingReplyId(null);
        }
    };

    const handleToggleFlag = async (
        item: ProjectDiscussionItem,
        field: 'pinned' | 'resolved',
    ) => {
        if (!canEdit) return;
        const res = await axios.patch<{
            discussions: ProjectDiscussionItem[];
            message: string;
        }>(`/projects/${projectId}/discussions/${item.id}`, {
            [field]: !item[field],
        });
        onDiscussionsChange(res.data.discussions);
        markDiscussionRead(item.id);
        flashToast(
            field === 'pinned'
                ? !item.pinned
                    ? 'Discussion pinned.'
                    : 'Discussion unpinned.'
                : !item.resolved
                  ? 'Marked as resolved.'
                  : 'Reopened discussion.',
        );
    };

    const startEditing = (item: ProjectDiscussionItem) => {
        setEditingId(item.id);
        setEditTopic(item.topic ?? '');
        setEditBody(item.body);
        setOpenMenuId(null);
    };

    const handleSaveEdit = async (e: React.FormEvent, item: ProjectDiscussionItem) => {
        e.preventDefault();
        if (!editBody.trim() || savingEdit) return;
        setSavingEdit(true);
        try {
            const res = await axios.patch<{
                discussions: ProjectDiscussionItem[];
                message: string;
            }>(`/projects/${projectId}/discussions/${item.id}`, {
                topic: item.parent_id ? undefined : editTopic.trim() || null,
                body: editBody.trim(),
            });
            onDiscussionsChange(res.data.discussions);
            setEditingId(null);
            flashToast('Discussion updated.');
        } finally {
            setSavingEdit(false);
        }
    };

    const handleDelete = async (id: number) => {
        setOpenMenuId(null);
        const res = await axios.delete<{
            discussions: ProjectDiscussionItem[];
            message: string;
        }>(`/projects/${projectId}/discussions/${id}`);
        onDiscussionsChange(res.data.discussions);
        flashToast(res.data.message || 'Discussion deleted.');
    };

    const handleCopyLink = (id: number) => {
        setOpenMenuId(null);
        const url = `${window.location.origin}/projects/${projectId}?tab=discussion#discussion-${id}`;
        void navigator.clipboard?.writeText(url);
        flashToast('Discussion link copied.');
    };

    // Computed counts & metrics
    const unreadCount = useMemo(
        () => discussions.filter((d) => isDiscussionUnread(d)).length,
        [discussions, readIds, currentUserId],
    );

    const mentionsCount = useMemo(
        () =>
            discussions.filter(
                (d) =>
                    d.mention_all_team ||
                    d.mentioned_users.some((u) => u.id === currentUserId) ||
                    d.replies.some(
                        (r) =>
                            r.mention_all_team ||
                            r.mentioned_users.some((u) => u.id === currentUserId),
                    ),
            ).length,
        [discussions, currentUserId],
    );

    const pinnedCount = useMemo(
        () => discussions.filter((d) => d.pinned).length,
        [discussions],
    );

    const qaBlockersCount = useMemo(
        () =>
            discussions.filter(
                (d) => d.category === 'question' || d.category === 'blocker',
            ).length,
        [discussions],
    );

    const openQuestionsCount = useMemo(
        () =>
            discussions.filter(
                (d) => d.category === 'question' && !d.resolved,
            ).length,
        [discussions],
    );

    const unresolvedBlockersCount = useMemo(
        () =>
            discussions.filter(
                (d) => d.category === 'blocker' && !d.resolved,
            ).length,
        [discussions],
    );

    const pinnedDecisionsCount = useMemo(
        () =>
            discussions.filter(
                (d) => d.category === 'decision' && d.pinned,
            ).length,
        [discussions],
    );

    const filteredDiscussions = useMemo(() => {
        return discussions.filter((d) => {
            if (filterTab === 'unread' && !isDiscussionUnread(d)) return false;
            if (filterTab === 'pinned' && !d.pinned) return false;
            if (
                filterTab === 'qa_blockers' &&
                d.category !== 'question' &&
                d.category !== 'blocker'
            ) {
                return false;
            }
            if (filterTab === 'mentions') {
                const mentionedMe =
                    d.mention_all_team ||
                    d.mentioned_users.some((u) => u.id === currentUserId) ||
                    d.replies.some(
                        (r) =>
                            r.mention_all_team ||
                            r.mentioned_users.some((u) => u.id === currentUserId),
                    );
                if (!mentionedMe) return false;
            }
            if (searchQuery.trim() !== '') {
                const q = searchQuery.toLowerCase();
                const inMain =
                    (d.topic ?? '').toLowerCase().includes(q) ||
                    d.body.toLowerCase().includes(q) ||
                    (d.author?.name ?? '').toLowerCase().includes(q) ||
                    d.mentioned_users.some((u) => u.name.toLowerCase().includes(q)) ||
                    d.mentioned_teams.some((t) => t.name.toLowerCase().includes(q));
                const inReplies = d.replies.some(
                    (r) =>
                        r.body.toLowerCase().includes(q) ||
                        (r.author?.name ?? '').toLowerCase().includes(q) ||
                        r.mentioned_users.some((u) => u.name.toLowerCase().includes(q)),
                );
                if (!inMain && !inReplies) return false;
            }
            return true;
        });
    }, [discussions, filterTab, searchQuery, currentUserId, readIds]);

    const visibleMembers = showAllMembers ? members : members.slice(0, 4);

    return (
        <div className="space-y-4">
            {/* Toast Feedback */}
            {toastMsg && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-[12.5px] font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <span className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        {toastMsg}
                    </span>
                    <button
                        type="button"
                        onClick={() => setToastMsg(null)}
                        className="text-emerald-700 hover:opacity-75 dark:text-emerald-300"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            )}

            {/* Two-column layout: ~72% main column, ~28% right sidebar */}
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
                {/* ==================== LEFT MAIN DISCUSSION COLUMN (~72%) ==================== */}
                <div className="min-w-0 space-y-3 lg:col-span-8 xl:col-span-9">
                    {/* Header & Search */}
                    <div className="sm:polaris-card sm:p-4">
                        <div className="hidden flex-wrap items-center justify-between gap-3 sm:flex">
                            <div className="flex items-center gap-2">
                                <MessageSquare className="h-4 w-4 text-[var(--crm-primary)] dark:text-sky-400" />
                                <h2 className="text-[15px] font-bold text-[var(--crm-text)]">
                                    Project Discussion
                                </h2>
                                <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                                    Team workspace
                                </span>
                            </div>

                            <div className="relative w-64">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    type="search"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search discussions..."
                                    className="h-8 w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] pl-8 pr-3 text-[12.5px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                />
                            </div>
                        </div>

                        {/* Filter Tabs + Mobile Inline Search */}
                        <div className="flex flex-col gap-2 sm:mt-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="no-scrollbar flex w-full min-w-0 items-center gap-1.5 overflow-x-auto pb-0.5">
                                {(
                                    [
                                        { id: 'all', label: 'All', count: discussions.length },
                                        { id: 'unread', label: 'Unread', count: unreadCount },
                                        { id: 'mentions', label: 'Mentions', count: mentionsCount },
                                        { id: 'pinned', label: 'Pinned', count: pinnedCount },
                                        {
                                            id: 'qa_blockers',
                                            label: 'Questions & Blockers',
                                            count: qaBlockersCount,
                                        },
                                    ] as const
                                ).map((tab) => {
                                    const active = filterTab === tab.id;
                                    return (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() => setFilterTab(tab.id)}
                                            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition sm:rounded-lg sm:text-[12px] ${
                                                active
                                                    ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                    : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                                            }`}
                                        >
                                            <span>{tab.label}</span>
                                            <span
                                                className={`rounded-full px-1.5 py-0.2 text-[10.5px] font-bold tabular-nums ${
                                                    active
                                                        ? 'bg-white/20 text-white'
                                                        : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text)]'
                                                }`}
                                            >
                                                {tab.count}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="relative w-full sm:hidden">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    type="search"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search discussions..."
                                    className="h-8 w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] pl-8 pr-3 text-[12.5px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Compact / Expandable Discussion Composer */}
                    {canEdit && (
                        <div className="polaris-card p-3.5">
                            <input
                                ref={fileInputRef}
                                type="file"
                                className="hidden"
                                onChange={(e) => {
                                    const file = e.target.files?.[0] ?? null;
                                    if (file) {
                                        setPendingFile(file);
                                        setComposerExpanded(true);
                                    }
                                }}
                            />

                            {!composerExpanded ? (
                                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                    <div className="flex min-w-0 flex-1 items-center gap-2">
                                        <div
                                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                                            style={{
                                                backgroundColor:
                                                    currentUser?.avatar_color || '#D97706',
                                            }}
                                        >
                                            {initials(currentUser?.name)}
                                        </div>

                                        <input
                                            ref={compactInputRef}
                                            type="text"
                                            value={body}
                                            onFocus={() => {
                                                setComposerExpanded(true);
                                                setTimeout(() => textareaRef.current?.focus(), 20);
                                            }}
                                            onChange={(e) => {
                                                setBody(e.target.value);
                                                setComposerExpanded(true);
                                            }}
                                            placeholder="Start a discussion with your team..."
                                            className="h-9 min-w-0 flex-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                        />
                                    </div>

                                    <div className="flex items-center gap-2 pl-10 sm:pl-0">
                                        <select
                                            value={category}
                                            onChange={(e) =>
                                                setCategory(e.target.value as DiscussionCategory)
                                            }
                                            aria-label="Discussion type"
                                            className="h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-medium text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                        >
                                            <option value="general">Discussion</option>
                                            <option value="update">Status Update</option>
                                            <option value="question">Question</option>
                                            <option value="blocker">Blocker</option>
                                            <option value="decision">Decision</option>
                                        </select>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                setComposerExpanded(true);
                                                setMentionQuery('');
                                                setMentionTriggerIndex(-1);
                                                setTimeout(() => textareaRef.current?.focus(), 20);
                                            }}
                                            title="Mention team or member"
                                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                        >
                                            <AtSign className="h-4 w-4" />
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => fileInputRef.current?.click()}
                                            title="Attach file"
                                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                        >
                                            <Paperclip className="h-4 w-4" />
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (!body.trim()) {
                                                    setComposerExpanded(true);
                                                    setTimeout(() => textareaRef.current?.focus(), 20);
                                                } else {
                                                    void handleSubmitDiscussion();
                                                }
                                            }}
                                            disabled={posting}
                                            className="ml-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50 sm:ml-0"
                                        >
                                            <Send className="h-3.5 w-3.5" />
                                            Post
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <form onSubmit={handleSubmitDiscussion} className="space-y-3">
                                    <div className="flex items-start gap-2.5">
                                        <div
                                            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                                            style={{
                                                backgroundColor:
                                                    currentUser?.avatar_color || '#D97706',
                                            }}
                                        >
                                            {initials(currentUser?.name)}
                                        </div>

                                        <div className="min-w-0 flex-1 space-y-2">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <input
                                                    type="text"
                                                    value={topic}
                                                    onChange={(e) => setTopic(e.target.value)}
                                                    placeholder="Topic / subject (optional)..."
                                                    className="h-8 min-w-[180px] flex-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 text-[12.5px] font-medium text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                                />
                                                <select
                                                    value={category}
                                                    onChange={(e) =>
                                                        setCategory(
                                                            e.target.value as DiscussionCategory,
                                                        )
                                                    }
                                                    aria-label="Discussion type"
                                                    className="h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-medium text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                                >
                                                    <option value="general">Discussion</option>
                                                    <option value="update">Status Update</option>
                                                    <option value="question">Question</option>
                                                    <option value="blocker">Blocker</option>
                                                    <option value="decision">Decision</option>
                                                </select>
                                            </div>

                                            <div className="relative">
                                                <textarea
                                                    ref={textareaRef}
                                                    rows={3}
                                                    required
                                                    value={body}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        setBody(val);
                                                        detectMentionTrigger(
                                                            val,
                                                            e.target.selectionStart ?? val.length,
                                                            (q, idx) => {
                                                                setMentionQuery(q);
                                                                setMentionTriggerIndex(idx);
                                                            },
                                                        );
                                                    }}
                                                    placeholder="Write your message... Use @ to mention teammates, @#channel, or @all-team"
                                                    className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-2.5 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                                />

                                                {/* @mention Autocomplete Popover */}
                                                {mentionQuery !== null &&
                                                    filteredMentionOptions.length > 0 && (
                                                        <div className="absolute left-0 top-full z-30 mt-1 max-h-56 w-80 overflow-y-auto rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1 shadow-lg">
                                                            {filteredMentionOptions.map((opt) => (
                                                                <button
                                                                    key={opt.key}
                                                                    type="button"
                                                                    onClick={() =>
                                                                        insertMentionIntoComposer(
                                                                            opt,
                                                                        )
                                                                    }
                                                                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[12px] hover:bg-[var(--crm-surface-muted)]"
                                                                >
                                                                    {opt.kind === 'all_team' ? (
                                                                        <Users className="h-3.5 w-3.5 text-blue-600" />
                                                                    ) : opt.kind === 'channel' ? (
                                                                        <Hash className="h-3.5 w-3.5 text-indigo-600" />
                                                                    ) : (
                                                                        <span
                                                                            className="flex h-5 w-5 items-center justify-center rounded-full text-[9.5px] font-bold text-white"
                                                                            style={{
                                                                                backgroundColor:
                                                                                    opt.avatarColor ||
                                                                                    '#102D84',
                                                                            }}
                                                                        >
                                                                            {initials(opt.label)}
                                                                        </span>
                                                                    )}
                                                                    <div className="min-w-0 flex-1">
                                                                        <div className="truncate font-semibold text-[var(--crm-text)]">
                                                                            {opt.label}
                                                                        </div>
                                                                        <div className="truncate text-[10.5px] text-[var(--crm-text-muted)]">
                                                                            {opt.sublabel}
                                                                        </div>
                                                                    </div>
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                            </div>

                                            {pendingFile && (
                                                <div className="flex items-center justify-between rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-2.5 py-1.5 text-[12px]">
                                                    <span className="flex items-center gap-1.5 truncate text-[var(--crm-text)]">
                                                        <Paperclip className="h-3.5 w-3.5 text-blue-600" />
                                                        {pendingFile.name}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => setPendingFile(null)}
                                                        className="text-[var(--crm-text-muted)] hover:text-rose-600"
                                                    >
                                                        <X className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            )}

                                            {composerError && (
                                                <div className="text-[12px] font-medium text-rose-600">
                                                    {composerError}
                                                </div>
                                            )}

                                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setMentionQuery('');
                                                            setMentionTriggerIndex(-1);
                                                            textareaRef.current?.focus();
                                                        }}
                                                        className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--crm-border)] px-2 text-[11.5px] font-medium text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                    >
                                                        <AtSign className="h-3.5 w-3.5" />
                                                        Mention
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => fileInputRef.current?.click()}
                                                        className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--crm-border)] px-2 text-[11.5px] font-medium text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                    >
                                                        <Paperclip className="h-3.5 w-3.5" />
                                                        Attach
                                                    </button>
                                                    {teamChannels.length > 0 && (
                                                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                            <input
                                                                type="checkbox"
                                                                checked={notifyTeamChannel}
                                                                onChange={(e) =>
                                                                    setNotifyTeamChannel(
                                                                        e.target.checked,
                                                                    )
                                                                }
                                                                className="h-3.5 w-3.5 rounded border-[var(--crm-border-strong)]"
                                                            />
                                                            Cross-post to Team Chat
                                                        </label>
                                                    )}
                                                </div>

                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setComposerExpanded(false);
                                                            setComposerError(null);
                                                        }}
                                                        className="h-8 rounded-lg border border-[var(--crm-border)] px-3 text-[12px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                    >
                                                        Cancel
                                                    </button>
                                                    <button
                                                        type="submit"
                                                        disabled={posting || !body.trim()}
                                                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 text-[12px] font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
                                                    >
                                                        {posting ? (
                                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                        ) : (
                                                            <Send className="h-3.5 w-3.5" />
                                                        )}
                                                        Post to Discussion
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </form>
                            )}
                        </div>
                    )}

                    {/* Discussion Feed */}
                    <div className="polaris-card divide-y divide-[var(--crm-border)] overflow-hidden">
                        {filteredDiscussions.length === 0 ? (
                            <div className="p-10 text-center">
                                <MessageSquare className="mx-auto h-7 w-7 text-[var(--crm-text-muted)]" />
                                <h3 className="mt-2 text-[14px] font-semibold text-[var(--crm-text)]">
                                    No discussions found
                                </h3>
                                <p className="mt-1 text-[12.5px] text-[var(--crm-text-muted)]">
                                    {searchQuery || filterTab !== 'all'
                                        ? 'Try clearing your search or switching filter tabs.'
                                        : `Start the conversation for ${projectName} above.`}
                                </p>
                            </div>
                        ) : (
                            filteredDiscussions.map((item) => {
                                const catMeta =
                                    CATEGORY_META[item.category] ?? CATEGORY_META.general;
                                const CatIcon = catMeta.icon;
                                const canManageItem =
                                    canEdit &&
                                    (isAdmin || item.author?.id === currentUserId);
                                const hasReplies = item.replies.length > 0;
                                const isThreadOpen =
                                    expandedThreads[item.id] ??
                                    (hasReplies && replyingToId === null ? item.replies.length <= 2 : false);
                                const showNestedBox =
                                    isThreadOpen || replyingToId === item.id;
                                const isResolvable =
                                    item.category === 'question' ||
                                    item.category === 'blocker';

                                return (
                                    <div
                                        key={item.id}
                                        id={`discussion-${item.id}`}
                                        onClick={() => markDiscussionRead(item.id)}
                                        className="p-4 transition hover:bg-[var(--crm-surface-muted)]/20"
                                    >
                                        <div className="flex items-start gap-3">
                                            {/* Avatar */}
                                            <div
                                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11.5px] font-bold text-white"
                                                style={{
                                                    backgroundColor:
                                                        item.author?.avatar_color || '#D97706',
                                                }}
                                            >
                                                {initials(item.author?.name)}
                                            </div>

                                            <div className="min-w-0 flex-1">
                                                {/* Row 1: Author, Timestamp, Type Badge, Status & Menu */}
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                            {item.author?.name ?? 'Team Member'}
                                                        </span>
                                                        <span className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                            {formatDateTime(item.created_at)}
                                                        </span>
                                                        <span
                                                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${catMeta.badgeCls}`}
                                                        >
                                                            <CatIcon className="h-3 w-3" />
                                                            {catMeta.label}
                                                        </span>
                                                        {item.edited && (
                                                            <span className="text-[10.5px] italic text-[var(--crm-text-muted)]">
                                                                (edited)
                                                            </span>
                                                        )}
                                                    </div>

                                                    {/* Right Status + 3-dot Menu */}
                                                    <div className="flex shrink-0 items-center gap-1.5">
                                                        {item.resolved && (
                                                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                                                                <CheckCircle2 className="h-3 w-3" />
                                                                Resolved
                                                            </span>
                                                        )}
                                                        {item.pinned && (
                                                            <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
                                                                <Pin className="h-3 w-3" />
                                                                Pinned
                                                            </span>
                                                        )}

                                                        <div
                                                            className="relative"
                                                            onClick={(e) => e.stopPropagation()}
                                                        >
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setOpenMenuId((cur) =>
                                                                        cur === item.id
                                                                            ? null
                                                                            : item.id,
                                                                    )
                                                                }
                                                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                aria-label="Discussion actions"
                                                            >
                                                                <MoreHorizontal className="h-4 w-4" />
                                                            </button>

                                                            {openMenuId === item.id && (
                                                                <div className="absolute right-0 top-full z-20 mt-1 w-44 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1 shadow-lg">
                                                                    {canManageItem && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                startEditing(item)
                                                                            }
                                                                            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                                        >
                                                                            <Edit2 className="h-3.5 w-3.5" />
                                                                            Edit
                                                                        </button>
                                                                    )}
                                                                    {canEdit && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                setOpenMenuId(null);
                                                                                void handleToggleFlag(
                                                                                    item,
                                                                                    'pinned',
                                                                                );
                                                                            }}
                                                                            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                                        >
                                                                            <Pin className="h-3.5 w-3.5" />
                                                                            {item.pinned
                                                                                ? 'Unpin'
                                                                                : 'Pin'}
                                                                        </button>
                                                                    )}
                                                                    {canEdit && isResolvable && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                setOpenMenuId(null);
                                                                                void handleToggleFlag(
                                                                                    item,
                                                                                    'resolved',
                                                                                );
                                                                            }}
                                                                            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                                        >
                                                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                                                            {item.resolved
                                                                                ? 'Reopen'
                                                                                : 'Mark Resolved'}
                                                                        </button>
                                                                    )}
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            handleCopyLink(item.id)
                                                                        }
                                                                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                                    >
                                                                        <Copy className="h-3.5 w-3.5" />
                                                                        Copy Link
                                                                    </button>
                                                                    {canManageItem && (
                                                                        <>
                                                                            <div className="my-1 border-t border-[var(--crm-border)]" />
                                                                            <button
                                                                                type="button"
                                                                                onClick={() =>
                                                                                    void handleDelete(
                                                                                        item.id,
                                                                                    )
                                                                                }
                                                                                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                                                                            >
                                                                                <Trash2 className="h-3.5 w-3.5" />
                                                                                Delete
                                                                            </button>
                                                                        </>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Body or Inline Edit Form */}
                                                {editingId === item.id ? (
                                                    <form
                                                        onSubmit={(e) => handleSaveEdit(e, item)}
                                                        className="mt-2 space-y-2"
                                                    >
                                                        {!item.parent_id && (
                                                            <input
                                                                type="text"
                                                                value={editTopic}
                                                                onChange={(e) =>
                                                                    setEditTopic(e.target.value)
                                                                }
                                                                placeholder="Topic / subject (optional)"
                                                                className="h-8 w-full rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[12.5px] font-medium text-[var(--crm-text)]"
                                                            />
                                                        )}
                                                        <textarea
                                                            rows={3}
                                                            required
                                                            value={editBody}
                                                            onChange={(e) =>
                                                                setEditBody(e.target.value)
                                                            }
                                                            className="w-full rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-2 text-[13px] text-[var(--crm-text)]"
                                                        />
                                                        <div className="flex justify-end gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => setEditingId(null)}
                                                                className="h-7 rounded-md border border-[var(--crm-border)] px-2.5 text-[11.5px] font-medium text-[var(--crm-text-muted)]"
                                                            >
                                                                Cancel
                                                            </button>
                                                            <button
                                                                type="submit"
                                                                disabled={savingEdit}
                                                                className="h-7 rounded-md bg-[#2563EB] px-3 text-[11.5px] font-semibold text-white"
                                                            >
                                                                {savingEdit ? 'Saving...' : 'Save'}
                                                            </button>
                                                        </div>
                                                    </form>
                                                ) : (
                                                    <>
                                                        {item.topic && (
                                                            <div className="mt-1 text-[13.5px] font-bold text-[var(--crm-text)]">
                                                                {item.topic}
                                                            </div>
                                                        )}
                                                        <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-[var(--crm-text)]">
                                                            {renderBodyWithMentions(
                                                                item.body,
                                                                members,
                                                                teamChannels,
                                                            )}
                                                        </p>
                                                    </>
                                                )}

                                                {/* Inline Footer Actions */}
                                                <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[12px] text-[var(--crm-text-muted)]">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            if (hasReplies) {
                                                                setExpandedThreads((prev) => ({
                                                                    ...prev,
                                                                    [item.id]: !isThreadOpen,
                                                                }));
                                                            } else {
                                                                setReplyingToId((cur) =>
                                                                    cur === item.id
                                                                        ? null
                                                                        : item.id,
                                                                );
                                                            }
                                                        }}
                                                        className="inline-flex items-center gap-1 font-medium hover:text-[var(--crm-text)]"
                                                    >
                                                        <MessageSquare className="h-3.5 w-3.5" />
                                                        {hasReplies
                                                            ? `${item.replies.length} ${item.replies.length === 1 ? 'reply' : 'replies'}`
                                                            : 'Reply'}
                                                        {hasReplies && (
                                                            isThreadOpen ? (
                                                                <ChevronUp className="h-3 w-3" />
                                                            ) : (
                                                                <ChevronDown className="h-3 w-3" />
                                                            )
                                                        )}
                                                    </button>

                                                    {canEdit && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                void handleToggleFlag(item, 'pinned')
                                                            }
                                                            className="inline-flex items-center gap-1 font-medium hover:text-[var(--crm-text)]"
                                                        >
                                                            <Pin className="h-3.5 w-3.5" />
                                                            {item.pinned ? 'Unpin' : 'Pin'}
                                                        </button>
                                                    )}

                                                    {canEdit && isResolvable && !item.resolved && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                void handleToggleFlag(
                                                                    item,
                                                                    'resolved',
                                                                )
                                                            }
                                                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                                                        >
                                                            <Check className="h-3.5 w-3.5" />
                                                            {item.category === 'question'
                                                                ? 'Mark Answered'
                                                                : 'Mark Resolved'}
                                                        </button>
                                                    )}
                                                </div>

                                                {/* Nested Replies Container */}
                                                {showNestedBox && (
                                                    <div className="mt-3 space-y-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 p-3">
                                                        {item.replies.map((rep) => (
                                                            <div
                                                                key={rep.id}
                                                                className="flex items-start gap-2.5 border-l-2 border-[var(--crm-border-strong)] pl-3"
                                                            >
                                                                <div
                                                                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9.5px] font-bold text-white"
                                                                    style={{
                                                                        backgroundColor:
                                                                            rep.author
                                                                                ?.avatar_color ||
                                                                            '#D97706',
                                                                    }}
                                                                >
                                                                    {initials(rep.author?.name)}
                                                                </div>
                                                                <div className="min-w-0 flex-1">
                                                                    <div className="flex items-center justify-between gap-2">
                                                                        <div className="flex items-center gap-1.5">
                                                                            <span className="text-[12px] font-semibold text-[var(--crm-text)]">
                                                                                {rep.author?.name ??
                                                                                    'Member'}
                                                                            </span>
                                                                            <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                                                {formatTimeOnly(
                                                                                    rep.created_at,
                                                                                )}
                                                                            </span>
                                                                        </div>
                                                                        {canEdit &&
                                                                            (isAdmin ||
                                                                                rep.author?.id ===
                                                                                    currentUserId) && (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() =>
                                                                                        void handleDelete(
                                                                                            rep.id,
                                                                                        )
                                                                                    }
                                                                                    className="text-[var(--crm-text-muted)] hover:text-rose-600"
                                                                                    title="Delete reply"
                                                                                >
                                                                                    <Trash2 className="h-3 w-3" />
                                                                                </button>
                                                                            )}
                                                                    </div>
                                                                    <p className="mt-0.5 whitespace-pre-wrap text-[12.5px] text-[var(--crm-text)]">
                                                                        {renderBodyWithMentions(
                                                                            rep.body,
                                                                            members,
                                                                            teamChannels,
                                                                        )}
                                                                    </p>
                                                                </div>
                                                            </div>
                                                        ))}

                                                        {/* Inline Reply Input */}
                                                        {canEdit && (
                                                            <form
                                                                onSubmit={(e) =>
                                                                    handleSubmitReply(e, item.id)
                                                                }
                                                                className="relative flex items-center gap-2 pt-0.5"
                                                            >
                                                                <UserIcon className="h-4 w-4 shrink-0 text-[var(--crm-text-muted)]" />
                                                                <input
                                                                    type="text"
                                                                    required
                                                                    value={
                                                                        replyDrafts[item.id] ?? ''
                                                                    }
                                                                    onChange={(e) => {
                                                                        const val = e.target.value;
                                                                        setReplyDrafts((prev) => ({
                                                                            ...prev,
                                                                            [item.id]: val,
                                                                        }));
                                                                        setReplyMentionTargetId(
                                                                            item.id,
                                                                        );
                                                                        detectMentionTrigger(
                                                                            val,
                                                                            e.target
                                                                                .selectionStart ??
                                                                                val.length,
                                                                            (q, idx) => {
                                                                                setReplyMentionQuery(
                                                                                    q,
                                                                                );
                                                                                setReplyMentionStart(
                                                                                    idx,
                                                                                );
                                                                            },
                                                                        );
                                                                    }}
                                                                    placeholder="Write a reply..."
                                                                    className="h-8 min-w-0 flex-1 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 text-[12.5px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                                                                />
                                                                <button
                                                                    type="submit"
                                                                    disabled={
                                                                        postingReplyId ===
                                                                            item.id ||
                                                                        !(
                                                                            replyDrafts[item.id] ??
                                                                            ''
                                                                        ).trim()
                                                                    }
                                                                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#102D84] hover:bg-[var(--crm-surface)] disabled:opacity-40 dark:text-sky-400"
                                                                    aria-label="Send reply"
                                                                >
                                                                    {postingReplyId === item.id ? (
                                                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                                    ) : (
                                                                        <Send className="h-3.5 w-3.5" />
                                                                    )}
                                                                </button>

                                                                {replyMentionTargetId === item.id &&
                                                                    replyMentionQuery !== null &&
                                                                    filteredReplyMentionOptions.length >
                                                                        0 && (
                                                                        <div className="absolute bottom-full left-6 z-30 mb-1 max-h-44 w-64 overflow-y-auto rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-1 shadow-lg">
                                                                            {filteredReplyMentionOptions.map(
                                                                                (opt) => (
                                                                                    <button
                                                                                        key={
                                                                                            opt.key
                                                                                        }
                                                                                        type="button"
                                                                                        onClick={() =>
                                                                                            insertMentionIntoReply(
                                                                                                item.id,
                                                                                                opt,
                                                                                            )
                                                                                        }
                                                                                        className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11.5px] hover:bg-[var(--crm-surface-muted)]"
                                                                                    >
                                                                                        <span className="truncate font-semibold text-[var(--crm-text)]">
                                                                                            {
                                                                                                opt.label
                                                                                            }
                                                                                        </span>
                                                                                    </button>
                                                                                ),
                                                                            )}
                                                                        </div>
                                                                    )}
                                                            </form>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* ==================== RIGHT SIDEBAR (~28%) ==================== */}
                <aside className="space-y-4 lg:sticky lg:top-4 lg:col-span-4 xl:col-span-3">
                    {/* A. Team Mentions */}
                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between">
                            <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--crm-text)]">
                                <AtSign className="h-4 w-4 text-[var(--crm-primary)] dark:text-sky-400" />
                                Team Mentions
                            </h3>
                            <Link
                                href="/collaboration"
                                className="text-[11.5px] font-semibold text-blue-700 hover:underline dark:text-sky-400"
                            >
                                Open
                            </Link>
                        </div>

                        <div className="mt-3 space-y-2.5">
                            <button
                                type="button"
                                disabled={!canEdit}
                                onClick={() =>
                                    insertMentionIntoComposer({
                                        key: 'all-team',
                                        kind: 'all_team',
                                        insertToken: '@all-team',
                                        label: '@all-team',
                                        sublabel: 'Entire project & workspace team',
                                    })
                                }
                                className="block w-full rounded-md p-1.5 text-left transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                            >
                                <div className="text-[12.5px] font-semibold text-blue-700 dark:text-sky-400">
                                    @all-team
                                </div>
                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                    Entire project &amp; workspace team
                                </div>
                            </button>

                            {teamChannels.slice(0, 3).map((ch) => (
                                <button
                                    key={ch.id}
                                    type="button"
                                    disabled={!canEdit}
                                    onClick={() =>
                                        insertMentionIntoComposer({
                                            key: `channel-${ch.id}`,
                                            kind: 'channel',
                                            insertToken: `@#${ch.slug}`,
                                            label: `#${ch.name}`,
                                            sublabel: ch.description || `${ch.name} channel`,
                                            id: ch.id,
                                        })
                                    }
                                    className="block w-full rounded-md p-1.5 text-left transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                >
                                    <div className="flex items-center gap-1 text-[12.5px] font-semibold text-[var(--crm-text)]">
                                        <Hash className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                        {ch.slug}
                                    </div>
                                    <div className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                        {ch.description || `${ch.name} channel`}
                                    </div>
                                </button>
                            ))}

                            <button
                                type="button"
                                disabled={!canEdit}
                                onClick={() =>
                                    insertMentionIntoComposer({
                                        key: 'all-team',
                                        kind: 'all_team',
                                        insertToken: '@all-team',
                                        label: '@all-team',
                                        sublabel: 'Entire project & workspace team',
                                    })
                                }
                                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[12px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                            >
                                <Users className="h-3.5 w-3.5" />
                                Mention Team
                            </button>
                        </div>
                    </div>

                    {/* B. Project Members */}
                    <div className="polaris-card p-4">
                        <div className="flex items-center justify-between">
                            <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--crm-text)]">
                                <Users className="h-4 w-4 text-[var(--crm-primary)] dark:text-sky-400" />
                                Project Members
                            </h3>
                            {members.length > 4 && (
                                <button
                                    type="button"
                                    onClick={() => setShowAllMembers((v) => !v)}
                                    className="text-[11.5px] font-semibold text-blue-700 hover:underline dark:text-sky-400"
                                >
                                    {showAllMembers ? 'Show Less' : 'View All →'}
                                </button>
                            )}
                        </div>

                        <div className="mt-3 space-y-2.5">
                            {visibleMembers.map((m) => (
                                <div
                                    key={m.id}
                                    className="flex items-center justify-between gap-2"
                                >
                                    <div className="flex min-w-0 items-center gap-2.5">
                                        <div
                                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                                            style={{
                                                backgroundColor:
                                                    m.avatar_color || '#102D84',
                                            }}
                                        >
                                            {initials(m.name)}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="truncate text-[12.5px] font-semibold text-[var(--crm-text)]">
                                                {m.name}
                                            </div>
                                            <div className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                                {m.title || 'Project Member'}
                                            </div>
                                        </div>
                                    </div>

                                    {canEdit && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                insertMentionIntoComposer({
                                                    key: `member-${m.id}`,
                                                    kind: 'member',
                                                    insertToken: `@${m.name}`,
                                                    label: m.name,
                                                    sublabel: m.title || 'Member',
                                                    id: m.id,
                                                    avatarColor: m.avatar_color,
                                                })
                                            }
                                            className="shrink-0 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            Mention
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* C. Discussion Summary */}
                    <div className="polaris-card p-4">
                        <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--crm-text)]">
                            <MessageSquare className="h-4 w-4 text-[var(--crm-primary)] dark:text-sky-400" />
                            Discussion Summary
                        </h3>

                        <dl className="mt-3 space-y-2.5 text-[12.5px]">
                            <div className="flex items-center justify-between">
                                <dt className="flex items-center gap-2 text-[var(--crm-text-muted)]">
                                    <MessageSquare className="h-3.5 w-3.5 text-slate-400" />
                                    Total Discussions
                                </dt>
                                <dd className="font-bold tabular-nums text-[var(--crm-text)]">
                                    {discussions.length}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between">
                                <dt className="flex items-center gap-2 text-[var(--crm-text-muted)]">
                                    <Circle className="h-3.5 w-3.5 text-blue-500" />
                                    Unread Discussions
                                </dt>
                                <dd className="font-bold tabular-nums text-[var(--crm-text)]">
                                    {unreadCount}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between">
                                <dt className="flex items-center gap-2 text-[var(--crm-text-muted)]">
                                    <HelpCircle className="h-3.5 w-3.5 text-amber-500" />
                                    Open Questions
                                </dt>
                                <dd className="font-bold tabular-nums text-[var(--crm-text)]">
                                    {openQuestionsCount}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between">
                                <dt className="flex items-center gap-2 text-[var(--crm-text-muted)]">
                                    <AlertCircle className="h-3.5 w-3.5 text-rose-500" />
                                    Unresolved Blockers
                                </dt>
                                <dd className="font-bold tabular-nums text-[var(--crm-text)]">
                                    {unresolvedBlockersCount}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between">
                                <dt className="flex items-center gap-2 text-[var(--crm-text-muted)]">
                                    <Pin className="h-3.5 w-3.5 text-blue-600" />
                                    Pinned Decisions
                                </dt>
                                <dd className="font-bold tabular-nums text-[var(--crm-text)]">
                                    {pinnedDecisionsCount}
                                </dd>
                            </div>
                        </dl>
                    </div>
                </aside>
            </div>
        </div>
    );
}
