import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    ArrowRightLeft,
    Bot,
    Briefcase,
    Building2,
    Check,
    CheckCheck,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Clock,
    ExternalLink,
    FileText,
    Globe,
    Headphones,
    Lock,
    Mail,
    MessageSquare,
    Monitor,
    MoreVertical,
    PanelRightClose,
    PanelRightOpen,
    Paperclip,
    Phone,
    Plus,
    RefreshCw,
    Reply,
    RotateCcw,
    Search,
    Send,
    Smile,
    Sparkles,
    UserCheck,
    UserPlus,
    Video,
    X,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import { formatDuration } from '@/Components/LiveChat/LiveChatNav';
import { getEchoInstance, type EchoClientConfig } from '@/lib/echo';
import type {
    LiveChatCannedResponse,
    LiveChatConversationDetail,
    LiveChatConversationStatus,
    LiveChatConversationSummary,
    LiveChatMessageItem,
    LiveChatPriority,
} from '@/types/livechat';

interface ConversationsProps {
    conversations: LiveChatConversationSummary[];
    counts: Record<string, number>;
    activeDetail: LiveChatConversationDetail | null;
    agents: Array<{
        id: number;
        name: string;
        email: string;
        avatar_color: string;
        presence_status: 'online' | 'away' | 'offline';
        active_chats_count: number;
        max_concurrent_chats: number;
    }>;
    departments: Array<{ id: number; name: string }>;
    websites: Array<{ id: number; name: string; domain: string }>;
    cannedResponses: LiveChatCannedResponse[];
    companies: Array<{ id: number; name: string }>;
    projects: Array<{ id: number; name: string }>;
    currentUserId?: number;
    myPresence?: { status: 'online' | 'away' | 'offline' } | null;
    filters: {
        bucket: string;
        search: string;
        website_id: number | null;
        department_id: number | null;
        agent_id: number | null;
    };
    echoConfig?: EchoClientConfig | null;
}

const BUCKETS = [
    { id: 'all', label: 'All' },
    { id: 'unassigned', label: 'Unassigned' },
    { id: 'mine', label: 'Mine' },
    { id: 'open', label: 'Open' },
    { id: 'pending', label: 'Pending' },
    { id: 'resolved', label: 'Resolved' },
    { id: 'snoozed', label: 'Snoozed' },
];

const PRIORITY_COLORS: Record<LiveChatPriority, string> = {
    low: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    normal: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    high: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
    urgent: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
};

const STATUS_COLORS: Record<LiveChatConversationStatus, string> = {
    new: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
    open: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    waiting: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    pending: 'bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300',
    snoozed: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    resolved: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    closed: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
};

function formatDisplayUrl(raw?: string | null): string {
    if (!raw) return '';
    try {
        if (raw.startsWith('file://')) {
            const parts = decodeURIComponent(raw).split(/[/\\]+/).filter(Boolean);
            return parts.slice(-2).join('/') || raw;
        }
        const parsed = new URL(raw);
        const path = parsed.pathname === '/' ? '' : parsed.pathname;
        return `${parsed.host}${path}`;
    } catch {
        return raw;
    }
}

function dedupeDisplayName(raw?: string | null): string {
    const trimmed = (raw || '').trim().replace(/\s+/g, ' ');
    if (!trimmed) return 'Visitor';
    const parts = trimmed.split(' ');
    if (parts.length >= 2 && parts.length % 2 === 0) {
        const half = parts.length / 2;
        const firstHalf = parts.slice(0, half).join(' ');
        const secondHalf = parts.slice(half).join(' ');
        if (firstHalf.toLowerCase() === secondHalf.toLowerCase()) {
            return firstHalf;
        }
    }
    return trimmed;
}

function renderInlineLinks(text: string): React.ReactNode {
    const parts = text.split(/(https?:\/\/[^\s<]+)/g);
    return parts.map((part, idx) => {
        if (!/^https?:\/\//i.test(part)) {
            return <React.Fragment key={idx}>{part}</React.Fragment>;
        }
        const match = part.match(/^(https?:\/\/[^\s<]+?)([.,;:!?)\]]*)$/);
        const url = match ? match[1] : part;
        const trailing = match ? match[2] : '';
        return (
            <React.Fragment key={idx}>
                <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="break-all underline decoration-current/70 underline-offset-2 transition hover:opacity-80"
                >
                    {url}
                </a>
                {trailing}
            </React.Fragment>
        );
    });
}

function renderInlineMessageBold(text: string): React.ReactNode {
    const segments = text.split(/(\*\*[^*]+\*\*)/g);
    return segments.map((seg, idx) => {
        if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
            return (
                <strong key={idx} className="font-semibold">
                    {renderInlineLinks(seg.slice(2, -2))}
                </strong>
            );
        }
        return <React.Fragment key={idx}>{renderInlineLinks(seg)}</React.Fragment>;
    });
}

function renderFormattedMessageBody(raw: string): React.ReactNode {
    const lines = raw.split(/\r?\n/);
    return (
        <div className="space-y-1 [overflow-wrap:anywhere]">
            {lines.map((line, idx) => {
                if (line.trim() === '') {
                    return <div key={idx} className="h-1.5" />;
                }
                const bulletMatch = line.match(/^\s*[-*•]\s+(.*)$/);
                if (bulletMatch) {
                    return (
                        <div key={idx} className="flex items-start gap-1.5 pl-1">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-70" />
                            <span>{renderInlineMessageBold(bulletMatch[1])}</span>
                        </div>
                    );
                }
                return <div key={idx}>{renderInlineMessageBold(line)}</div>;
            })}
        </div>
    );
}

function renderInlineBold(text: string): React.ReactNode {
    const segments = text.split(/(\*\*[^*]+\*\*)/g);
    return segments.map((seg, idx) => {
        if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
            return (
                <strong key={idx} className="font-semibold text-indigo-950 dark:text-indigo-100">
                    {seg.slice(2, -2)}
                </strong>
            );
        }
        return <React.Fragment key={idx}>{seg}</React.Fragment>;
    });
}

function renderFormattedAiSummary(raw: string): React.ReactNode {
    const lines = raw
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

    return (
        <ul className="space-y-1">
            {lines.map((line, idx) => {
                const isBullet = /^[-*•]\s+/.test(line);
                const clean = isBullet ? line.replace(/^[-*•]\s+/, '') : line;
                return (
                    <li key={idx} className="flex items-start gap-2 text-[11.5px] leading-relaxed">
                        {isBullet && (
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500 dark:bg-indigo-400" />
                        )}
                        <span>{renderInlineBold(clean)}</span>
                    </li>
                );
            })}
        </ul>
    );
}

export default function LiveChatConversations({
    conversations: initialConversations,
    counts,
    activeDetail: initialDetail,
    agents,
    departments,
    websites,
    cannedResponses,
    companies,
    projects,
    currentUserId: propCurrentUserId,
    myPresence,
    filters,
    echoConfig,
}: ConversationsProps) {
    const { currentOrg, auth } = usePage().props as {
        currentOrg?: { id: number } | null;
        auth?: { user?: { id: number; name: string } | null };
    };
    const myUserId = propCurrentUserId ?? auth?.user?.id ?? null;

    const [convList, setConvList] = useState(initialConversations);
    const [detail, setDetail] = useState<LiveChatConversationDetail | null>(initialDetail);
    const [search, setSearch] = useState(filters.search || '');
    const [rightOpen, setRightOpen] = useState(true);
    const [summaryExpanded, setSummaryExpanded] = useState(true);
    const [composerMode, setComposerMode] = useState<'reply' | 'note'>('reply');
    const [body, setBody] = useState('');
    const [replyTo, setReplyTo] = useState<LiveChatMessageItem | null>(null);
    const [selectedCannedId, setSelectedCannedId] = useState<number | null>(null);
    const [cannedOpen, setCannedOpen] = useState(false);
    const [emojiOpen, setEmojiOpen] = useState(false);
    const [files, setFiles] = useState<File[]>([]);
    const [sending, setSending] = useState(false);
    const [claiming, setClaiming] = useState(false);
    const [sendError, setSendError] = useState<string | null>(null);
    const [suggestingAi, setSuggestingAi] = useState(false);
    const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
    const [presence, setPresence] = useState<'online' | 'away' | 'offline'>(
        myPresence?.status ?? 'online',
    );

    // Modals for Transfer, CRM Conversion, Deal, Task
    const [transferModalOpen, setTransferModalOpen] = useState(false);
    const [transferAgentId, setTransferAgentId] = useState<string>('');
    const [transferDeptId, setTransferDeptId] = useState<string>('');
    const [crmModal, setCrmModal] = useState<
        null | 'convert_contact' | 'convert_lead' | 'create_deal' | 'create_task'
    >(null);
    const [crmName, setCrmName] = useState('');
    const [crmEmail, setCrmEmail] = useState('');
    const [crmPhone, setCrmPhone] = useState('');
    const [crmCompanyId, setCrmCompanyId] = useState('');
    const [dealTitle, setDealTitle] = useState('');
    const [dealValue, setDealValue] = useState('');
    const [taskTitle, setTaskTitle] = useState('');
    const [taskDueDate, setTaskDueDate] = useState('');
    const [taskProjectId, setTaskProjectId] = useState('');

    // Online Video Meeting (Zoom, Google Meet, Microsoft Teams) modal state
    const [meetingModalOpen, setMeetingModalOpen] = useState(false);
    const [meetingProvider, setMeetingProvider] = useState<'zoom' | 'google_meet' | 'microsoft_teams'>('zoom');
    const [meetingMode, setMeetingMode] = useState<'instant' | 'schedule'>('instant');
    const [meetingTitle, setMeetingTitle] = useState('');
    const [meetingStartsAt, setMeetingStartsAt] = useState('');
    const [meetingDuration, setMeetingDuration] = useState(30);
    const [meetingSendToChat, setMeetingSendToChat] = useState(true);
    const [schedulingMeeting, setSchedulingMeeting] = useState(false);

    const scrollRef = useRef<HTMLDivElement | null>(null);
    const isNearBottomRef = useRef<boolean>(true);
    const prevConvIdRef = useRef<number | null>(initialDetail?.summary.id ?? null);
    const [showJumpLatest, setShowJumpLatest] = useState(false);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const actionsMenuRef = useRef<HTMLDivElement | null>(null);
    const typingTimerRef = useRef<number | null>(null);

    const scrollToLatest = (behavior: ScrollBehavior = 'auto') => {
        const el = scrollRef.current;
        if (!el) return;
        el.scrollTo({ top: el.scrollHeight, behavior });
        isNearBottomRef.current = true;
        setShowJumpLatest(false);
    };

    const handleMessageScroll = () => {
        const el = scrollRef.current;
        if (!el) return;
        const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
        const nearBottom = distanceFromBottom <= 80;
        isNearBottomRef.current = nearBottom;
        setShowJumpLatest(!nearBottom);
    };

    useEffect(() => {
        setConvList(initialConversations);
    }, [initialConversations]);

    useEffect(() => {
        setDetail(initialDetail);
    }, [initialDetail]);

    useEffect(() => {
        setPresence(myPresence?.status ?? 'online');
    }, [myPresence?.status]);

    useEffect(() => {
        const currentId = detail?.summary.id ?? null;
        const switchedConversation = currentId !== prevConvIdRef.current;
        prevConvIdRef.current = currentId;

        if (switchedConversation || isNearBottomRef.current) {
            requestAnimationFrame(() => {
                scrollToLatest(switchedConversation ? 'auto' : 'smooth');
            });
        }
    }, [detail?.messages.length, detail?.summary.id]);

    useEffect(() => {
        const onDocClick = (e: MouseEvent) => {
            if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target as Node)) {
                setActionsMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, []);

    // Real-time Echo + Fallback Refresh
    useEffect(() => {
        const activeId = detail?.summary.id;
        if (currentOrg?.id && echoConfig?.enabled) {
            const echo = getEchoInstance(echoConfig);
            if (echo) {
                const ch = echo.private(`chat.org.${currentOrg.id}.livechat`);
                ch.listen(
                    '.livechat.event',
                    (ev: { type: string; payload: Record<string, any> }) => {
                        if (ev.payload?.conversation) {
                            const updated = ev.payload.conversation as LiveChatConversationSummary;
                            setConvList((prev) => {
                                const exists = prev.some((c) => c.id === updated.id);
                                return exists
                                    ? prev.map((c) => (c.id === updated.id ? updated : c))
                                    : [updated, ...prev];
                            });
                        }
                        if (
                            ev.type === 'message.created' &&
                            ev.payload?.conversation_id === activeId &&
                            ev.payload?.message
                        ) {
                            const incoming = ev.payload.message as LiveChatMessageItem;
                            setDetail((prev) => {
                                if (!prev) return prev;
                                const nextMsgs = prev.messages.some((m) => m.id === incoming.id)
                                    ? prev.messages.map((m) => (m.id === incoming.id ? incoming : m))
                                    : [...prev.messages, incoming];
                                return {
                                    ...prev,
                                    visitor_typing: false,
                                    messages: [...nextMsgs].sort((a, b) => a.id - b.id),
                                };
                            });
                        } else if (
                            ev.type === 'typing' &&
                            ev.payload?.conversation_id === activeId
                        ) {
                            setDetail((prev) =>
                                prev
                                    ? { ...prev, visitor_typing: Boolean(ev.payload.typing) }
                                    : prev,
                            );
                        }
                    },
                );
                return () => {
                    echo.leave(`chat.org.${currentOrg.id}.livechat`);
                };
            }
        }

        // Fallback lightweight sync every 6s when Echo is disabled
        const timer = window.setInterval(() => {
            if (activeId) {
                axios
                    .get(`/livechat/conversations/${activeId}/detail`)
                    .then((res) => {
                        if (res.data?.ok && res.data.detail) {
                            setDetail(res.data.detail);
                        }
                    })
                    .catch(() => {});
            }
        }, 6000);
        return () => window.clearInterval(timer);
    }, [currentOrg?.id, echoConfig, detail?.summary.id]);

    const applyFilter = (patch: Partial<ConversationsProps['filters']>) => {
        const next = { ...filters, ...patch };
        router.get(
            '/livechat/conversations',
            {
                bucket: next.bucket !== 'all' ? next.bucket : undefined,
                search: next.search || undefined,
                website_id: next.website_id || undefined,
                department_id: next.department_id || undefined,
                agent_id: next.agent_id || undefined,
                conversation: detail?.summary.id || undefined,
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    const hasSecondaryFilters = Boolean(
        filters.search || filters.website_id || filters.department_id || filters.agent_id,
    );

    const changePresence = (next: 'online' | 'away' | 'offline') => {
        setPresence(next);
        router.post(
            '/livechat/presence',
            { status: next },
            { preserveScroll: true, preserveState: true },
        );
    };

    const selectConversation = (id: number) => {
        setSendError(null);
        axios.get(`/livechat/conversations/${id}/detail`).then((res) => {
            if (res.data?.ok) {
                setDetail(res.data.detail);
                setConvList((prev) =>
                    prev.map((c) => (c.id === id ? { ...c, unread_for_agents: 0 } : c)),
                );
            }
        });
    };

    const isAiActive = Boolean(detail?.summary.ai_active);
    const assignedAgentId = detail?.summary.assigned_agent_id ?? null;
    const assignedAgentName = detail?.summary.assigned_agent?.name || 'another agent';
    const isUnassigned = !assignedAgentId;
    const isAssignedToMe = Boolean(myUserId && assignedAgentId === myUserId);
    const isAssignedToOther = Boolean(
        assignedAgentId && (!myUserId || assignedAgentId !== myUserId),
    );
    const canSendMessage = Boolean(detail && isAssignedToMe && !isAiActive);

    const handleClaimOrTakeOver = async (action: 'assign_me' | 'take_over') => {
        if (!detail || claiming) return;
        setClaiming(true);
        setSendError(null);
        try {
            const res = await axios.post(
                `/livechat/conversations/${detail.summary.id}/assign`,
                { action },
                { headers: { Accept: 'application/json' } },
            );
            if (res.data?.ok) {
                if (res.data.detail) {
                    setDetail(res.data.detail);
                }
                if (res.data.conversation) {
                    const updated = res.data.conversation as LiveChatConversationSummary;
                    setConvList((prev) =>
                        prev.map((c) => (c.id === updated.id ? updated : c)),
                    );
                }
            }
        } catch (err: any) {
            setSendError(
                err?.response?.data?.error ||
                    err?.response?.data?.message ||
                    'Could not assign or take over this conversation.',
            );
        } finally {
            setClaiming(false);
        }
    };

    const matchingCanned = useMemo(() => {
        if (!body.startsWith('/')) return [];
        const q = body.slice(1).toLowerCase();
        return cannedResponses.filter(
            (c) =>
                c.shortcut.toLowerCase().includes(q) ||
                c.title.toLowerCase().includes(q),
        );
    }, [body, cannedResponses]);

    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!detail || sending || !canSendMessage || (!body.trim() && files.length === 0)) return;
        setSending(true);
        setSendError(null);

        const fd = new FormData();
        fd.append('body', body);
        fd.append('is_internal_note', composerMode === 'note' ? '1' : '0');
        if (replyTo) fd.append('reply_to_id', String(replyTo.id));
        if (selectedCannedId) fd.append('canned_response_id', String(selectedCannedId));
        files.forEach((f) => fd.append('attachments[]', f));

        try {
            const res = await axios.post(
                `/livechat/conversations/${detail.summary.id}/messages`,
                fd,
                { headers: { Accept: 'application/json' } },
            );
            if (res.data?.ok && res.data.message) {
                const msg = res.data.message as LiveChatMessageItem;
                setDetail((prev) =>
                    prev
                        ? {
                              ...prev,
                              messages: (prev.messages.some((m) => m.id === msg.id)
                                  ? prev.messages
                                  : [...prev.messages, msg]
                              ).sort((a, b) => a.id - b.id),
                          }
                        : prev,
                );
                setBody('');
                setFiles([]);
                setReplyTo(null);
                setSelectedCannedId(null);
                setEmojiOpen(false);
                isNearBottomRef.current = true;
                requestAnimationFrame(() => scrollToLatest('smooth'));
            }
        } catch (err: any) {
            const msg =
                err?.response?.data?.error ||
                err?.response?.data?.message ||
                'Unable to send message.';
            setSendError(msg);
            // Refresh detail in case another agent or AI changed ownership
            axios
                .get(`/livechat/conversations/${detail.summary.id}/detail`)
                .then((r) => {
                    if (r.data?.ok && r.data.detail) setDetail(r.data.detail);
                })
                .catch(() => {});
        } finally {
            setSending(false);
        }
    };

    const handleTyping = (val: string) => {
        setBody(val);
        if (!detail || !canSendMessage || composerMode === 'note') return;
        if (!typingTimerRef.current) {
            axios
                .post(`/livechat/conversations/${detail.summary.id}/typing`, {
                    typing: true,
                })
                .catch(() => {});
            typingTimerRef.current = window.setTimeout(() => {
                typingTimerRef.current = null;
            }, 3000);
        }
    };

    const handleAiSuggest = async () => {
        if (!detail || suggestingAi) return;
        setSuggestingAi(true);
        try {
            const res = await axios.post(
                `/livechat/conversations/${detail.summary.id}/ai`,
                { action: 'suggest_reply' },
            );
            if (res.data?.suggested_reply) {
                setBody(res.data.suggested_reply);
            }
        } finally {
            setSuggestingAi(false);
        }
    };

    const updateLifecycle = (patch: {
        status?: LiveChatConversationStatus;
        priority?: LiveChatPriority;
        snooze_hours?: number;
    }) => {
        if (!detail) return;
        setActionsMenuOpen(false);
        router.post(
            `/livechat/conversations/${detail.summary.id}/lifecycle`,
            patch,
            { preserveScroll: true },
        );
    };

    const openCrmModal = (
        mode: 'convert_contact' | 'convert_lead' | 'create_deal' | 'create_task',
    ) => {
        if (!detail) return;
        setCrmName(detail.visitor?.name || '');
        setCrmEmail(detail.visitor?.email || '');
        setCrmPhone(detail.visitor?.phone || '');
        setCrmCompanyId(detail.company?.id ? String(detail.company.id) : '');
        setDealTitle(`Live Chat – ${detail.summary.visitor_name}`);
        setDealValue('');
        setTaskTitle(`Follow up with ${detail.summary.visitor_name}`);
        setTaskDueDate(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
        setCrmModal(mode);
    };

    const openMeetingModal = (provider: 'zoom' | 'google_meet' | 'microsoft_teams' = 'zoom') => {
        if (!detail) return;
        setMeetingProvider(provider);
        setMeetingMode('instant');
        setMeetingTitle(`Live Support Session with ${detail.summary.visitor_name}`);
        setMeetingStartsAt(new Date(Date.now() + 3600000).toISOString().slice(0, 16));
        setMeetingDuration(30);
        setMeetingSendToChat(canSendMessage);
        setMeetingModalOpen(true);
    };

    const submitOnlineMeeting = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!detail || schedulingMeeting) return;
        setSchedulingMeeting(true);
        try {
            const res = await axios.post(
                '/calendar/online-meetings',
                {
                    provider: meetingProvider,
                    mode: meetingMode,
                    title: meetingTitle,
                    starts_at: meetingMode === 'schedule' ? meetingStartsAt : null,
                    duration_minutes: meetingDuration,
                    contact_id: detail.contact?.id ?? null,
                    deal_id: detail.deal?.id ?? null,
                    conversation_id: detail.summary.id,
                    send_to_chat: canSendMessage && meetingSendToChat,
                },
                { headers: { Accept: 'application/json' } },
            );
            if (res.data?.ok) {
                setMeetingModalOpen(false);
                selectConversation(detail.summary.id);
            }
        } finally {
            setSchedulingMeeting(false);
        }
    };

    const submitCrmModal = (e: React.FormEvent) => {
        e.preventDefault();
        if (!detail || !crmModal) return;
        router.post(
            `/livechat/conversations/${detail.summary.id}/crm`,
            {
                action: crmModal,
                name: crmName,
                email: crmEmail,
                phone: crmPhone,
                company_id: crmCompanyId ? Number(crmCompanyId) : null,
                deal_title: dealTitle,
                deal_value: dealValue ? Number(dealValue) : 0,
                task_title: taskTitle,
                task_due_date: taskDueDate,
                project_id: taskProjectId ? Number(taskProjectId) : null,
            },
            {
                preserveScroll: true,
                onSuccess: () => setCrmModal(null),
            },
        );
    };

    const presenceDotClass =
        presence === 'online'
            ? 'bg-emerald-500'
            : presence === 'away'
              ? 'bg-amber-500'
              : 'bg-slate-400';

    return (
        <AppLayout
            title="Live Chat Conversations"
            subtitle="Real-time visitor support inbox, AI handover, internal notes, and CRM conversion"
            headerIcon={<Headphones className="h-5 w-5" />}
            headerActions={
                <div className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 text-xs shadow-2xs">
                    <span className={`h-2 w-2 rounded-full ${presenceDotClass}`} />
                    <span className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                        Status:
                    </span>
                    <select
                        value={presence}
                        onChange={(e) =>
                            changePresence(e.target.value as 'online' | 'away' | 'offline')
                        }
                        className="cursor-pointer bg-transparent text-xs font-semibold text-[var(--crm-text)] focus:outline-none"
                    >
                        <option value="online">Online</option>
                        <option value="away">Away</option>
                        <option value="offline">Offline</option>
                    </select>
                </div>
            }
        >
            <Head title="Live Chat Conversations" />

            {/* MAIN INBOX SHELL */}
            <div className="flex h-[calc(100dvh-12.5rem)] min-h-[480px] flex-col overflow-hidden rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-sm">
                {/* FULL-WIDTH VISIBLE STATUS BUCKET & QUEUE BAR */}
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 px-3 py-2">
                    <div
                        role="tablist"
                        aria-label="Conversation status buckets"
                        className="flex flex-wrap items-center gap-1.5"
                    >
                        {BUCKETS.map((b) => {
                            const active = filters.bucket === b.id;
                            const count = counts[b.id] ?? 0;
                            return (
                                <button
                                    key={b.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => applyFilter({ bucket: b.id })}
                                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                                        active
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] shadow-xs'
                                            : 'border border-transparent bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:border-[var(--crm-border)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    <span>{b.label}</span>
                                    <span
                                        className={`inline-flex min-w-[1.25rem] items-center justify-center rounded-full px-1.5 py-0.2 text-[10.5px] font-bold ${
                                            active
                                                ? 'bg-white/20 text-white'
                                                : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                        }`}
                                    >
                                        {count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                        <select
                            value={filters.website_id ?? ''}
                            onChange={(e) =>
                                applyFilter({
                                    website_id: e.target.value ? Number(e.target.value) : null,
                                })
                            }
                            aria-label="Filter by website"
                            className="h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 text-[11.5px] font-medium text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        >
                            <option value="">All Websites</option>
                            {websites.map((w) => (
                                <option key={w.id} value={w.id}>
                                    {w.name}
                                </option>
                            ))}
                        </select>
                        <select
                            value={filters.department_id ?? ''}
                            onChange={(e) =>
                                applyFilter({
                                    department_id: e.target.value ? Number(e.target.value) : null,
                                })
                            }
                            aria-label="Filter by department"
                            className="h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 text-[11.5px] font-medium text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        >
                            <option value="">All Departments</option>
                            {departments.map((d) => (
                                <option key={d.id} value={d.id}>
                                    {d.name}
                                </option>
                            ))}
                        </select>
                        <select
                            value={filters.agent_id ?? ''}
                            onChange={(e) =>
                                applyFilter({
                                    agent_id: e.target.value ? Number(e.target.value) : null,
                                })
                            }
                            aria-label="Filter by agent"
                            className="h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 text-[11.5px] font-medium text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        >
                            <option value="">All Agents</option>
                            {agents.map((a) => (
                                <option key={a.id} value={a.id}>
                                    {a.name}
                                </option>
                            ))}
                        </select>
                        {hasSecondaryFilters && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearch('');
                                    applyFilter({
                                        search: '',
                                        website_id: null,
                                        department_id: null,
                                        agent_id: null,
                                    });
                                }}
                                title="Clear search & dropdown filters"
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 text-[11px] font-medium text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                            >
                                <RotateCcw className="h-3 w-3" />
                                Reset
                            </button>
                        )}
                    </div>
                </div>

                {/* 3-COLUMN WORKSPACE */}
                <div className="flex min-h-0 flex-1 overflow-hidden">
                    {/* LEFT COLUMN: Conversation List */}
                    <div className="flex h-full min-h-0 w-80 shrink-0 flex-col overflow-hidden border-r border-[var(--crm-border)] bg-[var(--crm-surface)] xl:w-[21rem]">
                        {/* Search Input */}
                        <div className="shrink-0 border-b border-[var(--crm-border)] p-2.5">
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    applyFilter({ search });
                                }}
                                className="relative"
                            >
                                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search visitor, #LC, message..."
                                    className="h-8 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/40 pl-8 pr-7 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                />
                                {search && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearch('');
                                            applyFilter({ search: '' });
                                        }}
                                        className="absolute right-2 top-2 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                        title="Clear search"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </form>
                            <div className="mt-1.5 flex items-center justify-between px-0.5 text-[10.5px] text-[var(--crm-text-muted)]">
                                <span>
                                    Showing <strong className="text-[var(--crm-text)]">{convList.length}</strong>{' '}
                                    {convList.length === 1 ? 'conversation' : 'conversations'}
                                </span>
                                <span className="capitalize">{filters.bucket} view</span>
                            </div>
                        </div>

                        {/* Conversation Items */}
                        <div className="min-h-0 flex-1 divide-y divide-[var(--crm-border)] overflow-y-auto overscroll-contain">
                            {convList.length === 0 ? (
                                <div className="flex flex-col items-center justify-center p-8 text-center">
                                    <MessageSquare className="h-8 w-8 text-[var(--crm-text-muted)]/60" />
                                    <p className="mt-2 text-xs font-medium text-[var(--crm-text)]">
                                        No conversations found
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                                        Try another status tab or reset your filters.
                                    </p>
                                </div>
                            ) : (
                                convList.map((c) => {
                                    const isSelected = detail?.summary.id === c.id;
                                    return (
                                        <button
                                            key={c.id}
                                            type="button"
                                            onClick={() => selectConversation(c.id)}
                                            className={`group flex w-full items-start gap-2.5 border-l-[3px] p-3 text-left transition ${
                                                isSelected
                                                    ? 'border-l-[var(--crm-primary)] bg-[var(--crm-primary)]/8'
                                                    : 'border-l-transparent hover:bg-[var(--crm-surface-muted)]/50'
                                            }`}
                                        >
                                            <div
                                                className={`relative mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                                    isSelected
                                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                        : 'bg-emerald-600/15 text-emerald-800 dark:text-emerald-300'
                                                }`}
                                            >
                                                {c.visitor_name.charAt(0).toUpperCase()}
                                                <span
                                                    className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--crm-surface)] ${
                                                        c.visitor_online
                                                            ? 'bg-emerald-500'
                                                            : 'bg-slate-300 dark:bg-slate-600'
                                                    }`}
                                                />
                                            </div>

                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center justify-between gap-1.5">
                                                    <div className="flex min-w-0 items-center gap-1.5">
                                                        <span className="truncate text-xs font-semibold text-[var(--crm-text)]">
                                                            {c.visitor_name}
                                                        </span>
                                                        <span className="shrink-0 font-mono text-[10px] text-[var(--crm-text-muted)]">
                                                            {c.conversation_number}
                                                        </span>
                                                    </div>
                                                    <span className="shrink-0 text-[10px] text-[var(--crm-text-muted)]">
                                                        {c.last_message_at
                                                            ? new Date(
                                                                  c.last_message_at,
                                                              ).toLocaleTimeString([], {
                                                                  hour: '2-digit',
                                                                  minute: '2-digit',
                                                              })
                                                            : ''}
                                                    </span>
                                                </div>

                                                <p
                                                    className={`mt-1 line-clamp-1 text-[11.5px] ${
                                                        c.unread_for_agents > 0
                                                            ? 'font-medium text-[var(--crm-text)]'
                                                            : 'text-[var(--crm-text-muted)]'
                                                    }`}
                                                >
                                                    {c.last_message_preview || 'No messages yet'}
                                                </p>

                                                <div className="mt-2 flex flex-wrap items-center gap-1">
                                                    <span
                                                        className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide ${PRIORITY_COLORS[c.priority]}`}
                                                    >
                                                        {c.priority}
                                                    </span>
                                                    <span
                                                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium capitalize ${STATUS_COLORS[c.status]}`}
                                                    >
                                                        {c.status}
                                                    </span>
                                                    {c.assigned_agent ? (
                                                        <span className="truncate text-[10px] text-[var(--crm-text-muted)]">
                                                            · {c.assigned_agent.name}
                                                        </span>
                                                    ) : (
                                                        <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                                            · Unassigned
                                                        </span>
                                                    )}
                                                    {c.waiting_seconds > 0 && (
                                                        <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-700 dark:text-amber-400">
                                                            <Clock className="h-2.5 w-2.5" />
                                                            {formatDuration(c.waiting_seconds)}
                                                        </span>
                                                    )}
                                                    {c.unread_for_agents > 0 && (
                                                        <span className="ml-auto inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[10px] font-bold text-white">
                                                            {c.unread_for_agents}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    {/* MIDDLE COLUMN: Active Conversation Window */}
                    {!detail ? (
                        <div className="flex flex-1 flex-col items-center justify-center bg-[var(--crm-surface-muted)]/20 p-8 text-center">
                            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--crm-primary)]/10 text-[var(--crm-primary)]">
                                <MessageSquare className="h-6 w-6" />
                            </div>
                            <h3 className="mt-3 text-sm font-semibold text-[var(--crm-text)]">
                                Select a conversation
                            </h3>
                            <p className="mt-1 max-w-sm text-xs text-[var(--crm-text-muted)]">
                                Choose a visitor conversation from the queue on the left or test real-time chat in the{' '}
                                <Link
                                    href="/livechat/settings"
                                    className="font-semibold text-[var(--crm-accent)] underline"
                                >
                                    Website Widget Sandbox
                                </Link>
                                .
                            </p>
                        </div>
                    ) : (
                        <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--crm-surface)]">
                            {/* Conversation Header */}
                            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] px-4 py-2.5">
                                <div className="flex min-w-0 items-center gap-3">
                                    <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--crm-primary)]/12 text-xs font-bold text-[var(--crm-primary)]">
                                        {detail.summary.visitor_name.charAt(0).toUpperCase()}
                                        <span
                                            className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--crm-surface)] ${
                                                detail.summary.visitor_online
                                                    ? 'bg-emerald-500'
                                                    : 'bg-slate-300 dark:bg-slate-600'
                                            }`}
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="truncate text-sm font-semibold text-[var(--crm-text)]">
                                                {detail.summary.visitor_name}
                                            </span>
                                            <span className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                {detail.summary.conversation_number}
                                            </span>
                                            <Badge
                                                variant={
                                                    detail.summary.status === 'resolved'
                                                        ? 'emerald'
                                                        : detail.summary.status === 'open'
                                                          ? 'sky'
                                                          : 'amber'
                                                }
                                            >
                                                {detail.summary.status}
                                            </Badge>
                                            {detail.summary.ai_active && (
                                                <Badge variant="indigo">AI Active</Badge>
                                            )}
                                        </div>
                                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--crm-text-muted)]">
                                            {detail.summary.website_name && (
                                                <span className="inline-flex items-center gap-1 font-medium text-[var(--crm-text)]">
                                                    <Globe className="h-3 w-3 text-[var(--crm-accent)]" />
                                                    {detail.summary.website_name}
                                                </span>
                                            )}
                                            {detail.summary.current_page_url && (
                                                <>
                                                    <span>·</span>
                                                    <span
                                                        title={detail.summary.current_page_url}
                                                        className="max-w-xs truncate rounded bg-[var(--crm-surface-muted)]/70 px-1.5 py-0.2 text-[10.5px]"
                                                    >
                                                        {formatDisplayUrl(detail.summary.current_page_url)}
                                                    </span>
                                                </>
                                            )}
                                            <span>·</span>
                                            <span>
                                                Assigned:{' '}
                                                <strong className="text-[var(--crm-text)]">
                                                    {detail.summary.assigned_agent?.name || 'Unassigned'}
                                                </strong>
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2">
                                    {isAiActive ? (
                                        <button
                                            type="button"
                                            disabled={claiming}
                                            onClick={() => void handleClaimOrTakeOver('take_over')}
                                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700 disabled:opacity-60"
                                        >
                                            <Bot className="h-3.5 w-3.5" />
                                            {claiming ? 'Taking Over...' : 'Take Over from AI'}
                                        </button>
                                    ) : isUnassigned ? (
                                        <button
                                            type="button"
                                            disabled={claiming}
                                            onClick={() => void handleClaimOrTakeOver('assign_me')}
                                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 text-xs font-semibold text-[var(--crm-primary-fg)] shadow-2xs transition hover:opacity-90 disabled:opacity-60"
                                        >
                                            <UserCheck className="h-3.5 w-3.5" />
                                            {claiming ? 'Assigning...' : 'Assign to Me'}
                                        </button>
                                    ) : isAssignedToOther ? (
                                        <button
                                            type="button"
                                            disabled={claiming}
                                            onClick={() => void handleClaimOrTakeOver('take_over')}
                                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white shadow-2xs transition hover:bg-amber-700 disabled:opacity-60"
                                        >
                                            <ArrowRightLeft className="h-3.5 w-3.5" />
                                            {claiming
                                                ? 'Taking Over...'
                                                : `Take Over from ${assignedAgentName}`}
                                        </button>
                                    ) : (
                                        <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                                            <UserCheck className="h-3.5 w-3.5" />
                                            Assigned to You
                                        </span>
                                    )}

                                    {detail.summary.status !== 'resolved' ? (
                                        <button
                                            type="button"
                                            onClick={() => updateLifecycle({ status: 'resolved' })}
                                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700"
                                        >
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                            Resolve
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => updateLifecycle({ status: 'open' })}
                                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-xs font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            Reopen
                                        </button>
                                    )}

                                    {/* Contextual Actions Dropdown */}
                                    <div className="relative" ref={actionsMenuRef}>
                                        <button
                                            type="button"
                                            onClick={() => setActionsMenuOpen((v) => !v)}
                                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <MoreVertical className="h-3.5 w-3.5" />
                                            Actions
                                            <ChevronDown className="h-3 w-3" />
                                        </button>

                                        {actionsMenuOpen && (
                                            <div className="absolute right-0 z-30 mt-1.5 w-56 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5 text-xs shadow-lg">
                                                {(isAiActive || isAssignedToOther) && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setActionsMenuOpen(false);
                                                            void handleClaimOrTakeOver('take_over');
                                                        }}
                                                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-semibold text-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        {isAiActive
                                                            ? 'Take Over from AI Assistant'
                                                            : `Take Over from ${assignedAgentName}`}
                                                    </button>
                                                )}
                                                {isUnassigned && !isAiActive && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setActionsMenuOpen(false);
                                                            void handleClaimOrTakeOver('assign_me');
                                                        }}
                                                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-semibold text-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        Assign to Me
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setActionsMenuOpen(false);
                                                        setTransferModalOpen(true);
                                                    }}
                                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    Assign / Transfer Agent or Dept
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setActionsMenuOpen(false);
                                                        router.post(
                                                            `/livechat/conversations/${detail.summary.id}/assign`,
                                                            { action: 'unassign' },
                                                            { preserveScroll: true },
                                                        );
                                                    }}
                                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    Mark as Unassigned
                                                </button>
                                                <div className="my-1 border-t border-[var(--crm-border)]" />
                                                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase text-[var(--crm-text-muted)]">
                                                    Priority
                                                </div>
                                                <div className="grid grid-cols-4 gap-1 px-2 pb-1">
                                                    {(['low', 'normal', 'high', 'urgent'] as const).map(
                                                        (p) => (
                                                            <button
                                                                key={p}
                                                                type="button"
                                                                onClick={() =>
                                                                    updateLifecycle({ priority: p })
                                                                }
                                                                className={`rounded px-1.5 py-1 text-[10.5px] font-semibold capitalize ${
                                                                    detail.summary.priority === p
                                                                        ? 'bg-[var(--crm-primary)] text-white'
                                                                        : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text)]'
                                                                }`}
                                                            >
                                                                {p}
                                                            </button>
                                                        ),
                                                    )}
                                                </div>
                                                <div className="my-1 border-t border-[var(--crm-border)]" />
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        updateLifecycle({ status: 'pending' })
                                                    }
                                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    Mark Pending
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        updateLifecycle({
                                                            status: 'snoozed',
                                                            snooze_hours: 4,
                                                        })
                                                    }
                                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    Snooze 4 Hours
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setActionsMenuOpen(false);
                                                        router.post(
                                                            `/livechat/conversations/${detail.summary.id}/ai`,
                                                            {
                                                                action: 'toggle_ai',
                                                                ai_active: !detail.summary.ai_active,
                                                            },
                                                            { preserveScroll: true },
                                                        );
                                                    }}
                                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    {detail.summary.ai_active
                                                        ? 'Pause AI Assistant'
                                                        : 'Enable AI Assistant'}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setActionsMenuOpen(false);
                                                        router.post(
                                                            `/livechat/conversations/${detail.summary.id}/ai`,
                                                            { action: 'summarize' },
                                                            { preserveScroll: true },
                                                        );
                                                    }}
                                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    Generate AI Summary
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        updateLifecycle({ status: 'closed' })
                                                    }
                                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                                                >
                                                    Close Conversation
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setRightOpen((v) => !v)}
                                        title={rightOpen ? 'Hide Visitor Sidebar' : 'Show Visitor Sidebar'}
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                    >
                                        {rightOpen ? (
                                            <PanelRightClose className="h-4 w-4" />
                                        ) : (
                                            <PanelRightOpen className="h-4 w-4" />
                                        )}
                                    </button>
                                </div>
                            </div>

                            {/* Formatted AI Summary Banner */}
                            {detail.summary.ai_summary && (
                                <div className="shrink-0 border-b border-indigo-200/80 bg-indigo-50/75 px-4 py-2.5 text-xs text-indigo-950 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5 font-semibold text-indigo-900 dark:text-indigo-100">
                                            <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                            <span>AI Conversation Summary</span>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    router.post(
                                                        `/livechat/conversations/${detail.summary.id}/ai`,
                                                        { action: 'summarize' },
                                                        { preserveScroll: true },
                                                    )
                                                }
                                                title="Refresh AI Summary"
                                                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-medium text-indigo-700 hover:bg-indigo-100/80 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
                                            >
                                                <RefreshCw className="h-3 w-3" />
                                                Refresh
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setSummaryExpanded((v) => !v)}
                                                className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10.5px] font-medium text-indigo-700 hover:bg-indigo-100/80 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
                                            >
                                                {summaryExpanded ? (
                                                    <>
                                                        Hide <ChevronUp className="h-3 w-3" />
                                                    </>
                                                ) : (
                                                    <>
                                                        Show <ChevronDown className="h-3 w-3" />
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                    {summaryExpanded && (
                                        <div className="mt-1.5 max-h-24 overflow-y-auto pr-1">
                                            {renderFormattedAiSummary(detail.summary.ai_summary)}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Scrollable Message Stream */}
                            <div
                                ref={scrollRef}
                                onScroll={handleMessageScroll}
                                className="relative min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain bg-[var(--crm-surface-muted)]/30 p-4"
                            >
                                {detail.messages.map((m) => {
                                    if (m.sender_type === 'system') {
                                        return (
                                            <div key={m.id} className="flex items-center justify-center gap-3 py-1">
                                                <span className="h-px flex-1 bg-[var(--crm-border)]" />
                                                <span className="rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-0.5 text-[10.5px] font-medium text-[var(--crm-text-muted)]">
                                                    {m.body}
                                                </span>
                                                <span className="h-px flex-1 bg-[var(--crm-border)]" />
                                            </div>
                                        );
                                    }

                                    const isBot = m.sender_type === 'bot';
                                    const isNote = m.is_internal_note;
                                    const isAgentSide =
                                        m.sender_type === 'agent' || isBot || isNote;

                                    return (
                                        <div
                                            key={m.id}
                                            className={`group flex items-end gap-2 ${
                                                isAgentSide ? 'justify-end' : 'justify-start'
                                            }`}
                                        >
                                            {!isAgentSide && (
                                                <div className="mb-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600/15 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                                                    {m.sender_name.charAt(0).toUpperCase()}
                                                </div>
                                            )}

                                            <div
                                                className={`max-w-[75%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs ${
                                                    isNote
                                                        ? 'border border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100'
                                                        : isBot
                                                          ? 'border border-indigo-200 bg-indigo-50 text-indigo-950 dark:border-indigo-500/35 dark:bg-indigo-500/20 dark:text-indigo-100'
                                                          : isAgentSide
                                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                            : 'border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)]'
                                                }`}
                                            >
                                                <div className="mb-1 flex items-center justify-between gap-3 text-[10.5px] font-semibold">
                                                    <span className="inline-flex items-center gap-1.5 opacity-90">
                                                        {isNote && (
                                                            <Lock className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                                                        )}
                                                        {isBot && (
                                                            <Bot className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-300" />
                                                        )}
                                                        <span>{m.sender_name}</span>
                                                        {isBot && (
                                                            <span className="rounded bg-indigo-600/15 px-1.5 py-0.2 text-[9.5px] font-bold uppercase text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-200">
                                                                Bot
                                                            </span>
                                                        )}
                                                        {isNote && (
                                                            <span className="rounded bg-amber-500/20 px-1.5 py-0.2 text-[9.5px] font-bold uppercase text-amber-800 dark:text-amber-200">
                                                                Internal Note
                                                            </span>
                                                        )}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => setReplyTo(m)}
                                                        className="opacity-0 transition group-hover:opacity-100"
                                                        title="Reply to message"
                                                    >
                                                        <Reply className="h-3 w-3" />
                                                    </button>
                                                </div>

                                                {m.reply_preview && (
                                                    <div className="mb-1.5 rounded border-l-2 border-current bg-black/10 px-2 py-1 text-[11px] opacity-85">
                                                        {m.reply_preview}
                                                    </div>
                                                )}

                                                {m.body && renderFormattedMessageBody(m.body)}

                                                {m.attachments?.length > 0 && (
                                                    <div className="mt-2 space-y-1.5">
                                                        {m.attachments.map((at) =>
                                                            at.is_image ? (
                                                                <a
                                                                    key={at.id}
                                                                    href={at.url}
                                                                    target="_blank"
                                                                    rel="noreferrer"
                                                                >
                                                                    <img
                                                                        src={at.url}
                                                                        alt={at.file_name}
                                                                        className="max-h-48 rounded-lg border border-white/20 object-contain"
                                                                    />
                                                                </a>
                                                            ) : (
                                                                <a
                                                                    key={at.id}
                                                                    href={at.url}
                                                                    target="_blank"
                                                                    rel="noreferrer"
                                                                    className="inline-flex items-center gap-1.5 rounded bg-black/10 px-2 py-1 text-[11px] underline"
                                                                >
                                                                    <FileText className="h-3.5 w-3.5" />
                                                                    {at.file_name}
                                                                </a>
                                                            ),
                                                        )}
                                                    </div>
                                                )}

                                                <div className="mt-1 flex items-center justify-end gap-1 text-[10px] opacity-70">
                                                    <span>
                                                        {new Date(m.created_at).toLocaleTimeString([], {
                                                            hour: '2-digit',
                                                            minute: '2-digit',
                                                        })}
                                                    </span>
                                                    {isAgentSide && !isNote && (
                                                        <span>
                                                            {m.delivery_status === 'read' ? (
                                                                <CheckCheck className="h-3 w-3" />
                                                            ) : (
                                                                <Check className="h-3 w-3" />
                                                            )}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}

                                {detail.visitor_typing && (
                                    <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1 text-[11px] italic text-[var(--crm-text-muted)]">
                                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                                        {detail.summary.visitor_name} is typing...
                                    </div>
                                )}

                                {showJumpLatest && (
                                    <div className="sticky bottom-1 flex justify-center pt-1">
                                        <button
                                            type="button"
                                            onClick={() => scrollToLatest('smooth')}
                                            className="inline-flex items-center gap-1 rounded-full border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--crm-text)] shadow-md hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            Jump to latest ↓
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* Fixed Message Composer or Assignment / Takeover Gate */}
                            {!canSendMessage ? (
                                <div className="shrink-0 border-t border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5">
                                    {sendError && (
                                        <div className="mb-2.5 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                            <span>{sendError}</span>
                                        </div>
                                    )}

                                    {isAiActive ? (
                                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/80 px-4 py-3 text-xs dark:border-indigo-500/35 dark:bg-indigo-500/12">
                                            <div className="flex items-start gap-2.5">
                                                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600/15 text-indigo-700 dark:text-indigo-300">
                                                    <Bot className="h-4 w-4" />
                                                </div>
                                                <div>
                                                    <div className="font-semibold text-indigo-950 dark:text-indigo-100">
                                                        AI Assistant is actively handling this chat
                                                        {isAssignedToOther
                                                            ? ` · Assigned to ${assignedAgentName}`
                                                            : ''}
                                                    </div>
                                                    <p className="mt-0.5 text-[11.5px] text-indigo-900/80 dark:text-indigo-200/80">
                                                        Messaging is locked while AI responds. Take
                                                        over to pause AI and assign this
                                                        conversation to yourself.
                                                    </p>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                disabled={claiming}
                                                onClick={() => void handleClaimOrTakeOver('take_over')}
                                                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
                                            >
                                                <Bot className="h-3.5 w-3.5" />
                                                {claiming ? 'Taking Over...' : 'Take Over from AI'}
                                            </button>
                                        </div>
                                    ) : isAssignedToOther ? (
                                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs dark:border-amber-500/35 dark:bg-amber-500/12">
                                            <div className="flex items-start gap-2.5">
                                                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                                    <Lock className="h-4 w-4" />
                                                </div>
                                                <div>
                                                    <div className="font-semibold text-amber-950 dark:text-amber-100">
                                                        Assigned to {assignedAgentName}
                                                    </div>
                                                    <p className="mt-0.5 text-[11.5px] text-amber-900/80 dark:text-amber-200/80">
                                                        You cannot chat or send messages until this
                                                        conversation is assigned to you. Take over
                                                        from {assignedAgentName} to reply.
                                                    </p>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                disabled={claiming}
                                                onClick={() => void handleClaimOrTakeOver('take_over')}
                                                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-700 disabled:opacity-60"
                                            >
                                                <ArrowRightLeft className="h-3.5 w-3.5" />
                                                {claiming
                                                    ? 'Taking Over...'
                                                    : `Take Over from ${assignedAgentName}`}
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/55 px-4 py-3 text-xs">
                                            <div className="flex items-start gap-2.5">
                                                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--crm-primary)]/12 text-[var(--crm-primary)]">
                                                    <Lock className="h-4 w-4" />
                                                </div>
                                                <div>
                                                    <div className="font-semibold text-[var(--crm-text)]">
                                                        Conversation is unassigned
                                                    </div>
                                                    <p className="mt-0.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                        Conversations must be assigned to you before
                                                        you can chat or send messages in Live Chat.
                                                    </p>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                disabled={claiming}
                                                onClick={() => void handleClaimOrTakeOver('assign_me')}
                                                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 text-xs font-semibold text-[var(--crm-primary-fg)] shadow-xs transition hover:opacity-90 disabled:opacity-60"
                                            >
                                                <UserCheck className="h-3.5 w-3.5" />
                                                {claiming ? 'Assigning...' : 'Assign to Me & Chat'}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ) : (
                            <form
                                onSubmit={handleSend}
                                className={`shrink-0 border-t border-[var(--crm-border)] p-3 ${
                                    composerMode === 'note'
                                        ? 'bg-amber-50/60 dark:bg-amber-500/10'
                                        : 'bg-[var(--crm-surface)]'
                                }`}
                            >
                                {sendError && (
                                    <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                                        <span className="inline-flex items-center gap-1.5">
                                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                            {sendError}
                                        </span>
                                        <button type="button" onClick={() => setSendError(null)}>
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                )}
                                {replyTo && (
                                    <div className="mb-2 flex items-center justify-between rounded-lg bg-[var(--crm-surface-muted)] px-2.5 py-1 text-xs">
                                        <span className="truncate">
                                            Replying to <strong>{replyTo.sender_name}</strong>:{' '}
                                            {replyTo.body}
                                        </span>
                                        <button type="button" onClick={() => setReplyTo(null)}>
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                )}

                                {files.length > 0 && (
                                    <div className="mb-2 flex flex-wrap gap-1.5">
                                        {files.map((f, idx) => (
                                            <span
                                                key={idx}
                                                className="inline-flex items-center gap-1 rounded bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px]"
                                            >
                                                📎 {f.name}
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setFiles((prev) =>
                                                            prev.filter((_, i) => i !== idx),
                                                        )
                                                    }
                                                >
                                                    <X className="h-3 w-3" />
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                )}

                                {(cannedOpen || matchingCanned.length > 0) && (
                                    <div className="mb-2 max-h-40 overflow-y-auto rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5 shadow-sm">
                                        {(cannedOpen ? cannedResponses : matchingCanned).map((cr) => (
                                            <button
                                                key={cr.id}
                                                type="button"
                                                onClick={() => {
                                                    setBody(cr.body);
                                                    setSelectedCannedId(cr.id);
                                                    setCannedOpen(false);
                                                }}
                                                className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <div className="min-w-0">
                                                    <span className="font-mono font-semibold text-[var(--crm-accent)]">
                                                        /{cr.shortcut}
                                                    </span>{' '}
                                                    <span className="font-medium text-[var(--crm-text)]">
                                                        {cr.title}
                                                    </span>
                                                    <p className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                                        {cr.body}
                                                    </p>
                                                </div>
                                                <Badge variant="neutral">{cr.category}</Badge>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {emojiOpen && (
                                    <div className="mb-2 flex gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-2">
                                        {['👋', '😊', '👍', '🎉', '✅', '🙏', '🚀', '💡'].map((em) => (
                                            <button
                                                key={em}
                                                type="button"
                                                onClick={() => setBody((b) => b + em)}
                                                className="text-base transition hover:scale-110"
                                            >
                                                {em}
                                            </button>
                                        ))}
                                    </div>
                                )}

                                <div className="mb-2 flex items-center justify-between gap-2">
                                    <div className="inline-flex rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-0.5">
                                        <button
                                            type="button"
                                            onClick={() => setComposerMode('reply')}
                                            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                                                composerMode === 'reply'
                                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] shadow-2xs'
                                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                            }`}
                                        >
                                            Public Reply
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setComposerMode('note')}
                                            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                                                composerMode === 'note'
                                                    ? 'bg-amber-500 text-white shadow-2xs'
                                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                            }`}
                                        >
                                            <Lock className="h-3 w-3" />
                                            Internal Note
                                        </button>
                                    </div>

                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setCannedOpen((v) => !v)}
                                            className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                        >
                                            / Canned
                                        </button>
                                        <button
                                            type="button"
                                            disabled={suggestingAi}
                                            onClick={handleAiSuggest}
                                            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100/80 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                                        >
                                            <Sparkles className="h-3 w-3" />
                                            {suggestingAi ? 'Drafting...' : 'AI Suggest'}
                                        </button>
                                    </div>
                                </div>

                                <div className="flex items-end gap-2">
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        multiple
                                        className="hidden"
                                        onChange={(e) => {
                                            if (e.target.files) {
                                                setFiles(Array.from(e.target.files));
                                            }
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--crm-border)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                        title="Attach file"
                                    >
                                        <Paperclip className="h-4 w-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setEmojiOpen((v) => !v)}
                                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--crm-border)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                        title="Insert emoji"
                                    >
                                        <Smile className="h-4 w-4" />
                                    </button>
                                    <textarea
                                        rows={2}
                                        value={body}
                                        onChange={(e) => handleTyping(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' && !e.shiftKey) {
                                                e.preventDefault();
                                                void handleSend(e);
                                            }
                                        }}
                                        placeholder={
                                            composerMode === 'note'
                                                ? 'Write a private internal note (never visible to visitor)...'
                                                : 'Reply to visitor... (Type / for canned responses, Enter to send)'
                                        }
                                        className="flex-1 resize-none rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                    />
                                    <button
                                        type="submit"
                                        disabled={sending || (!body.trim() && files.length === 0)}
                                        className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold text-white transition disabled:opacity-50 ${
                                            composerMode === 'note'
                                                ? 'bg-amber-600 hover:bg-amber-700'
                                                : 'bg-[var(--crm-primary)] hover:opacity-90'
                                        }`}
                                    >
                                        <Send className="h-3.5 w-3.5" />
                                        {composerMode === 'note' ? 'Add Note' : 'Send'}
                                    </button>
                                </div>
                            </form>
                            )}
                        </div>
                    )}

                    {/* RIGHT COLUMN: Collapsible Visitor Profile & CRM Integration */}
                    {detail && rightOpen && (
                        <div className="h-full min-h-0 w-80 shrink-0 space-y-4 overflow-y-auto overscroll-contain border-l border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 text-xs xl:w-[21rem]">
                            {/* Visitor Profile Card */}
                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/30 p-3">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        Visitor Profile
                                    </h4>
                                    <span
                                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                            detail.summary.visitor_online
                                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                : 'bg-slate-200/70 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                                        }`}
                                    >
                                        <span
                                            className={`h-1.5 w-1.5 rounded-full ${
                                                detail.summary.visitor_online
                                                    ? 'bg-emerald-500'
                                                    : 'bg-slate-400'
                                            }`}
                                        />
                                        {detail.summary.visitor_online ? 'Online' : 'Offline'}
                                    </span>
                                </div>

                                <div className="mt-2.5 flex items-center gap-2.5">
                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--crm-primary)]/12 text-xs font-bold text-[var(--crm-primary)]">
                                        {detail.summary.visitor_name.charAt(0).toUpperCase()}
                                    </div>
                                    <div className="min-w-0">
                                        <div className="truncate text-sm font-semibold text-[var(--crm-text)]">
                                            {detail.summary.visitor_name}
                                        </div>
                                        <div className="text-[11px] text-[var(--crm-text-muted)]">
                                            {detail.visitor?.total_visits ?? 1}{' '}
                                            {(detail.visitor?.total_visits ?? 1) === 1 ? 'visit' : 'visits'}
                                            {detail.visitor?.country ? ` · ${detail.visitor.country}` : ''}
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-3 space-y-1.5 border-t border-[var(--crm-border)] pt-2.5 text-[11.5px]">
                                    <div className="flex items-center gap-2 text-[var(--crm-text-muted)]">
                                        <Mail className="h-3.5 w-3.5 shrink-0" />
                                        <span className="truncate text-[var(--crm-text)]">
                                            {detail.visitor?.email || 'No email'}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-[var(--crm-text-muted)]">
                                        <Phone className="h-3.5 w-3.5 shrink-0" />
                                        <span className="truncate text-[var(--crm-text)]">
                                            {detail.visitor?.phone || 'No phone'}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-[var(--crm-text-muted)]">
                                        <Building2 className="h-3.5 w-3.5 shrink-0" />
                                        <span className="truncate text-[var(--crm-text)]">
                                            {detail.company?.name || detail.visitor?.company_name || '—'}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-[var(--crm-text-muted)]">
                                        <Monitor className="h-3.5 w-3.5 shrink-0" />
                                        <span className="truncate text-[var(--crm-text)]">
                                            {[
                                                detail.visitor?.browser,
                                                detail.visitor?.os,
                                            ]
                                                .filter(Boolean)
                                                .join(' · ') || 'Browser'}
                                            {detail.visitor?.device_type
                                                ? ` (${detail.visitor.device_type})`
                                                : ''}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Duplicate-safe Suggested Contact Match */}
                            {detail.suggested_contacts.length > 0 && !detail.contact && (
                                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                                    <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                                        Matching CRM Contact Found
                                    </div>
                                    {detail.suggested_contacts.map((sc) => (
                                        <div key={sc.id} className="mt-1 flex items-center justify-between">
                                            <span className="truncate">{sc.name}</span>
                                            <button
                                                type="button"
                                                onClick={() => openCrmModal('convert_contact')}
                                                className="font-semibold text-emerald-700 underline dark:text-emerald-300"
                                            >
                                                Link
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* CRM Integration Cards */}
                            <div className="space-y-2 border-t border-[var(--crm-border)] pt-3">
                                <h4 className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    CRM Records &amp; Actions
                                </h4>

                                {detail.contact ? (
                                    <div className="flex items-center justify-between rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/25 p-2.5">
                                        <div className="min-w-0">
                                            <div className="truncate font-semibold text-[var(--crm-text)]">
                                                {dedupeDisplayName(detail.contact.name)}
                                            </div>
                                            <div className="mt-0.5">
                                                <Badge variant={detail.contact.is_lead ? 'amber' : 'emerald'}>
                                                    {detail.contact.is_lead ? 'CRM Lead' : 'CRM Contact'}
                                                </Badge>
                                            </div>
                                        </div>
                                        <Link
                                            href={`/contacts/${detail.contact.id}`}
                                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            Open <ExternalLink className="h-3 w-3" />
                                        </Link>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-2 gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => openCrmModal('convert_contact')}
                                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1.5 font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <UserPlus className="h-3.5 w-3.5" />
                                            To Contact
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => openCrmModal('convert_lead')}
                                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1.5 font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Sparkles className="h-3.5 w-3.5" />
                                            To Lead
                                        </button>
                                    </div>
                                )}

                                {detail.deal ? (
                                    <div className="flex items-center justify-between rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/25 p-2.5">
                                        <div className="min-w-0">
                                            <div className="truncate font-semibold text-[var(--crm-text)]">
                                                {detail.deal.title}
                                            </div>
                                            <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                Stage: {detail.deal.stage}
                                            </span>
                                        </div>
                                        <Link
                                            href="/deals"
                                            className="shrink-0 font-semibold text-[var(--crm-accent)] hover:underline"
                                        >
                                            Pipeline
                                        </Link>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-2 gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => openCrmModal('create_deal')}
                                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--crm-border)] px-2.5 py-1.5 font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Briefcase className="h-3.5 w-3.5" />
                                            Create Deal
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => openCrmModal('create_task')}
                                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--crm-border)] px-2.5 py-1.5 font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                            Follow-up Task
                                        </button>
                                    </div>
                                )}

                                <button
                                    type="button"
                                    onClick={() => openMeetingModal('zoom')}
                                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/75 px-2.5 py-1.5 font-semibold text-indigo-800 transition hover:bg-indigo-100 dark:border-indigo-500/35 dark:bg-indigo-500/15 dark:text-indigo-200"
                                >
                                    <Video className="h-3.5 w-3.5" />
                                    Schedule / Start Online Meeting
                                </button>
                            </div>

                            {/* Visitor Journey */}
                            <div className="border-t border-[var(--crm-border)] pt-3">
                                <h4 className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Visitor Journey ({detail.journey.length})
                                </h4>
                                <div className="mt-2 space-y-2">
                                    {detail.journey.length === 0 ? (
                                        <p className="text-[11px] text-[var(--crm-text-muted)]">
                                            No page views recorded yet.
                                        </p>
                                    ) : (
                                        detail.journey.map((pv) => (
                                            <div
                                                key={pv.id}
                                                className="flex items-start gap-2 rounded-lg border border-[var(--crm-border)]/70 bg-[var(--crm-surface-muted)]/20 px-2.5 py-1.5"
                                            >
                                                <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--crm-accent)]" />
                                                <div className="min-w-0 flex-1">
                                                    <div className="truncate font-medium text-[var(--crm-text)]">
                                                        {pv.page_title || formatDisplayUrl(pv.url)}
                                                    </div>
                                                    <div
                                                        title={pv.url}
                                                        className="truncate text-[10.5px] text-[var(--crm-text-muted)]"
                                                    >
                                                        {formatDisplayUrl(pv.url)}
                                                    </div>
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>

                            {/* Previous Conversations */}
                            {detail.previous_conversations.length > 0 && (
                                <div className="border-t border-[var(--crm-border)] pt-3">
                                    <h4 className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        Previous Conversations ({detail.previous_conversations.length})
                                    </h4>
                                    <div className="mt-2 space-y-1.5">
                                        {detail.previous_conversations.map((pc) => (
                                            <button
                                                key={pc.id}
                                                type="button"
                                                onClick={() => selectConversation(pc.id)}
                                                className="block w-full rounded-lg border border-[var(--crm-border)] p-2 text-left transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <div className="flex justify-between font-semibold">
                                                    <span className="font-mono text-[11px]">
                                                        {pc.conversation_number}
                                                    </span>
                                                    <span className="capitalize text-[10.5px] text-[var(--crm-text-muted)]">
                                                        {pc.status}
                                                    </span>
                                                </div>
                                                <p className="mt-0.5 truncate text-[11px] text-[var(--crm-text-muted)]">
                                                    {pc.last_message_preview || 'No preview'}
                                                </p>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Assign / Transfer Modal */}
            <Modal
                open={transferModalOpen}
                onClose={() => setTransferModalOpen(false)}
                title="Assign or Transfer Conversation"
                maxWidth="sm"
            >
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (!detail) return;
                        router.post(
                            `/livechat/conversations/${detail.summary.id}/assign`,
                            {
                                action: transferDeptId ? 'transfer_department' : 'assign_agent',
                                agent_id: transferAgentId ? Number(transferAgentId) : null,
                                department_id: transferDeptId ? Number(transferDeptId) : null,
                            },
                            {
                                preserveScroll: true,
                                onSuccess: () => setTransferModalOpen(false),
                            },
                        );
                    }}
                    className="space-y-3 text-xs"
                >
                    <div>
                        <label className="mb-1 block font-medium">Support Agent</label>
                        <select
                            value={transferAgentId}
                            onChange={(e) => setTransferAgentId(e.target.value)}
                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                        >
                            <option value="">Select agent...</option>
                            {agents.map((a) => (
                                <option key={a.id} value={a.id}>
                                    {a.name} ({a.presence_status} · {a.active_chats_count}/{a.max_concurrent_chats})
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="mb-1 block font-medium">Department (Optional)</label>
                        <select
                            value={transferDeptId}
                            onChange={(e) => setTransferDeptId(e.target.value)}
                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                        >
                            <option value="">Keep current department</option>
                            {departments.map((d) => (
                                <option key={d.id} value={d.id}>
                                    {d.name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setTransferModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-3 py-1.5"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 font-semibold text-white"
                        >
                            Confirm Transfer
                        </button>
                    </div>
                </form>
            </Modal>

            {/* CRM Action Modal */}
            <Modal
                open={crmModal !== null}
                onClose={() => setCrmModal(null)}
                title={
                    crmModal === 'convert_lead'
                        ? 'Convert Visitor to CRM Lead'
                        : crmModal === 'convert_contact'
                          ? 'Convert / Link CRM Contact'
                          : crmModal === 'create_deal'
                            ? 'Create CRM Deal'
                            : 'Create Follow-up Task'
                }
                maxWidth="sm"
            >
                <form onSubmit={submitCrmModal} className="space-y-3 text-xs">
                    {(crmModal === 'convert_contact' || crmModal === 'convert_lead') && (
                        <>
                            <div>
                                <label className="mb-1 block font-medium">Full Name *</label>
                                <input
                                    required
                                    value={crmName}
                                    onChange={(e) => setCrmName(e.target.value)}
                                    className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block font-medium">Email</label>
                                <input
                                    type="email"
                                    value={crmEmail}
                                    onChange={(e) => setCrmEmail(e.target.value)}
                                    className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block font-medium">Phone</label>
                                <input
                                    value={crmPhone}
                                    onChange={(e) => setCrmPhone(e.target.value)}
                                    className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block font-medium">Associate Account / Company</label>
                                <select
                                    value={crmCompanyId}
                                    onChange={(e) => setCrmCompanyId(e.target.value)}
                                    className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                >
                                    <option value="">None</option>
                                    {companies.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </>
                    )}

                    {crmModal === 'create_deal' && (
                        <>
                            <div>
                                <label className="mb-1 block font-medium">Deal Title *</label>
                                <input
                                    required
                                    value={dealTitle}
                                    onChange={(e) => setDealTitle(e.target.value)}
                                    className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block font-medium">Estimated Value</label>
                                <input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={dealValue}
                                    onChange={(e) => setDealValue(e.target.value)}
                                    className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                />
                            </div>
                        </>
                    )}

                    {crmModal === 'create_task' && (
                        <>
                            <div>
                                <label className="mb-1 block font-medium">Task Title *</label>
                                <input
                                    required
                                    value={taskTitle}
                                    onChange={(e) => setTaskTitle(e.target.value)}
                                    className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block font-medium">Due Date</label>
                                <input
                                    type="date"
                                    value={taskDueDate}
                                    onChange={(e) => setTaskDueDate(e.target.value)}
                                    className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block font-medium">Project (Optional)</label>
                                <select
                                    value={taskProjectId}
                                    onChange={(e) => setTaskProjectId(e.target.value)}
                                    className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                                >
                                    <option value="">Auto: Live Chat &amp; Customer Support</option>
                                    {projects.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </>
                    )}

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setCrmModal(null)}
                            className="rounded-lg border border-[var(--crm-border)] px-3 py-1.5"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 font-semibold text-white"
                        >
                            Save
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Schedule / Start Online Meeting (Zoom, Google Meet, Microsoft Teams) Modal */}
            <Modal
                open={meetingModalOpen}
                onClose={() => setMeetingModalOpen(false)}
                title="Create or Schedule Online Meeting"
                subtitle="Launch an instant Zoom, Google Meet, or Microsoft Teams video call or schedule one on the CRM Calendar."
                maxWidth="md"
            >
                <form onSubmit={submitOnlineMeeting} className="space-y-3.5 text-xs">
                    <div>
                        <label className="mb-1.5 block font-medium text-[var(--crm-text)]">
                            Video Platform
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                            {(
                                [
                                    { id: 'zoom', label: 'Zoom Meeting' },
                                    { id: 'google_meet', label: 'Google Meet' },
                                    { id: 'microsoft_teams', label: 'Microsoft Teams' },
                                ] as const
                            ).map((prov) => (
                                <button
                                    key={prov.id}
                                    type="button"
                                    onClick={() => setMeetingProvider(prov.id)}
                                    className={`rounded-xl border px-2.5 py-2 text-center font-semibold transition ${
                                        meetingProvider === prov.id
                                            ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                    }`}
                                >
                                    {prov.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => setMeetingMode('instant')}
                            className={`rounded-lg border px-3 py-1.5 font-semibold transition ${
                                meetingMode === 'instant'
                                    ? 'border-indigo-600 bg-indigo-600 text-white'
                                    : 'border-[var(--crm-border)] text-[var(--crm-text)]'
                            }`}
                        >
                            ⚡ Instant Meeting (Now)
                        </button>
                        <button
                            type="button"
                            onClick={() => setMeetingMode('schedule')}
                            className={`rounded-lg border px-3 py-1.5 font-semibold transition ${
                                meetingMode === 'schedule'
                                    ? 'border-indigo-600 bg-indigo-600 text-white'
                                    : 'border-[var(--crm-border)] text-[var(--crm-text)]'
                            }`}
                        >
                            📅 Schedule Date &amp; Time
                        </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                        <div className="col-span-2">
                            <label className="mb-1 block font-medium">Meeting Title *</label>
                            <input
                                required
                                value={meetingTitle}
                                onChange={(e) => setMeetingTitle(e.target.value)}
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block font-medium">Duration</label>
                            <select
                                value={meetingDuration}
                                onChange={(e) => setMeetingDuration(Number(e.target.value))}
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2"
                            >
                                <option value={15}>15 min</option>
                                <option value={30}>30 min</option>
                                <option value={45}>45 min</option>
                                <option value={60}>60 min</option>
                            </select>
                        </div>
                    </div>

                    {meetingMode === 'schedule' && (
                        <div>
                            <label className="mb-1 block font-medium">Start Date &amp; Time *</label>
                            <input
                                type="datetime-local"
                                required
                                value={meetingStartsAt}
                                onChange={(e) => setMeetingStartsAt(e.target.value)}
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5"
                            />
                        </div>
                    )}

                    <label className="flex items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-2.5">
                        <input
                            type="checkbox"
                            disabled={!canSendMessage}
                            checked={canSendMessage && meetingSendToChat}
                            onChange={(e) => setMeetingSendToChat(e.target.checked)}
                        />
                        <span>
                            Send meeting join link &amp; passcode directly into this Live Chat conversation
                            {!canSendMessage ? ' (Assign/Take over conversation first)' : ''}
                        </span>
                    </label>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setMeetingModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-3 py-1.5"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={schedulingMeeting}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 font-semibold text-white disabled:opacity-50"
                        >
                            <Video className="h-3.5 w-3.5" />
                            {schedulingMeeting
                                ? 'Creating...'
                                : meetingMode === 'instant'
                                  ? 'Create Instant Meeting'
                                  : 'Schedule Meeting'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
