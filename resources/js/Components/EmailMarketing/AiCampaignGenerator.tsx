import React, { useState } from 'react';
import axios from 'axios';
import { ChevronDown, ChevronUp, Loader2, Sparkles, Wand2 } from 'lucide-react';

export const AI_MESSAGE_TYPES = [
    'Newsletter / Digest',
    'Product Launch',
    'Promotional Offer',
    'Cold Outreach',
    'Follow-Up / Nurture',
    'Event / Webinar Invite',
    'Welcome / Onboarding',
    'Customer Appreciation',
] as const;

export const AI_TONES = [
    'Professional',
    'Friendly & Warm',
    'Persuasive',
    'Urgent',
    'Executive',
] as const;

export const AI_LENGTHS = [
    { value: 'short', label: 'Short' },
    { value: 'medium', label: 'Medium' },
    { value: 'detailed', label: 'Detailed' },
] as const;

const PROMPT_CHIPS = [
    {
        label: 'Product update',
        prompt: 'Announce our latest product release with 3 key benefits and a clear demo CTA.',
    },
    {
        label: 'Limited-time promo',
        prompt: 'Promote a limited-time 20% discount for upgrading before the end of the month.',
    },
    {
        label: 'Re-engage leads',
        prompt: 'Check in with warm leads who have not replied recently and offer a quick 15-minute call.',
    },
    {
        label: 'Webinar invite',
        prompt: 'Invite customers to a live Q&A webinar next Thursday with key takeaways and registration link.',
    },
];

interface AiCampaignGeneratorProps {
    messageType: string;
    setMessageType: (value: string) => void;
    tone: string;
    setTone: (value: string) => void;
    prompt: string;
    setPrompt: (value: string) => void;
    audienceSummary?: string;
    onGenerated: (result: {
        subject: string;
        preview_text: string;
        body: string;
        source?: string;
        provider?: string | null;
        model?: string | null;
    }) => void;
}

const fieldCls =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

export default function AiCampaignGenerator({
    messageType,
    setMessageType,
    tone,
    setTone,
    prompt,
    setPrompt,
    audienceSummary,
    onGenerated,
}: AiCampaignGeneratorProps) {
    const [expanded, setExpanded] = useState(true);
    const [length, setLength] = useState<'short' | 'medium' | 'detailed'>('medium');
    const [generating, setGenerating] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);

    const handleGenerate = async () => {
        setGenerating(true);
        setError(null);
        setSuccessMsg(null);

        try {
            const res = await axios.post('/email-marketing/ai-generate', {
                message_type: messageType,
                tone,
                length,
                prompt: prompt.trim() || undefined,
                audience_summary: audienceSummary || undefined,
            });

            const data = res.data;
            if (!data?.subject || !data?.body) {
                setError('AI did not return a complete email draft. Please try again.');
                return;
            }

            onGenerated({
                subject: data.subject,
                preview_text: data.preview_text ?? '',
                body: data.body,
                source: data.source,
                provider: data.provider,
                model: data.model,
            });

            const sourceNote =
                data.source === 'ai' && data.provider
                    ? `Generated with ${data.provider}${data.model ? ` (${data.model})` : ''}`
                    : 'Draft generated from smart template';
            setSuccessMsg(`${sourceNote}. Subject, preview text, and body have been populated.`);
        } catch (err: unknown) {
            const axiosErr = err as { response?: { data?: { message?: string } } };
            setError(
                axiosErr?.response?.data?.message ||
                    'Failed to generate campaign content. Please try again.',
            );
        } finally {
            setGenerating(false);
        }
    };

    return (
        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]">
            <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-left"
            >
                <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[var(--crm-primary)]/10 text-[var(--crm-primary)]">
                        <Sparkles className="h-3.5 w-3.5" />
                    </span>
                    <div>
                        <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                            AI Message Generator
                        </div>
                        <div className="text-[11px] text-[var(--crm-text-muted)]">
                            Generate subject, inbox preview, and CRM-personalized copy in one click
                        </div>
                    </div>
                </div>
                {expanded ? (
                    <ChevronUp className="h-4 w-4 text-[var(--crm-text-muted)]" />
                ) : (
                    <ChevronDown className="h-4 w-4 text-[var(--crm-text-muted)]" />
                )}
            </button>

            {expanded && (
                <div className="space-y-3 border-t border-[var(--crm-border)] px-3.5 py-3">
                    {error && (
                        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                            {error}
                        </div>
                    )}
                    {successMsg && (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
                            {successMsg}
                        </div>
                    )}

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-[11px] font-medium text-[var(--crm-text-muted)]">
                                Message Type
                            </label>
                            <select
                                value={messageType}
                                onChange={(e) => setMessageType(e.target.value)}
                                className={fieldCls}
                            >
                                {AI_MESSAGE_TYPES.map((type) => (
                                    <option key={type} value={type}>
                                        {type}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1 block text-[11px] font-medium text-[var(--crm-text-muted)]">
                                Tone
                            </label>
                            <select
                                value={tone}
                                onChange={(e) => setTone(e.target.value)}
                                className={fieldCls}
                            >
                                {AI_TONES.map((item) => (
                                    <option key={item} value={item}>
                                        {item}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="mb-1 block text-[11px] font-medium text-[var(--crm-text-muted)]">
                                Length
                            </label>
                            <div className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                                {AI_LENGTHS.map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => setLength(opt.value)}
                                        className={`rounded-md px-2 py-1 text-[12px] font-medium transition ${
                                            length === opt.value
                                                ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div>
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                            <label className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                Custom Request / Prompt
                            </label>
                            <div className="flex flex-wrap items-center gap-1">
                                {PROMPT_CHIPS.map((chip) => (
                                    <button
                                        key={chip.label}
                                        type="button"
                                        onClick={() => setPrompt(chip.prompt)}
                                        className="rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text-muted)] hover:border-[var(--crm-accent)] hover:text-[var(--crm-text)]"
                                    >
                                        {chip.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <textarea
                            rows={2}
                            value={prompt}
                            onChange={(e) => setPrompt(e.target.value)}
                            placeholder="Describe what kind of email you want to generate..."
                            className={fieldCls}
                        />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[var(--crm-text-muted)]">
                            {audienceSummary ? `Audience: ${audienceSummary}` : 'Uses CRM merge tags automatically'}
                        </span>
                        <button
                            type="button"
                            onClick={handleGenerate}
                            disabled={generating}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-95 disabled:opacity-60"
                        >
                            {generating ? (
                                <>
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    Generating...
                                </>
                            ) : (
                                <>
                                    <Wand2 className="h-3.5 w-3.5" />
                                    Generate with AI
                                </>
                            )}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
