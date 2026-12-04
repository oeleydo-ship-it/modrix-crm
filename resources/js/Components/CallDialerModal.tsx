import React, { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import { CalendarPlus, Phone, PhoneCall, PhoneOff, Play, Square } from 'lucide-react';
import Modal from '@/Components/Modal';

interface CallDialerModalProps {
    open: boolean;
    onClose: () => void;
    contactId: number;
    contactName: string;
    contactPhone?: string | null;
    dealId?: number | null;
}

const CALL_OUTCOMES = [
    'Connected — Interested',
    'Demo Booked',
    'Left Voicemail',
    'No Answer',
    'Busy',
    'Not Interested',
];

function formatDuration(totalSeconds: number): string {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function CallDialerModal({
    open,
    onClose,
    contactId,
    contactName,
    contactPhone,
    dealId = null,
}: CallDialerModalProps) {
    const [outcome, setOutcome] = useState(CALL_OUTCOMES[0]);
    const [notes, setNotes] = useState('');
    const [timerRunning, setTimerRunning] = useState(false);
    const [elapsedSeconds, setElapsedSeconds] = useState(0);
    const [followupDays, setFollowupDays] = useState<string>('');
    const [followupTitle, setFollowupTitle] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!open) {
            setTimerRunning(false);
            return;
        }
        setOutcome(CALL_OUTCOMES[0]);
        setNotes('');
        setElapsedSeconds(0);
        setFollowupDays('');
        setFollowupTitle(`Follow up with ${contactName}`);
    }, [open, contactName]);

    useEffect(() => {
        if (!timerRunning) return;
        const interval = setInterval(() => {
            setElapsedSeconds((s) => s + 1);
        }, 1000);
        return () => clearInterval(interval);
    }, [timerRunning]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setTimerRunning(false);
        setSubmitting(true);

        const durationStr = formatDuration(elapsedSeconds);
        router.post(
            '/activities',
            {
                type: 'call',
                subject: `Call (${outcome}) — ${contactName} [${durationStr}]`,
                body: notes.trim() || `Call outcome: ${outcome}. Duration: ${durationStr}.`,
                contact_id: contactId,
                deal_id: dealId,
                followup_in_days: followupDays ? Number(followupDays) : null,
                followup_title: followupDays ? followupTitle.trim() || null : null,
            },
            {
                preserveScroll: true,
                onSuccess: () => onClose(),
                onFinish: () => setSubmitting(false),
            },
        );
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={`Call ${contactName}`}
            subtitle={contactPhone ? `Dial ${contactPhone} and log the outcome` : 'Log call outcome and schedule follow-up'}
            maxWidth="md"
        >
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                {/* Click-to-call bar & live duration timer */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/45 p-3.5">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            <PhoneCall className="h-4 w-4" />
                        </div>
                        <div>
                            <div className="font-semibold text-[var(--crm-text)]">
                                {contactPhone || 'No phone number saved'}
                            </div>
                            <div className="font-mono text-[11px] tabular-nums text-[var(--crm-text-muted)]">
                                Duration: {formatDuration(elapsedSeconds)}
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        {contactPhone && (
                            <a
                                href={`tel:${contactPhone}`}
                                onClick={() => setTimerRunning(true)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                            >
                                <Phone className="h-3.5 w-3.5" />
                                Dial Now
                            </a>
                        )}
                        <button
                            type="button"
                            onClick={() => setTimerRunning((v) => !v)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            {timerRunning ? (
                                <>
                                    <Square className="h-3 w-3 text-rose-600" />
                                    Stop Timer
                                </>
                            ) : (
                                <>
                                    <Play className="h-3 w-3 text-emerald-600" />
                                    Start Timer
                                </>
                            )}
                        </button>
                    </div>
                </div>

                {/* Call Outcome Pills */}
                <div>
                    <label className="mb-1.5 block font-semibold text-[var(--crm-text)]">
                        Call Outcome
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                        {CALL_OUTCOMES.map((item) => (
                            <button
                                key={item}
                                type="button"
                                onClick={() => setOutcome(item)}
                                className={`rounded-lg border px-2.5 py-1.5 font-medium transition ${
                                    outcome === item
                                        ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                        : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                }`}
                            >
                                {item}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Notes */}
                <div>
                    <label className="mb-1 block font-semibold text-[var(--crm-text)]">
                        Call Notes
                    </label>
                    <textarea
                        rows={3}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Key discussion points, next steps, objections..."
                        className="polaris-input w-full"
                    />
                </div>

                {/* Follow-up Task Scheduler */}
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 p-3">
                    <div className="mb-2 flex items-center gap-1.5 font-semibold text-[var(--crm-text)]">
                        <CalendarPlus className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                        Schedule Follow-up Task (Optional)
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <select
                            value={followupDays}
                            onChange={(e) => setFollowupDays(e.target.value)}
                            className="polaris-input w-full"
                        >
                            <option value="">No follow-up task</option>
                            <option value="1">Tomorrow (+1 day)</option>
                            <option value="3">In 3 days</option>
                            <option value="7">In 1 week (+7 days)</option>
                        </select>
                        {followupDays && (
                            <input
                                type="text"
                                value={followupTitle}
                                onChange={(e) => setFollowupTitle(e.target.value)}
                                placeholder="Follow-up task title"
                                className="polaris-input w-full"
                            />
                        )}
                    </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-[var(--crm-border)] pt-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] px-3.5 py-1.5 font-semibold"
                    >
                        <PhoneOff className="h-3.5 w-3.5" />
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 font-semibold text-[var(--crm-primary-fg)] disabled:opacity-50"
                    >
                        <Phone className="h-3.5 w-3.5" />
                        {submitting ? 'Logging Call...' : 'Log Call Activity'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
