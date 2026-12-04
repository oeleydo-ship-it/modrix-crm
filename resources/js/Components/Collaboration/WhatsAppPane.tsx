import React, { useEffect, useRef, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    Ban,
    CheckCircle2,
    Clock,
    Download,
    ExternalLink,
    FileText,
    Paperclip,
    Phone,
    Plus,
    Search,
    Send,
    Settings2,
    Sparkles,
    UserCheck,
    X,
} from 'lucide-react';
import Modal from '@/Components/Modal';

export interface WhatsAppAccountItem {
    id: number;
    org_id: number;
    display_name: string | null;
    phone_number: string;
    phone_number_id: string;
    waba_id: string | null;
    webhook_verify_token: string | null;
    is_active: boolean;
    has_access_token?: boolean;
    access_token_preview?: string;
}

export interface WhatsAppMessageItem {
    id: number;
    conversation_id: number;
    user_id: number | null;
    direction: 'inbound' | 'outbound';
    body: string;
    media_url?: string | null;
    media_type?: string | null;
    media_name?: string | null;
    status: string;
    error_message?: string | null;
    sent_at?: string | null;
    created_at: string;
    user?: { id: number; name: string; avatar_color?: string | null } | null;
}

export interface WhatsAppFollowupItem {
    id: number;
    conversation_id: number;
    message_body: string;
    send_at: string;
    status: 'scheduled' | 'sent' | 'cancelled' | 'failed';
    cancel_on_reply: boolean;
    sent_at?: string | null;
    created_at?: string | null;
}

export interface WhatsAppConversationItem {
    id: number;
    org_id: number;
    contact_id: number | null;
    assigned_user_id?: number | null;
    phone_number: string;
    contact_name: string | null;
    status: string;
    unread_count: number;
    last_message_at: string | null;
    assigned_user?: {
        id: number;
        name: string;
        avatar_color?: string | null;
        title?: string | null;
    } | null;
    contact?: {
        id: number;
        name: string;
        phone: string | null;
        email: string | null;
        company?: { id: number; name: string } | null;
    } | null;
    latest_message?: WhatsAppMessageItem | null;
}

export interface WhatsAppContactOption {
    id: number;
    name: string;
    phone: string | null;
    email: string | null;
    company_id: number | null;
}

function formatDateTimeLocal(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const FOLLOWUP_DELAY_CHIPS = [
    { label: '+1 hour', hours: 1 },
    { label: '+24 hours', hours: 24 },
    { label: '+3 days', hours: 72 },
    { label: '+7 days', hours: 168 },
];

function getFollowupTemplates(clientName: string) {
    const firstName = clientName.split(/\s+/)[0] || 'there';
    return [
        {
            label: 'Gentle Check-In',
            body: `Hi ${firstName}, just checking in to see if you had any questions or if there's anything I can help with!`,
        },
        {
            label: 'Proposal Follow-Up',
            body: `Hi ${firstName}, following up on the proposal we shared. Would love to hear your thoughts or walk through any details together.`,
        },
        {
            label: 'Booking / Viewing Reminder',
            body: `Hi ${firstName}, friendly reminder about your upcoming booking/viewing. Please let us know if you need to adjust the time!`,
        },
    ];
}

const FOLLOWUP_STATUS_STYLES: Record<WhatsAppFollowupItem['status'], string> = {
    scheduled:
        'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
    sent: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
    cancelled:
        'bg-slate-100 text-slate-600 dark:bg-slate-500/20 dark:text-slate-300',
    failed: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300',
};

export function WhatsAppChatWindow({
    conversation,
    account,
    platformEnabled,
    onOpenSettings,
    incomingMessage,
    members = [],
    currentUserId = null,
    onConversationUpdated,
}: {
    conversation: WhatsAppConversationItem;
    account: WhatsAppAccountItem | null;
    platformEnabled: boolean;
    onOpenSettings: () => void;
    incomingMessage?: WhatsAppMessageItem | null;
    members?: Array<{
        id: number;
        name: string;
        avatar_color?: string | null;
        title?: string | null;
    }>;
    currentUserId?: number | null;
    onConversationUpdated?: (conversation: WhatsAppConversationItem) => void;
}) {
    const [messages, setMessages] = useState<WhatsAppMessageItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [body, setBody] = useState('');
    const [attachment, setAttachment] = useState<File | null>(null);
    const [sending, setSending] = useState(false);
    const [assigning, setAssigning] = useState(false);
    const [previewImage, setPreviewImage] = useState<{
        url: string;
        name: string;
    } | null>(null);

    const [followups, setFollowups] = useState<WhatsAppFollowupItem[]>([]);
    const [followupsLoading, setFollowupsLoading] = useState(false);
    const [followupModalOpen, setFollowupModalOpen] = useState(false);
    const [followupBody, setFollowupBody] = useState('');
    const [followupSendAt, setFollowupSendAt] = useState(() =>
        formatDateTimeLocal(new Date(Date.now() + 24 * 60 * 60 * 1000)),
    );
    const [cancelOnReply, setCancelOnReply] = useState(true);
    const [schedulingFollowup, setSchedulingFollowup] = useState(false);
    const [followupError, setFollowupError] = useState<string | null>(null);
    const [busyFollowupId, setBusyFollowupId] = useState<number | null>(null);

    const bottomRef = useRef<HTMLDivElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const clientDisplayName =
        conversation.contact?.name ||
        conversation.contact_name ||
        conversation.phone_number;
    const scheduledFollowupsCount = followups.filter(
        (f) => f.status === 'scheduled',
    ).length;

    const fetchMessages = async () => {
        try {
            const res = await axios.get<{ messages: WhatsAppMessageItem[] }>(
                `/chat/whatsapp/conversations/${conversation.id}/messages`,
            );
            setMessages(res.data.messages ?? []);
        } catch {
            // ignore transient errors
        } finally {
            setLoading(false);
        }
    };

    const fetchFollowups = async () => {
        setFollowupsLoading(true);
        try {
            const res = await axios.get<{ followups?: WhatsAppFollowupItem[] }>(
                `/chat/whatsapp/conversations/${conversation.id}/followups`,
            );
            const list = res.data.followups ?? (Array.isArray(res.data) ? res.data : []);
            setFollowups(list);
        } catch {
            // ignore transient errors
        } finally {
            setFollowupsLoading(false);
        }
    };

    useEffect(() => {
        setLoading(true);
        setAttachment(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        fetchMessages();
        fetchFollowups();
        const timer = window.setInterval(fetchMessages, 8000);
        return () => window.clearInterval(timer);
    }, [conversation.id]);

    useEffect(() => {
        if (!incomingMessage || incomingMessage.conversation_id !== conversation.id) return;
        setMessages((prev) =>
            prev.some((m) => m.id === incomingMessage.id) ? prev : [...prev, incomingMessage],
        );
    }, [incomingMessage, conversation.id]);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages.length]);

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] ?? null;
        setAttachment(file);
    };

    const clearAttachment = () => {
        setAttachment(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        const text = body.trim();
        if ((!text && !attachment) || sending) return;
        setSending(true);
        try {
            let res;
            if (attachment) {
                const formData = new FormData();
                formData.append('body', text);
                formData.append('attachment', attachment);
                res = await axios.post<{ message: WhatsAppMessageItem }>(
                    `/chat/whatsapp/conversations/${conversation.id}/messages`,
                    formData,
                    { headers: { 'Content-Type': 'multipart/form-data' } },
                );
            } else {
                res = await axios.post<{ message: WhatsAppMessageItem }>(
                    `/chat/whatsapp/conversations/${conversation.id}/messages`,
                    { body: text },
                );
            }
            setBody('');
            clearAttachment();
            if (res.data.message) {
                setMessages((prev) =>
                    prev.some((m) => m.id === res.data.message.id)
                        ? prev
                        : [...prev, res.data.message],
                );
            }
        } finally {
            setSending(false);
        }
    };

    const handleOpenFollowupModal = () => {
        setFollowupError(null);
        if (!followupSendAt) {
            setFollowupSendAt(
                formatDateTimeLocal(new Date(Date.now() + 24 * 60 * 60 * 1000)),
            );
        }
        setFollowupModalOpen(true);
        fetchFollowups();
    };

    const handleApplyDelay = (hours: number) => {
        setFollowupSendAt(
            formatDateTimeLocal(new Date(Date.now() + hours * 60 * 60 * 1000)),
        );
    };

    const handleScheduleFollowup = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = followupBody.trim();
        if (!trimmed || !followupSendAt || schedulingFollowup) return;
        setSchedulingFollowup(true);
        setFollowupError(null);
        try {
            const parsedDate = new Date(followupSendAt);
            const sendAtPayload = Number.isNaN(parsedDate.getTime())
                ? followupSendAt
                : parsedDate.toISOString();
            const res = await axios.post<{ followup?: WhatsAppFollowupItem }>(
                `/chat/whatsapp/conversations/${conversation.id}/followups`,
                {
                    message_body: trimmed,
                    send_at: sendAtPayload,
                    cancel_on_reply: cancelOnReply,
                },
            );
            const created =
                res.data.followup ??
                (res.data as unknown as WhatsAppFollowupItem);
            if (created && created.id) {
                setFollowups((prev) =>
                    prev.some((f) => f.id === created.id)
                        ? prev
                        : [created, ...prev],
                );
            }
            setFollowupBody('');
        } catch (err: unknown) {
            const axiosErr = err as {
                response?: { data?: { message?: string } };
            };
            setFollowupError(
                axiosErr.response?.data?.message ||
                    'Could not schedule follow-up. Please check the time and try again.',
            );
        } finally {
            setSchedulingFollowup(false);
        }
    };

    const handleSendFollowupNow = async (f: WhatsAppFollowupItem) => {
        if (busyFollowupId !== null) return;
        setBusyFollowupId(f.id);
        setFollowupError(null);
        try {
            const res = await axios.post<{
                followup?: WhatsAppFollowupItem;
                message?: WhatsAppMessageItem;
            }>(`/chat/whatsapp/followups/${f.id}/send-now`);
            const updatedFollowup = res.data.followup;
            setFollowups((prev) =>
                prev.map((item) =>
                    item.id === f.id
                        ? updatedFollowup ?? {
                              ...item,
                              status: 'sent',
                              sent_at: new Date().toISOString(),
                          }
                        : item,
                ),
            );
            if (res.data.message) {
                const sentMsg = res.data.message;
                setMessages((prev) =>
                    prev.some((m) => m.id === sentMsg.id)
                        ? prev
                        : [...prev, sentMsg],
                );
            }
        } catch (err: unknown) {
            const axiosErr = err as {
                response?: { data?: { message?: string } };
            };
            setFollowupError(
                axiosErr.response?.data?.message ||
                    'Failed to send follow-up right now.',
            );
        } finally {
            setBusyFollowupId(null);
        }
    };

    const handleCancelFollowup = async (f: WhatsAppFollowupItem) => {
        if (busyFollowupId !== null) return;
        setBusyFollowupId(f.id);
        setFollowupError(null);
        try {
            const res = await axios.delete<{
                followup?: WhatsAppFollowupItem;
            }>(`/chat/whatsapp/followups/${f.id}`);
            const updatedFollowup = res.data?.followup;
            setFollowups((prev) =>
                prev.map((item) =>
                    item.id === f.id
                        ? updatedFollowup ?? { ...item, status: 'cancelled' }
                        : item,
                ),
            );
        } catch (err: unknown) {
            const axiosErr = err as {
                response?: { data?: { message?: string } };
            };
            setFollowupError(
                axiosErr.response?.data?.message ||
                    'Failed to cancel follow-up.',
            );
        } finally {
            setBusyFollowupId(null);
        }
    };

    const handleAssign = async (assignedUserId: number | null) => {
        if (assigning) return;
        setAssigning(true);
        try {
            const res = await axios.post<{ conversation: WhatsAppConversationItem }>(
                `/chat/whatsapp/conversations/${conversation.id}/assign`,
                { assigned_user_id: assignedUserId },
            );
            if (res.data?.conversation) {
                onConversationUpdated?.(res.data.conversation);
            }
        } finally {
            setAssigning(false);
        }
    };

    const followupTemplates = getFollowupTemplates(clientDisplayName);

    return (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--crm-surface)]">
            {/* Header */}
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                        <Phone className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <h2 className="truncate text-sm font-semibold text-[var(--crm-text)]">
                                {clientDisplayName}
                            </h2>
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                                WhatsApp Client
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--crm-text-muted)]">
                            <span className="font-mono">{conversation.phone_number}</span>
                            {conversation.contact?.company?.name && (
                                <span>· {conversation.contact.company.name}</span>
                            )}
                            {conversation.contact && (
                                <Link
                                    href={`/contacts/${conversation.contact.id}`}
                                    className="inline-flex items-center gap-0.5 font-medium text-[var(--crm-accent)] hover:underline"
                                >
                                    View Contact
                                    <ExternalLink className="h-3 w-3" />
                                </Link>
                            )}
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {currentUserId &&
                        conversation.assigned_user_id !== currentUserId && (
                            <button
                                type="button"
                                disabled={assigning}
                                onClick={() => handleAssign(currentUserId)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                            >
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>
                                    {conversation.assigned_user_id
                                        ? 'Take Over'
                                        : 'Assign to Me'}
                                </span>
                            </button>
                        )}
                    <select
                        aria-label="Assign conversation to team member"
                        disabled={assigning}
                        value={
                            conversation.assigned_user_id
                                ? String(conversation.assigned_user_id)
                                : ''
                        }
                        onChange={(e) =>
                            handleAssign(
                                e.target.value ? Number(e.target.value) : null,
                            )
                        }
                        className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--crm-text)] focus:border-emerald-500 focus:outline-none disabled:opacity-50"
                    >
                        <option value="">Unassigned</option>
                        {members.map((member) => (
                            <option key={member.id} value={member.id}>
                                {member.name}
                            </option>
                        ))}
                    </select>
                    <button
                        type="button"
                        onClick={handleOpenFollowupModal}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                        <span>Auto Follow-Up</span>
                        {scheduledFollowupsCount > 0 && (
                            <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
                                {scheduledFollowupsCount}
                            </span>
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={onOpenSettings}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Settings2 className="h-3.5 w-3.5 text-emerald-600" />
                        {account ? account.phone_number : 'Connect Number'}
                    </button>
                </div>
            </header>

            {(!account || !platformEnabled) && (
                <div className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    {!platformEnabled
                        ? 'SuperAdmin has not enabled the Meta WhatsApp Cloud API yet — outbound messages will be queued locally until enabled.'
                        : 'Connect your workspace WhatsApp Business Phone Number to send live messages.'}
                </div>
            )}

            {/* Scrollable Messages */}
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
                {loading ? (
                    <div className="py-12 text-center text-xs text-[var(--crm-text-muted)]">
                        Loading WhatsApp conversation...
                    </div>
                ) : messages.length === 0 ? (
                    <div className="py-12 text-center text-xs text-[var(--crm-text-muted)]">
                        No WhatsApp messages yet. Send the first message to this client below.
                    </div>
                ) : (
                    messages.map((m) => {
                        const isOut = m.direction === 'outbound';
                        const hasImage = Boolean(m.media_url && m.media_type === 'image');
                        const hasDoc = Boolean(m.media_url && m.media_type !== 'image');
                        return (
                            <div
                                key={m.id}
                                className={`flex ${isOut ? 'justify-end' : 'justify-start'}`}
                            >
                                <div
                                    className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-[13px] shadow-xs ${
                                        isOut
                                            ? 'rounded-br-sm bg-emerald-600 text-white'
                                            : 'rounded-bl-sm border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text)]'
                                    }`}
                                >
                                    {isOut && m.user?.name && (
                                        <div className="mb-0.5 text-[10px] font-semibold opacity-80">
                                            {m.user.name}
                                        </div>
                                    )}

                                    {hasImage && m.media_url && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setPreviewImage({
                                                    url: m.media_url!,
                                                    name: m.media_name || 'Image attachment',
                                                })
                                            }
                                            className="mb-1.5 block overflow-hidden rounded-xl border border-black/10 focus:outline-none focus:ring-2 focus:ring-emerald-300"
                                            title="Click to preview full image"
                                        >
                                            <img
                                                src={m.media_url}
                                                alt={m.media_name || 'WhatsApp image'}
                                                className="max-h-60 w-auto max-w-full object-cover transition hover:opacity-95"
                                            />
                                        </button>
                                    )}

                                    {hasDoc && m.media_url && (
                                        <div
                                            className={`mb-1.5 flex items-center justify-between gap-3 rounded-xl px-3 py-2 ${
                                                isOut
                                                    ? 'bg-emerald-700/60 text-white'
                                                    : 'border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)]'
                                            }`}
                                        >
                                            <div className="flex min-w-0 items-center gap-2">
                                                <span
                                                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                                        isOut
                                                            ? 'bg-white/15 text-white'
                                                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                                    }`}
                                                >
                                                    <FileText className="h-4 w-4" />
                                                </span>
                                                <span className="truncate text-xs font-medium">
                                                    {m.media_name || 'Attachment'}
                                                </span>
                                            </div>
                                            <a
                                                href={m.media_url}
                                                download={m.media_name || true}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                                                    isOut
                                                        ? 'bg-white/15 text-white hover:bg-white/25'
                                                        : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text)] hover:bg-[var(--crm-border)]'
                                                }`}
                                            >
                                                <Download className="h-3.5 w-3.5" />
                                                Download
                                            </a>
                                        </div>
                                    )}

                                    {m.body && (
                                        <p className="whitespace-pre-wrap break-words leading-relaxed">
                                            {m.body}
                                        </p>
                                    )}

                                    <div
                                        className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${
                                            isOut ? 'text-emerald-100' : 'text-[var(--crm-text-muted)]'
                                        }`}
                                    >
                                        <span>
                                            {new Date(m.sent_at || m.created_at).toLocaleTimeString([], {
                                                hour: '2-digit',
                                                minute: '2-digit',
                                            })}
                                        </span>
                                        {isOut && (
                                            <span className="capitalize">· {m.status}</span>
                                        )}
                                    </div>
                                    {m.error_message && (
                                        <div className="mt-1 rounded bg-rose-700/80 px-2 py-0.5 text-[10px] text-white">
                                            {m.error_message}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })
                )}
                <div ref={bottomRef} />
            </div>

            {/* Composer */}
            <form
                onSubmit={handleSend}
                className="shrink-0 border-t border-[var(--crm-border)] bg-[var(--crm-surface)] p-3"
            >
                {attachment && (
                    <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-xs text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                        <div className="flex min-w-0 items-center gap-2">
                            <Paperclip className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            <span className="truncate font-medium">{attachment.name}</span>
                            <span className="shrink-0 text-[11px] opacity-75">
                                ({formatFileSize(attachment.size)})
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={clearAttachment}
                            className="rounded p-0.5 text-emerald-700 hover:bg-emerald-200/60 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                            aria-label="Remove attachment"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                )}

                <input
                    ref={fileInputRef}
                    type="file"
                    onChange={handleFileSelect}
                    className="hidden"
                />

                <div className="flex items-end gap-2">
                    <div className="flex shrink-0 items-center gap-1">
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            title="Attach file or image"
                            aria-label="Attach file"
                            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                        >
                            <Paperclip className="h-4 w-4" />
                        </button>
                        <button
                            type="button"
                            onClick={handleOpenFollowupModal}
                            title="Schedule automated follow-up"
                            aria-label="Auto Follow-Up"
                            className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-amber-600 transition hover:bg-[var(--crm-surface-muted)] dark:text-amber-400"
                        >
                            <Clock className="h-4 w-4" />
                            {scheduledFollowupsCount > 0 && (
                                <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-bold text-white">
                                    {scheduledFollowupsCount}
                                </span>
                            )}
                        </button>
                    </div>

                    <textarea
                        rows={2}
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSend(e);
                            }
                        }}
                        placeholder={`Message ${conversation.contact?.name || conversation.phone_number} on WhatsApp...`}
                        className="flex-1 resize-none rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/40 px-3 py-2 text-sm text-[var(--crm-text)] focus:border-emerald-600 focus:bg-[var(--crm-surface)] focus:outline-none"
                    />
                    <button
                        type="submit"
                        disabled={sending || (!body.trim() && !attachment)}
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                        <Send className="h-3.5 w-3.5" />
                        {sending ? 'Sending...' : 'Send'}
                    </button>
                </div>
            </form>

            {/* Full-Size Image Preview Modal */}
            <Modal
                open={Boolean(previewImage)}
                onClose={() => setPreviewImage(null)}
                title={previewImage?.name || 'Image Preview'}
                maxWidth="2xl"
                footer={
                    previewImage ? (
                        <div className="flex flex-wrap items-center justify-end gap-2">
                            <a
                                href={previewImage.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <ExternalLink className="h-3.5 w-3.5" />
                                Open in New Tab
                            </a>
                            <a
                                href={previewImage.url}
                                download={previewImage.name}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                            >
                                <Download className="h-3.5 w-3.5" />
                                Download
                            </a>
                        </div>
                    ) : null
                }
            >
                {previewImage && (
                    <div className="flex max-h-[70vh] items-center justify-center overflow-auto rounded-lg bg-black/5 p-2 dark:bg-black/30">
                        <img
                            src={previewImage.url}
                            alt={previewImage.name}
                            className="max-h-[65vh] w-auto max-w-full rounded-md object-contain"
                        />
                    </div>
                )}
            </Modal>

            {/* Automated WhatsApp Follow-Ups Modal */}
            <Modal
                open={followupModalOpen}
                onClose={() => setFollowupModalOpen(false)}
                title="Automated WhatsApp Follow-Ups"
                subtitle={`Schedule timed WhatsApp reminders for ${clientDisplayName} (${conversation.phone_number}).`}
                maxWidth="xl"
            >
                <div className="space-y-5">
                    {/* Schedule New Follow-Up Form */}
                    <form
                        onSubmit={handleScheduleFollowup}
                        className="space-y-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3.5"
                    >
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--crm-text)]">
                            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                            Schedule New Follow-Up
                        </div>

                        {followupError && (
                            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                                {followupError}
                            </div>
                        )}

                        <div>
                            <label className="mb-1.5 block text-[11px] font-medium text-[var(--crm-text-muted)]">
                                Send At
                            </label>
                            <div className="mb-2 flex flex-wrap gap-1.5">
                                {FOLLOWUP_DELAY_CHIPS.map((chip) => (
                                    <button
                                        key={chip.label}
                                        type="button"
                                        onClick={() => handleApplyDelay(chip.hours)}
                                        className="rounded-full border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--crm-text)] transition hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400"
                                    >
                                        {chip.label}
                                    </button>
                                ))}
                            </div>
                            <input
                                type="datetime-local"
                                required
                                value={followupSendAt}
                                onChange={(e) => setFollowupSendAt(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-xs text-[var(--crm-text)] focus:border-emerald-600 focus:outline-none"
                            />
                        </div>

                        <div>
                            <label className="mb-1.5 block text-[11px] font-medium text-[var(--crm-text-muted)]">
                                Follow-Up Message
                            </label>
                            <div className="mb-2 flex flex-wrap gap-1.5">
                                {followupTemplates.map((tpl) => (
                                    <button
                                        key={tpl.label}
                                        type="button"
                                        onClick={() => setFollowupBody(tpl.body)}
                                        className="rounded-full border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-[11px] font-medium text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                                    >
                                        {tpl.label}
                                    </button>
                                ))}
                            </div>
                            <textarea
                                rows={3}
                                required
                                value={followupBody}
                                onChange={(e) => setFollowupBody(e.target.value)}
                                placeholder="Write the WhatsApp follow-up message to send automatically..."
                                className="w-full resize-none rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-xs text-[var(--crm-text)] focus:border-emerald-600 focus:outline-none"
                            />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--crm-text)]">
                                <input
                                    type="checkbox"
                                    checked={cancelOnReply}
                                    onChange={(e) => setCancelOnReply(e.target.checked)}
                                    className="h-3.5 w-3.5 rounded border-[var(--crm-border-strong)] text-emerald-600 focus:ring-emerald-500"
                                />
                                <span>Auto-cancel if client replies first</span>
                            </label>

                            <button
                                type="submit"
                                disabled={
                                    schedulingFollowup ||
                                    !followupBody.trim() ||
                                    !followupSendAt
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                            >
                                <Clock className="h-3.5 w-3.5" />
                                {schedulingFollowup ? 'Scheduling...' : 'Schedule Follow-Up'}
                            </button>
                        </div>
                    </form>

                    {/* Scheduled & Recent Follow-Ups List */}
                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                            <h3 className="text-xs font-semibold text-[var(--crm-text)]">
                                Scheduled &amp; Recent Follow-Ups
                            </h3>
                            <span className="text-[11px] text-[var(--crm-text-muted)]">
                                {scheduledFollowupsCount} scheduled · {followups.length} total
                            </span>
                        </div>

                        {followupsLoading && followups.length === 0 ? (
                            <div className="rounded-xl border border-[var(--crm-border)] py-6 text-center text-xs text-[var(--crm-text-muted)]">
                                Loading follow-ups...
                            </div>
                        ) : followups.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-[var(--crm-border-strong)] py-6 text-center text-xs text-[var(--crm-text-muted)]">
                                No automated follow-ups scheduled for this conversation yet.
                            </div>
                        ) : (
                            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                                {followups.map((f) => {
                                    const isBusy = busyFollowupId === f.id;
                                    return (
                                        <div
                                            key={f.id}
                                            className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3"
                                        >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span
                                                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${
                                                            FOLLOWUP_STATUS_STYLES[f.status] ??
                                                            FOLLOWUP_STATUS_STYLES.scheduled
                                                        }`}
                                                    >
                                                        {f.status}
                                                    </span>
                                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--crm-text)]">
                                                        <Clock className="h-3 w-3 text-[var(--crm-text-muted)]" />
                                                        {new Date(f.send_at).toLocaleString([], {
                                                            dateStyle: 'medium',
                                                            timeStyle: 'short',
                                                        })}
                                                    </span>
                                                    {f.cancel_on_reply && (
                                                        <span className="rounded-md bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[10px] text-[var(--crm-text-muted)]">
                                                            Auto-cancel on reply
                                                        </span>
                                                    )}
                                                </div>

                                                {f.status === 'scheduled' && (
                                                    <div className="flex items-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            disabled={isBusy}
                                                            onClick={() => handleSendFollowupNow(f)}
                                                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                                                        >
                                                            <Send className="h-3 w-3" />
                                                            Send Now
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={isBusy}
                                                            onClick={() => handleCancelFollowup(f)}
                                                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
                                                        >
                                                            <Ban className="h-3 w-3" />
                                                            Cancel
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                            <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--crm-text-muted)]">
                                                {f.message_body}
                                            </p>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </Modal>
        </div>
    );
}

export function WhatsAppAccountModal({
    open,
    onClose,
    account,
    webhookUrl,
}: {
    open: boolean;
    onClose: () => void;
    account: WhatsAppAccountItem | null;
    webhookUrl: string;
}) {
    const [displayName, setDisplayName] = useState(account?.display_name ?? '');
    const [phoneNumber, setPhoneNumber] = useState(account?.phone_number ?? '');
    const [phoneNumberId, setPhoneNumberId] = useState(account?.phone_number_id ?? '');
    const [wabaId, setWabaId] = useState(account?.waba_id ?? '');
    const [verifyToken, setVerifyToken] = useState(account?.webhook_verify_token ?? '');
    const [saving, setSaving] = useState(false);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        router.post(
            '/chat/whatsapp/account',
            {
                display_name: displayName,
                phone_number: phoneNumber,
                phone_number_id: phoneNumberId,
                waba_id: wabaId || null,
                webhook_verify_token: verifyToken || null,
                is_active: true,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    onClose();
                },
                onFinish: () => setSaving(false),
            },
        );
    };

    const inputCls =
        'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-xs text-[var(--crm-text)] focus:border-emerald-600 focus:outline-none';

    return (
        <Modal
            open={open}
            onClose={onClose}
            title="Connect Workspace WhatsApp Number"
            subtitle="Connect your business WhatsApp Phone Number ID to chat with clients directly inside ModrixCRM."
            maxWidth="md"
        >
            <form onSubmit={handleSubmit} className="space-y-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--crm-text)]">
                            Display Name
                        </label>
                        <input
                            type="text"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            placeholder="Acme Sales WhatsApp"
                            className={inputCls}
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--crm-text)]">
                            WhatsApp Phone Number *
                        </label>
                        <input
                            type="text"
                            required
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value)}
                            placeholder="+971 50 123 4567"
                            className={inputCls}
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--crm-text)]">
                            Meta Phone Number ID *
                        </label>
                        <input
                            type="text"
                            required
                            value={phoneNumberId}
                            onChange={(e) => setPhoneNumberId(e.target.value)}
                            placeholder="e.g. 109876543210987"
                            className={inputCls}
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--crm-text)]">
                            WhatsApp Business Account (WABA) ID
                        </label>
                        <input
                            type="text"
                            value={wabaId}
                            onChange={(e) => setWabaId(e.target.value)}
                            placeholder="Optional"
                            className={inputCls}
                        />
                    </div>
                    <div className="sm:col-span-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2 text-[11px] text-[var(--crm-text-muted)]">
                        <span className="font-semibold text-[var(--crm-text)]">
                            Where to find these IDs:
                        </span>{' '}
                        Open{' '}
                        <span className="font-medium text-[var(--crm-text)]">
                            Meta for Developers → Your App → WhatsApp → API Setup
                        </span>{' '}
                        (or{' '}
                        <span className="font-medium text-[var(--crm-text)]">
                            WhatsApp Manager → Account tools → Phone numbers
                        </span>
                        ). API authentication uses the platform System Access Token configured by SuperAdmin.
                    </div>
                    <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-[var(--crm-text)]">
                            Webhook Verify Token
                        </label>
                        <input
                            type="text"
                            value={verifyToken}
                            onChange={(e) => setVerifyToken(e.target.value)}
                            placeholder="Auto-generated if left blank"
                            className={inputCls}
                        />
                    </div>
                </div>

                <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 text-[11px] text-[var(--crm-text-muted)]">
                    <div className="font-semibold text-[var(--crm-text)]">
                        Webhook Callback URL (paste in Meta WhatsApp App):
                    </div>
                    <code className="mt-1 block break-all rounded bg-[var(--crm-surface)] px-2 py-1 font-mono text-[11px] text-[var(--crm-text)]">
                        {webhookUrl}
                    </code>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs font-medium text-[var(--crm-text)]"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {saving ? 'Connecting...' : 'Save WhatsApp Connection'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}

export function NewWhatsAppClientModal({
    open,
    onClose,
    contacts,
    onCreated,
}: {
    open: boolean;
    onClose: () => void;
    contacts: WhatsAppContactOption[];
    onCreated: (conversation: WhatsAppConversationItem) => void;
}) {
    const [contactId, setContactId] = useState('');
    const [contactQuery, setContactQuery] = useState('');
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [phoneNumber, setPhoneNumber] = useState('');
    const [contactName, setContactName] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const suggestions = React.useMemo(() => {
        const q = contactQuery.trim().toLowerCase();
        if (!q) return [];
        return contacts
            .filter(
                (c) =>
                    c.name.toLowerCase().includes(q) ||
                    (c.phone ?? '').toLowerCase().includes(q) ||
                    (c.email ?? '').toLowerCase().includes(q),
            )
            .slice(0, 8);
    }, [contacts, contactQuery]);

    const handlePickSuggestion = (match: WhatsAppContactOption) => {
        setContactId(String(match.id));
        setContactQuery(match.name);
        setContactName(match.name);
        if (match.phone) setPhoneNumber(match.phone);
        setDropdownOpen(false);
    };

    const handleClearContact = () => {
        setContactId('');
        setContactQuery('');
        setDropdownOpen(false);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!phoneNumber.trim() || submitting) return;
        setSubmitting(true);
        try {
            const res = await axios.post<{ conversation: WhatsAppConversationItem }>(
                '/chat/whatsapp/conversations',
                {
                    contact_id: contactId ? Number(contactId) : null,
                    phone_number: phoneNumber.trim(),
                    contact_name: contactName.trim() || undefined,
                },
            );
            if (res.data.conversation) {
                onCreated(res.data.conversation);
                setContactId('');
                setContactQuery('');
                setDropdownOpen(false);
                setPhoneNumber('');
                setContactName('');
                onClose();
            }
        } finally {
            setSubmitting(false);
        }
    };

    const inputCls =
        'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-xs text-[var(--crm-text)] focus:border-emerald-600 focus:outline-none';

    return (
        <Modal
            open={open}
            onClose={onClose}
            title="Start WhatsApp Client Chat"
            subtitle="Search an existing CRM client contact by name or enter any WhatsApp number."
            maxWidth="md"
        >
            <form onSubmit={handleSubmit} className="space-y-3.5">
                <div className="relative">
                    <label className="mb-1 block text-xs font-medium text-[var(--crm-text)]">
                        CRM Client Contact (Optional)
                    </label>
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            value={contactQuery}
                            onChange={(e) => {
                                setContactQuery(e.target.value);
                                setContactId('');
                                setDropdownOpen(e.target.value.trim().length > 0);
                            }}
                            onFocus={() => {
                                if (contactQuery.trim().length > 0 && !contactId) {
                                    setDropdownOpen(true);
                                }
                            }}
                            placeholder="Type client name, phone, or email to search..."
                            className={`${inputCls} pl-8 pr-7`}
                        />
                        {contactQuery && (
                            <button
                                type="button"
                                onClick={handleClearContact}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                aria-label="Clear search"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        )}
                    </div>

                    {dropdownOpen && contactQuery.trim().length > 0 && (
                        <div className="absolute left-0 right-0 z-40 mt-1 max-h-48 overflow-y-auto rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] shadow-lg">
                            {suggestions.length === 0 ? (
                                <div className="px-3 py-2.5 text-xs text-[var(--crm-text-muted)]">
                                    No matching CRM contacts for &ldquo;{contactQuery}&rdquo;.
                                </div>
                            ) : (
                                <ul className="divide-y divide-[var(--crm-border)]">
                                    {suggestions.map((c) => (
                                        <li key={c.id}>
                                            <button
                                                type="button"
                                                onClick={() => handlePickSuggestion(c)}
                                                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <div className="min-w-0">
                                                    <div className="truncate font-semibold text-[var(--crm-text)]">
                                                        {c.name}
                                                    </div>
                                                    {c.email && (
                                                        <div className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                                            {c.email}
                                                        </div>
                                                    )}
                                                </div>
                                                <span className="shrink-0 font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                                                    {c.phone || 'No phone'}
                                                </span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    )}
                </div>
                <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--crm-text)]">
                        Client WhatsApp Number *
                    </label>
                    <input
                        type="text"
                        required
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="+971 50 123 4567"
                        className={inputCls}
                    />
                </div>
                <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--crm-text)]">
                        Client Name
                    </label>
                    <input
                        type="text"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Client name"
                        className={inputCls}
                    />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs font-medium text-[var(--crm-text)]"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={submitting || !phoneNumber.trim()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        {submitting ? 'Opening...' : 'Start WhatsApp Chat'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
