import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    Bot,
    Check,
    Copy,
    History,
    Loader2,
    MessageSquarePlus,
    Send,
    Sparkles,
    User as UserIcon,
    X,
} from 'lucide-react';
import { Badge } from '@/Components/Badge';
import type { AiConversation, AiMessage, AiQuota, PageProps } from '@/types';

export interface AiCopilotDrawerProps {
    open: boolean;
    onClose: () => void;
    contextType?: 'contact' | 'deal' | 'project' | null;
    contextId?: number | null;
    contextLabel?: string | null;
}

const CONTEXT_PROMPTS: Record<'contact' | 'deal' | 'project' | 'general', string[]> = {
    contact: [
        'Summarize relationship history & recent touchpoints',
        'Draft a personalized follow-up email',
        'Suggest the best next action to advance this lead',
        'Prepare talking points for a discovery call',
    ],
    deal: [
        'Analyze win probability and key risks for this deal',
        'Draft a closing follow-up email with next steps',
        'What objections should we prepare for?',
        'Suggest a project kickoff plan once won',
    ],
    project: [
        'Summarize project status, progress & blockers',
        'Draft a concise client status update',
        'Which tasks should the team prioritize next?',
        'Analyze budget burn vs. logged hours',
    ],
    general: [
        'What needs my attention across the workspace today?',
        'Summarize pipeline health and top deals at risk',
        'Identify overdue tasks and project bottlenecks',
        'Draft a weekly executive summary',
    ],
};

function renderInlineFormatting(text: string): React.ReactNode[] {
    const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return (
                <strong key={idx} className="font-semibold text-[var(--crm-text)]">
                    {part.slice(2, -2)}
                </strong>
            );
        }
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
            return (
                <code
                    key={idx}
                    className="rounded border border-[var(--crm-border)] bg-[var(--crm-surface)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--crm-accent)]"
                >
                    {part.slice(1, -1)}
                </code>
            );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
}

function FormattedAssistantContent({ content }: { content: string }) {
    const lines = content.split('\n');
    const blocks: React.ReactNode[] = [];
    let listItems: { ordered: boolean; text: string }[] = [];

    const flushList = (keyPrefix: string) => {
        if (listItems.length === 0) return;
        const isOrdered = listItems[0].ordered;
        const Tag = isOrdered ? 'ol' : 'ul';
        blocks.push(
            <Tag
                key={`${keyPrefix}-list`}
                className={`my-1.5 space-y-1 pl-4 text-xs leading-relaxed text-[var(--crm-text)] ${
                    isOrdered ? 'list-decimal' : 'list-disc'
                }`}
            >
                {listItems.map((item, i) => (
                    <li key={i} className="marker:text-[var(--crm-accent)]">
                        {renderInlineFormatting(item.text)}
                    </li>
                ))}
            </Tag>,
        );
        listItems = [];
    };

    lines.forEach((rawLine, index) => {
        const line = rawLine.trim();

        if (!line) {
            flushList(`empty-${index}`);
            return;
        }

        const unorderedMatch = line.match(/^[-*•]\s+(.*)$/);
        if (unorderedMatch) {
            if (listItems.length > 0 && listItems[0].ordered) {
                flushList(`switch-${index}`);
            }
            listItems.push({ ordered: false, text: unorderedMatch[1] });
            return;
        }

        const orderedMatch = line.match(/^\d+\.\s+(.*)$/);
        if (orderedMatch) {
            if (listItems.length > 0 && !listItems[0].ordered) {
                flushList(`switch-${index}`);
            }
            listItems.push({ ordered: true, text: orderedMatch[1] });
            return;
        }

        flushList(`line-${index}`);

        if (line.startsWith('### ')) {
            blocks.push(
                <h4
                    key={`h3-${index}`}
                    className="mt-2.5 mb-1 text-xs font-semibold uppercase tracking-wider text-[var(--crm-accent)]"
                >
                    {renderInlineFormatting(line.slice(4))}
                </h4>,
            );
            return;
        }

        if (line.startsWith('## ') || line.startsWith('# ')) {
            const headingText = line.replace(/^#{1,2}\s+/, '');
            blocks.push(
                <h3
                    key={`h2-${index}`}
                    className="mt-2.5 mb-1 text-sm font-semibold text-[var(--crm-text)]"
                >
                    {renderInlineFormatting(headingText)}
                </h3>,
            );
            return;
        }

        blocks.push(
            <p key={`p-${index}`} className="my-1 text-xs leading-relaxed text-[var(--crm-text)]">
                {renderInlineFormatting(line)}
            </p>,
        );
    });

    flushList('end');

    return <div className="space-y-0.5">{blocks}</div>;
}

function formatTime(value?: string): string {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function AiCopilotDrawer({
    open,
    onClose,
    contextType = null,
    contextId = null,
    contextLabel = null,
}: AiCopilotDrawerProps) {
    const { props } = usePage<PageProps>();
    const currentRole = props.currentRole;
    const canInteract = currentRole !== 'viewer';

    const [quota, setQuota] = useState<AiQuota>(props.aiQuota);
    const [conversations, setConversations] = useState<AiConversation[]>([]);
    const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
    const [messages, setMessages] = useState<AiMessage[]>([]);
    const [showHistory, setShowHistory] = useState(false);
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [sending, setSending] = useState(false);
    const [input, setInput] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [copiedId, setCopiedId] = useState<number | null>(null);

    const messagesEndRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        setQuota(props.aiQuota);
    }, [props.aiQuota]);

    useEffect(() => {
        if (!open) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onClose();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [open, onClose]);

    useEffect(() => {
        if (!open) return;

        let cancelled = false;
        setLoadingHistory(true);
        setError(null);

        axios
            .get('/ai/conversations')
            .then((res) => {
                if (cancelled) return;
                const payload = res.data;
                const list: AiConversation[] = Array.isArray(payload)
                    ? payload
                    : (payload?.conversations ?? payload?.data ?? []);
                setConversations(list);

                if (contextType && contextId) {
                    const matching = list.find(
                        (c) => c.context_type === contextType && c.context_id === contextId,
                    );
                    if (matching) {
                        setActiveConversationId(matching.id);
                        setMessages(matching.messages ?? []);
                    } else {
                        setActiveConversationId(null);
                        setMessages([]);
                    }
                } else if (activeConversationId) {
                    const existing = list.find((c) => c.id === activeConversationId);
                    if (existing) {
                        setMessages(existing.messages ?? []);
                    }
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setError('Unable to load previous AI conversations.');
                }
            })
            .finally(() => {
                if (!cancelled) {
                    setLoadingHistory(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [open, contextType, contextId]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, sending]);

    const prompts = useMemo(() => {
        return CONTEXT_PROMPTS[contextType ?? 'general'] ?? CONTEXT_PROMPTS.general;
    }, [contextType]);

    const quotaPercent = useMemo(() => {
        if (!quota || quota.limit <= 0) return 0;
        return Math.min(100, Math.round((quota.used / quota.limit) * 100));
    }, [quota]);

    const quotaBarColor =
        quotaPercent >= 90
            ? 'bg-[#E51C00]'
            : quotaPercent >= 70
              ? 'bg-amber-500'
              : 'bg-[var(--crm-accent)]';

    const handleStartNewConversation = () => {
        setActiveConversationId(null);
        setMessages([]);
        setShowHistory(false);
        setError(null);
    };

    const handleSelectConversation = (conv: AiConversation) => {
        setActiveConversationId(conv.id);
        setMessages(conv.messages ?? []);
        setShowHistory(false);
        setError(null);
    };

    const handleCopy = async (msg: AiMessage) => {
        try {
            await navigator.clipboard.writeText(msg.content);
            setCopiedId(msg.id);
            setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1500);
        } catch {
            // Clipboard unavailable in insecure context; silently ignore
        }
    };

    const sendMessage = async (text: string) => {
        const trimmed = text.trim();
        if (!trimmed || sending || !canInteract) return;

        setSending(true);
        setError(null);
        setInput('');

        const optimisticId = -Date.now();
        const optimisticUserMessage: AiMessage = {
            id: optimisticId,
            org_id: props.currentOrg?.id ?? 0,
            conversation_id: activeConversationId ?? 0,
            user_id: props.auth.user?.id ?? null,
            context_type: contextType ?? null,
            context_id: contextId ?? null,
            role: 'user',
            content: trimmed,
            metadata: null,
            created_at: new Date().toISOString(),
        };

        setMessages((prev) => [...prev, optimisticUserMessage]);

        try {
            const res = await axios.post('/ai/chat', {
                message: trimmed,
                context_type: contextType ?? null,
                context_id: contextId ?? null,
                conversation_id: activeConversationId ?? null,
            });

            const { conversation, userMessage, assistantMessage, aiQuota } = res.data as {
                conversation: AiConversation;
                userMessage: AiMessage;
                assistantMessage: AiMessage;
                aiQuota?: AiQuota;
            };

            if (aiQuota) {
                setQuota(aiQuota);
            }

            setActiveConversationId(conversation.id);
            setMessages((prev) => {
                const withoutOptimistic = prev.filter((m) => m.id !== optimisticId);
                const nextMessages = [...withoutOptimistic, userMessage, assistantMessage];
                setConversations((convList) => {
                    const updatedConv: AiConversation = {
                        ...conversation,
                        messages: nextMessages,
                    };
                    const exists = convList.some((c) => c.id === conversation.id);
                    if (exists) {
                        return convList.map((c) => (c.id === conversation.id ? updatedConv : c));
                    }
                    return [updatedConv, ...convList];
                });
                return nextMessages;
            });
        } catch (err: unknown) {
            setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
            setInput(trimmed);
            if (axios.isAxiosError(err)) {
                const apiMessage =
                    (err.response?.data as { message?: string; error?: string } | undefined)
                        ?.message ??
                    (err.response?.data as { error?: string } | undefined)?.error;
                setError(apiMessage || 'Failed to get AI response. Please try again.');
            } else {
                setError('Failed to get AI response. Please try again.');
            }
        } finally {
            setSending(false);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        void sendMessage(input);
    };

    if (!open) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-label="AI Copilot"
        >
            <div
                className="fixed inset-0 bg-black/40 backdrop-blur-[1px] transition-opacity"
                onClick={onClose}
                aria-hidden="true"
            />

            <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-2xl">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-[var(--crm-border)] px-4 py-3.5">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]">
                            <Sparkles className="h-4 w-4" />
                        </div>
                        <div>
                            <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                Modrix AI Copilot
                            </h2>
                            <p className="text-[11px] text-[var(--crm-text-muted)]">
                                {props.currentOrg?.name ?? 'Workspace'} Assistant
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            onClick={() => setShowHistory((v) => !v)}
                            title="Conversation history"
                            className={`rounded-lg p-1.5 text-xs transition ${
                                showHistory
                                    ? 'bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]'
                                    : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <History className="h-4 w-4" />
                        </button>
                        <button
                            type="button"
                            onClick={handleStartNewConversation}
                            title="New conversation"
                            className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                        >
                            <MessageSquarePlus className="h-4 w-4" />
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close AI Copilot"
                            className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {/* Quota & Context Strip */}
                <div className="space-y-2 border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-4 py-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[var(--crm-text-muted)]">AI Credits</span>
                        <span className="font-medium text-[var(--crm-text)]">
                            {quota.used} / {quota.limit}{' '}
                            <span className="text-[var(--crm-text-muted)]">
                                ({quota.remaining} left)
                            </span>
                        </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--crm-border)]">
                        <div
                            className={`h-full rounded-full transition-all duration-300 ${quotaBarColor}`}
                            style={{ width: `${quotaPercent}%` }}
                        />
                    </div>

                    {contextType && (
                        <div className="flex items-center justify-between pt-0.5">
                            <Badge variant="indigo" size="sm" dot>
                                <span className="capitalize">{contextType}</span>
                                {contextLabel ? `: ${contextLabel}` : contextId ? ` #${contextId}` : ''}
                            </Badge>
                            {activeConversationId && (
                                <span className="text-[11px] text-[var(--crm-text-muted)]">
                                    Thread #{activeConversationId}
                                </span>
                            )}
                        </div>
                    )}
                </div>

                {/* Conversation Switcher Drawer */}
                {showHistory && (
                    <div className="max-h-60 overflow-y-auto border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-2.5">
                        <div className="mb-2 flex items-center justify-between px-1">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Recent Conversations
                            </span>
                            <button
                                type="button"
                                onClick={handleStartNewConversation}
                                className="text-[11px] font-medium text-[var(--crm-accent)] hover:underline"
                            >
                                + New chat
                            </button>
                        </div>

                        {loadingHistory ? (
                            <div className="flex items-center gap-2 px-2 py-3 text-xs text-[var(--crm-text-muted)]">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                Loading history...
                            </div>
                        ) : conversations.length === 0 ? (
                            <p className="px-2 py-3 text-xs text-[var(--crm-text-muted)]">
                                No previous conversations yet.
                            </p>
                        ) : (
                            <div className="space-y-1">
                                {conversations.map((conv) => {
                                    const isActive = conv.id === activeConversationId;
                                    return (
                                        <button
                                            key={conv.id}
                                            type="button"
                                            onClick={() => handleSelectConversation(conv)}
                                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                                                isActive
                                                    ? 'border border-[var(--crm-accent)] bg-[var(--crm-surface)] text-[var(--crm-text)]'
                                                    : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface)]'
                                            }`}
                                        >
                                            <div className="min-w-0 flex-1 pr-2">
                                                <p className="truncate font-medium">
                                                    {conv.title || `Conversation #${conv.id}`}
                                                </p>
                                                <p className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                                    {conv.context_type
                                                        ? `${conv.context_type}${conv.context_id ? ` #${conv.context_id}` : ''}`
                                                        : 'General workspace'}
                                                </p>
                                            </div>
                                            <span className="shrink-0 text-[10px] text-[var(--crm-text-muted)]">
                                                {conv.messages?.length ?? 0} msg
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* Messages Feed */}
                <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
                    {messages.length === 0 ? (
                        <div className="space-y-4 py-4">
                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-4">
                                <div className="flex items-center gap-2 text-[var(--crm-accent)]">
                                    <Bot className="h-4 w-4" />
                                    <span className="text-xs font-semibold">
                                        Context-Aware Revenue & Delivery AI
                                    </span>
                                </div>
                                <p className="mt-1.5 text-xs leading-relaxed text-[var(--crm-text-muted)]">
                                    {contextType
                                        ? `Ask anything about this ${contextType}. I have access to its live CRM records, milestones, tasks, and activity timeline.`
                                        : 'Ask about your pipeline, deals at risk, project health, or overdue tasks across the workspace.'}
                                </p>
                            </div>

                            <div className="space-y-2">
                                <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Quick Prompts
                                </p>
                                <div className="flex flex-col gap-1.5">
                                    {prompts.map((prompt) => (
                                        <button
                                            key={prompt}
                                            type="button"
                                            disabled={!canInteract || sending || quota.remaining <= 0}
                                            onClick={() => void sendMessage(prompt)}
                                            className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-left text-xs text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            {prompt}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <>
                            {messages.map((msg) => {
                                const isUser = msg.role === 'user';
                                return (
                                    <div
                                        key={msg.id}
                                        className={`flex gap-2.5 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
                                    >
                                        <div
                                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                                                isUser
                                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                    : 'border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]'
                                            }`}
                                        >
                                            {isUser ? (
                                                <UserIcon className="h-3.5 w-3.5" />
                                            ) : (
                                                <Bot className="h-3.5 w-3.5" />
                                            )}
                                        </div>

                                        <div
                                            className={`group relative max-w-[85%] rounded-2xl px-3.5 py-2.5 ${
                                                isUser
                                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                    : 'border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text)]'
                                            }`}
                                        >
                                            {isUser ? (
                                                <p className="whitespace-pre-wrap text-xs leading-relaxed">
                                                    {msg.content}
                                                </p>
                                            ) : (
                                                <FormattedAssistantContent content={msg.content} />
                                            )}

                                            <div
                                                className={`mt-1.5 flex items-center gap-2 text-[10px] ${
                                                    isUser
                                                        ? 'justify-end opacity-75'
                                                        : 'justify-between text-[var(--crm-text-muted)]'
                                                }`}
                                            >
                                                <span>{formatTime(msg.created_at)}</span>
                                                {!isUser && (
                                                    <button
                                                        type="button"
                                                        onClick={() => void handleCopy(msg)}
                                                        className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]"
                                                        title="Copy response"
                                                    >
                                                        {copiedId === msg.id ? (
                                                            <>
                                                                <Check className="h-3 w-3 text-[#0C5132] dark:text-emerald-400" />
                                                                <span className="text-[#0C5132] dark:text-emerald-400">
                                                                    Copied
                                                                </span>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Copy className="h-3 w-3" />
                                                                <span>Copy</span>
                                                            </>
                                                        )}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}

                            {sending && (
                                <div className="flex gap-2.5">
                                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-accent)]">
                                        <Bot className="h-3.5 w-3.5" />
                                    </div>
                                    <div className="flex items-center gap-2 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3.5 py-2.5 text-xs text-[var(--crm-text-muted)]">
                                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--crm-accent)]" />
                                        Analyzing workspace context...
                                    </div>
                                </div>
                            )}

                            <div ref={messagesEndRef} />
                        </>
                    )}
                </div>

                {/* Quick Chips when already chatting */}
                {messages.length > 0 && canInteract && (
                    <div className="flex gap-1.5 overflow-x-auto border-t border-[var(--crm-border)] px-4 py-2">
                        {prompts.slice(0, 2).map((prompt) => (
                            <button
                                key={prompt}
                                type="button"
                                disabled={sending || quota.remaining <= 0}
                                onClick={() => void sendMessage(prompt)}
                                className="shrink-0 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1 text-[11px] text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] disabled:opacity-50"
                            >
                                {prompt}
                            </button>
                        ))}
                    </div>
                )}

                {/* Error Banner */}
                {error && (
                    <div className="mx-4 mb-2 flex items-start gap-2 rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-3 py-2 text-xs text-[#8E1F0B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span className="flex-1">{error}</span>
                        <button
                            type="button"
                            onClick={() => setError(null)}
                            className="opacity-70 hover:opacity-100"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                )}

                {/* Composer */}
                <form
                    onSubmit={handleSubmit}
                    className="border-t border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3.5"
                >
                    {!canInteract ? (
                        <p className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-center text-xs text-[var(--crm-text-muted)]">
                            Viewer role is read-only. Ask an admin to upgrade your role to use AI Copilot.
                        </p>
                    ) : quota.remaining <= 0 ? (
                        <p className="rounded-lg border border-[#FDE2A1] bg-[#FFF1D0] px-3 py-2 text-center text-xs text-[#66460D] dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                            AI credit limit reached. Upgrade your plan in Settings to continue.
                        </p>
                    ) : (
                        <div className="flex items-end gap-2">
                            <textarea
                                rows={2}
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault();
                                        void sendMessage(input);
                                    }
                                }}
                                placeholder={
                                    contextType
                                        ? `Ask about this ${contextType}...`
                                        : 'Ask AI Copilot anything...'
                                }
                                className="flex-1 resize-none rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-xs text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                            <button
                                type="submit"
                                disabled={sending || !input.trim()}
                                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                                aria-label="Send message"
                            >
                                {sending ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <Send className="h-4 w-4" />
                                )}
                            </button>
                        </div>
                    )}
                </form>
            </aside>
        </div>
    );
}
