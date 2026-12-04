import React, { useState } from 'react';
import { Head, router } from '@inertiajs/react';
import { CheckCircle2, LifeBuoy, MessageSquareHeart, Star } from 'lucide-react';

interface PublicCsatProps {
    ticket: {
        id: number;
        number: string;
        subject: string;
        status: string;
        csat_score: number | null;
        csat_comment: string | null;
        csat_token: string;
        company?: { id: number; name: string } | null;
        contact?: { id: number; name: string } | null;
    };
    orgName: string;
}

const SCORE_LABELS: Record<number, { label: string; color: string }> = {
    1: { label: 'Very Unsatisfied', color: 'text-rose-600' },
    2: { label: 'Unsatisfied', color: 'text-orange-600' },
    3: { label: 'Neutral', color: 'text-amber-600' },
    4: { label: 'Satisfied', color: 'text-emerald-600' },
    5: { label: 'Very Satisfied', color: 'text-emerald-700' },
};

export default function PublicCsat({ ticket, orgName }: PublicCsatProps) {
    const [score, setScore] = useState<number>(ticket.csat_score ?? 5);
    const [hoverScore, setHoverScore] = useState<number | null>(null);
    const [comment, setComment] = useState<string>(ticket.csat_comment ?? '');
    const [submitting, setSubmitting] = useState(false);

    const activeScore = hoverScore ?? score;
    const scoreMeta = SCORE_LABELS[activeScore] ?? SCORE_LABELS[5];

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        router.post(
            `/csat/${ticket.csat_token}`,
            {
                csat_score: score,
                csat_comment: comment || null,
            },
            {
                preserveScroll: true,
                onFinish: () => setSubmitting(false),
            },
        );
    };

    return (
        <div className="min-h-screen bg-[#F5F7FA] px-4 py-12 text-[#181818]">
            <Head title={`Support Feedback ${ticket.number} · ${orgName}`} />

            <div className="mx-auto max-w-xl overflow-hidden rounded-2xl border border-[#D8DDE6] bg-white shadow-sm">
                <div className="border-b border-[#D8DDE6] bg-[#FAFBFC] px-6 py-5">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#102D84]">
                        <LifeBuoy className="h-4 w-4" />
                        <span>{orgName} Customer Support</span>
                    </div>
                    <h1 className="mt-2 text-lg font-bold">
                        How was your support experience?
                    </h1>
                    <p className="mt-1 text-xs text-slate-600">
                        Ticket <span className="font-mono font-semibold">{ticket.number}</span>:{' '}
                        {ticket.subject}
                    </p>
                </div>

                {ticket.csat_score !== null ? (
                    <div className="p-8 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                            <CheckCircle2 className="h-6 w-6" />
                        </div>
                        <h2 className="mt-4 text-base font-bold">
                            Thank you for your feedback!
                        </h2>
                        <p className="mt-1 text-xs text-slate-600">
                            You rated this support interaction{' '}
                            <strong>{ticket.csat_score} / 5</strong> (
                            {SCORE_LABELS[ticket.csat_score]?.label ?? 'Rated'}).
                        </p>

                        <div className="mt-4 flex justify-center gap-1.5">
                            {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                    key={star}
                                    className={`h-7 w-7 ${
                                        star <= (ticket.csat_score ?? 0)
                                            ? 'fill-amber-400 text-amber-400'
                                            : 'text-slate-200'
                                    }`}
                                />
                            ))}
                        </div>

                        {ticket.csat_comment && (
                            <div className="mx-auto mt-5 max-w-md rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
                                “{ticket.csat_comment}”
                            </div>
                        )}
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-5 p-6 text-xs">
                        <div className="text-center">
                            <div className="mb-2 text-xs font-semibold text-slate-600">
                                Click a star to rate your experience
                            </div>
                            <div className="flex justify-center gap-2 py-2">
                                {[1, 2, 3, 4, 5].map((star) => {
                                    const filled = star <= activeScore;
                                    return (
                                        <button
                                            key={star}
                                            type="button"
                                            onMouseEnter={() => setHoverScore(star)}
                                            onMouseLeave={() => setHoverScore(null)}
                                            onClick={() => setScore(star)}
                                            className="rounded-xl p-1.5 transition hover:scale-110"
                                            aria-label={`Rate ${star} stars`}
                                        >
                                            <Star
                                                className={`h-9 w-9 transition ${
                                                    filled
                                                        ? 'fill-amber-400 text-amber-400'
                                                        : 'text-slate-300'
                                                }`}
                                            />
                                        </button>
                                    );
                                })}
                            </div>
                            <div className={`text-sm font-bold ${scoreMeta.color}`}>
                                {score} / 5 — {scoreMeta.label}
                            </div>
                        </div>

                        <div>
                            <label className="mb-1.5 block font-semibold text-slate-700">
                                Additional Comments (optional)
                            </label>
                            <textarea
                                rows={3}
                                value={comment}
                                onChange={(e) => setComment(e.target.value)}
                                placeholder="Tell us what went well or how we can improve..."
                                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs focus:border-[#102D84] focus:outline-none focus:ring-1 focus:ring-[#102D84]"
                            />
                        </div>

                        <div className="flex items-center justify-end border-t border-slate-200 pt-4">
                            <button
                                type="submit"
                                disabled={submitting}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#102D84] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
                            >
                                <MessageSquareHeart className="h-4 w-4" />
                                {submitting ? 'Submitting...' : 'Submit Rating'}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
}
