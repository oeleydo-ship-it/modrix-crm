import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import { MessageSquare, Send } from 'lucide-react';
import type { PortalCommentRecord } from '@/types/invoicing';

interface PortalDocumentCommentsProps {
    comments?: PortalCommentRecord[];
    postUrl?: string;
    canComment?: boolean;
    title?: string;
    emptyText?: string;
    lightTheme?: boolean;
}

function formatCommentTime(raw: string | null | undefined): string {
    if (!raw) return '';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

export default function PortalDocumentComments({
    comments = [],
    postUrl,
    canComment = true,
    title = 'Client & Team Comments',
    emptyText = 'No comments yet. Leave a question or note below.',
    lightTheme = false,
}: PortalDocumentCommentsProps) {
    const [body, setBody] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = body.trim();
        if (!trimmed || !postUrl) return;
        setSubmitting(true);
        router.post(
            postUrl,
            { body: trimmed },
            {
                preserveScroll: true,
                onSuccess: () => setBody(''),
                onFinish: () => setSubmitting(false),
            },
        );
    };

    const cardBorder = lightTheme ? 'border-[#E3E3E3]' : 'border-[var(--crm-border)]';
    const itemBg = lightTheme ? 'bg-[#F7F7F7]' : 'bg-[var(--crm-surface-muted)]';
    const textMain = lightTheme ? 'text-[#303030]' : 'text-[var(--crm-text)]';
    const textMuted = lightTheme ? 'text-[#616161]' : 'text-[var(--crm-text-muted)]';

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
                <h4 className={`inline-flex items-center gap-1.5 text-[13px] font-semibold ${textMain}`}>
                    <MessageSquare className="h-4 w-4 text-[#008060]" />
                    {title} ({comments.length})
                </h4>
            </div>

            {comments.length === 0 ? (
                <div className={`rounded-lg border border-dashed ${cardBorder} px-3 py-4 text-center text-[12.5px] ${textMuted}`}>
                    {emptyText}
                </div>
            ) : (
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                    {comments.map((c) => (
                        <div
                            key={c.id}
                            className={`rounded-lg border ${cardBorder} ${itemBg} px-3 py-2.5 text-[13px]`}
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <span className={`font-semibold ${textMain}`}>
                                        {c.author_name}
                                    </span>
                                    <span
                                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                            c.author_type === 'client'
                                                ? 'bg-[#E6F4EF] text-[#0C5132]'
                                                : 'bg-[#E8F0FE] text-[#1E40AF]'
                                        }`}
                                    >
                                        {c.author_type === 'client' ? 'Client' : 'Workspace Team'}
                                    </span>
                                </div>
                                {c.created_at && (
                                    <span className={`text-[11px] ${textMuted}`}>
                                        {formatCommentTime(c.created_at)}
                                    </span>
                                )}
                            </div>
                            <p className={`mt-1 whitespace-pre-wrap text-[13px] ${textMain}`}>
                                {c.body}
                            </p>
                        </div>
                    ))}
                </div>
            )}

            {canComment && postUrl && (
                <form onSubmit={handleSubmit} className="flex items-start gap-2">
                    <textarea
                        rows={2}
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        placeholder="Write a comment..."
                        className={
                            lightTheme
                                ? 'flex-1 rounded-lg border border-[#CCCCCC] bg-white px-3 py-2 text-[13px] text-[#303030] placeholder-[#616161] focus:border-[#008060] focus:outline-none focus:ring-1 focus:ring-[#008060]'
                                : 'flex-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]'
                        }
                    />
                    <button
                        type="submit"
                        disabled={submitting || !body.trim()}
                        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#008060] px-3.5 text-[13px] font-semibold text-white transition hover:bg-[#006e52] disabled:opacity-50"
                    >
                        <Send className="h-3.5 w-3.5" />
                        {submitting ? 'Posting...' : 'Comment'}
                    </button>
                </form>
            )}
        </div>
    );
}
