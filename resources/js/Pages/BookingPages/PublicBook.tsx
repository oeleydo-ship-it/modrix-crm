import React, { useEffect, useMemo, useState } from 'react';
import { Head } from '@inertiajs/react';
import axios from 'axios';
import {
    Calendar,
    CheckCircle2,
    Clock,
    ExternalLink,
    Globe,
    User,
    Video,
} from 'lucide-react';

interface PublicBookingPageProps {
    page: {
        id: number;
        title: string;
        slug: string;
        description: string | null;
        duration_minutes: number;
        meeting_provider: string;
        location_details: string | null;
        timezone: string;
        host?: {
            name: string;
            title?: string | null;
            avatar_color?: string;
        } | null;
    };
    organization: {
        name: string;
    };
}

interface ConfirmedBooking {
    id: number;
    guest_name: string;
    guest_email: string;
    starts_at: string;
    timezone: string;
    duration_minutes: number;
    meeting_url: string | null;
    cancel_token: string;
}

const PROVIDER_LABELS: Record<string, string> = {
    google_meet: 'Google Meet',
    zoom: 'Zoom Video',
    microsoft_teams: 'Microsoft Teams',
    phone: 'Phone Call',
    in_person: 'In-Person Meeting',
};

function getUpcomingDays(count = 14): string[] {
    const days: string[] = [];
    const base = new Date();
    for (let i = 0; i < count; i++) {
        const d = new Date(base);
        d.setDate(base.getDate() + i);
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        days.push(`${yyyy}-${mm}-${dd}`);
    }
    return days;
}

export default function PublicBook({ page, organization }: PublicBookingPageProps) {
    const upcomingDays = useMemo(() => getUpcomingDays(14), []);
    const [selectedDate, setSelectedDate] = useState<string>(upcomingDays[0]);
    const [slots, setSlots] = useState<string[]>([]);
    const [loadingSlots, setLoadingSlots] = useState(false);
    const [selectedSlot, setSelectedSlot] = useState<string | null>(null);

    const guestTz =
        typeof Intl !== 'undefined'
            ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
            : 'UTC';

    const [guestName, setGuestName] = useState('');
    const [guestEmail, setGuestEmail] = useState('');
    const [guestPhone, setGuestPhone] = useState('');
    const [guestNotes, setGuestNotes] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [confirmed, setConfirmed] = useState<ConfirmedBooking | null>(null);
    const [cancelled, setCancelled] = useState(false);

    useEffect(() => {
        let active = true;
        setLoadingSlots(true);
        setSelectedSlot(null);
        setErrorMsg(null);

        axios
            .get<{ slots: string[] }>(`/book/${page.slug}/slots`, {
                params: { date: selectedDate },
            })
            .then((res) => {
                if (active) {
                    setSlots(res.data.slots ?? []);
                }
            })
            .catch(() => {
                if (active) setSlots([]);
            })
            .finally(() => {
                if (active) setLoadingSlots(false);
            });

        return () => {
            active = false;
        };
    }, [page.slug, selectedDate]);

    const handleBook = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedSlot) return;

        setSubmitting(true);
        setErrorMsg(null);
        try {
            const res = await axios.post<{ booking: ConfirmedBooking }>(
                `/book/${page.slug}`,
                {
                    date: selectedDate,
                    slot: selectedSlot,
                    guest_name: guestName,
                    guest_email: guestEmail,
                    guest_phone: guestPhone || null,
                    guest_notes: guestNotes || null,
                    guest_timezone: guestTz,
                },
            );
            setConfirmed(res.data.booking);
        } catch (err: any) {
            setErrorMsg(
                err?.response?.data?.message ||
                    'Could not complete booking. Please choose another slot.',
            );
        } finally {
            setSubmitting(false);
        }
    };

    const handleCancel = async () => {
        if (!confirmed) return;
        await axios.post(`/book/cancel/${confirmed.cancel_token}`);
        setCancelled(true);
    };

    return (
        <div className="min-h-screen bg-[#F5F7FA] px-4 py-10 text-[#181818]">
            <Head title={`${page.title} · ${organization.name}`} />

            <div className="mx-auto max-w-4xl overflow-hidden rounded-2xl border border-[#D8DDE6] bg-white shadow-sm">
                {confirmed ? (
                    <div className="p-8 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                            <CheckCircle2 className="h-6 w-6" />
                        </div>
                        <h1 className="mt-4 text-xl font-bold">
                            {cancelled ? 'Booking Cancelled' : 'Meeting Confirmed!'}
                        </h1>
                        <p className="mt-1 text-sm text-slate-600">
                            {cancelled
                                ? 'Your scheduled session has been cancelled.'
                                : `A confirmation has been logged for ${confirmed.guest_email}.`}
                        </p>

                        {!cancelled && (
                            <div className="mx-auto mt-6 max-w-md rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-xs space-y-2">
                                <div className="font-semibold text-sm text-slate-900">
                                    {page.title}
                                </div>
                                <div className="text-slate-600">
                                    <strong>When:</strong> {confirmed.starts_at} ({confirmed.timezone})
                                </div>
                                <div className="text-slate-600">
                                    <strong>Duration:</strong> {confirmed.duration_minutes} minutes
                                </div>
                                {confirmed.meeting_url && (
                                    <div className="pt-2">
                                        <a
                                            href={confirmed.meeting_url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#102D84] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95"
                                        >
                                            <Video className="h-3.5 w-3.5" />
                                            Join Online Meeting
                                            <ExternalLink className="h-3 w-3" />
                                        </a>
                                    </div>
                                )}
                                <div className="pt-2 border-t border-slate-200">
                                    <button
                                        type="button"
                                        onClick={handleCancel}
                                        className="text-rose-600 font-semibold hover:underline"
                                    >
                                        Cancel this booking
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-[280px_1fr]">
                        {/* Left Info Column */}
                        <div className="border-b border-[#D8DDE6] bg-[#FAFBFC] p-6 md:border-b-0 md:border-r">
                            <div className="text-xs font-semibold uppercase tracking-wider text-[#102D84]">
                                {organization.name}
                            </div>
                            <h1 className="mt-2 text-lg font-bold leading-snug">
                                {page.title}
                            </h1>
                            {page.host && (
                                <div className="mt-3 flex items-center gap-2 text-xs text-slate-600">
                                    <User className="h-3.5 w-3.5 text-slate-400" />
                                    <span>
                                        Hosted by <strong>{page.host.name}</strong>
                                    </span>
                                </div>
                            )}

                            <div className="mt-4 space-y-2 text-xs text-slate-600">
                                <div className="flex items-center gap-2">
                                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                                    <span>{page.duration_minutes} minutes</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Video className="h-3.5 w-3.5 text-slate-400" />
                                    <span>
                                        {PROVIDER_LABELS[page.meeting_provider] ??
                                            page.meeting_provider}
                                    </span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Globe className="h-3.5 w-3.5 text-slate-400" />
                                    <span>Schedule in {page.timezone}</span>
                                </div>
                            </div>

                            {page.description && (
                                <p className="mt-4 border-t border-slate-200 pt-4 text-xs leading-relaxed text-slate-600">
                                    {page.description}
                                </p>
                            )}
                        </div>

                        {/* Right Picker + Form */}
                        <div className="p-6">
                            <h2 className="text-sm font-semibold">
                                1. Select a Date &amp; Time
                            </h2>

                            <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
                                {upcomingDays.map((d) => {
                                    const dateObj = new Date(`${d}T12:00:00`);
                                    const active = selectedDate === d;
                                    return (
                                        <button
                                            key={d}
                                            type="button"
                                            onClick={() => setSelectedDate(d)}
                                            className={`flex shrink-0 flex-col items-center rounded-xl border px-3.5 py-2 text-xs transition ${
                                                active
                                                    ? 'border-[#102D84] bg-[#EEF4FF] font-semibold text-[#102D84]'
                                                    : 'border-slate-200 hover:border-slate-300'
                                            }`}
                                        >
                                            <span className="text-[10px] uppercase text-slate-500">
                                                {dateObj.toLocaleDateString(undefined, {
                                                    weekday: 'short',
                                                })}
                                            </span>
                                            <span className="mt-0.5 text-sm font-bold tabular-nums">
                                                {dateObj.toLocaleDateString(undefined, {
                                                    month: 'short',
                                                    day: 'numeric',
                                                })}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="mt-4">
                                {loadingSlots ? (
                                    <p className="text-xs text-slate-500">
                                        Checking available times...
                                    </p>
                                ) : slots.length === 0 ? (
                                    <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
                                        No open slots on this date. Try another day above.
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                                        {slots.map((slot) => (
                                            <button
                                                key={slot}
                                                type="button"
                                                onClick={() => setSelectedSlot(slot)}
                                                className={`rounded-lg border py-2 text-xs font-semibold tabular-nums transition ${
                                                    selectedSlot === slot
                                                        ? 'border-[#102D84] bg-[#102D84] text-white'
                                                        : 'border-slate-200 hover:border-[#102D84]'
                                                }`}
                                            >
                                                {slot}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {selectedSlot && (
                                <form
                                    onSubmit={handleBook}
                                    className="mt-6 space-y-3 border-t border-slate-200 pt-5 text-xs"
                                >
                                    <h3 className="text-sm font-semibold">
                                        2. Your Details ({selectedDate} at {selectedSlot})
                                    </h3>

                                    {errorMsg && (
                                        <div className="rounded-lg bg-rose-50 px-3 py-2 text-rose-700">
                                            {errorMsg}
                                        </div>
                                    )}

                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <div>
                                            <label className="mb-1 block font-semibold">
                                                Full Name *
                                            </label>
                                            <input
                                                required
                                                value={guestName}
                                                onChange={(e) => setGuestName(e.target.value)}
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                                                placeholder="Jane Doe"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block font-semibold">
                                                Email Address *
                                            </label>
                                            <input
                                                required
                                                type="email"
                                                value={guestEmail}
                                                onChange={(e) => setGuestEmail(e.target.value)}
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                                                placeholder="jane@company.com"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="mb-1 block font-semibold">
                                            Phone Number (optional)
                                        </label>
                                        <input
                                            value={guestPhone}
                                            onChange={(e) => setGuestPhone(e.target.value)}
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2"
                                            placeholder="+1 555 0100"
                                        />
                                    </div>

                                    <div>
                                        <label className="mb-1 block font-semibold">
                                            Notes / Agenda (optional)
                                        </label>
                                        <textarea
                                            rows={2}
                                            value={guestNotes}
                                            onChange={(e) => setGuestNotes(e.target.value)}
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2"
                                            placeholder="Anything you'd like us to prepare?"
                                        />
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={submitting}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#102D84] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
                                    >
                                        <Calendar className="h-3.5 w-3.5" />
                                        {submitting ? 'Scheduling...' : 'Confirm Booking'}
                                    </button>
                                </form>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
