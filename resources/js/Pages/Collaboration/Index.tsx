import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowRight,
    AtSign,
    Check,
    CornerUpLeft,
    Download,
    FileText,
    Hash,
    Image as ImageIcon,
    Lock,
    Megaphone,
    Menu,
    MessageSquare,
    Paperclip,
    Pencil,
    Phone,
    Pin,
    PinOff,
    Plus,
    Search,
    Send,
    Settings2,
    SmilePlus,
    Trash2,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Modal from '@/Components/Modal';
import { getEchoInstance, type EchoClientConfig } from '@/lib/echo';
import {
    NewWhatsAppClientModal,
    WhatsAppAccountModal,
    WhatsAppChatWindow,
    type WhatsAppAccountItem,
    type WhatsAppContactOption,
    type WhatsAppConversationItem,
    type WhatsAppMessageItem,
} from '@/Components/Collaboration/WhatsAppPane';
import type { PageProps, User } from '@/types';
import type {
    ChatAttachment,
    ChatChannel,
    ChatChannelType,
    ChatMessage,
    CollaborationSettings,
} from '@/types/collaboration';

interface CollaborationIndexProps {
    channels: ChatChannel[];
    activeChannel: ChatChannel | null;
    messages: ChatMessage[];
    members: User[];
    chatSettings?: Partial<CollaborationSettings>;
    whatsappAccount?: WhatsAppAccountItem | null;
    whatsappConversations?: WhatsAppConversationItem[];
    whatsappContacts?: WhatsAppContactOption[];
    whatsappWebhookUrl?: string;
    platformWhatsappEnabled?: boolean;
    echoConfig?: EchoClientConfig | null;
}

const DEFAULT_SETTINGS: CollaborationSettings = {
    allow_direct_messages: true,
    allow_private_channels: true,
    allow_file_attachments: true,
    allow_message_edit: true,
    allow_message_delete: true,
    allow_reactions: true,
    allow_pinned_messages: true,
    max_attachment_mb: 10,
    retention_days: 365,
};

const QUICK_REACTIONS = ['👍', '❤️', '🎉', '👀', '✅'] as const;

function getInitials(name?: string | null): string {
    if (!name) return '?';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function formatTime(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateDivider(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    const sameDay = (a: Date, b: Date) =>
        a.getFullYear() === b.getFullYear() &&
        a.getMonth() === b.getMonth() &&
        a.getDate() === b.getDate();

    if (sameDay(d, today)) return 'Today';
    if (sameDay(d, yesterday)) return 'Yesterday';
    return d.toLocaleDateString([], {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: d.getFullYear() !== today.getFullYear() ? 'numeric' : undefined,
    });
}

function formatFileSize(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getDirectChannelPeer(
    channel: ChatChannel,
    currentUserId: number | null,
    allMembers: User[],
): User | null {
    if (channel.members && channel.members.length > 0) {
        const other = channel.members.find((m) => m.user_id !== currentUserId);
        if (other?.user) return other.user;
        if (other) {
            const found = allMembers.find((u) => u.id === other.user_id);
            if (found) return found;
        }
    }
    return null;
}

function getChannelDisplayName(
    channel: ChatChannel,
    currentUserId: number | null,
    allMembers: User[],
): string {
    if (channel.type === 'direct') {
        const peer = getDirectChannelPeer(channel, currentUserId, allMembers);
        if (peer) return peer.name;
    }
    return channel.name;
}

function renderMessageBody(body: string, memberNames: string[]): React.ReactNode {
    if (!body) return null;
    if (memberNames.length === 0) return body;

    const escaped = memberNames
        .filter((n) => n.trim().length > 0)
        .sort((a, b) => b.length - a.length)
        .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

    if (escaped.length === 0) return body;

    const regex = new RegExp(`(@(?:${escaped.join('|')}))`, 'gi');
    const parts = body.split(regex);

    return parts.map((part, idx) => {
        if (part.startsWith('@') && regex.test(part)) {
            regex.lastIndex = 0;
            return (
                <span
                    key={idx}
                    className="rounded bg-[var(--crm-primary)]/15 px-1 py-0.5 font-medium text-[var(--crm-primary)]"
                >
                    {part}
                </span>
            );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
}

function ChannelTypeIcon({
    type,
    className = 'h-4 w-4 shrink-0',
}: {
    type: ChatChannelType;
    className?: string;
}) {
    if (type === 'private') return <Lock className={className} />;
    if (type === 'announcement') return <Megaphone className={className} />;
    return <Hash className={className} />;
}

export default function CollaborationIndex({
    channels,
    activeChannel,
    messages,
    members,
    chatSettings,
    whatsappAccount = null,
    whatsappConversations = [],
    whatsappContacts = [],
    whatsappWebhookUrl = '',
    platformWhatsappEnabled = false,
    echoConfig = null,
}: CollaborationIndexProps) {
    const page = usePage<PageProps>();
    const { auth, currentRole, currentOrg } = page.props;
    const currentUser = auth.user;
    const currentUserId = currentUser?.id ?? null;
    const isAdminOrOwner = currentRole === 'owner' || currentRole === 'admin';

    const chatMode: 'choose' | 'team' | 'clients' = useMemo(() => {
        const queryString = page.url.includes('?') ? page.url.split('?')[1] : '';
        const params = new URLSearchParams(queryString);
        const modeParam = params.get('mode');
        if (modeParam === 'team') return 'team';
        if (modeParam === 'clients') return 'clients';
        if (params.has('channel')) return 'team';
        return 'choose';
    }, [page.url]);

    const settings: CollaborationSettings = useMemo(
        () => ({ ...DEFAULT_SETTINGS, ...(chatSettings ?? {}) }),
        [chatSettings],
    );

    const [localMessages, setLocalMessages] = useState<ChatMessage[]>(messages);
    const [waConversations, setWaConversations] =
        useState<WhatsAppConversationItem[]>(whatsappConversations);
    const [activeWaConv, setActiveWaConv] =
        useState<WhatsAppConversationItem | null>(null);
    const [waSearch, setWaSearch] = useState('');
    const [waAssigneeFilter, setWaAssigneeFilter] = useState<
        'all' | 'mine' | 'unassigned'
    >('all');
    const [waSettingsOpen, setWaSettingsOpen] = useState(false);
    const [newWaOpen, setNewWaOpen] = useState(false);
    const [incomingWaMsg, setIncomingWaMsg] =
        useState<WhatsAppMessageItem | null>(null);
    const [echoConnected, setEchoConnected] = useState(false);

    useEffect(() => {
        setWaConversations(whatsappConversations);
    }, [whatsappConversations]);

    const handleWaConversationUpdated = useCallback(
        (updated: WhatsAppConversationItem) => {
            setWaConversations((prev) =>
                prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)),
            );
            setActiveWaConv((prev) =>
                prev && prev.id === updated.id ? { ...prev, ...updated } : prev,
            );
        },
        [],
    );

    // Auto-select the first WhatsApp conversation in Client Chat mode
    useEffect(() => {
        if (chatMode === 'clients' && !activeWaConv && waConversations.length > 0) {
            setActiveWaConv(waConversations[0]);
        }
    }, [chatMode, activeWaConv, waConversations]);

    const filteredWaConversations = useMemo(() => {
        const q = waSearch.trim().toLowerCase();
        return waConversations.filter((conv) => {
            if (waAssigneeFilter === 'mine' && conv.assigned_user_id !== currentUserId) {
                return false;
            }
            if (waAssigneeFilter === 'unassigned' && conv.assigned_user_id) {
                return false;
            }
            if (!q) return true;
            const name = (conv.contact?.name || conv.contact_name || '').toLowerCase();
            const phone = (conv.phone_number || '').toLowerCase();
            const preview = (conv.latest_message?.body || '').toLowerCase();
            return name.includes(q) || phone.includes(q) || preview.includes(q);
        });
    }, [waConversations, waSearch, waAssigneeFilter, currentUserId]);

    // Real-time Laravel Echo subscription for Staff Chat & WhatsApp Client Chat
    useEffect(() => {
        const orgId = currentOrg?.id;
        if (!orgId || !echoConfig?.enabled || !echoConfig?.key) {
            setEchoConnected(false);
            return;
        }

        const echo = getEchoInstance(echoConfig);
        if (!echo) {
            setEchoConnected(false);
            return;
        }

        setEchoConnected(true);

        const chName = activeChannel
            ? `chat.org.${orgId}.channel.${activeChannel.id}`
            : null;
        if (chName) {
            echo.private(chName).listen(
                '.chat.message.sent',
                (payload: { message?: ChatMessage }) => {
                    if (!payload?.message) return;
                    setLocalMessages((prev) =>
                        prev.some((m) => m.id === payload.message!.id)
                            ? prev
                            : [...prev, payload.message!],
                    );
                },
            );
        }

        const waChannelName = `chat.org.${orgId}.whatsapp`;
        echo.private(waChannelName).listen(
            '.whatsapp.message.received',
            (payload: { conversationId?: number; message?: WhatsAppMessageItem }) => {
                if (payload?.message) {
                    const msg = payload.message;
                    setIncomingWaMsg(msg);
                    setWaConversations((prev) =>
                        prev.map((c) =>
                            c.id === msg.conversation_id
                                ? {
                                      ...c,
                                      latest_message: msg,
                                      last_message_at: msg.created_at,
                                  }
                                : c,
                        ),
                    );
                }
            },
        );

        return () => {
            if (chName) {
                echo.leave(chName);
            }
            echo.leave(waChannelName);
        };
    }, [currentOrg?.id, activeChannel?.id, echoConfig]);
    const [sidebarSearch, setSidebarSearch] = useState('');
    const [channelSearch, setChannelSearch] = useState('');
    const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
    const [pinnedDrawerOpen, setPinnedDrawerOpen] = useState(false);

    // Modals
    const [newChannelOpen, setNewChannelOpen] = useState(false);
    const [newChannelName, setNewChannelName] = useState('');
    const [newChannelType, setNewChannelType] = useState<ChatChannelType>('channel');
    const [newChannelDescription, setNewChannelDescription] = useState('');
    const [newChannelMemberIds, setNewChannelMemberIds] = useState<number[]>([]);
    const [creatingChannel, setCreatingChannel] = useState(false);

    const [dmModalOpen, setDmModalOpen] = useState(false);
    const [dmSearch, setDmSearch] = useState('');
    const [startingDmId, setStartingDmId] = useState<number | null>(null);

    const [addMemberModalOpen, setAddMemberModalOpen] = useState(false);
    const [addMemberSearch, setAddMemberSearch] = useState('');
    const [addingMemberId, setAddingMemberId] = useState<number | null>(null);
    const [previewImage, setPreviewImage] = useState<ChatAttachment | null>(null);

    // Composer state
    const [composerBody, setComposerBody] = useState('');
    const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
    const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
    const [attachmentError, setAttachmentError] = useState<string | null>(null);
    const [sendingMessage, setSendingMessage] = useState(false);

    // Mention dropdown state
    const [mentionOpen, setMentionOpen] = useState(false);
    const [mentionQuery, setMentionQuery] = useState('');
    const [mentionIndex, setMentionIndex] = useState(0);

    // Inline message edit & reaction popover
    const [editingMessageId, setEditingMessageId] = useState<number | null>(null);
    const [editingBody, setEditingBody] = useState('');
    const [savingEdit, setSavingEdit] = useState(false);
    const [reactionPickerMessageId, setReactionPickerMessageId] = useState<number | null>(null);

    const messagesEndRef = useRef<HTMLDivElement | null>(null);
    const messageStreamRef = useRef<HTMLDivElement | null>(null);
    const composerRef = useRef<HTMLTextAreaElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const prevChannelIdRef = useRef<number | null>(activeChannel?.id ?? null);
    const prevMessageCountRef = useRef<number>(messages.length);

    // Sync localMessages with Inertia prop changes
    useEffect(() => {
        setLocalMessages(messages);
    }, [messages]);

    // Auto-scroll when switching channels or when new messages arrive
    useEffect(() => {
        const channelChanged = prevChannelIdRef.current !== (activeChannel?.id ?? null);
        const countIncreased = localMessages.length > prevMessageCountRef.current;

        if (channelChanged) {
            setReplyingTo(null);
            setEditingMessageId(null);
            setReactionPickerMessageId(null);
            setChannelSearch('');
            setPinnedDrawerOpen(false);
            messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
        } else if (countIncreased) {
            const container = messageStreamRef.current;
            const nearBottom =
                !container ||
                container.scrollHeight - container.scrollTop - container.clientHeight < 220;
            if (nearBottom) {
                messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
            }
        }

        prevChannelIdRef.current = activeChannel?.id ?? null;
        prevMessageCountRef.current = localMessages.length;
    }, [activeChannel?.id, localMessages.length]);

    // Lightweight 8-second polling for active channel messages
    useEffect(() => {
        if (chatMode !== 'team' || !activeChannel?.id) return;
        const channelId = activeChannel.id;
        let cancelled = false;

        const poll = async () => {
            try {
                const res = await axios.get(`/chat/channels/${channelId}/messages`);
                if (cancelled) return;
                const incoming: ChatMessage[] = Array.isArray(res.data)
                    ? res.data
                    : Array.isArray(res.data?.messages)
                      ? res.data.messages
                      : Array.isArray(res.data?.data)
                        ? res.data.data
                        : [];
                if (incoming.length > 0 || res.status === 200) {
                    setLocalMessages(incoming);
                }
            } catch {
                // Silent retry on next interval
            }
        };

        const interval = window.setInterval(poll, 8000);
        return () => {
            cancelled = true;
            window.clearInterval(interval);
        };
    }, [chatMode, activeChannel?.id]);

    // Filtered sidebar lists
    const { groupChannels, directChannels } = useMemo(() => {
        const q = sidebarSearch.trim().toLowerCase();
        const groups: ChatChannel[] = [];
        const directs: ChatChannel[] = [];

        for (const ch of channels) {
            if (ch.is_archived) continue;
            const displayName = getChannelDisplayName(ch, currentUserId, members);
            const matches =
                !q ||
                displayName.toLowerCase().includes(q) ||
                ch.name.toLowerCase().includes(q) ||
                (ch.description ?? '').toLowerCase().includes(q);

            if (!matches) continue;

            if (ch.type === 'direct') {
                directs.push(ch);
            } else {
                groups.push(ch);
            }
        }

        return { groupChannels: groups, directChannels: directs };
    }, [channels, sidebarSearch, currentUserId, members]);

    // Filtered messages for search-in-channel
    const visibleMessages = useMemo(() => {
        const q = channelSearch.trim().toLowerCase();
        if (!q) return localMessages;
        return localMessages.filter(
            (m) =>
                m.body.toLowerCase().includes(q) ||
                (m.user?.name ?? '').toLowerCase().includes(q),
        );
    }, [localMessages, channelSearch]);

    const pinnedMessages = useMemo(
        () => localMessages.filter((m) => m.is_pinned),
        [localMessages],
    );

    const memberNames = useMemo(() => members.map((m) => m.name), [members]);

    const mentionCandidates = useMemo(() => {
        const q = mentionQuery.trim().toLowerCase();
        return members
            .filter((u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
            .slice(0, 8);
    }, [members, mentionQuery]);

    const activeChannelMemberIds = useMemo(() => {
        const set = new Set<number>();
        activeChannel?.members?.forEach((m) => set.add(m.user_id));
        return set;
    }, [activeChannel?.members]);

    const availableMembersToAdd = useMemo(() => {
        const q = addMemberSearch.trim().toLowerCase();
        return members.filter((u) => {
            if (activeChannelMemberIds.has(u.id)) return false;
            if (!q) return true;
            return (
                u.name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                (u.title ?? '').toLowerCase().includes(q)
            );
        });
    }, [members, activeChannelMemberIds, addMemberSearch]);

    const availableDmMembers = useMemo(() => {
        const q = dmSearch.trim().toLowerCase();
        return members.filter((u) => {
            if (u.id === currentUserId) return false;
            if (!q) return true;
            return (
                u.name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                (u.title ?? '').toLowerCase().includes(q)
            );
        });
    }, [members, currentUserId, dmSearch]);

    const handleSelectChannel = useCallback((channel: ChatChannel) => {
        setMobileSidebarOpen(false);
        if (channel.unread_count && channel.unread_count > 0) {
            axios.post(`/chat/channels/${channel.id}/read`).catch(() => {});
        }
        router.get(
            '/chat',
            { mode: 'team', channel: channel.id },
            { preserveState: true, preserveScroll: true },
        );
    }, []);

    const handleCreateChannel = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedName = newChannelName.trim();
        if (!trimmedName || creatingChannel) return;

        setCreatingChannel(true);
        router.post(
            '/chat/channels',
            {
                name: trimmedName,
                type: newChannelType,
                description: newChannelDescription.trim() || null,
                member_ids: newChannelMemberIds,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setNewChannelOpen(false);
                    setNewChannelName('');
                    setNewChannelType('channel');
                    setNewChannelDescription('');
                    setNewChannelMemberIds([]);
                },
                onFinish: () => setCreatingChannel(false),
            },
        );
    };

    const handleStartDirect = (member: User) => {
        if (startingDmId !== null) return;
        setStartingDmId(member.id);
        router.post(
            '/chat/direct',
            { user_id: member.id },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setDmModalOpen(false);
                    setDmSearch('');
                },
                onFinish: () => setStartingDmId(null),
            },
        );
    };

    const handleAddMember = (member: User) => {
        if (!activeChannel || addingMemberId !== null) return;
        setAddingMemberId(member.id);
        router.post(
            `/chat/channels/${activeChannel.id}/members`,
            { user_id: member.id },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setAddMemberSearch('');
                },
                onFinish: () => setAddingMemberId(null),
            },
        );
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] ?? null;
        setAttachmentError(null);
        if (!file) {
            setAttachmentFile(null);
            return;
        }
        const maxBytes = settings.max_attachment_mb * 1024 * 1024;
        if (file.size > maxBytes) {
            setAttachmentError(
                `File exceeds the ${settings.max_attachment_mb} MB limit (${formatFileSize(file.size)}).`,
            );
            e.target.value = '';
            return;
        }
        setAttachmentFile(file);
    };

    const handleSendMessage = async (e?: React.FormEvent) => {
        e?.preventDefault();
        if (!activeChannel || sendingMessage) return;
        const trimmed = composerBody.trim();
        if (!trimmed && !attachmentFile) return;

        setSendingMessage(true);
        try {
            const bodyText =
                trimmed || (attachmentFile ? `Shared ${attachmentFile.name}` : '');
            let res;
            if (attachmentFile) {
                const formData = new FormData();
                formData.append('body', bodyText);
                if (replyingTo?.id) {
                    formData.append('parent_id', String(replyingTo.id));
                }
                formData.append('attachment', attachmentFile);
                res = await axios.post<{ message?: ChatMessage }>(
                    `/chat/channels/${activeChannel.id}/messages`,
                    formData,
                    { headers: { 'Content-Type': 'multipart/form-data' } },
                );
            } else {
                res = await axios.post<{ message?: ChatMessage }>(
                    `/chat/channels/${activeChannel.id}/messages`,
                    {
                        body: bodyText,
                        parent_id: replyingTo?.id ?? null,
                    },
                );
            }

            if (res.data?.message) {
                const created = res.data.message;
                setLocalMessages((prev) =>
                    prev.some((m) => m.id === created.id) ? prev : [...prev, created],
                );
            }

            setComposerBody('');
            setReplyingTo(null);
            setAttachmentFile(null);
            setAttachmentError(null);
            setMentionOpen(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
            composerRef.current?.focus();
            window.requestAnimationFrame(() => {
                messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
            });
        } catch (err: any) {
            setAttachmentError(
                err?.response?.data?.message || 'Failed to send message.',
            );
        } finally {
            setSendingMessage(false);
        }
    };

    const handleStartEdit = (message: ChatMessage) => {
        setEditingMessageId(message.id);
        setEditingBody(message.body);
        setReactionPickerMessageId(null);
    };

    const handleSaveEdit = async (messageId: number) => {
        const trimmed = editingBody.trim();
        if (!trimmed || savingEdit) return;
        setSavingEdit(true);
        try {
            const res = await axios.put<{ message?: ChatMessage }>(
                `/chat/messages/${messageId}`,
                { body: trimmed },
            );
            setLocalMessages((prev) =>
                prev.map((m) =>
                    m.id === messageId
                        ? res.data?.message ?? {
                              ...m,
                              body: trimmed,
                              edited_at: new Date().toISOString(),
                          }
                        : m,
                ),
            );
            setEditingMessageId(null);
            setEditingBody('');
        } finally {
            setSavingEdit(false);
        }
    };

    const handleDeleteMessage = async (message: ChatMessage) => {
        if (!window.confirm('Delete this message permanently?')) return;
        try {
            await axios.delete(`/chat/messages/${message.id}`);
            setLocalMessages((prev) => prev.filter((m) => m.id !== message.id));
        } catch {
            // ignore
        }
    };

    const handleTogglePin = async (message: ChatMessage) => {
        try {
            await axios.post(`/chat/messages/${message.id}/pin`);
            setLocalMessages((prev) =>
                prev.map((m) =>
                    m.id === message.id ? { ...m, is_pinned: !m.is_pinned } : m,
                ),
            );
        } catch {
            // ignore
        }
    };

    const handleToggleReaction = async (message: ChatMessage, emoji: string) => {
        if (!settings.allow_reactions || currentUserId === null) return;
        setReactionPickerMessageId(null);

        // Optimistic update
        setLocalMessages((prev) =>
            prev.map((m) => {
                if (m.id !== message.id) return m;
                const currentReactions = { ...(m.reactions ?? {}) };
                const existing = currentReactions[emoji] ?? [];
                const nextUsers = existing.includes(currentUserId)
                    ? existing.filter((id) => id !== currentUserId)
                    : [...existing, currentUserId];
                if (nextUsers.length === 0) {
                    delete currentReactions[emoji];
                } else {
                    currentReactions[emoji] = nextUsers;
                }
                return { ...m, reactions: currentReactions };
            }),
        );

        try {
            await axios.post(`/chat/messages/${message.id}/react`, { emoji });
        } catch {
            // ignore
        }
    };

    // Handle composer input & @mention detection
    const handleComposerChange = (value: string) => {
        setComposerBody(value);
        const cursor = composerRef.current?.selectionStart ?? value.length;
        const textBeforeCursor = value.slice(0, cursor);
        const mentionMatch = textBeforeCursor.match(/(?:^|\s)@([^\s@]*)$/);
        if (mentionMatch) {
            setMentionOpen(true);
            setMentionQuery(mentionMatch[1] ?? '');
            setMentionIndex(0);
        } else {
            setMentionOpen(false);
            setMentionQuery('');
        }
    };

    const insertMention = (member: User) => {
        const el = composerRef.current;
        const cursor = el?.selectionStart ?? composerBody.length;
        const before = composerBody.slice(0, cursor);
        const after = composerBody.slice(cursor);
        const replacedBefore = before.replace(/@([^\s@]*)$/, `@${member.name} `);
        const nextValue =
            replacedBefore === before
                ? `${before}${before.endsWith(' ') || before.length === 0 ? '' : ' '}@${member.name} ${after}`
                : `${replacedBefore}${after}`;

        setComposerBody(nextValue);
        setMentionOpen(false);
        setMentionQuery('');
        window.requestAnimationFrame(() => {
            el?.focus();
        });
    };

    const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (mentionOpen && mentionCandidates.length > 0) {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                setMentionIndex((i) => (i + 1) % mentionCandidates.length);
                return;
            }
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                setMentionIndex((i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length);
                return;
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                insertMention(mentionCandidates[mentionIndex] ?? mentionCandidates[0]);
                return;
            }
            if (e.key === 'Escape') {
                e.preventDefault();
                setMentionOpen(false);
                return;
            }
        }

        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSendMessage();
        }
    };

    const activeDisplayName = activeChannel
        ? getChannelDisplayName(activeChannel, currentUserId, members)
        : 'Team Chat';
    const activeDirectPeer =
        activeChannel?.type === 'direct'
            ? getDirectChannelPeer(activeChannel, currentUserId, members)
            : null;
    const activeMemberCount =
        activeChannel?.members_count ?? activeChannel?.members?.length ?? 0;

    const pageProps = usePage().props as Record<string, unknown>;
    const hiddenModules = Array.isArray(pageProps.hiddenModules)
        ? (pageProps.hiddenModules as string[])
        : [];
    const clientChatWhatsappHidden = hiddenModules.includes(
        'client_chat_whatsapp',
    );

    if (chatMode === 'choose') {
        const waConnected = Boolean(whatsappAccount?.is_active || platformWhatsappEnabled);
        return (
            <AppLayout
                title="Choose Chat Workspace"
                subtitle="Select whether you want to message your team or chat with CRM clients"
                headerIcon={<MessageSquare className="h-5 w-5" />}
            >
                <Head title="Choose Chat Workspace" />

                <div className="flex min-h-[calc(100vh-16.5rem)] items-center justify-center py-8">
                    <div className="w-full max-w-3xl">
                        <div className="mb-6 text-center">
                            <h2 className="text-lg font-semibold text-[var(--crm-text)]">
                                Where would you like to chat?
                            </h2>
                            <p className="mt-1 text-xs text-[var(--crm-text-muted)]">
                                {clientChatWhatsappHidden
                                    ? 'Open internal staff collaboration.'
                                    : 'Choose between internal staff collaboration or direct client messaging on WhatsApp.'}
                            </p>
                        </div>

                        <div className={`grid grid-cols-1 gap-5 ${clientChatWhatsappHidden ? 'mx-auto max-w-md' : 'md:grid-cols-2'}`}>
                            {/* Team Chat Card */}
                            <Link
                                href="/chat?mode=team"
                                className="group flex flex-col justify-between rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 shadow-sm transition hover:border-[var(--crm-primary)] hover:shadow-md"
                            >
                                <div>
                                    <div className="mb-4 flex items-center justify-between">
                                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--crm-primary)]/10 text-[var(--crm-primary)]">
                                            <Users className="h-6 w-6" />
                                        </div>
                                        <span className="rounded-full bg-[var(--crm-surface-muted)] px-2.5 py-1 text-[11px] font-medium text-[var(--crm-text-muted)]">
                                            {channels.length} channels · {members.length} staff
                                        </span>
                                    </div>
                                    <h3 className="text-base font-semibold text-[var(--crm-text)] group-hover:text-[var(--crm-primary)]">
                                        Chat with Your Team
                                    </h3>
                                    <p className="mt-2 text-xs leading-relaxed text-[var(--crm-text-muted)]">
                                        Real-time internal collaboration across public &amp; private
                                        channels, announcements, file sharing, and 1-on-1 direct
                                        messages with your staff.
                                    </p>
                                </div>
                                <div className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--crm-primary)]">
                                    <span>Open Team Chat</span>
                                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                                </div>
                            </Link>

                            {/* Client Chat (WhatsApp) Card */}
                            {!clientChatWhatsappHidden && (
                            <Link
                                href="/chat?mode=clients"
                                className="group flex flex-col justify-between rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 shadow-sm transition hover:border-emerald-500 hover:shadow-md"
                            >
                                <div>
                                    <div className="mb-4 flex items-center justify-between">
                                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                            <Phone className="h-6 w-6" />
                                        </div>
                                        <span
                                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                                                waConnected
                                                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                                    : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                            }`}
                                        >
                                            <span
                                                className={`h-1.5 w-1.5 rounded-full ${
                                                    waConnected ? 'bg-emerald-500' : 'bg-amber-500'
                                                }`}
                                            />
                                            {waConversations.length} client{' '}
                                            {waConversations.length === 1 ? 'chat' : 'chats'}
                                        </span>
                                    </div>
                                    <h3 className="text-base font-semibold text-[var(--crm-text)] group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                                        Chat with Clients (WhatsApp)
                                    </h3>
                                    <p className="mt-2 text-xs leading-relaxed text-[var(--crm-text-muted)]">
                                        Message CRM contacts and leads directly through your
                                        workspace WhatsApp Business number with live conversation
                                        tracking.
                                    </p>
                                </div>
                                <div className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                    <span>Open Client Chat</span>
                                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                                </div>
                            </Link>
                            )}
                        </div>
                    </div>
                </div>
            </AppLayout>
        );
    }

    if (chatMode === 'clients' && clientChatWhatsappHidden) {
        return (
            <AppLayout
                title="Client Chat (WhatsApp)"
                subtitle="Currently hidden by SuperAdmin"
                headerIcon={<Phone className="h-5 w-5" />}
            >
                <Head title="Client Chat (WhatsApp)" />
                <div className="flex min-h-[calc(100vh-16.5rem)] items-center justify-center py-10">
                    <div className="polaris-card max-w-md p-6 text-center">
                        <h3 className="text-base font-semibold text-[var(--crm-text)]">
                            Client Chat (WhatsApp) is currently unavailable
                        </h3>
                        <p className="mt-1.5 text-xs text-[var(--crm-text-muted)]">
                            This module has been temporarily hidden by SuperAdmin for maintenance or development.
                        </p>
                        <Link
                            href="/chat?mode=team"
                            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                        >
                            Go to Team Chat
                        </Link>
                    </div>
                </div>
            </AppLayout>
        );
    }

    if (chatMode === 'clients') {
        const waStatusLabel = whatsappAccount?.is_active
            ? whatsappAccount.display_name || whatsappAccount.phone_number
            : platformWhatsappEnabled
              ? 'Platform WhatsApp'
              : 'Not connected';
        const waIsConnected = Boolean(whatsappAccount?.is_active || platformWhatsappEnabled);

        return (
            <AppLayout
                title="Client Chat (WhatsApp)"
                subtitle="Chat directly with CRM clients via your workspace WhatsApp Business number"
                headerIcon={<Phone className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
                headerActions={
                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            href="/chat?mode=team"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Users className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                            <span>Chat with Team</span>
                        </Link>
                        <button
                            type="button"
                            onClick={() => setWaSettingsOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Settings2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Connect WhatsApp Number</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setNewWaOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-emerald-700"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            <span>New Client Chat</span>
                        </button>
                    </div>
                }
            >
                <Head title="Client Chat (WhatsApp)" />

                <div className="relative flex h-[calc(100vh-16.5rem)] min-h-[380px] max-h-[calc(100vh-16rem)] overflow-hidden rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-sm">
                    {/* Mobile sidebar backdrop */}
                    {mobileSidebarOpen && (
                        <div
                            className="fixed inset-0 z-20 bg-black/40 lg:hidden"
                            onClick={() => setMobileSidebarOpen(false)}
                        />
                    )}

                    {/* Left Sidebar: Client Conversations */}
                    <aside
                        className={`absolute inset-y-0 left-0 z-30 flex w-72 shrink-0 flex-col border-r border-[var(--crm-border)] bg-[var(--crm-surface-muted)] transition-transform lg:static lg:translate-x-0 ${
                            mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
                        }`}
                    >
                        {/* Search & Assigned Filter */}
                        <div className="space-y-2 border-b border-[var(--crm-border)] p-3">
                            <div className="relative">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    type="text"
                                    value={waSearch}
                                    onChange={(e) => setWaSearch(e.target.value)}
                                    placeholder="Search client conversations..."
                                    className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-7 text-xs text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-emerald-500 focus:outline-none"
                                />
                                {waSearch && (
                                    <button
                                        type="button"
                                        onClick={() => setWaSearch('')}
                                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                        aria-label="Clear search"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                            <div className="flex items-center gap-1 rounded-lg bg-[var(--crm-surface)] p-0.5 border border-[var(--crm-border)]">
                                {(
                                    [
                                        { key: 'all', label: 'All' },
                                        { key: 'mine', label: 'Mine' },
                                        { key: 'unassigned', label: 'Unassigned' },
                                    ] as const
                                ).map((tab) => (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => setWaAssigneeFilter(tab.key)}
                                        className={`flex-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
                                            waAssigneeFilter === tab.key
                                                ? 'bg-emerald-600 text-white shadow-xs'
                                                : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Full-height Scrollable Conversation List */}
                        <div className="flex-1 overflow-y-auto p-3">
                            {waConversations.length === 0 ? (
                                <div className="flex h-full flex-col items-center justify-center px-3 py-8 text-center">
                                    <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                        <Phone className="h-5 w-5" />
                                    </div>
                                    <p className="text-xs font-medium text-[var(--crm-text)]">
                                        No client chats yet
                                    </p>
                                    <p className="mt-1 text-[11px] text-[var(--crm-text-muted)]">
                                        Start a WhatsApp conversation with any CRM contact.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => setNewWaOpen(true)}
                                        className="mt-3 inline-flex items-center gap-1 rounded-lg border border-dashed border-emerald-400 bg-emerald-50/70 px-3 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-50 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300"
                                    >
                                        + Start WhatsApp Client Chat
                                    </button>
                                </div>
                            ) : filteredWaConversations.length === 0 ? (
                                <p className="px-2 py-6 text-center text-xs text-[var(--crm-text-muted)]">
                                    {waSearch
                                        ? `No client conversations match "${waSearch}".`
                                        : 'No client conversations in this filter.'}
                                </p>
                            ) : (
                                <ul className="space-y-1">
                                    {filteredWaConversations.map((conv) => {
                                        const isSelected = activeWaConv?.id === conv.id;
                                        const clientName =
                                            conv.contact?.name ||
                                            conv.contact_name ||
                                            conv.phone_number;
                                        const latestPreview =
                                            conv.latest_message?.body || 'No messages yet';

                                        return (
                                            <li key={conv.id}>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setActiveWaConv(conv);
                                                        setMobileSidebarOpen(false);
                                                    }}
                                                    className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                                                        isSelected
                                                            ? 'bg-emerald-600 text-white shadow-xs'
                                                            : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface)]'
                                                    }`}
                                                >
                                                    <span
                                                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                                                            isSelected
                                                                ? 'bg-white/20 text-white'
                                                                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                        }`}
                                                    >
                                                        {getInitials(clientName)}
                                                    </span>
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center justify-between gap-1.5">
                                                            <span className="truncate text-xs font-semibold">
                                                                {clientName}
                                                            </span>
                                                            <div className="flex shrink-0 items-center gap-1">
                                                                {conv.assigned_user ? (
                                                                    <span
                                                                        title={`Assigned to ${conv.assigned_user.name}`}
                                                                        className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                                                                            isSelected
                                                                                ? 'bg-white/20 text-white'
                                                                                : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)] border border-[var(--crm-border)]'
                                                                        }`}
                                                                    >
                                                                        {getInitials(
                                                                            conv.assigned_user.name,
                                                                        )}
                                                                    </span>
                                                                ) : (
                                                                    <span
                                                                        title="Unassigned"
                                                                        className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ${
                                                                            isSelected
                                                                                ? 'bg-white/15 text-emerald-100'
                                                                                : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                                                        }`}
                                                                    >
                                                                        Open
                                                                    </span>
                                                                )}
                                                                {conv.unread_count > 0 && !isSelected && (
                                                                    <span className="inline-flex min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                                                        {conv.unread_count > 99
                                                                            ? '99+'
                                                                            : conv.unread_count}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <p
                                                            className={`truncate text-[10.5px] ${
                                                                isSelected
                                                                    ? 'text-emerald-100'
                                                                    : 'text-[var(--crm-text-muted)]'
                                                            }`}
                                                        >
                                                            {conv.phone_number}
                                                        </p>
                                                        <p
                                                            className={`mt-0.5 truncate text-[11px] ${
                                                                isSelected
                                                                    ? 'text-white/90'
                                                                    : 'text-[var(--crm-text-muted)]'
                                                            }`}
                                                        >
                                                            {latestPreview}
                                                        </p>
                                                    </div>
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>

                        {/* Footer: Connected WhatsApp Number Status + Echo Live */}
                        <div className="flex items-center justify-between gap-2 border-t border-[var(--crm-border)] px-3 py-2.5 text-[11px] text-[var(--crm-text-muted)]">
                            <button
                                type="button"
                                onClick={() => setWaSettingsOpen(true)}
                                className="inline-flex min-w-0 items-center gap-1.5 truncate hover:text-[var(--crm-text)]"
                                title="WhatsApp Business connection settings"
                            >
                                <span
                                    className={`h-2 w-2 shrink-0 rounded-full ${
                                        waIsConnected ? 'bg-emerald-500' : 'bg-amber-500'
                                    }`}
                                />
                                <span className="truncate">{waStatusLabel}</span>
                            </button>
                            <span className="shrink-0">
                                {echoConnected ? 'Echo Live' : 'Live sync · 8s'}
                            </span>
                        </div>
                    </aside>

                    {/* Right Pane: Active WhatsApp Conversation or Empty State */}
                    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--crm-surface)]">
                        {activeWaConv ? (
                            <>
                                <div className="flex items-center border-b border-[var(--crm-border)] px-3 py-2 lg:hidden">
                                    <button
                                        type="button"
                                        onClick={() => setMobileSidebarOpen(true)}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] px-2.5 py-1 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        aria-label="Open client conversations"
                                    >
                                        <Menu className="h-3.5 w-3.5" />
                                        <span>Conversations</span>
                                    </button>
                                </div>
                                <WhatsAppChatWindow
                                    conversation={activeWaConv}
                                    account={whatsappAccount}
                                    platformEnabled={platformWhatsappEnabled}
                                    onOpenSettings={() => setWaSettingsOpen(true)}
                                    incomingMessage={incomingWaMsg}
                                    members={members}
                                    currentUserId={currentUserId}
                                    onConversationUpdated={handleWaConversationUpdated}
                                />
                            </>
                        ) : (
                            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                    <Phone className="h-6 w-6" />
                                </div>
                                <h3 className="text-base font-semibold text-[var(--crm-text)]">
                                    Start chatting with CRM clients on WhatsApp
                                </h3>
                                <p className="mt-1 max-w-md text-xs text-[var(--crm-text-muted)]">
                                    Connect your workspace WhatsApp Business number or pick a CRM
                                    contact to send your first message.
                                </p>
                                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setWaSettingsOpen(true)}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-2 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        <Settings2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                        <span>Connect WhatsApp Number</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setNewWaOpen(true)}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-emerald-700"
                                    >
                                        <Plus className="h-4 w-4" />
                                        <span>Start Client Chat</span>
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <WhatsAppAccountModal
                    open={waSettingsOpen}
                    onClose={() => setWaSettingsOpen(false)}
                    account={whatsappAccount}
                    webhookUrl={whatsappWebhookUrl}
                />

                <NewWhatsAppClientModal
                    open={newWaOpen}
                    onClose={() => setNewWaOpen(false)}
                    contacts={whatsappContacts}
                    onCreated={(conv) => {
                        setWaConversations((prev) =>
                            prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev],
                        );
                        setActiveWaConv(conv);
                    }}
                />
            </AppLayout>
        );
    }

    return (
        <AppLayout
            title="Team Chat"
            subtitle="Real-time staff collaboration, channels & direct messages"
            headerIcon={<MessageSquare className="h-5 w-5" />}
            headerActions={
                <div className="flex items-center gap-2">
                    {!clientChatWhatsappHidden && (
                        <Link
                            href="/chat?mode=clients"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Phone className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Chat with Clients</span>
                        </Link>
                    )}
                    {settings.allow_direct_messages && (
                        <button
                            type="button"
                            onClick={() => setDmModalOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>Start DM</span>
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setNewChannelOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-xs font-medium text-[var(--crm-primary-fg)] shadow-sm transition hover:opacity-95"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        <span>New Channel</span>
                    </button>
                </div>
            }
        >
            <Head title="Team Chat" />

            <div className="relative flex h-[calc(100vh-16.5rem)] min-h-[380px] max-h-[calc(100vh-16rem)] overflow-hidden rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-sm">
                {/* Mobile sidebar backdrop */}
                {mobileSidebarOpen && (
                    <div
                        className="fixed inset-0 z-20 bg-black/40 lg:hidden"
                        onClick={() => setMobileSidebarOpen(false)}
                    />
                )}

                {/* Left Sidebar */}
                <aside
                    className={`absolute inset-y-0 left-0 z-30 flex w-72 shrink-0 flex-col border-r border-[var(--crm-border)] bg-[var(--crm-surface-muted)] transition-transform lg:static lg:translate-x-0 ${
                        mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
                    }`}
                >
                    {/* Sidebar Search */}
                    <div className="border-b border-[var(--crm-border)] p-3">
                        <div className="relative">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                            <input
                                type="text"
                                value={sidebarSearch}
                                onChange={(e) => setSidebarSearch(e.target.value)}
                                placeholder="Search channels & people..."
                                className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-7 text-xs text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-primary)] focus:outline-none"
                            />
                            {sidebarSearch && (
                                <button
                                    type="button"
                                    onClick={() => setSidebarSearch('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                    aria-label="Clear search"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Channels & Direct Messages Lists */}
                    <div className="flex-1 space-y-5 overflow-y-auto p-3">
                        {/* Channels Section */}
                        <div>
                            <div className="mb-1.5 flex items-center justify-between px-2">
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Channels
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setNewChannelOpen(true)}
                                    className="rounded p-0.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]"
                                    title="New Channel"
                                    aria-label="New Channel"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                </button>
                            </div>

                            {groupChannels.length === 0 ? (
                                <p className="px-2 py-2 text-xs text-[var(--crm-text-muted)]">
                                    No channels found.
                                </p>
                            ) : (
                                <ul className="space-y-0.5">
                                    {groupChannels.map((channel) => {
                                        const isActive = activeChannel?.id === channel.id;
                                        const unread = channel.unread_count ?? 0;
                                        return (
                                            <li key={channel.id}>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setActiveWaConv(null);
                                                        handleSelectChannel(channel);
                                                    }}
                                                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition ${
                                                        isActive
                                                            ? 'bg-[var(--crm-primary)] font-medium text-[var(--crm-primary-fg)] shadow-xs'
                                                            : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface)]'
                                                    }`}
                                                >
                                                    <span className="flex min-w-0 items-center gap-2">
                                                        <ChannelTypeIcon
                                                            type={channel.type}
                                                            className={`h-3.5 w-3.5 shrink-0 ${
                                                                isActive
                                                                    ? 'text-[var(--crm-primary-fg)]'
                                                                    : 'text-[var(--crm-text-muted)]'
                                                            }`}
                                                        />
                                                        <span className="truncate">{channel.name}</span>
                                                    </span>
                                                    {unread > 0 && !isActive && (
                                                        <span className="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-[var(--crm-primary)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--crm-primary-fg)]">
                                                            {unread > 99 ? '99+' : unread}
                                                        </span>
                                                    )}
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>

                        {/* Direct Messages Section */}
                        {(settings.allow_direct_messages || directChannels.length > 0) && (
                            <div>
                                <div className="mb-1.5 flex items-center justify-between px-2">
                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        Direct Messages
                                    </span>
                                    {settings.allow_direct_messages && (
                                        <button
                                            type="button"
                                            onClick={() => setDmModalOpen(true)}
                                            className="rounded p-0.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]"
                                            title="Start Direct Message"
                                            aria-label="Start Direct Message"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                </div>

                                {directChannels.length === 0 ? (
                                    <div className="px-2 py-2">
                                        <p className="text-xs text-[var(--crm-text-muted)]">
                                            No direct messages yet.
                                        </p>
                                        {settings.allow_direct_messages && (
                                            <button
                                                type="button"
                                                onClick={() => setDmModalOpen(true)}
                                                className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[var(--crm-primary)] hover:underline"
                                            >
                                                <Plus className="h-3 w-3" />
                                                Start a conversation
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    <ul className="space-y-0.5">
                                        {directChannels.map((channel) => {
                                            const isActive = activeChannel?.id === channel.id;
                                            const peer = getDirectChannelPeer(
                                                channel,
                                                currentUserId,
                                                members,
                                            );
                                            const displayName = peer?.name ?? channel.name;
                                            const unread = channel.unread_count ?? 0;

                                            return (
                                                <li key={channel.id}>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                        setActiveWaConv(null);
                                                        handleSelectChannel(channel);
                                                    }}
                                                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition ${
                                                            isActive
                                                                ? 'bg-[var(--crm-primary)] font-medium text-[var(--crm-primary-fg)] shadow-xs'
                                                                : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface)]'
                                                        }`}
                                                    >
                                                        <span className="flex min-w-0 items-center gap-2">
                                                            <span
                                                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                                                                style={{
                                                                    backgroundColor:
                                                                        peer?.avatar_color || '#6366F1',
                                                                }}
                                                            >
                                                                {getInitials(displayName)}
                                                            </span>
                                                            <span className="truncate">
                                                                {displayName}
                                                            </span>
                                                        </span>
                                                        {unread > 0 && !isActive && (
                                                            <span className="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-[var(--crm-primary)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--crm-primary-fg)]">
                                                                {unread > 99 ? '99+' : unread}
                                                            </span>
                                                        )}
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Sidebar Footer: Staff Count & Sync Status */}
                    <div className="flex items-center justify-between border-t border-[var(--crm-border)] px-3 py-2.5 text-[11px] text-[var(--crm-text-muted)]">
                        <span className="inline-flex items-center gap-1.5">
                            <span
                                className={`h-2 w-2 rounded-full ${
                                    echoConnected ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                            />
                            {members.length} staff
                        </span>
                        <span>{echoConnected ? 'Echo Live' : 'Live sync · 8s'}</span>
                    </div>
                </aside>

                {/* Main Chat Area */}
                <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--crm-surface)]">
                    {!activeChannel ? (
                        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--crm-surface-muted)] text-[var(--crm-primary)]">
                                <MessageSquare className="h-6 w-6" />
                            </div>
                            <h3 className="text-base font-semibold text-[var(--crm-text)]">
                                Select a channel to start collaborating
                            </h3>
                            <p className="mt-1 max-w-sm text-xs text-[var(--crm-text-muted)]">
                                Choose a channel or direct message from the sidebar, or create a new
                                channel for your team.
                            </p>
                            <button
                                type="button"
                                onClick={() => setNewChannelOpen(true)}
                                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-medium text-[var(--crm-primary-fg)] transition hover:opacity-95"
                            >
                                <Plus className="h-4 w-4" />
                                Create Channel
                            </button>
                        </div>
                    ) : (
                        <>
                            {/* Channel Header */}
                            <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] px-4 py-3">
                                <div className="flex min-w-0 items-center gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setMobileSidebarOpen(true)}
                                        className="rounded-lg border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] lg:hidden"
                                        aria-label="Open channels sidebar"
                                    >
                                        <Menu className="h-4 w-4" />
                                    </button>

                                    {activeChannel.type === 'direct' ? (
                                        <span
                                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                                            style={{
                                                backgroundColor:
                                                    activeDirectPeer?.avatar_color || '#6366F1',
                                            }}
                                        >
                                            {getInitials(activeDisplayName)}
                                        </span>
                                    ) : (
                                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--crm-surface-muted)] text-[var(--crm-primary)]">
                                            <ChannelTypeIcon
                                                type={activeChannel.type}
                                                className="h-4 w-4"
                                            />
                                        </div>
                                    )}

                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <h2 className="truncate text-sm font-semibold text-[var(--crm-text)]">
                                                {activeDisplayName}
                                            </h2>
                                            {activeChannel.type === 'private' && (
                                                <span className="rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[10px] font-medium text-[var(--crm-text-muted)]">
                                                    Private
                                                </span>
                                            )}
                                            {activeChannel.type === 'announcement' && (
                                                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                                                    Announcement
                                                </span>
                                            )}
                                        </div>
                                        {activeChannel.description ? (
                                            <p className="truncate text-xs text-[var(--crm-text-muted)]">
                                                {activeChannel.description}
                                            </p>
                                        ) : activeDirectPeer?.title ? (
                                            <p className="truncate text-xs text-[var(--crm-text-muted)]">
                                                {activeDirectPeer.title}
                                            </p>
                                        ) : null}
                                    </div>
                                </div>

                                {/* Header Controls */}
                                <div className="flex flex-wrap items-center gap-2">
                                    {/* Search in channel */}
                                    <div className="relative w-44 sm:w-52">
                                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                        <input
                                            type="text"
                                            value={channelSearch}
                                            onChange={(e) => setChannelSearch(e.target.value)}
                                            placeholder="Search in channel..."
                                            className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] py-1.5 pl-8 pr-7 text-xs text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-primary)] focus:bg-[var(--crm-surface)] focus:outline-none"
                                        />
                                        {channelSearch && (
                                            <button
                                                type="button"
                                                onClick={() => setChannelSearch('')}
                                                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                aria-label="Clear channel search"
                                            >
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                    </div>

                                    {/* Pinned Messages Toggle */}
                                    {(settings.allow_pinned_messages || pinnedMessages.length > 0) && (
                                        <button
                                            type="button"
                                            onClick={() => setPinnedDrawerOpen((v) => !v)}
                                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                                                pinnedDrawerOpen
                                                    ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)]/10 text-[var(--crm-primary)]'
                                                    : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                            }`}
                                            title="Pinned Messages"
                                        >
                                            <Pin className="h-3.5 w-3.5" />
                                            <span className="hidden sm:inline">Pinned</span>
                                            {pinnedMessages.length > 0 && (
                                                <span className="rounded-full bg-[var(--crm-surface-muted)] px-1.5 text-[10px] font-semibold text-[var(--crm-text)]">
                                                    {pinnedMessages.length}
                                                </span>
                                            )}
                                        </button>
                                    )}

                                    {/* Members count + Add Member */}
                                    {activeChannel.type !== 'direct' && (
                                        <button
                                            type="button"
                                            onClick={() => setAddMemberModalOpen(true)}
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                            title="View & Add Members"
                                        >
                                            <Users className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                            <span>{activeMemberCount}</span>
                                            <UserPlus className="h-3.5 w-3.5 text-[var(--crm-primary)]" />
                                        </button>
                                    )}
                                </div>
                            </header>

                            {/* Main Body + Optional Pinned Drawer */}
                            <div className="flex min-h-0 flex-1 overflow-hidden">
                                {/* Stream + Composer */}
                                <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                                    {/* Search filter notice */}
                                    {channelSearch.trim() && (
                                        <div className="flex items-center justify-between border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-4 py-1.5 text-xs text-[var(--crm-text-muted)]">
                                            <span>
                                                Showing {visibleMessages.length} matching{' '}
                                                {visibleMessages.length === 1 ? 'message' : 'messages'}{' '}
                                                for &ldquo;{channelSearch}&rdquo;
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setChannelSearch('')}
                                                className="font-medium text-[var(--crm-primary)] hover:underline"
                                            >
                                                Clear
                                            </button>
                                        </div>
                                    )}

                                    {/* Message Stream */}
                                    <div
                                        ref={messageStreamRef}
                                        className="min-h-0 flex-1 overflow-y-scroll px-4 py-4 sm:px-6"
                                    >
                                        {visibleMessages.length === 0 ? (
                                            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                                                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]">
                                                    <ChannelTypeIcon
                                                        type={activeChannel.type}
                                                        className="h-5 w-5"
                                                    />
                                                </div>
                                                <p className="text-sm font-semibold text-[var(--crm-text)]">
                                                    {channelSearch.trim()
                                                        ? 'No messages match your search'
                                                        : `Welcome to ${activeChannel.type === 'direct' ? activeDisplayName : `#${activeDisplayName}`}`}
                                                </p>
                                                <p className="mt-1 max-w-sm text-xs text-[var(--crm-text-muted)]">
                                                    {channelSearch.trim()
                                                        ? 'Try a different keyword or clear the search filter.'
                                                        : 'Send the first message below to kick off the conversation.'}
                                                </p>
                                            </div>
                                        ) : (
                                            <div className="space-y-1">
                                                {visibleMessages.map((msg, idx) => {
                                                    const prev = idx > 0 ? visibleMessages[idx - 1] : null;
                                                    const msgDate = new Date(msg.created_at);
                                                    const prevDate = prev ? new Date(prev.created_at) : null;

                                                    const showDateDivider =
                                                        !prevDate ||
                                                        msgDate.toDateString() !== prevDate.toDateString();

                                                    const isGrouped =
                                                        !showDateDivider &&
                                                        !msg.parent &&
                                                        prev?.user_id === msg.user_id &&
                                                        prevDate !== null &&
                                                        msgDate.getTime() - prevDate.getTime() <
                                                            5 * 60 * 1000;

                                                    const isOwn =
                                                        currentUserId !== null &&
                                                        msg.user_id === currentUserId;
                                                    const canEdit =
                                                        settings.allow_message_edit &&
                                                        (isOwn || isAdminOrOwner);
                                                    const canDelete =
                                                        settings.allow_message_delete &&
                                                        (isOwn || isAdminOrOwner);
                                                    const reactionEntries = Object.entries(
                                                        msg.reactions ?? {},
                                                    ).filter(([, userIds]) => userIds.length > 0);

                                                    return (
                                                        <React.Fragment key={msg.id}>
                                                            {showDateDivider && (
                                                                <div className="relative my-4 flex items-center justify-center">
                                                                    <div className="absolute inset-x-0 top-1/2 border-t border-[var(--crm-border)]" />
                                                                    <span className="relative rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-0.5 text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                                        {formatDateDivider(
                                                                            msg.created_at,
                                                                        )}
                                                                    </span>
                                                                </div>
                                                            )}

                                                            <div
                                                                id={`chat-msg-${msg.id}`}
                                                                className={`group relative -mx-2 flex gap-3 rounded-lg px-2 transition hover:bg-[var(--crm-surface-muted)]/70 ${
                                                                    isGrouped ? 'py-0.5' : 'mt-2.5 py-1.5'
                                                                } ${
                                                                    msg.is_pinned
                                                                        ? 'border-l-2 border-amber-500 bg-amber-500/[0.04]'
                                                                        : ''
                                                                }`}
                                                            >
                                                                {/* Avatar or compact timestamp */}
                                                                <div className="w-9 shrink-0">
                                                                    {!isGrouped ? (
                                                                        <div
                                                                            className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold text-white shadow-xs"
                                                                            style={{
                                                                                backgroundColor:
                                                                                    msg.user
                                                                                        ?.avatar_color ||
                                                                                    '#6366F1',
                                                                            }}
                                                                        >
                                                                            {getInitials(
                                                                                msg.user?.name ??
                                                                                    'Staff',
                                                                            )}
                                                                        </div>
                                                                    ) : (
                                                                        <span className="hidden pt-0.5 text-[10px] text-[var(--crm-text-muted)] group-hover:inline-block">
                                                                            {formatTime(
                                                                                msg.created_at,
                                                                            )}
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                {/* Message Content */}
                                                                <div className="min-w-0 flex-1">
                                                                    {!isGrouped && (
                                                                        <div className="flex flex-wrap items-baseline gap-2">
                                                                            <span className="text-sm font-semibold text-[var(--crm-text)]">
                                                                                {msg.user?.name ??
                                                                                    'Former Member'}
                                                                            </span>
                                                                            {msg.user?.title && (
                                                                                <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                                                    {msg.user.title}
                                                                                </span>
                                                                            )}
                                                                            <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                                                {formatTime(
                                                                                    msg.created_at,
                                                                                )}
                                                                            </span>
                                                                            {msg.is_pinned && (
                                                                                <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                                                                                    <Pin className="h-2.5 w-2.5" />
                                                                                    Pinned
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    )}

                                                                    {/* Reply-to quote preview */}
                                                                    {msg.parent && (
                                                                        <div className="mb-1.5 mt-0.5 flex items-start gap-2 rounded-md border-l-2 border-[var(--crm-primary)] bg-[var(--crm-surface-muted)] px-2.5 py-1.5 text-xs">
                                                                            <CornerUpLeft className="mt-0.5 h-3 w-3 shrink-0 text-[var(--crm-text-muted)]" />
                                                                            <div className="min-w-0">
                                                                                <span className="font-semibold text-[var(--crm-text)]">
                                                                                    {msg.parent.user
                                                                                        ?.name ??
                                                                                        'Staff'}
                                                                                </span>
                                                                                <p className="truncate text-[var(--crm-text-muted)]">
                                                                                    {msg.parent.body}
                                                                                </p>
                                                                            </div>
                                                                        </div>
                                                                    )}

                                                                    {/* Body or Inline Editor */}
                                                                    {editingMessageId === msg.id ? (
                                                                        <div className="mt-1 space-y-2">
                                                                            <textarea
                                                                                value={editingBody}
                                                                                onChange={(e) =>
                                                                                    setEditingBody(
                                                                                        e.target
                                                                                            .value,
                                                                                    )
                                                                                }
                                                                                rows={2}
                                                                                className="w-full rounded-lg border border-[var(--crm-primary)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)] focus:outline-none"
                                                                                onKeyDown={(e) => {
                                                                                    if (
                                                                                        e.key ===
                                                                                            'Enter' &&
                                                                                        !e.shiftKey
                                                                                    ) {
                                                                                        e.preventDefault();
                                                                                        handleSaveEdit(
                                                                                            msg.id,
                                                                                        );
                                                                                    } else if (
                                                                                        e.key ===
                                                                                        'Escape'
                                                                                    ) {
                                                                                        setEditingMessageId(
                                                                                            null,
                                                                                        );
                                                                                    }
                                                                                }}
                                                                            />
                                                                            <div className="flex items-center gap-2">
                                                                                <button
                                                                                    type="button"
                                                                                    disabled={
                                                                                        savingEdit
                                                                                    }
                                                                                    onClick={() =>
                                                                                        handleSaveEdit(
                                                                                            msg.id,
                                                                                        )
                                                                                    }
                                                                                    className="inline-flex items-center gap-1 rounded-md bg-[var(--crm-primary)] px-2.5 py-1 text-xs font-medium text-[var(--crm-primary-fg)] hover:opacity-95 disabled:opacity-50"
                                                                                >
                                                                                    <Check className="h-3 w-3" />
                                                                                    Save
                                                                                </button>
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() =>
                                                                                        setEditingMessageId(
                                                                                            null,
                                                                                        )
                                                                                    }
                                                                                    className="rounded-md border border-[var(--crm-border)] px-2.5 py-1 text-xs font-medium text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                                                                >
                                                                                    Cancel
                                                                                </button>
                                                                            </div>
                                                                        </div>
                                                                    ) : (
                                                                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--crm-text)]">
                                                                            {renderMessageBody(
                                                                                msg.body,
                                                                                memberNames,
                                                                            )}
                                                                            {msg.edited_at && (
                                                                                <span className="ml-1.5 text-[11px] text-[var(--crm-text-muted)]">
                                                                                    (edited)
                                                                                </span>
                                                                            )}
                                                                        </p>
                                                                    )}

                                                                    {/* Attachments */}
                                                                    {msg.attachments &&
                                                                        msg.attachments.length >
                                                                            0 && (
                                                                            <div className="mt-2 flex flex-wrap gap-2">
                                                                                {msg.attachments.map(
                                                                                    (
                                                                                        att: ChatAttachment,
                                                                                        aIdx: number,
                                                                                    ) => {
                                                                                        const isImage =
                                                                                            att.mime?.startsWith(
                                                                                                'image/',
                                                                                            );
                                                                                        if (
                                                                                            isImage
                                                                                        ) {
                                                                                            return (
                                                                                                <button
                                                                                                    key={`${att.url}-${aIdx}`}
                                                                                                    type="button"
                                                                                                    onClick={() =>
                                                                                                        setPreviewImage(
                                                                                                            att,
                                                                                                        )
                                                                                                    }
                                                                                                    className="group/att block cursor-zoom-in overflow-hidden rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-left transition hover:border-[var(--crm-primary)]"
                                                                                                >
                                                                                                    <img
                                                                                                        src={
                                                                                                            att.url
                                                                                                        }
                                                                                                        alt={
                                                                                                            att.name
                                                                                                        }
                                                                                                        className="max-h-52 max-w-xs object-cover transition group-hover/att:opacity-95"
                                                                                                    />
                                                                                                    <div className="flex items-center justify-between gap-2 px-2.5 py-1 text-[11px] text-[var(--crm-text-muted)]">
                                                                                                        <span className="flex items-center gap-1 truncate">
                                                                                                            <ImageIcon className="h-3 w-3 shrink-0" />
                                                                                                            {
                                                                                                                att.name
                                                                                                            }
                                                                                                        </span>
                                                                                                        <span className="shrink-0">
                                                                                                            {formatFileSize(
                                                                                                                att.size,
                                                                                                            )}
                                                                                                        </span>
                                                                                                    </div>
                                                                                                </button>
                                                                                            );
                                                                                        }
                                                                                        return (
                                                                                            <a
                                                                                                key={`${att.url}-${aIdx}`}
                                                                                                href={
                                                                                                    att.url
                                                                                                }
                                                                                                target="_blank"
                                                                                                rel="noreferrer"
                                                                                                className="inline-flex items-center gap-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-2 text-xs text-[var(--crm-text)] transition hover:border-[var(--crm-primary)]"
                                                                                            >
                                                                                                <FileText className="h-4 w-4 shrink-0 text-[var(--crm-primary)]" />
                                                                                                <div className="min-w-0">
                                                                                                    <p className="max-w-[200px] truncate font-medium">
                                                                                                        {
                                                                                                            att.name
                                                                                                        }
                                                                                                    </p>
                                                                                                    <p className="text-[10px] text-[var(--crm-text-muted)]">
                                                                                                        {formatFileSize(
                                                                                                            att.size,
                                                                                                        )}
                                                                                                    </p>
                                                                                                </div>
                                                                                                <Download className="h-3.5 w-3.5 shrink-0 text-[var(--crm-text-muted)]" />
                                                                                            </a>
                                                                                        );
                                                                                    },
                                                                                )}
                                                                            </div>
                                                                        )}

                                                                    {/* Emoji Reaction Chips */}
                                                                    {reactionEntries.length > 0 && (
                                                                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                                                            {reactionEntries.map(
                                                                                ([
                                                                                    emoji,
                                                                                    userIds,
                                                                                ]) => {
                                                                                    const reacted =
                                                                                        currentUserId !==
                                                                                            null &&
                                                                                        userIds.includes(
                                                                                            currentUserId,
                                                                                        );
                                                                                    return (
                                                                                        <button
                                                                                            key={
                                                                                                emoji
                                                                                            }
                                                                                            type="button"
                                                                                            disabled={
                                                                                                !settings.allow_reactions
                                                                                            }
                                                                                            onClick={() =>
                                                                                                handleToggleReaction(
                                                                                                    msg,
                                                                                                    emoji,
                                                                                                )
                                                                                            }
                                                                                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition ${
                                                                                                reacted
                                                                                                    ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)]/12 font-semibold text-[var(--crm-primary)]'
                                                                                                    : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                                                                            }`}
                                                                                        >
                                                                                            <span>
                                                                                                {
                                                                                                    emoji
                                                                                                }
                                                                                            </span>
                                                                                            <span className="text-[11px]">
                                                                                                {
                                                                                                    userIds.length
                                                                                                }
                                                                                            </span>
                                                                                        </button>
                                                                                    );
                                                                                },
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </div>

                                                                {/* Hover Action Bar */}
                                                                {editingMessageId !== msg.id && (
                                                                    <div className="absolute -top-3 right-2 z-10 hidden items-center gap-0.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-0.5 shadow-md group-hover:flex">
                                                                        {settings.allow_reactions && (
                                                                            <div className="relative">
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() =>
                                                                                        setReactionPickerMessageId(
                                                                                            reactionPickerMessageId ===
                                                                                                msg.id
                                                                                                ? null
                                                                                                : msg.id,
                                                                                        )
                                                                                    }
                                                                                    className="rounded p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                                    title="Add reaction"
                                                                                >
                                                                                    <SmilePlus className="h-3.5 w-3.5" />
                                                                                </button>
                                                                                {reactionPickerMessageId ===
                                                                                    msg.id && (
                                                                                    <div className="absolute right-0 top-full z-20 mt-1 flex items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1 shadow-lg">
                                                                                        {QUICK_REACTIONS.map(
                                                                                            (
                                                                                                emoji,
                                                                                            ) => (
                                                                                                <button
                                                                                                    key={
                                                                                                        emoji
                                                                                                    }
                                                                                                    type="button"
                                                                                                    onClick={() =>
                                                                                                        handleToggleReaction(
                                                                                                            msg,
                                                                                                            emoji,
                                                                                                        )
                                                                                                    }
                                                                                                    className="rounded p-1 text-sm transition hover:bg-[var(--crm-surface-muted)]"
                                                                                                >
                                                                                                    {
                                                                                                        emoji
                                                                                                    }
                                                                                                </button>
                                                                                            ),
                                                                                        )}
                                                                                    </div>
                                                                                )}
                                                                            </div>
                                                                        )}

                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                setReplyingTo(msg);
                                                                                composerRef.current?.focus();
                                                                            }}
                                                                            className="rounded p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                            title="Reply"
                                                                        >
                                                                            <CornerUpLeft className="h-3.5 w-3.5" />
                                                                        </button>

                                                                        {settings.allow_pinned_messages && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() =>
                                                                                    handleTogglePin(
                                                                                        msg,
                                                                                    )
                                                                                }
                                                                                className="rounded p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-amber-600"
                                                                                title={
                                                                                    msg.is_pinned
                                                                                        ? 'Unpin message'
                                                                                        : 'Pin message'
                                                                                }
                                                                            >
                                                                                {msg.is_pinned ? (
                                                                                    <PinOff className="h-3.5 w-3.5" />
                                                                                ) : (
                                                                                    <Pin className="h-3.5 w-3.5" />
                                                                                )}
                                                                            </button>
                                                                        )}

                                                                        {canEdit && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() =>
                                                                                    handleStartEdit(
                                                                                        msg,
                                                                                    )
                                                                                }
                                                                                className="rounded p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                                title="Edit message"
                                                                            >
                                                                                <Pencil className="h-3.5 w-3.5" />
                                                                            </button>
                                                                        )}

                                                                        {canDelete && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() =>
                                                                                    handleDeleteMessage(
                                                                                        msg,
                                                                                    )
                                                                                }
                                                                                className="rounded p-1.5 text-[var(--crm-text-muted)] transition hover:bg-red-500/10 hover:text-red-600"
                                                                                title="Delete message"
                                                                            >
                                                                                <Trash2 className="h-3.5 w-3.5" />
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </React.Fragment>
                                                    );
                                                })}
                                                <div ref={messagesEndRef} />
                                            </div>
                                        )}
                                    </div>

                                    {/* Composer Area */}
                                    <div className="relative border-t border-[var(--crm-border)] bg-[var(--crm-surface)] p-3 sm:px-5">
                                        {/* @mention dropdown */}
                                        {mentionOpen && mentionCandidates.length > 0 && (
                                            <div className="absolute bottom-full left-4 z-30 mb-1.5 w-72 overflow-hidden rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-xl">
                                                <div className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-1.5 text-[11px] font-semibold text-[var(--crm-text-muted)]">
                                                    Mention a team member
                                                </div>
                                                <ul className="max-h-52 overflow-y-auto py-1">
                                                    {mentionCandidates.map((member, idx) => (
                                                        <li key={member.id}>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    insertMention(member)
                                                                }
                                                                className={`flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs transition ${
                                                                    idx === mentionIndex
                                                                        ? 'bg-[var(--crm-primary)]/12 text-[var(--crm-primary)]'
                                                                        : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                                                }`}
                                                            >
                                                                <span
                                                                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                                                                    style={{
                                                                        backgroundColor:
                                                                            member.avatar_color ||
                                                                            '#6366F1',
                                                                    }}
                                                                >
                                                                    {getInitials(member.name)}
                                                                </span>
                                                                <div className="min-w-0">
                                                                    <p className="truncate font-medium">
                                                                        {member.name}
                                                                    </p>
                                                                    {member.title && (
                                                                        <p className="truncate text-[10px] text-[var(--crm-text-muted)]">
                                                                            {member.title}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                            </button>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}

                                        {/* Replying-to Banner */}
                                        {replyingTo && (
                                            <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-1.5 text-xs">
                                                <div className="flex min-w-0 items-center gap-2">
                                                    <CornerUpLeft className="h-3.5 w-3.5 shrink-0 text-[var(--crm-primary)]" />
                                                    <span className="shrink-0 font-semibold text-[var(--crm-text)]">
                                                        Replying to {replyingTo.user?.name ?? 'Staff'}:
                                                    </span>
                                                    <span className="truncate text-[var(--crm-text-muted)]">
                                                        {replyingTo.body}
                                                    </span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setReplyingTo(null)}
                                                    className="rounded p-0.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                    aria-label="Cancel reply"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        )}

                                        {/* Attachment preview / error */}
                                        {attachmentError && (
                                            <p className="mb-2 text-xs text-red-600 dark:text-red-400">
                                                {attachmentError}
                                            </p>
                                        )}
                                        {attachmentFile && (
                                            <div className="mb-2 inline-flex items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1.5 text-xs text-[var(--crm-text)]">
                                                <Paperclip className="h-3.5 w-3.5 text-[var(--crm-primary)]" />
                                                <span className="max-w-[220px] truncate font-medium">
                                                    {attachmentFile.name}
                                                </span>
                                                <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                    ({formatFileSize(attachmentFile.size)})
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setAttachmentFile(null);
                                                        if (fileInputRef.current)
                                                            fileInputRef.current.value = '';
                                                    }}
                                                    className="rounded p-0.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                    aria-label="Remove attachment"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        )}

                                        <form
                                            onSubmit={handleSendMessage}
                                            className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-2 focus-within:border-[var(--crm-primary)] focus-within:bg-[var(--crm-surface)]"
                                        >
                                            <textarea
                                                ref={composerRef}
                                                value={composerBody}
                                                onChange={(e) =>
                                                    handleComposerChange(e.target.value)
                                                }
                                                onKeyDown={handleComposerKeyDown}
                                                rows={2}
                                                placeholder={`Message ${
                                                    activeChannel.type === 'direct'
                                                        ? activeDisplayName
                                                        : `#${activeDisplayName}`
                                                }... (Enter to send, Shift+Enter for new line)`}
                                                className="w-full resize-none bg-transparent px-2 py-1 text-sm text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:outline-none"
                                            />

                                            <div className="mt-1 flex items-center justify-between border-t border-[var(--crm-border)]/70 pt-1.5">
                                                <div className="flex items-center gap-1">
                                                    {settings.allow_file_attachments && (
                                                        <>
                                                            <input
                                                                ref={fileInputRef}
                                                                type="file"
                                                                onChange={handleFileChange}
                                                                className="hidden"
                                                            />
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    fileInputRef.current?.click()
                                                                }
                                                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                title={`Attach file (max ${settings.max_attachment_mb} MB)`}
                                                            >
                                                                <Paperclip className="h-3.5 w-3.5" />
                                                                <span className="hidden sm:inline">
                                                                    Attach
                                                                </span>
                                                            </button>
                                                        </>
                                                    )}

                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setMentionOpen((open) => !open);
                                                            setMentionQuery('');
                                                            setMentionIndex(0);
                                                            composerRef.current?.focus();
                                                        }}
                                                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                        title="Mention staff member"
                                                    >
                                                        <AtSign className="h-3.5 w-3.5" />
                                                        <span className="hidden sm:inline">
                                                            Mention
                                                        </span>
                                                    </button>
                                                </div>

                                                <button
                                                    type="submit"
                                                    disabled={
                                                        sendingMessage ||
                                                        (!composerBody.trim() && !attachmentFile)
                                                    }
                                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-xs font-medium text-[var(--crm-primary-fg)] shadow-xs transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
                                                >
                                                    <Send className="h-3.5 w-3.5" />
                                                    <span>{sendingMessage ? 'Sending...' : 'Send'}</span>
                                                </button>
                                            </div>
                                        </form>
                                    </div>
                                </div>

                                {/* Pinned Messages Drawer */}
                                {pinnedDrawerOpen && (
                                    <aside className="flex w-80 shrink-0 flex-col border-l border-[var(--crm-border)] bg-[var(--crm-surface-muted)]">
                                        <div className="flex items-center justify-between border-b border-[var(--crm-border)] px-4 py-3">
                                            <div className="flex items-center gap-2">
                                                <Pin className="h-4 w-4 text-amber-500" />
                                                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--crm-text)]">
                                                    Pinned Messages ({pinnedMessages.length})
                                                </h3>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setPinnedDrawerOpen(false)}
                                                className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]"
                                                aria-label="Close pinned messages"
                                            >
                                                <X className="h-4 w-4" />
                                            </button>
                                        </div>

                                        <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
                                            {pinnedMessages.length === 0 ? (
                                                <p className="py-8 text-center text-xs text-[var(--crm-text-muted)]">
                                                    No pinned messages in this channel yet.
                                                </p>
                                            ) : (
                                                pinnedMessages.map((pm) => (
                                                    <div
                                                        key={pm.id}
                                                        className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3 text-xs shadow-2xs"
                                                    >
                                                        <div className="mb-1 flex items-center justify-between gap-2">
                                                            <span className="font-semibold text-[var(--crm-text)]">
                                                                {pm.user?.name ?? 'Staff'}
                                                            </span>
                                                            <span className="text-[10px] text-[var(--crm-text-muted)]">
                                                                {formatDateDivider(pm.created_at)}{' '}
                                                                {formatTime(pm.created_at)}
                                                            </span>
                                                        </div>
                                                        <p className="whitespace-pre-wrap break-words text-[var(--crm-text)]">
                                                            {pm.body}
                                                        </p>
                                                        <div className="mt-2 flex items-center justify-end gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    document
                                                                        .getElementById(
                                                                            `chat-msg-${pm.id}`,
                                                                        )
                                                                        ?.scrollIntoView({
                                                                            behavior: 'smooth',
                                                                            block: 'center',
                                                                        });
                                                                }}
                                                                className="text-[11px] font-medium text-[var(--crm-primary)] hover:underline"
                                                            >
                                                                Jump to message
                                                            </button>
                                                            {settings.allow_pinned_messages && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        handleTogglePin(pm)
                                                                    }
                                                                    className="text-[11px] text-[var(--crm-text-muted)] hover:text-red-600"
                                                                >
                                                                    Unpin
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </aside>
                                )}
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* New Channel Modal */}
            <Modal
                open={newChannelOpen}
                onClose={() => setNewChannelOpen(false)}
                title="Create a Channel"
                subtitle="Channels organize team discussions by project, department, or topic."
                maxWidth="md"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setNewChannelOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-2 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={creatingChannel || !newChannelName.trim()}
                            onClick={handleCreateChannel}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-medium text-[var(--crm-primary-fg)] hover:opacity-95 disabled:opacity-50"
                        >
                            {creatingChannel ? 'Creating...' : 'Create Channel'}
                        </button>
                    </>
                }
            >
                <form onSubmit={handleCreateChannel} className="space-y-4">
                    <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--crm-text)]">
                            Channel Name
                        </label>
                        <input
                            type="text"
                            required
                            maxLength={120}
                            value={newChannelName}
                            onChange={(e) => setNewChannelName(e.target.value)}
                            placeholder="e.g. sales-deals, engineering, announcements"
                            className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-primary)] focus:outline-none"
                        />
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                            Channel Type
                        </label>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            {(
                                [
                                    {
                                        value: 'channel' as const,
                                        label: 'Public',
                                        desc: 'Anyone in org',
                                        icon: Hash,
                                        enabled: true,
                                    },
                                    {
                                        value: 'private' as const,
                                        label: 'Private',
                                        desc: 'Invited staff only',
                                        icon: Lock,
                                        enabled: settings.allow_private_channels,
                                    },
                                    {
                                        value: 'announcement' as const,
                                        label: 'Announcement',
                                        desc: 'Team-wide updates',
                                        icon: Megaphone,
                                        enabled: true,
                                    },
                                ] as const
                            )
                                .filter((opt) => opt.enabled)
                                .map((opt) => {
                                    const Icon = opt.icon;
                                    const selected = newChannelType === opt.value;
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => setNewChannelType(opt.value)}
                                            className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition ${
                                                selected
                                                    ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)]/10 text-[var(--crm-primary)]'
                                                    : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                            }`}
                                        >
                                            <Icon className="mb-1 h-4 w-4" />
                                            <span className="text-xs font-semibold">
                                                {opt.label}
                                            </span>
                                            <span className="text-[10px] text-[var(--crm-text-muted)]">
                                                {opt.desc}
                                            </span>
                                        </button>
                                    );
                                })}
                        </div>
                    </div>

                    <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--crm-text)]">
                            Description / Topic <span className="text-[var(--crm-text-muted)]">(optional)</span>
                        </label>
                        <textarea
                            rows={2}
                            value={newChannelDescription}
                            onChange={(e) => setNewChannelDescription(e.target.value)}
                            placeholder="What is this channel about?"
                            className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-sm text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-primary)] focus:outline-none"
                        />
                    </div>

                    {newChannelType === 'private' && members.length > 1 && (
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--crm-text)]">
                                Invite Members
                            </label>
                            <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-[var(--crm-border)] p-2">
                                {members
                                    .filter((m) => m.id !== currentUserId)
                                    .map((member) => {
                                        const checked = newChannelMemberIds.includes(member.id);
                                        return (
                                            <label
                                                key={member.id}
                                                className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-xs hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={(e) => {
                                                        setNewChannelMemberIds((prev) =>
                                                            e.target.checked
                                                                ? [...prev, member.id]
                                                                : prev.filter(
                                                                      (id) => id !== member.id,
                                                                  ),
                                                        );
                                                    }}
                                                    className="rounded border-[var(--crm-border)]"
                                                />
                                                <span
                                                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                                                    style={{
                                                        backgroundColor:
                                                            member.avatar_color || '#6366F1',
                                                    }}
                                                >
                                                    {getInitials(member.name)}
                                                </span>
                                                <span className="truncate font-medium text-[var(--crm-text)]">
                                                    {member.name}
                                                </span>
                                            </label>
                                        );
                                    })}
                            </div>
                        </div>
                    )}
                </form>
            </Modal>

            {/* Start Direct Message Modal */}
            <Modal
                open={dmModalOpen}
                onClose={() => setDmModalOpen(false)}
                title="Start a Direct Message"
                subtitle="Pick a staff member to start a 1-on-1 conversation."
                maxWidth="sm"
            >
                <div className="space-y-3">
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            value={dmSearch}
                            onChange={(e) => setDmSearch(e.target.value)}
                            placeholder="Search staff by name or email..."
                            className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] py-2 pl-9 pr-3 text-xs text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-primary)] focus:outline-none"
                        />
                    </div>

                    {availableDmMembers.length === 0 ? (
                        <p className="py-6 text-center text-xs text-[var(--crm-text-muted)]">
                            No matching staff members found.
                        </p>
                    ) : (
                        <ul className="max-h-72 divide-y divide-[var(--crm-border)] overflow-y-auto rounded-lg border border-[var(--crm-border)]">
                            {availableDmMembers.map((member) => (
                                <li key={member.id}>
                                    <button
                                        type="button"
                                        disabled={startingDmId === member.id}
                                        onClick={() => handleStartDirect(member)}
                                        className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                    >
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <span
                                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                                                style={{
                                                    backgroundColor:
                                                        member.avatar_color || '#6366F1',
                                                }}
                                            >
                                                {getInitials(member.name)}
                                            </span>
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-medium text-[var(--crm-text)]">
                                                    {member.name}
                                                </p>
                                                <p className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                                    {member.title || member.email}
                                                </p>
                                            </div>
                                        </div>
                                        <span className="shrink-0 text-xs font-medium text-[var(--crm-primary)]">
                                            {startingDmId === member.id ? 'Opening...' : 'Message'}
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </Modal>

            {/* Add Member Modal */}
            <Modal
                open={addMemberModalOpen}
                onClose={() => setAddMemberModalOpen(false)}
                title={activeChannel ? `Members · #${activeDisplayName}` : 'Channel Members'}
                subtitle="Manage who has access to this channel."
                maxWidth="md"
            >
                <div className="space-y-4">
                    {/* Add new member */}
                    <div>
                        <label className="mb-1.5 block text-xs font-semibold text-[var(--crm-text)]">
                            Add Staff Member
                        </label>
                        <div className="relative mb-2">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                            <input
                                type="text"
                                value={addMemberSearch}
                                onChange={(e) => setAddMemberSearch(e.target.value)}
                                placeholder="Find staff to add..."
                                className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] py-1.5 pl-9 pr-3 text-xs text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-primary)] focus:outline-none"
                            />
                        </div>

                        {availableMembersToAdd.length === 0 ? (
                            <p className="rounded-lg border border-dashed border-[var(--crm-border)] py-3 text-center text-xs text-[var(--crm-text-muted)]">
                                {addMemberSearch
                                    ? 'No matching staff members to add.'
                                    : 'All organization members are already in this channel.'}
                            </p>
                        ) : (
                            <ul className="max-h-44 divide-y divide-[var(--crm-border)] overflow-y-auto rounded-lg border border-[var(--crm-border)]">
                                {availableMembersToAdd.map((member) => (
                                    <li
                                        key={member.id}
                                        className="flex items-center justify-between gap-2 px-3 py-2"
                                    >
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <span
                                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                                                style={{
                                                    backgroundColor:
                                                        member.avatar_color || '#6366F1',
                                                }}
                                            >
                                                {getInitials(member.name)}
                                            </span>
                                            <div className="min-w-0">
                                                <p className="truncate text-xs font-medium text-[var(--crm-text)]">
                                                    {member.name}
                                                </p>
                                                <p className="truncate text-[10px] text-[var(--crm-text-muted)]">
                                                    {member.email}
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={addingMemberId === member.id}
                                            onClick={() => handleAddMember(member)}
                                            className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[var(--crm-primary)] px-2.5 py-1 text-[11px] font-medium text-[var(--crm-primary-fg)] hover:opacity-95 disabled:opacity-50"
                                        >
                                            <UserPlus className="h-3 w-3" />
                                            {addingMemberId === member.id ? 'Adding...' : 'Add'}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    {/* Current channel members */}
                    {activeChannel?.members && activeChannel.members.length > 0 && (
                        <div>
                            <h4 className="mb-1.5 text-xs font-semibold text-[var(--crm-text)]">
                                Current Members ({activeChannel.members.length})
                            </h4>
                            <ul className="max-h-48 divide-y divide-[var(--crm-border)] overflow-y-auto rounded-lg border border-[var(--crm-border)]">
                                {activeChannel.members.map((cm) => {
                                    const u =
                                        cm.user ?? members.find((m) => m.id === cm.user_id) ?? null;
                                    return (
                                        <li
                                            key={cm.id}
                                            className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                                        >
                                            <div className="flex min-w-0 items-center gap-2.5">
                                                <span
                                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                                                    style={{
                                                        backgroundColor:
                                                            u?.avatar_color || '#6366F1',
                                                    }}
                                                >
                                                    {getInitials(u?.name ?? 'Staff')}
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="truncate font-medium text-[var(--crm-text)]">
                                                        {u?.name ?? `User #${cm.user_id}`}
                                                    </p>
                                                    {u?.title && (
                                                        <p className="truncate text-[10px] text-[var(--crm-text-muted)]">
                                                            {u.title}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                            <span className="rounded-full bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[10px] font-medium capitalize text-[var(--crm-text-muted)]">
                                                {cm.role}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    )}
                </div>
            </Modal>

            {/* Image Preview Lightbox Modal */}
            <Modal
                open={Boolean(previewImage)}
                onClose={() => setPreviewImage(null)}
                title={previewImage?.name ?? 'Image Preview'}
                subtitle={
                    previewImage ? formatFileSize(previewImage.size) : undefined
                }
                maxWidth="2xl"
                footer={
                    previewImage ? (
                        <div className="flex items-center justify-between gap-2">
                            <a
                                href={previewImage.url}
                                download={previewImage.name}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Download className="h-3.5 w-3.5" />
                                Download
                            </a>
                            <div className="flex items-center gap-2">
                                <a
                                    href={previewImage.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    Open in New Tab
                                </a>
                                <button
                                    type="button"
                                    onClick={() => setPreviewImage(null)}
                                    className="rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    ) : undefined
                }
            >
                {previewImage && (
                    <div className="flex items-center justify-center overflow-hidden rounded-lg bg-[var(--crm-surface-muted)] p-2">
                        <img
                            src={previewImage.url}
                            alt={previewImage.name}
                            className="max-h-[70vh] w-auto max-w-full rounded object-contain"
                        />
                    </div>
                )}
            </Modal>
        </AppLayout>
    );
}
