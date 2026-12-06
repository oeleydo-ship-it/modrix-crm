import React, { useEffect, useMemo, useState } from 'react';
import { Head } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft,
    CalendarPlus,
    Check,
    ChevronLeft,
    ChevronRight,
    Clock,
    Download,
    Globe,
    Loader2,
    MapPin,
    Phone,
    Video,
} from 'lucide-react';

interface DayRule {
    enabled: boolean;
    start: string;
    end: string;
}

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
        availability?: Record<string, DayRule>;
        host?: {
            name: string;
            title?: string | null;
            avatar_color?: string;
        } | null;
    };
    organization: {
        name: string;
        logo_url?: string | null;
    };
}

interface ConfirmedBooking {
    id: number;
    guest_name: string;
    guest_email: string;
    starts_at: string;
    starts_at_iso?: string | null;
    ends_at_iso?: string | null;
    timezone: string;
    duration_minutes: number;
    meeting_url: string | null;
    cancel_token: string;
}

const PROVIDER_LABELS: Record<string, string> = {
    google_meet: 'Google Meet',
    zoom: 'Zoom',
    microsoft_teams: 'Microsoft Teams',
    phone: 'Phone call',
    in_person: 'In person',
};

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const BOOKING_WINDOW_DAYS = 60;
const ACCENT = '#1D3FA6';

const toKey = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const fromKey = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
};

function safeTz(tz: string | undefined | null, fallback = 'UTC'): string {
    if (!tz) return fallback;
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: tz });
        return tz;
    } catch {
        return fallback;
    }
}

/** Milliseconds the zone is ahead of UTC at the given instant. */
function tzOffsetMs(tz: string, at: Date): number {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    }).formatToParts(at);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
    return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** The instant at which the wall-clock date + time occurs in the given zone. */
function zonedToInstant(dateKey: string, time: string, tz: string): Date {
    const [y, m, d] = dateKey.split('-').map(Number);
    const [h, mi] = time.split(':').map(Number);
    const guess = Date.UTC(y, m - 1, d, h, mi);
    let utc = guess - tzOffsetMs(tz, new Date(guess));
    const second = guess - tzOffsetMs(tz, new Date(utc));
    if (second !== utc) utc = second;
    return new Date(utc);
}

const fmtTime = (d: Date, tz: string) =>
    d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone: tz });

const fmtLongDate = (d: Date, tz: string) =>
    d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: tz });

const tzLabel = (tz: string) => tz.replace(/_/g, ' ');

const icsStamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

function initials(name: string) {
    return name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase())
        .join('');
}

function LocationIcon({ provider, className }: { provider: string; className?: string }) {
    if (provider === 'phone') return <Phone className={className} />;
    if (provider === 'in_person') return <MapPin className={className} />;
    return <Video className={className} />;
}

export default function PublicBook({ page, organization }: PublicBookingPageProps) {
    const hostTz = safeTz(page.timezone);
    const guestTz = safeTz(
        typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : null,
        hostTz,
    );
    const [viewTz, setViewTz] = useState(guestTz);

    const availability = page.availability ?? {};
    const today = useMemo(() => {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        return d;
    }, []);
    const lastDay = useMemo(() => {
        const d = new Date(today);
        d.setDate(d.getDate() + BOOKING_WINDOW_DAYS);
        return d;
    }, [today]);

    const isOpenDay = (d: Date) => {
        if (d < today || d > lastDay) return false;
        const rule = availability[String(d.getDay())];
        // When no rules came through, let the server decide.
        return page.availability ? Boolean(rule?.enabled) : true;
    };

    const firstOpenDay = useMemo(() => {
        const d = new Date(today);
        for (let i = 0; i <= BOOKING_WINDOW_DAYS; i++) {
            if (isOpenDay(d)) return toKey(d);
            d.setDate(d.getDate() + 1);
        }
        return toKey(today);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [today]);

    const [selectedDate, setSelectedDate] = useState<string>(firstOpenDay);
    const [viewMonth, setViewMonth] = useState(() => {
        const d = fromKey(firstOpenDay);
        return new Date(d.getFullYear(), d.getMonth(), 1);
    });
    const [slots, setSlots] = useState<string[]>([]);
    const [loadingSlots, setLoadingSlots] = useState(false);
    const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
    const [step, setStep] = useState<'pick' | 'details'>('pick');

    const [guestName, setGuestName] = useState('');
    const [guestEmail, setGuestEmail] = useState('');
    const [guestPhone, setGuestPhone] = useState('');
    const [guestNotes, setGuestNotes] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [confirmed, setConfirmed] = useState<ConfirmedBooking | null>(null);
    const [cancelState, setCancelState] = useState<'idle' | 'confirming' | 'working' | 'done'>('idle');
    const [cancelError, setCancelError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        setLoadingSlots(true);
        setSelectedSlot(null);

        axios
            .get<{ slots: string[] }>(`/book/${page.slug}/slots`, { params: { date: selectedDate } })
            .then((res) => active && setSlots(res.data.slots ?? []))
            .catch(() => active && setSlots([]))
            .finally(() => active && setLoadingSlots(false));

        return () => {
            active = false;
        };
    }, [page.slug, selectedDate]);

    useEffect(() => {
        if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
    }, [step, confirmed]);

    const slotInstant = (slot: string) => zonedToInstant(selectedDate, slot, hostTz);
    const selectedStart = selectedSlot ? slotInstant(selectedSlot) : null;
    const selectedEnd = selectedStart ? new Date(selectedStart.getTime() + page.duration_minutes * 60000) : null;

    const monthDays = useMemo(() => {
        const first = new Date(viewMonth);
        const lead = (first.getDay() + 6) % 7; // Monday-first grid
        const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
        const cells: Array<Date | null> = Array.from({ length: lead }, () => null);
        for (let i = 1; i <= daysInMonth; i++) cells.push(new Date(first.getFullYear(), first.getMonth(), i));
        while (cells.length % 7 !== 0) cells.push(null);
        return cells;
    }, [viewMonth]);

    const canGoPrev = viewMonth > new Date(today.getFullYear(), today.getMonth(), 1);
    const canGoNext = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1) <= lastDay;

    const handleBook = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedSlot) return;
        setSubmitting(true);
        setErrorMsg(null);
        try {
            const res = await axios.post<{ booking: ConfirmedBooking }>(`/book/${page.slug}`, {
                date: selectedDate,
                slot: selectedSlot,
                guest_name: guestName,
                guest_email: guestEmail,
                guest_phone: guestPhone || null,
                guest_notes: guestNotes || null,
                guest_timezone: guestTz,
            });
            setConfirmed(res.data.booking);
        } catch (err: unknown) {
            const res = (err as { response?: { status?: number; data?: { message?: string; errors?: Record<string, string[]> } } })
                .response;
            const firstFieldError = res?.data?.errors ? Object.values(res.data.errors)[0]?.[0] : null;
            setErrorMsg(firstFieldError || res?.data?.message || 'We couldn’t book that time. Pick another time and try again.');
            if (res?.status === 422 && !firstFieldError) {
                // The slot was taken: refresh the list.
                setStep('pick');
                axios
                    .get<{ slots: string[] }>(`/book/${page.slug}/slots`, { params: { date: selectedDate } })
                    .then((r) => setSlots(r.data.slots ?? []))
                    .catch(() => undefined);
            }
        } finally {
            setSubmitting(false);
        }
    };

    const handleCancel = async () => {
        if (!confirmed) return;
        setCancelState('working');
        setCancelError(null);
        try {
            await axios.post(`/book/cancel/${confirmed.cancel_token}`);
            setCancelState('done');
        } catch {
            setCancelState('confirming');
            setCancelError('We couldn’t cancel the booking. Try again in a moment.');
        }
    };

    const locationLabel = PROVIDER_LABELS[page.meeting_provider] ?? page.meeting_provider;
    const hostName = page.host?.name ?? organization.name;

    /* ---------------- Confirmation ---------------- */
    if (confirmed) {
        const start = confirmed.starts_at_iso ? new Date(confirmed.starts_at_iso) : selectedStart;
        const end = confirmed.ends_at_iso
            ? new Date(confirmed.ends_at_iso)
            : start
              ? new Date(start.getTime() + confirmed.duration_minutes * 60000)
              : null;
        const details = [page.description, confirmed.meeting_url ? `Join: ${confirmed.meeting_url}` : null]
            .filter(Boolean)
            .join('\n\n');
        const where = confirmed.meeting_url || page.location_details || locationLabel;
        const googleUrl =
            start && end
                ? `https://calendar.google.com/calendar/render?${new URLSearchParams({
                      action: 'TEMPLATE',
                      text: `${page.title} with ${hostName}`,
                      dates: `${icsStamp(start)}/${icsStamp(end)}`,
                      details,
                      location: where,
                  }).toString()}`
                : null;

        const downloadIcs = () => {
            if (!start || !end) return;
            const esc = (v: string) => v.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (m) => `\\${m}`);
            const ics = [
                'BEGIN:VCALENDAR',
                'VERSION:2.0',
                'PRODID:-//ModrixCRM//Booking//EN',
                'BEGIN:VEVENT',
                `UID:booking-${confirmed.id}@${window.location.host}`,
                `DTSTAMP:${icsStamp(new Date())}`,
                `DTSTART:${icsStamp(start)}`,
                `DTEND:${icsStamp(end)}`,
                `SUMMARY:${esc(`${page.title} with ${hostName}`)}`,
                `DESCRIPTION:${esc(details)}`,
                `LOCATION:${esc(where)}`,
                'END:VEVENT',
                'END:VCALENDAR',
            ].join('\r\n');
            const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = `${page.slug}.ics`;
            a.click();
            URL.revokeObjectURL(url);
        };

        return (
            <Shell title={`${page.title} · ${organization.name}`} organization={organization}>
                <div className="mx-auto max-w-xl px-6 py-12 text-center sm:px-10">
                    <div
                        className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
                            cancelState === 'done' ? 'bg-[#F1F2F4] text-[#5B6270]' : 'bg-[#E6F4EC] text-[#1C7A4A]'
                        }`}
                    >
                        <Check className="h-7 w-7" strokeWidth={2.5} />
                    </div>
                    <h1 className="mt-5 text-[26px] font-semibold tracking-tight text-[#14161A]">
                        {cancelState === 'done' ? 'Your booking is cancelled' : 'You’re booked'}
                    </h1>
                    <p className="mt-2 text-[15px] text-[#5B6270]">
                        {cancelState === 'done'
                            ? `We’ve let ${hostName} know.`
                            : `${hostName} will see you then. Details are on their way to ${confirmed.guest_email}.`}
                    </p>

                    {cancelState !== 'done' && (
                        <>
                            <div className="mt-8 rounded-2xl border border-[#E3E6EB] p-5 text-left">
                                <div className="text-[16px] font-semibold text-[#14161A]">{page.title}</div>
                                <dl className="mt-3 space-y-2.5 text-[14.5px] text-[#3A404B]">
                                    <div className="flex items-start gap-3">
                                        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#8A909C]" />
                                        <dd>
                                            {start && end
                                                ? `${fmtLongDate(start, viewTz)}, ${fmtTime(start, viewTz)} – ${fmtTime(end, viewTz)}`
                                                : confirmed.starts_at}
                                        </dd>
                                    </div>
                                    <div className="flex items-start gap-3">
                                        <Globe className="mt-0.5 h-4 w-4 shrink-0 text-[#8A909C]" />
                                        <dd>{tzLabel(viewTz)}</dd>
                                    </div>
                                    <div className="flex items-start gap-3">
                                        <LocationIcon provider={page.meeting_provider} className="mt-0.5 h-4 w-4 shrink-0 text-[#8A909C]" />
                                        <dd className="min-w-0 break-words">
                                            {locationLabel}
                                            {page.location_details ? ` · ${page.location_details}` : ''}
                                        </dd>
                                    </div>
                                </dl>
                                {confirmed.meeting_url && (
                                    <a
                                        href={confirmed.meeting_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="mt-5 flex h-11 items-center justify-center gap-2 rounded-xl text-[14.5px] font-semibold text-white hover:opacity-95"
                                        style={{ backgroundColor: ACCENT }}
                                    >
                                        <Video className="h-4 w-4" />
                                        Join meeting
                                    </a>
                                )}
                            </div>

                            {start && end && (
                                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    {googleUrl && (
                                        <a
                                            href={googleUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="flex h-11 items-center justify-center gap-2 rounded-xl border border-[#D5D9E0] text-[14px] font-medium text-[#14161A] hover:bg-[#F6F7F9]"
                                        >
                                            <CalendarPlus className="h-4 w-4" />
                                            Add to Google Calendar
                                        </a>
                                    )}
                                    <button
                                        type="button"
                                        onClick={downloadIcs}
                                        className="flex h-11 items-center justify-center gap-2 rounded-xl border border-[#D5D9E0] text-[14px] font-medium text-[#14161A] hover:bg-[#F6F7F9]"
                                    >
                                        <Download className="h-4 w-4" />
                                        Download .ics
                                    </button>
                                </div>
                            )}

                            <div className="mt-8 text-[14px] text-[#5B6270]">
                                {cancelState === 'idle' && (
                                    <>
                                        Can’t make it?{' '}
                                        <button
                                            type="button"
                                            onClick={() => setCancelState('confirming')}
                                            className="font-medium text-[#B42318] underline-offset-2 hover:underline"
                                        >
                                            Cancel booking
                                        </button>
                                    </>
                                )}
                                {(cancelState === 'confirming' || cancelState === 'working') && (
                                    <div className="inline-flex flex-wrap items-center justify-center gap-2">
                                        <span>Cancel this meeting?</span>
                                        <button
                                            type="button"
                                            disabled={cancelState === 'working'}
                                            onClick={handleCancel}
                                            className="h-9 rounded-lg bg-[#B42318] px-3.5 text-[13.5px] font-semibold text-white disabled:opacity-60"
                                        >
                                            {cancelState === 'working' ? 'Cancelling...' : 'Yes, cancel'}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={cancelState === 'working'}
                                            onClick={() => setCancelState('idle')}
                                            className="h-9 rounded-lg border border-[#D5D9E0] px-3.5 text-[13.5px] font-medium text-[#14161A]"
                                        >
                                            Keep it
                                        </button>
                                    </div>
                                )}
                                {cancelError && <p className="mt-2 text-[#B42318]">{cancelError}</p>}
                            </div>
                        </>
                    )}
                </div>
            </Shell>
        );
    }

    /* ---------------- Booking ---------------- */
    const selectedDateObj = fromKey(selectedDate);

    return (
        <Shell title={`${page.title} · ${organization.name}`} organization={organization}>
            <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)]">
                {/* Event summary */}
                <aside className="border-b border-[#E3E6EB] p-6 sm:p-8 lg:border-b-0 lg:border-r">
                    {step === 'details' && (
                        <button
                            type="button"
                            onClick={() => {
                                setStep('pick');
                                setErrorMsg(null);
                            }}
                            className="-ml-2 mb-5 inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-[14px] font-medium text-[#3A404B] hover:bg-[#F1F2F4]"
                        >
                            <ArrowLeft className="h-4 w-4" />
                            Back
                        </button>
                    )}
                    <div className="flex items-center gap-3">
                        <span
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[15px] font-semibold text-white"
                            style={{ backgroundColor: page.host?.avatar_color || ACCENT }}
                            aria-hidden
                        >
                            {initials(hostName)}
                        </span>
                        <div className="min-w-0">
                            <div className="truncate text-[15px] font-medium text-[#3A404B]">{hostName}</div>
                            {page.host?.title && (
                                <div className="truncate text-[13px] text-[#8A909C]">{page.host.title}</div>
                            )}
                        </div>
                    </div>
                    <h1 className="mt-5 text-[26px] font-semibold leading-tight tracking-tight text-[#14161A]">
                        {page.title}
                    </h1>
                    <ul className="mt-5 space-y-3 text-[15px] text-[#3A404B]">
                        <li className="flex items-center gap-3">
                            <Clock className="h-[18px] w-[18px] shrink-0 text-[#8A909C]" />
                            {page.duration_minutes} min
                        </li>
                        <li className="flex items-start gap-3">
                            <LocationIcon provider={page.meeting_provider} className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#8A909C]" />
                            <span className="min-w-0 break-words">
                                {locationLabel}
                                {page.meeting_provider !== 'phone' &&
                                    page.meeting_provider !== 'in_person' && (
                                        <span className="block text-[13px] text-[#8A909C]">Link sent after booking</span>
                                    )}
                                {page.location_details && (
                                    <span className="block text-[13px] text-[#8A909C]">{page.location_details}</span>
                                )}
                            </span>
                        </li>
                        {step === 'details' && selectedStart && selectedEnd && (
                            <li className="flex items-start gap-3 font-medium text-[#14161A]">
                                <CalendarPlus className="mt-0.5 h-[18px] w-[18px] shrink-0" style={{ color: ACCENT }} />
                                <span>
                                    {fmtTime(selectedStart, viewTz)} – {fmtTime(selectedEnd, viewTz)}
                                    <span className="block font-normal text-[#3A404B]">{fmtLongDate(selectedStart, viewTz)}</span>
                                </span>
                            </li>
                        )}
                    </ul>
                    {page.description && (
                        <p className="mt-6 whitespace-pre-line text-[15px] leading-relaxed text-[#5B6270]">{page.description}</p>
                    )}
                </aside>

                {/* Picker or details */}
                {step === 'pick' ? (
                    <section className="p-6 sm:p-8">
                        <h2 className="text-[18px] font-semibold text-[#14161A]">Pick a date and time</h2>
                        <div className="mt-5 grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,1fr)_220px]">
                            {/* Month calendar */}
                            <div>
                                <div className="mb-3 flex items-center justify-between">
                                    <div className="text-[15px] font-medium text-[#14161A]">
                                        {viewMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                                    </div>
                                    <div className="flex gap-1">
                                        <button
                                            type="button"
                                            aria-label="Previous month"
                                            disabled={!canGoPrev}
                                            onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))}
                                            className="flex h-9 w-9 items-center justify-center rounded-full text-[#3A404B] hover:bg-[#F1F2F4] disabled:opacity-30 disabled:hover:bg-transparent"
                                        >
                                            <ChevronLeft className="h-5 w-5" />
                                        </button>
                                        <button
                                            type="button"
                                            aria-label="Next month"
                                            disabled={!canGoNext}
                                            onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))}
                                            className="flex h-9 w-9 items-center justify-center rounded-full text-[#3A404B] hover:bg-[#F1F2F4] disabled:opacity-30 disabled:hover:bg-transparent"
                                        >
                                            <ChevronRight className="h-5 w-5" />
                                        </button>
                                    </div>
                                </div>
                                <div className="grid grid-cols-7 text-center text-[12.5px] font-medium text-[#8A909C]">
                                    {WEEKDAYS.map((w) => (
                                        <div key={w} className="pb-2">
                                            {w}
                                        </div>
                                    ))}
                                </div>
                                <div className="grid grid-cols-7 gap-y-1.5">
                                    {monthDays.map((d, i) => {
                                        if (!d) return <div key={`blank-${i}`} />;
                                        const key = toKey(d);
                                        const open = isOpenDay(d);
                                        const active = key === selectedDate;
                                        const isToday = key === toKey(today);
                                        return (
                                            <div key={key} className="flex justify-center">
                                                <button
                                                    type="button"
                                                    disabled={!open}
                                                    aria-pressed={active}
                                                    aria-label={d.toLocaleDateString(undefined, {
                                                        weekday: 'long',
                                                        month: 'long',
                                                        day: 'numeric',
                                                    })}
                                                    onClick={() => setSelectedDate(key)}
                                                    className={`relative flex h-11 w-11 items-center justify-center rounded-full text-[15px] tabular-nums transition ${
                                                        active
                                                            ? 'font-semibold text-white'
                                                            : open
                                                              ? 'font-semibold hover:brightness-95'
                                                              : 'cursor-default text-[#B6BBC4]'
                                                    }`}
                                                    style={
                                                        active
                                                            ? { backgroundColor: ACCENT }
                                                            : open
                                                              ? { backgroundColor: '#EBF0FB', color: ACCENT }
                                                              : undefined
                                                    }
                                                >
                                                    {d.getDate()}
                                                    {isToday && (
                                                        <span
                                                            className="absolute bottom-1.5 h-1 w-1 rounded-full"
                                                            style={{ backgroundColor: active ? '#FFFFFF' : ACCENT }}
                                                        />
                                                    )}
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>

                                <div className="mt-6">
                                    <label htmlFor="view-tz" className="mb-1.5 block text-[13.5px] font-medium text-[#3A404B]">
                                        Time zone
                                    </label>
                                    <div className="relative">
                                        <Globe className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A909C]" />
                                        <select
                                            id="view-tz"
                                            value={viewTz}
                                            onChange={(e) => setViewTz(e.target.value)}
                                            className="h-11 w-full appearance-none rounded-xl border border-[#D5D9E0] bg-white pl-9 pr-3 text-[14.5px] text-[#14161A] outline-none focus:border-[#1D3FA6] focus:ring-2 focus:ring-[#1D3FA6]/20"
                                        >
                                            <option value={guestTz}>{tzLabel(guestTz)} (your time)</option>
                                            {hostTz !== guestTz && <option value={hostTz}>{tzLabel(hostTz)} (host)</option>}
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {/* Slots */}
                            <div>
                                <div className="mb-3 text-[15px] font-medium text-[#14161A]">
                                    {selectedDateObj.toLocaleDateString(undefined, {
                                        weekday: 'long',
                                        month: 'short',
                                        day: 'numeric',
                                    })}
                                </div>
                                {errorMsg && (
                                    <div role="alert" className="mb-3 rounded-xl bg-[#FEF3F2] px-3 py-2.5 text-[13.5px] text-[#B42318]">
                                        {errorMsg}
                                    </div>
                                )}
                                {loadingSlots ? (
                                    <div className="flex items-center gap-2 py-6 text-[14px] text-[#8A909C]">
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Finding open times
                                    </div>
                                ) : slots.length === 0 ? (
                                    <p className="rounded-xl border border-dashed border-[#D5D9E0] px-4 py-6 text-center text-[14px] leading-relaxed text-[#5B6270]">
                                        No open times on this day. Choose another date.
                                    </p>
                                ) : (
                                    <div className="grid grid-cols-2 gap-2 md:max-h-[420px] md:grid-cols-1 md:overflow-y-auto md:pr-1">
                                        {slots.map((slot) => (
                                            <button
                                                key={slot}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedSlot(slot);
                                                    setErrorMsg(null);
                                                    setStep('details');
                                                }}
                                                className="h-12 rounded-xl border text-[15px] font-semibold tabular-nums transition hover:text-white"
                                                style={{ borderColor: '#C3CEEC', color: ACCENT }}
                                                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = ACCENT)}
                                                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '')}
                                                onFocus={(e) => (e.currentTarget.style.backgroundColor = ACCENT)}
                                                onBlur={(e) => (e.currentTarget.style.backgroundColor = '')}
                                            >
                                                {fmtTime(slotInstant(slot), viewTz)}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </section>
                ) : (
                    <section className="p-6 sm:p-8">
                        <h2 className="text-[18px] font-semibold text-[#14161A]">Your details</h2>
                        <form onSubmit={handleBook} className="mt-5 max-w-lg space-y-4">
                            {errorMsg && (
                                <div role="alert" className="rounded-xl bg-[#FEF3F2] px-3.5 py-3 text-[14px] text-[#B42318]">
                                    {errorMsg}
                                </div>
                            )}
                            <Field label="Name" required>
                                <input
                                    required
                                    autoComplete="name"
                                    value={guestName}
                                    onChange={(e) => setGuestName(e.target.value)}
                                    className={inputClass}
                                />
                            </Field>
                            <Field label="Email" required>
                                <input
                                    required
                                    type="email"
                                    autoComplete="email"
                                    value={guestEmail}
                                    onChange={(e) => setGuestEmail(e.target.value)}
                                    className={inputClass}
                                />
                            </Field>
                            <Field label="Phone" hint="Optional">
                                <input
                                    type="tel"
                                    autoComplete="tel"
                                    value={guestPhone}
                                    onChange={(e) => setGuestPhone(e.target.value)}
                                    className={inputClass}
                                />
                            </Field>
                            <Field label="Anything to share before we meet?" hint="Optional">
                                <textarea
                                    rows={4}
                                    value={guestNotes}
                                    onChange={(e) => setGuestNotes(e.target.value)}
                                    className={`${inputClass} h-auto py-3`}
                                />
                            </Field>
                            <button
                                type="submit"
                                disabled={submitting}
                                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold text-white hover:opacity-95 disabled:opacity-60 sm:w-auto sm:px-8"
                                style={{ backgroundColor: ACCENT }}
                            >
                                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                                {submitting ? 'Booking...' : 'Book meeting'}
                            </button>
                        </form>
                    </section>
                )}
            </div>
        </Shell>
    );
}

const inputClass =
    'h-12 w-full rounded-xl border border-[#D5D9E0] bg-white px-3.5 text-[15px] text-[#14161A] outline-none transition placeholder:text-[#8A909C] focus:border-[#1D3FA6] focus:ring-2 focus:ring-[#1D3FA6]/20';

function Field({
    label,
    required,
    hint,
    children,
}: {
    label: string;
    required?: boolean;
    hint?: string;
    children: React.ReactNode;
}) {
    return (
        <label className="block">
            <span className="mb-1.5 flex items-baseline justify-between text-[14px] font-medium text-[#3A404B]">
                <span>
                    {label}
                    {required && <span className="text-[#B42318]"> *</span>}
                </span>
                {hint && <span className="text-[13px] font-normal text-[#8A909C]">{hint}</span>}
            </span>
            {children}
        </label>
    );
}

function Shell({
    title,
    organization,
    children,
}: {
    title: string;
    organization: PublicBookingPageProps['organization'];
    children: React.ReactNode;
}) {
    return (
        <div className="min-h-screen bg-[#F3F4F6] px-3 py-6 font-sans text-[#14161A] sm:px-6 sm:py-12">
            <Head title={title} />
            <div className="mx-auto max-w-5xl">
                <div className="mb-5 flex items-center justify-center gap-2.5">
                    {organization.logo_url ? (
                        <img src={organization.logo_url} alt={organization.name} className="h-8 max-w-[160px] object-contain" />
                    ) : (
                        <span className="text-[15px] font-semibold text-[#3A404B]">{organization.name}</span>
                    )}
                </div>
                <main className="overflow-hidden rounded-3xl border border-[#E3E6EB] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_rgba(16,24,40,0.06)]">
                    {children}
                </main>
            </div>
        </div>
    );
}
