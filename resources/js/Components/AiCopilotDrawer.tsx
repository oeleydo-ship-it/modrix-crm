import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    Bot,
    Check,
    CheckCircle2,
    Copy,
    History,
    Loader2,
    MessageSquarePlus,
    Radar,
    Send,
    Sparkles,
    User as UserIcon,
    Wrench,
    X,
    Zap,
} from 'lucide-react';
import { Badge } from '@/Components/Badge';
import type { AiConversation, AiMessage, AiQuota, PageProps } from '@/types';

export interface SuggestedAiAction {
    id: string;
    title: string;
    description: string;
    severity: 'overdue' | 'pending' | 'attention' | 'recommendation';
    module: string;
    href?: string | null;
    action_type: string;
    target_id?: number | null;
    payload?: Record<string, any>;
    label: string;
}

export interface WorkspaceRadarData {
    summary: {
        overdue_count: number;
        pending_count: number;
        attention_count: number;
        recommendation_count: number;
        total_actionable: number;
        overdue_invoices_total: number;
        pending_invoices_total: number;
        pending_quotes_total: number;
        at_risk_deals_value: number;
        uncontacted_leads_count: number;
        currency: string;
    };
    modules_snapshot?: Record<string, any>;
    items: Array<{
        id: string;
        severity: 'overdue' | 'pending' | 'attention' | 'recommendation';
        module: string;
        title: string;
        description: string;
        href?: string;
        action?: {
            action_type: string;
            target_id?: number;
            payload?: Record<string, any>;
            label: string;
        };
    }>;
}

export type CopilotEntityType =
    | 'contact'
    | 'company'
    | 'lead'
    | 'deal'
    | 'project'
    | 'task'
    | 'invoice'
    | 'quote';

export interface AiCopilotDrawerProps {
    open: boolean;
    onClose: () => void;
    contextType?: CopilotEntityType | null;
    contextId?: number | null;
    contextLabel?: string | null;
    autoSummarize?: boolean;
    triggerSeq?: number;
    onSwitchToGeneral?: () => void;
}

const CONTEXT_PROMPTS: Record<CopilotEntityType | 'general', string[]> = {
    contact: [
        'Summarize this contact person’s profile, timeline history, notes, emails & deals',
        'Draft a personalized follow-up email based on this contact’s recent timeline',
        'What are the key takeaways and next recommended action for this contact?',
        'Prepare call talking points from this contact’s notes and activities',
    ],
    company: [
        'Summarize this company account’s contacts, pipeline deals, billing & timeline',
        'Analyze account health, open invoices/quotes, and active projects for this company',
        'Draft an account check-in email for this company’s stakeholders',
        'What is the next best commercial action for this company?',
    ],
    lead: [
        'Summarize this lead’s profile, score, source & timeline history',
        'Draft an outreach email tailored to this lead',
        'Recommend next steps to qualify and convert this lead',
    ],
    deal: [
        'Summarize this deal’s stage, win probability, timeline & linked records',
        'Draft a closing follow-up email with next steps for this deal',
        'What risks or objections should we address on this deal?',
    ],
    project: [
        'Summarize this project’s milestones, tasks, logged hours & status',
        'Draft a concise client status update for this project',
        'Which tasks on this project should be prioritized next?',
    ],
    task: [
        'Summarize this task’s status, subtasks, hours & blockers',
        'Suggest a checklist to complete this task on time',
    ],
    invoice: [
        'Summarize this invoice’s status, line items, payments & balance due',
        'Draft a polite payment reminder for this invoice',
    ],
    quote: [
        'Summarize this quotation’s scope, pricing & validity status',
        'Draft a follow-up message to close this quotation',
    ],
    general: [
        'Scan all overdue, pending & requires-attention items across the workspace',
        'Audit all unpaid/overdue invoices and expiring quotations',
        'Which leads, contacts, and deals need immediate follow-up today?',
        'Review marketing campaigns, automations & workspace settings recommendations',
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
    autoSummarize = false,
    triggerSeq = 0,
    onSwitchToGeneral,
}: AiCopilotDrawerProps) {
    const { props } = usePage<PageProps>();
    const currentRole = props.currentRole;
    const canInteract = currentRole !== 'viewer';
    const isRecordScoped = Boolean(contextType && contextId);

    const [quota, setQuota] = useState<AiQuota>(props.aiQuota);
    const [drawerView, setDrawerView] = useState<'chat' | 'radar'>('chat');
    const [radarFilter, setRadarFilter] = useState<'all' | 'overdue' | 'pending' | 'attention'>('all');
    const [radarData, setRadarData] = useState<WorkspaceRadarData | null>(null);
    const [loadingRadar, setLoadingRadar] = useState(false);
    const [executingKey, setExecutingKey] = useState<string | null>(null);
    const [executedKeys, setExecutedKeys] = useState<Record<string, string>>({});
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

    const fetchRadar = () => {
        setLoadingRadar(true);
        axios
            .get<WorkspaceRadarData>('/ai/radar')
            .then((res) => {
                setRadarData(res.data);
            })
            .catch(() => {})
            .finally(() => setLoadingRadar(false));
    };

    useEffect(() => {
        if (!open) return;

        let cancelled = false;
        setLoadingHistory(true);
        setError(null);
        setDrawerView('chat');
        if (!isRecordScoped) {
            fetchRadar();
        }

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
                    if (matching && (matching.messages?.length ?? 0) > 0) {
                        setActiveConversationId(matching.id);
                        setMessages(matching.messages ?? []);
                    } else {
                        setActiveConversationId(null);
                        setMessages([]);
                        if (autoSummarize && canInteract) {
                            const entityWord =
                                contextType === 'contact'
                                    ? 'contact person'
                                    : contextType === 'company'
                                      ? 'company account'
                                      : contextType;
                            void sendMessage(
                                `Generate a complete AI Summary for ${contextLabel || `this ${entityWord}`} using only the information, timeline history, notes, emails, deals, and records on this ${entityWord} page.`,
                                null,
                            );
                        }
                    }
                } else {
                    const generalConv = list.find((c) => !c.context_type);
                    if (generalConv) {
                        setActiveConversationId(generalConv.id);
                        setMessages(generalConv.messages ?? []);
                    } else {
                        setActiveConversationId(null);
                        setMessages([]);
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
    }, [open, contextType, contextId, triggerSeq]);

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
              : 'bg-[#102D84]';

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

    const handleExecuteAction = async (
        key: string,
        actionType: string,
        targetId?: number | null,
        payload?: Record<string, any>,
    ) => {
        if (!canInteract || executingKey) return;
        setExecutingKey(key);
        setError(null);
        try {
            const res = await axios.post('/ai/execute-action', {
                action_type: actionType,
                target_id: targetId ?? null,
                payload: payload ?? {},
            });
            const msg = (res.data?.message as string) || 'Action applied.';
            setExecutedKeys((prev) => ({ ...prev, [key]: msg }));
            if (res.data?.radar) {
                setRadarData(res.data.radar as WorkspaceRadarData);
            } else {
                fetchRadar();
            }
            router.reload();
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setError(
                    (err.response?.data as { message?: string })?.message ||
                        'Unable to apply modification.',
                );
            } else {
                setError('Unable to apply modification.');
            }
        } finally {
            setExecutingKey(null);
        }
    };

    const filteredRadarItems = useMemo(() => {
        const list = radarData?.items ?? [];
        if (radarFilter === 'all') return list;
        if (radarFilter === 'overdue') return list.filter((i) => i.severity === 'overdue');
        if (radarFilter === 'pending') return list.filter((i) => i.severity === 'pending');
        return list.filter(
            (i) => i.severity === 'attention' || i.severity === 'recommendation',
        );
    }, [radarData, radarFilter]);

    const sendMessage = async (text: string, overrideConversationId?: number | null) => {
        const trimmed = text.trim();
        if (!trimmed || sending || !canInteract) return;

        const targetConvId =
            overrideConversationId !== undefined ? overrideConversationId : activeConversationId;

        setDrawerView('chat');
        setSending(true);
        setError(null);
        setInput('');

        const optimisticId = -Date.now();
        const optimisticUserMessage: AiMessage = {
            id: optimisticId,
            org_id: props.currentOrg?.id ?? 0,
            conversation_id: targetConvId ?? 0,
            user_id: props.auth.user?.id ?? null,
            context_type: contextType ?? null,
            context_id: contextId ?? null,
            role: 'user',
            content: trimmed,
            metadata: null,
            created_at: new Date().toISOString(),
        };

        setMessages((prev) =>
            overrideConversationId === null ? [optimisticUserMessage] : [...prev, optimisticUserMessage],
        );

        try {
            const res = await axios.post('/ai/chat', {
                message: trimmed,
                context_type: contextType ?? null,
                context_id: contextId ?? null,
                conversation_id: targetConvId ?? null,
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

            <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-2xl">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-[var(--crm-border)] px-4 py-3.5">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102D84] text-white">
                            <Sparkles className="h-4 w-4" />
                        </div>
                        <div>
                            <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                {isRecordScoped
                                    ? contextType === 'contact' || contextType === 'lead'
                                        ? `Contact AI Summary — ${contextLabel || 'Person'}`
                                        : contextType === 'company'
                                          ? `Company AI Summary — ${contextLabel || 'Company'}`
                                          : `Page AI Summary — ${contextLabel || contextType}`
                                    : 'Ask AI ModrixCRM — General Workspace'}
                            </h2>
                            <p className="text-[11px] text-[var(--crm-text-muted)]">
                                {isRecordScoped
                                    ? `Scoped strictly to ${contextLabel || `this ${contextType}`} (page data only)`
                                    : 'General Workspace Copilot · Deals, Leads, Contacts, Companies & Billing'}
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
                                    ? 'bg-[var(--crm-surface-muted)] text-[#102D84]'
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

                {/* Mode Switcher: Scoped Record Bar vs. General Workspace Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-4 py-2">
                    {isRecordScoped ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C7DAFC] bg-[#EEF4FF] px-3 py-1 text-[11.5px] font-semibold text-[#102D84]">
                                <Bot className="h-3.5 w-3.5" />
                                <span className="max-w-[180px] truncate capitalize">
                                    {contextType}: {contextLabel || `#${contextId}`}
                                </span>
                            </span>
                            {canInteract && (
                                <button
                                    type="button"
                                    disabled={sending || quota.remaining <= 0}
                                    onClick={() => {
                                        setActiveConversationId(null);
                                        setMessages([]);
                                        const entityWord =
                                            contextType === 'contact'
                                                ? 'contact person'
                                                : contextType === 'company'
                                                  ? 'company account'
                                                  : contextType;
                                        void sendMessage(
                                            `Generate a complete AI Summary for ${contextLabel || `this ${entityWord}`} using only the information, timeline history, notes, emails, deals, and records on this ${entityWord} page.`,
                                            null,
                                        );
                                    }}
                                    className="inline-flex items-center gap-1 rounded-full border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11px] font-semibold text-[#102D84] hover:bg-[#EEF4FF] disabled:opacity-50"
                                >
                                    <Sparkles className="h-3 w-3" />
                                    Refresh Summary
                                </button>
                            )}
                            {onSwitchToGeneral && (
                                <button
                                    type="button"
                                    onClick={onSwitchToGeneral}
                                    className="text-[11px] font-medium text-[var(--crm-text-muted)] underline hover:text-[#102D84]"
                                    title="Switch to General Workspace Ask AI"
                                >
                                    General Ask AI
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="inline-flex rounded-full border border-[#D8DDE6] bg-white p-0.5">
                            <button
                                type="button"
                                onClick={() => setDrawerView('chat')}
                                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold transition ${
                                    drawerView === 'chat'
                                        ? 'bg-[#102D84] text-white shadow-2xs'
                                        : 'text-[#444444] hover:text-[#181818]'
                                }`}
                            >
                                <Bot className="h-3.5 w-3.5" />
                                <span>General Ask AI</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setDrawerView('radar');
                                    fetchRadar();
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold transition ${
                                    drawerView === 'radar'
                                        ? 'bg-[#102D84] text-white shadow-2xs'
                                        : 'text-[#444444] hover:text-[#181818]'
                                }`}
                            >
                                <Radar className="h-3.5 w-3.5" />
                                <span>
                                    Attention Radar ({radarData?.summary?.total_actionable ?? 0})
                                </span>
                            </button>
                        </div>
                    )}

                    <span className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                        {quota.remaining} credits left
                    </span>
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
                                className="text-[11px] font-medium text-[#102D84] hover:underline"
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
                                                    ? 'border border-[#102D84] bg-[var(--crm-surface)] text-[var(--crm-text)]'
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
                                                        : 'Full Workspace'}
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

                {/* VIEW 2: WORKSPACE ATTENTION RADAR */}
                {drawerView === 'radar' ? (
                    <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3.5">
                        {/* Summary KPI Strip */}
                        {radarData && (
                            <div className="grid grid-cols-4 gap-2 text-center">
                                <button
                                    type="button"
                                    onClick={() => setRadarFilter('all')}
                                    className={`rounded-xl border p-2 transition ${
                                        radarFilter === 'all'
                                            ? 'border-[#102D84] bg-[#EEF4FF]'
                                            : 'border-[#E5E7EB] bg-white'
                                    }`}
                                >
                                    <div className="text-[10px] font-semibold uppercase text-[#444444]">
                                        Total
                                    </div>
                                    <div className="mt-0.5 text-sm font-bold text-[#102D84]">
                                        {radarData.summary.total_actionable}
                                    </div>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setRadarFilter('overdue')}
                                    className={`rounded-xl border p-2 transition ${
                                        radarFilter === 'overdue'
                                            ? 'border-[#BA0517] bg-[#FEE8EB]'
                                            : 'border-[#E5E7EB] bg-white'
                                    }`}
                                >
                                    <div className="text-[10px] font-semibold uppercase text-[#8E1F0B]">
                                        Overdue
                                    </div>
                                    <div className="mt-0.5 text-sm font-bold text-[#BA0517]">
                                        {radarData.summary.overdue_count}
                                    </div>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setRadarFilter('pending')}
                                    className={`rounded-xl border p-2 transition ${
                                        radarFilter === 'pending'
                                            ? 'border-[#DD7A01] bg-[#FFF1D0]'
                                            : 'border-[#E5E7EB] bg-white'
                                    }`}
                                >
                                    <div className="text-[10px] font-semibold uppercase text-[#66460D]">
                                        Pending
                                    </div>
                                    <div className="mt-0.5 text-sm font-bold text-[#DD7A01]">
                                        {radarData.summary.pending_count}
                                    </div>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setRadarFilter('attention')}
                                    className={`rounded-xl border p-2 transition ${
                                        radarFilter === 'attention'
                                            ? 'border-[#06A59A] bg-[#E6F7F5]'
                                            : 'border-[#E5E7EB] bg-white'
                                    }`}
                                >
                                    <div className="text-[10px] font-semibold uppercase text-[#0C5132]">
                                        Suggest
                                    </div>
                                    <div className="mt-0.5 text-sm font-bold text-[#06A59A]">
                                        {radarData.summary.attention_count +
                                            radarData.summary.recommendation_count}
                                    </div>
                                </button>
                            </div>
                        )}

                        {/* Batch Fix All Overdue Banner */}
                        {canInteract && (radarData?.summary?.overdue_count ?? 0) > 0 && (
                            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#FBC7CE] bg-[#FEE8EB]/60 p-3">
                                <div className="min-w-0">
                                    <div className="text-xs font-bold text-[#8E1F0B]">
                                        {radarData?.summary.overdue_count} Overdue Blockers Found
                                    </div>
                                    <p className="text-[11px] text-[#444444]">
                                        Send invoice reminders, extend expired quotes (+14d), and reschedule overdue tasks (+3d).
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    disabled={executingKey === 'batch-overdue'}
                                    onClick={() =>
                                        void handleExecuteAction(
                                            'batch-overdue',
                                            'batch.fix_all_overdue',
                                        )
                                    }
                                    className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#102D84] px-3.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#0B2060] disabled:opacity-50"
                                >
                                    {executingKey === 'batch-overdue' ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                        <Zap className="h-3 w-3" />
                                    )}
                                    <span>Fix All Overdue</span>
                                </button>
                            </div>
                        )}

                        {loadingRadar && !radarData ? (
                            <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--crm-text-muted)]">
                                <Loader2 className="h-4 w-4 animate-spin text-[#102D84]" />
                                Scanning workspace deals, leads, invoices, quotes &amp; settings...
                            </div>
                        ) : filteredRadarItems.length === 0 ? (
                            <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFB] p-6 text-center">
                                <CheckCircle2 className="mx-auto h-6 w-6 text-[#2E844A]" />
                                <p className="mt-2 text-xs font-semibold text-[#181818]">
                                    All clear in this view!
                                </p>
                                <p className="mt-0.5 text-[11px] text-[#444444]">
                                    No overdue, pending, or attention items match your current filter.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-2.5">
                                {filteredRadarItems.map((item) => {
                                    const appliedMsg = executedKeys[item.id];
                                    const isRunning = executingKey === item.id;
                                    const badgeVariant =
                                        item.severity === 'overdue'
                                            ? 'rose'
                                            : item.severity === 'pending'
                                              ? 'amber'
                                              : item.severity === 'attention'
                                                ? 'indigo'
                                                : 'emerald';
                                    return (
                                        <div
                                            key={item.id}
                                            className="rounded-xl border border-[#E5E7EB] bg-white p-3 shadow-2xs"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <Badge variant={badgeVariant} size="sm">
                                                        {item.severity.toUpperCase()}
                                                    </Badge>
                                                    <span className="rounded bg-[#F3F3F3] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#444444]">
                                                        {item.module}
                                                    </span>
                                                </div>
                                                {item.href && (
                                                    <Link
                                                        href={item.href}
                                                        onClick={onClose}
                                                        className="text-[11px] font-semibold text-[#102D84] hover:underline"
                                                    >
                                                        Open →
                                                    </Link>
                                                )}
                                            </div>
                                            <div className="mt-1.5 text-xs font-semibold text-[#181818]">
                                                {item.title}
                                            </div>
                                            <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#444444]">
                                                {item.description}
                                            </p>

                                            {item.action && canInteract && (
                                                <div className="mt-2.5 flex items-center justify-end">
                                                    {appliedMsg ? (
                                                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2E844A]">
                                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                                            {appliedMsg}
                                                        </span>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            disabled={isRunning}
                                                            onClick={() =>
                                                                void handleExecuteAction(
                                                                    item.id,
                                                                    item.action!.action_type,
                                                                    item.action!.target_id,
                                                                    item.action!.payload,
                                                                )
                                                            }
                                                            className="inline-flex items-center gap-1.5 rounded-full bg-[#102D84] px-3.5 py-1 text-[11.5px] font-semibold text-white transition hover:bg-[#0B2060] disabled:opacity-50"
                                                        >
                                                            {isRunning ? (
                                                                <Loader2 className="h-3 w-3 animate-spin" />
                                                            ) : (
                                                                <Wrench className="h-3 w-3" />
                                                            )}
                                                            <span>{item.action.label}</span>
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                ) : (
                    /* VIEW 1: CHAT & MODIFY FEED */
                    <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
                        {messages.length === 0 ? (
                            <div className="space-y-4 py-2">
                                <div className="rounded-xl border border-[#D8DDE6] bg-[#EEF4FF]/60 p-4">
                                    <div className="flex items-center gap-2 text-[#102D84]">
                                        <Bot className="h-4 w-4" />
                                        <span className="text-xs font-bold">
                                            {isRecordScoped
                                                ? `AI Summary — ${contextLabel || `This ${contextType}`}`
                                                : 'General Workspace AI & Action Engine'}
                                        </span>
                                    </div>
                                    <p className="mt-1.5 text-xs leading-relaxed text-[#444444]">
                                        {isRecordScoped ? (
                                            <>
                                                Scoped strictly to{' '}
                                                <strong>
                                                    {contextLabel || `this ${contextType}`}
                                                </strong>
                                                . Summaries and answers only pick up the profile,
                                                timeline history, notes, emails, deals, and billing
                                                on this page. For general workspace queries, click{' '}
                                                <strong>Ask AI</strong> in the top bar.
                                            </>
                                        ) : (
                                            <>
                                                I have live read &amp; modify access across your{' '}
                                                <strong>
                                                    Deals, Leads, Contacts, Companies, Invoices,
                                                    Quotations, Sales, Marketing, Tasks, Support
                                                    Tickets, and Workspace Settings
                                                </strong>
                                                . Ask me to scan overdue/pending items, suggest
                                                recommendations, or apply changes directly.
                                            </>
                                        )}
                                    </p>
                                </div>

                                <div className="space-y-2">
                                    <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        {isRecordScoped
                                            ? `Prompts for ${contextLabel || `This ${contextType}`}`
                                            : 'Quick Workspace Scans & Prompts'}
                                    </p>
                                    <div className="flex flex-col gap-1.5">
                                        {prompts.map((prompt) => (
                                            <button
                                                key={prompt}
                                                type="button"
                                                disabled={!canInteract || sending || quota.remaining <= 0}
                                                onClick={() => void sendMessage(prompt)}
                                                className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-left text-xs text-[var(--crm-text)] transition hover:border-[#102D84] hover:bg-[#EEF4FF]/40 disabled:cursor-not-allowed disabled:opacity-50"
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
                                    const suggestedActions: SuggestedAiAction[] =
                                        !isUser &&
                                        Array.isArray(
                                            (msg.metadata as Record<string, any> | null)
                                                ?.suggested_actions,
                                        )
                                            ? ((msg.metadata as Record<string, any>)
                                                  .suggested_actions as SuggestedAiAction[])
                                            : [];

                                    return (
                                        <div key={msg.id} className="space-y-2">
                                            <div
                                                className={`flex gap-2.5 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
                                            >
                                                <div
                                                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                                                        isUser
                                                            ? 'bg-[#102D84] text-white'
                                                            : 'border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[#102D84]'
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
                                                            ? 'bg-[#102D84] text-white'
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
                                                                        <Check className="h-3 w-3 text-[#0C5132]" />
                                                                        <span className="text-[#0C5132]">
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

                                            {/* Inline Executable Modification Cards under Assistant Reply */}
                                            {suggestedActions.length > 0 && canInteract && (
                                                <div className="ml-9 space-y-1.5">
                                                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#102D84]">
                                                        Recommended Workspace Modifications ({suggestedActions.length})
                                                    </div>
                                                    {suggestedActions.map((act) => {
                                                        const key = `${msg.id}-${act.id}`;
                                                        const applied = executedKeys[key];
                                                        const running = executingKey === key;
                                                        return (
                                                            <div
                                                                key={key}
                                                                className="flex items-center justify-between gap-2 rounded-xl border border-[#D8DDE6] bg-white px-3 py-2 text-xs shadow-2xs"
                                                            >
                                                                <div className="min-w-0 flex-1">
                                                                    <div className="truncate font-semibold text-[#181818]">
                                                                        {act.title}
                                                                    </div>
                                                                    <div className="truncate text-[11px] text-[#444444]">
                                                                        {act.description}
                                                                    </div>
                                                                </div>
                                                                {applied ? (
                                                                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#2E844A]">
                                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                                        Applied
                                                                    </span>
                                                                ) : (
                                                                    <button
                                                                        type="button"
                                                                        disabled={running}
                                                                        onClick={() =>
                                                                            void handleExecuteAction(
                                                                                key,
                                                                                act.action_type,
                                                                                act.target_id,
                                                                                act.payload,
                                                                            )
                                                                        }
                                                                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#102D84] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#0B2060] disabled:opacity-50"
                                                                    >
                                                                        {running ? (
                                                                            <Loader2 className="h-3 w-3 animate-spin" />
                                                                        ) : (
                                                                            <Wrench className="h-3 w-3" />
                                                                        )}
                                                                        <span>{act.label}</span>
                                                                    </button>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}

                                {sending && (
                                    <div className="flex gap-2.5">
                                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[#102D84]">
                                            <Bot className="h-3.5 w-3.5" />
                                        </div>
                                        <div className="flex items-center gap-2 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3.5 py-2.5 text-xs text-[var(--crm-text-muted)]">
                                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#102D84]" />
                                            {isRecordScoped
                                                ? `Summarizing ${contextLabel || `this ${contextType}`}...`
                                                : 'Scanning deals, leads, invoices, quotes & settings...'}
                                        </div>
                                    </div>
                                )}

                                <div ref={messagesEndRef} />
                            </>
                        )}
                    </div>
                )}

                {/* Quick Chips when already chatting */}
                {drawerView === 'chat' && messages.length > 0 && canInteract && (
                    <div className="flex gap-1.5 overflow-x-auto border-t border-[var(--crm-border)] px-4 py-2">
                        {prompts.slice(0, 2).map((prompt) => (
                            <button
                                key={prompt}
                                type="button"
                                disabled={sending || quota.remaining <= 0}
                                onClick={() => void sendMessage(prompt)}
                                className="shrink-0 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1 text-[11px] text-[var(--crm-text)] transition hover:border-[#102D84] disabled:opacity-50"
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
                                        ? `Ask or modify this ${contextType}...`
                                        : 'Ask AI to scan overdue items, audit invoices/quotes, or modify settings...'
                                }
                                className="flex-1 resize-none rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-xs text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[#102D84] focus:outline-none focus:ring-1 focus:ring-[#102D84]"
                            />
                            <button
                                type="submit"
                                disabled={sending || !input.trim()}
                                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#102D84] text-white transition hover:bg-[#0B2060] disabled:cursor-not-allowed disabled:opacity-50"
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
