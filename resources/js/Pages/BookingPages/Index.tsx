import React, { useMemo, useState } from 'react';
import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    Calendar,
    Check,
    Clock,
    Copy,
    ExternalLink,
    Link2,
    MapPin,
    Phone,
    Pencil,
    Plus,
    Search,
    Trash2,
    Users,
    Video,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Modal from '@/Components/Modal';

interface DayRule {
    enabled: boolean;
    start: string;
    end: string;
}

interface BookingPageItem {
    id: number;
    title: string;
    slug: string;
    public_url: string;
    description: string | null;
    user_id: number | null;
    host?: {
        id: number;
        name: string;
        email: string;
        avatar_color?: string;
        title?: string | null;
    } | null;
    duration_minutes: number;
    buffer_minutes: number;
    meeting_provider: 'zoom' | 'google_meet' | 'microsoft_teams' | 'phone' | 'in_person';
    location_details: string | null;
    timezone: string;
    availability: Record<string, DayRule>;
    is_active: boolean;
    bookings_count: number;
}

interface BookingRecord {
    id: number;
    guest_name: string;
    guest_email: string;
    guest_phone: string | null;
    guest_notes: string | null;
    guest_timezone: string;
    starts_at: string;
    ends_at: string;
    meeting_url: string | null;
    status: string;
    booking_page?: {
        id: number;
        title: string;
        slug: string;
        duration_minutes: number;
        meeting_provider: string;
    } | null;
    contact?: {
        id: number;
        name: string;
        email: string;
    } | null;
}

interface MemberOption {
    id: number;
    name: string;
    email: string;
    title?: string | null;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const DAY_FULL_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DURATION_OPTIONS = [15, 30, 45, 60, 90];

const LOCATION_OPTIONS: Array<{
    value: BookingPageItem['meeting_provider'];
    label: string;
    icon: React.ElementType;
}> = [
    { value: 'google_meet', label: 'Google Meet', icon: Video },
    { value: 'zoom', label: 'Zoom', icon: Video },
    { value: 'microsoft_teams', label: 'Microsoft Teams', icon: Video },
    { value: 'phone', label: 'Phone call', icon: Phone },
    { value: 'in_person', label: 'In person', icon: MapPin },
];

const TIMEZONES: string[] = (() => {
    try {
        const fn = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
        return fn ? fn('timeZone') : [];
    } catch {
        return [];
    }
})();

const sectionTitle = 'text-[15px] font-semibold text-[var(--crm-text)]';
const fieldLabel = 'mb-1.5 block text-[13.5px] font-medium text-[var(--crm-text)]';
const fieldInput =
    'h-11 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] outline-none transition focus:border-[var(--crm-accent)] focus:ring-2 focus:ring-[var(--crm-accent)]/20';
const timeInput =
    'h-11 w-[132px] rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] outline-none transition focus:border-[var(--crm-accent)] focus:ring-2 focus:ring-[var(--crm-accent)]/20';
const fieldHint = 'mt-1.5 text-[12.5px] text-[var(--crm-text-muted)]';
const fieldError = 'mt-1.5 text-[12.5px] text-[#D72C0D]';

const PROVIDER_LABELS: Record<string, string> = {
    google_meet: 'Google Meet',
    zoom: 'Zoom Video',
    microsoft_teams: 'Microsoft Teams',
    phone: 'Phone Call',
    in_person: 'In-Person Meeting',
};

const DEFAULT_AVAILABILITY: Record<string, DayRule> = {
    '0': { enabled: false, start: '09:00', end: '17:00' },
    '1': { enabled: true, start: '09:00', end: '17:00' },
    '2': { enabled: true, start: '09:00', end: '17:00' },
    '3': { enabled: true, start: '09:00', end: '17:00' },
    '4': { enabled: true, start: '09:00', end: '17:00' },
    '5': { enabled: true, start: '09:00', end: '17:00' },
    '6': { enabled: false, start: '09:00', end: '17:00' },
};

export default function BookingPagesIndex({
    bookingPages = [],
    bookings = [],
    members = [],
}: {
    bookingPages: BookingPageItem[];
    bookings: BookingRecord[];
    members: MemberOption[];
}) {
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<BookingPageItem | null>(null);
    const [copiedId, setCopiedId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);

    const browserTz =
        typeof Intl !== 'undefined'
            ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
            : 'UTC';

    const form = useForm<{
        title: string;
        slug: string;
        description: string;
        user_id: number | '';
        duration_minutes: number;
        buffer_minutes: number;
        meeting_provider: BookingPageItem['meeting_provider'];
        location_details: string;
        timezone: string;
        availability: Record<string, DayRule>;
        is_active: boolean;
    }>({
        title: '30-Minute Discovery Call',
        slug: '',
        description: 'Book a time that works best for you.',
        user_id: members[0]?.id ?? '',
        duration_minutes: 30,
        buffer_minutes: 10,
        meeting_provider: 'google_meet',
        location_details: '',
        timezone: browserTz,
        availability: DEFAULT_AVAILABILITY,
        is_active: true,
    });

    const openCreate = () => {
        setEditing(null);
        form.setData({
            title: '30-Minute Discovery Call',
            slug: '',
            description: 'Book a time that works best for you.',
            user_id: members[0]?.id ?? '',
            duration_minutes: 30,
            buffer_minutes: 10,
            meeting_provider: 'google_meet',
            location_details: '',
            timezone: browserTz,
            availability: DEFAULT_AVAILABILITY,
            is_active: true,
        });
        setModalOpen(true);
    };

    const openEdit = (item: BookingPageItem) => {
        setEditing(item);
        form.setData({
            title: item.title,
            slug: item.slug,
            description: item.description ?? '',
            user_id: item.user_id ?? '',
            duration_minutes: item.duration_minutes,
            buffer_minutes: item.buffer_minutes,
            meeting_provider: item.meeting_provider,
            location_details: item.location_details ?? '',
            timezone: item.timezone || browserTz,
            availability: item.availability || DEFAULT_AVAILABILITY,
            is_active: item.is_active,
        });
        setModalOpen(true);
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.put(`/booking-pages/${editing.id}`, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        } else {
            form.post('/booking-pages', {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        }
    };

    const copyLink = (item: BookingPageItem) => {
        navigator.clipboard?.writeText(item.public_url);
        setCopiedId(item.id);
        setTimeout(() => setCopiedId(null), 1800);
    };

    const updateDayRule = (dayIdx: string, patch: Partial<DayRule>) => {
        const current = form.data.availability[dayIdx] ?? {
            enabled: false,
            start: '09:00',
            end: '17:00',
        };
        form.setData('availability', {
            ...form.data.availability,
            [dayIdx]: { ...current, ...patch },
        });
    };

    const copyHoursToAll = (fromKey: string) => {
        const source = form.data.availability[fromKey];
        if (!source) return;
        const next: Record<string, DayRule> = { ...form.data.availability };
        Object.keys(next).forEach((k) => {
            if (next[k].enabled) next[k] = { ...next[k], start: source.start, end: source.end };
        });
        form.setData('availability', next);
    };

    const bookBaseUrl =
        typeof window !== 'undefined' ? `${window.location.host}/book/` : '/book/';
    const slugPlaceholder =
        form.data.title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'discovery-call';

    return (
        <AppLayout
            title="Booking Links"
            subtitle="Shareable scheduling pages synced with your CRM Calendar, Contacts, and Video Meetings"
            headerIcon={<Calendar className="h-5 w-5" />}
            headerActions={
                <button
                    type="button"
                    onClick={openCreate}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                >
                    <Plus className="h-4 w-4" />
                    New booking page
                </button>
            }
        >
            <Head title="Booking Links" />

            <div className="space-y-6">
                {/* Summary */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {[
                        { label: 'Active links', value: bookingPages.filter((p) => p.is_active).length },
                        {
                            label: 'Upcoming meetings',
                            value: bookings.filter(
                                (b) => b.status === 'confirmed' && new Date(b.ends_at || b.starts_at).getTime() >= Date.now(),
                            ).length,
                        },
                        { label: 'Total bookings', value: bookingPages.reduce((sum, p) => sum + p.bookings_count, 0) },
                    ].map((kpi) => (
                        <div key={kpi.label} className="polaris-card px-4 py-3.5">
                            <div className="text-[12.5px] font-medium text-[var(--crm-text-muted)]">{kpi.label}</div>
                            <div className="mt-1 text-[20px] font-semibold tabular-nums text-[var(--crm-text)]">{kpi.value}</div>
                        </div>
                    ))}
                </div>

                {/* Scheduling links */}
                <div className="polaris-card overflow-hidden">
                    <div className="border-b border-[var(--crm-border)] px-5 py-4">
                        <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">Scheduling links</h2>
                        <p className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                            Share a link so leads and clients can pick a time on your calendar.
                        </p>
                    </div>

                    {bookingPages.length === 0 ? (
                        <div className="flex flex-col items-center px-5 py-12 text-center">
                            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]">
                                <Calendar className="h-5 w-5" />
                            </span>
                            <h3 className="mt-3 text-[14px] font-semibold text-[var(--crm-text)]">No booking links yet</h3>
                            <p className="mt-1 max-w-sm text-[13px] text-[var(--crm-text-muted)]">
                                Create a booking page and share its link to start getting meetings.
                            </p>
                            <button
                                type="button"
                                onClick={openCreate}
                                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                            >
                                <Plus className="h-4 w-4" />
                                Create booking page
                            </button>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">
                            {bookingPages.map((page) => {
                                const hostName = page.host?.name ?? 'Workspace';
                                const ProviderIcon =
                                    page.meeting_provider === 'phone'
                                        ? Phone
                                        : page.meeting_provider === 'in_person'
                                          ? MapPin
                                          : Video;
                                return (
                                    <div
                                        key={page.id}
                                        className="flex flex-col rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] transition hover:border-[var(--crm-border-strong)]"
                                    >
                                        <div className={`flex-1 p-4 ${page.is_active ? '' : 'opacity-60'}`}>
                                            <div className="flex items-start gap-3">
                                                <span
                                                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12.5px] font-semibold text-white"
                                                    style={{ backgroundColor: page.host?.avatar_color || 'var(--crm-primary)' }}
                                                    aria-hidden
                                                >
                                                    {guestInitials(hostName)}
                                                </span>
                                                <div className="min-w-0 flex-1">
                                                    <h3 className="truncate text-[14px] font-semibold text-[var(--crm-text)]" title={page.title}>
                                                        {page.title}
                                                    </h3>
                                                    <p className="truncate text-[12.5px] text-[var(--crm-text-muted)]">with {hostName}</p>
                                                </div>
                                            </div>

                                            <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-[13px] leading-5 text-[var(--crm-text-muted)]">
                                                {page.description || 'No description.'}
                                            </p>

                                            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-[var(--crm-text-muted)]">
                                                <span className="inline-flex items-center gap-1.5">
                                                    <Clock className="h-3.5 w-3.5" />
                                                    {page.duration_minutes} min
                                                </span>
                                                <span className="inline-flex items-center gap-1.5">
                                                    <ProviderIcon className="h-3.5 w-3.5" />
                                                    {PROVIDER_LABELS[page.meeting_provider] ?? page.meeting_provider}
                                                </span>
                                                <span className="inline-flex items-center gap-1.5 tabular-nums">
                                                    <Users className="h-3.5 w-3.5" />
                                                    {page.bookings_count} {page.bookings_count === 1 ? 'booking' : 'bookings'}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Link */}
                                        <div className="px-4 pb-4">
                                            <div className="flex h-9 items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] pl-3 pr-1">
                                                <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--crm-text-muted)]" />
                                                <span className="min-w-0 flex-1 truncate text-[12.5px] text-[var(--crm-text)]" title={page.public_url}>
                                                    {page.public_url.replace(/^https?:\/\//, '')}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => copyLink(page)}
                                                    className="inline-flex h-7 items-center gap-1 rounded-md bg-[var(--crm-surface)] px-2.5 text-[12.5px] font-medium text-[var(--crm-text)] shadow-sm hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    {copiedId === page.id ? (
                                                        <>
                                                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                                                            Copied
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Copy className="h-3.5 w-3.5" />
                                                            Copy
                                                        </>
                                                    )}
                                                </button>
                                            </div>
                                        </div>

                                        {/* Footer */}
                                        <div className="flex items-center justify-between gap-2 border-t border-[var(--crm-border)] px-4 py-2.5">
                                            <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] font-medium text-[var(--crm-text)]">
                                                <span className="relative inline-flex">
                                                    <input
                                                        type="checkbox"
                                                        checked={page.is_active}
                                                        onChange={() =>
                                                            router.patch(`/booking-pages/${page.id}/toggle`, {}, { preserveScroll: true })
                                                        }
                                                        className="peer sr-only"
                                                        aria-label={page.is_active ? 'Pause link' : 'Turn link on'}
                                                    />
                                                    <span className="h-5 w-9 rounded-full bg-[var(--crm-border-strong)] transition peer-checked:bg-emerald-600 peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--crm-accent)]" />
                                                    <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
                                                </span>
                                                {page.is_active ? 'Active' : 'Paused'}
                                            </label>

                                            {deleteId === page.id ? (
                                                <div className="inline-flex items-center gap-1.5">
                                                    <span className="text-[12.5px] text-[var(--crm-text-muted)]">Delete link?</span>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            router.delete(`/booking-pages/${page.id}`, {
                                                                preserveScroll: true,
                                                                onFinish: () => setDeleteId(null),
                                                            })
                                                        }
                                                        className="h-7 rounded-md bg-[#B42318] px-2.5 text-[12.5px] font-semibold text-white hover:opacity-90"
                                                    >
                                                        Delete
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeleteId(null)}
                                                        className="h-7 rounded-md border border-[var(--crm-border-strong)] px-2.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        Keep
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="inline-flex items-center gap-0.5">
                                                    <a
                                                        href={page.public_url}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <ExternalLink className="h-3.5 w-3.5" />
                                                        Preview
                                                    </a>
                                                    <button
                                                        type="button"
                                                        onClick={() => openEdit(page)}
                                                        className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <Pencil className="h-3.5 w-3.5" />
                                                        Edit
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeleteId(page.id)}
                                                        aria-label={`Delete ${page.title}`}
                                                        title="Delete"
                                                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--crm-text-muted)] hover:bg-[#FEF3F2] hover:text-[#B42318]"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                <GuestBookingsTable bookings={bookings} />
            </div>

            {/* Create / Edit Booking Page Modal */}
            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editing ? 'Edit booking page' : 'Create booking page'}
                subtitle="Set what guests book, where you meet, and when you're free."
                maxWidth="3xl"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            className="h-10 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 text-[14px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="booking-page-form"
                            disabled={form.processing}
                            className="h-10 rounded-lg bg-[var(--crm-primary)] px-5 text-[14px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {form.processing ? 'Saving...' : editing ? 'Save changes' : 'Create booking page'}
                        </button>
                    </>
                }
            >
                <form id="booking-page-form" onSubmit={submit} className="space-y-7 text-[14px] text-[var(--crm-text)]">
                    {/* Details */}
                    <section className="space-y-4">
                        <h3 className={sectionTitle}>Details</h3>
                        <div>
                            <label htmlFor="bp-title" className={fieldLabel}>
                                Page title <span className="text-[#D72C0D]">*</span>
                            </label>
                            <input
                                id="bp-title"
                                required
                                value={form.data.title}
                                onChange={(e) => form.setData('title', e.target.value)}
                                className={fieldInput}
                            />
                            {form.errors.title && <p className={fieldError}>{form.errors.title}</p>}
                        </div>
                        <div>
                            <label htmlFor="bp-slug" className={fieldLabel}>
                                Booking link
                            </label>
                            <div className="flex h-11 overflow-hidden rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] focus-within:border-[var(--crm-accent)] focus-within:ring-2 focus-within:ring-[var(--crm-accent)]/20">
                                <span className="flex shrink-0 items-center border-r border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 text-[13px] text-[var(--crm-text-muted)]">
                                    {bookBaseUrl}
                                </span>
                                <input
                                    id="bp-slug"
                                    value={form.data.slug}
                                    onChange={(e) =>
                                        form.setData(
                                            'slug',
                                            e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                                        )
                                    }
                                    placeholder={slugPlaceholder}
                                    className="min-w-0 flex-1 bg-transparent px-3 font-mono text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] outline-none"
                                />
                            </div>
                            <p className={fieldHint}>Leave blank to use the page title.</p>
                            {form.errors.slug && <p className={fieldError}>{form.errors.slug}</p>}
                        </div>
                        <div>
                            <label htmlFor="bp-description" className={fieldLabel}>
                                Description
                            </label>
                            <textarea
                                id="bp-description"
                                rows={3}
                                value={form.data.description}
                                onChange={(e) => form.setData('description', e.target.value)}
                                placeholder="What will you cover in this meeting?"
                                className={`${fieldInput} h-auto py-2.5`}
                            />
                        </div>
                    </section>

                    {/* Meeting */}
                    <section className="space-y-4 border-t border-[var(--crm-border)] pt-6">
                        <h3 className={sectionTitle}>Meeting</h3>
                        <div>
                            <div className={fieldLabel}>Duration</div>
                            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Duration">
                                {DURATION_OPTIONS.map((mins) => {
                                    const active = form.data.duration_minutes === mins;
                                    return (
                                        <button
                                            key={mins}
                                            type="button"
                                            role="radio"
                                            aria-checked={active}
                                            onClick={() => form.setData('duration_minutes', mins)}
                                            className={`h-10 min-w-[76px] rounded-lg border px-3 text-[14px] font-medium transition ${
                                                active
                                                    ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                    : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                            }`}
                                        >
                                            {mins < 60 ? `${mins} min` : mins === 60 ? '1 hr' : `${mins / 60} hr`}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label htmlFor="bp-host" className={fieldLabel}>
                                    Host
                                </label>
                                <select
                                    id="bp-host"
                                    value={form.data.user_id}
                                    onChange={(e) =>
                                        form.setData('user_id', e.target.value ? Number(e.target.value) : '')
                                    }
                                    className={fieldInput}
                                >
                                    {members.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="bp-buffer" className={fieldLabel}>
                                    Break between meetings
                                </label>
                                <select
                                    id="bp-buffer"
                                    value={form.data.buffer_minutes}
                                    onChange={(e) => form.setData('buffer_minutes', Number(e.target.value))}
                                    className={fieldInput}
                                >
                                    <option value={0}>No break</option>
                                    <option value={5}>5 minutes</option>
                                    <option value={10}>10 minutes</option>
                                    <option value={15}>15 minutes</option>
                                    <option value={30}>30 minutes</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <div className={fieldLabel}>Location</div>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" role="radiogroup" aria-label="Location">
                                {LOCATION_OPTIONS.map((opt) => {
                                    const active = form.data.meeting_provider === opt.value;
                                    const Icon = opt.icon;
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            role="radio"
                                            aria-checked={active}
                                            onClick={() => form.setData('meeting_provider', opt.value)}
                                            className={`flex flex-col items-start gap-2 rounded-lg border p-3 text-left transition ${
                                                active
                                                    ? 'border-[var(--crm-primary)] bg-[var(--crm-surface-muted)] ring-1 ring-[var(--crm-primary)]'
                                                    : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] hover:bg-[var(--crm-surface-muted)]'
                                            }`}
                                        >
                                            <Icon className={`h-5 w-5 ${active ? 'text-[var(--crm-primary)]' : 'text-[var(--crm-text-muted)]'}`} />
                                            <span className="text-[13.5px] font-medium leading-tight">{opt.label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                            <p className={fieldHint}>
                                {form.data.meeting_provider === 'phone' || form.data.meeting_provider === 'in_person'
                                    ? 'Add the number or address guests should use.'
                                    : 'A meeting link is created for each booking.'}
                            </p>
                            {(form.data.meeting_provider === 'phone' || form.data.meeting_provider === 'in_person') && (
                                <input
                                    aria-label={form.data.meeting_provider === 'phone' ? 'Phone number' : 'Meeting address'}
                                    value={form.data.location_details}
                                    onChange={(e) => form.setData('location_details', e.target.value)}
                                    placeholder={
                                        form.data.meeting_provider === 'phone'
                                            ? '+971 50 555 0199'
                                            : 'Office address or meeting point'
                                    }
                                    className={`${fieldInput} mt-2`}
                                />
                            )}
                        </div>
                    </section>

                    {/* Availability */}
                    <section className="space-y-4 border-t border-[var(--crm-border)] pt-6">
                        <div className="flex flex-wrap items-end justify-between gap-3">
                            <h3 className={sectionTitle}>Weekly hours</h3>
                            <div className="w-full sm:w-64">
                                <label htmlFor="bp-timezone" className={fieldLabel}>
                                    Time zone
                                </label>
                                <input
                                    id="bp-timezone"
                                    list="bp-timezones"
                                    value={form.data.timezone}
                                    onChange={(e) => form.setData('timezone', e.target.value)}
                                    className={fieldInput}
                                />
                                <datalist id="bp-timezones">
                                    {TIMEZONES.map((tz) => (
                                        <option key={tz} value={tz} />
                                    ))}
                                </datalist>
                            </div>
                        </div>

                        <div className="divide-y divide-[var(--crm-border)] rounded-xl border border-[var(--crm-border)]">
                            {DAY_ORDER.map((idx) => {
                                const key = String(idx);
                                const rule = form.data.availability[key] ?? {
                                    enabled: false,
                                    start: '09:00',
                                    end: '17:00',
                                };
                                const invalid = rule.enabled && rule.end <= rule.start;
                                return (
                                    <div key={key} className="flex min-h-[60px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
                                        <label className="flex w-36 cursor-pointer items-center gap-3">
                                            <span className="relative inline-flex">
                                                <input
                                                    type="checkbox"
                                                    checked={rule.enabled}
                                                    onChange={(e) => updateDayRule(key, { enabled: e.target.checked })}
                                                    className="peer sr-only"
                                                />
                                                <span className="h-6 w-10 rounded-full bg-[var(--crm-border-strong)] transition peer-checked:bg-[var(--crm-primary)] peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--crm-accent)]" />
                                                <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
                                            </span>
                                            <span className="text-[14px] font-medium">{DAY_FULL_NAMES[idx]}</span>
                                        </label>
                                        {rule.enabled ? (
                                            <div className="flex flex-1 flex-wrap items-center gap-2 sm:flex-nowrap">
                                                <input
                                                    type="time"
                                                    aria-label={`${DAY_FULL_NAMES[idx]} start`}
                                                    value={rule.start}
                                                    onChange={(e) => updateDayRule(key, { start: e.target.value })}
                                                    className={`${timeInput}`}
                                                />
                                                <span className="text-[var(--crm-text-muted)]">to</span>
                                                <input
                                                    type="time"
                                                    aria-label={`${DAY_FULL_NAMES[idx]} end`}
                                                    value={rule.end}
                                                    onChange={(e) => updateDayRule(key, { end: e.target.value })}
                                                    className={`${timeInput} ${invalid ? 'border-[#D72C0D]' : ''}`}
                                                />
                                                {invalid && (
                                                    <span className="text-[12.5px] text-[#D72C0D]">End must be after start</span>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => copyHoursToAll(key)}
                                                    title={`Use ${DAY_FULL_NAMES[idx]}'s hours for all available days`}
                                                    className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                >
                                                    <Copy className="h-3.5 w-3.5" />
                                                    Apply to all
                                                </button>
                                            </div>
                                        ) : (
                                            <span className="text-[14px] text-[var(--crm-text-muted)]">Unavailable</span>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                </form>
            </Modal>
        </AppLayout>
    );
}

/* ------------------------------------------------------------------ */
/* Guest bookings table                                                */
/* ------------------------------------------------------------------ */

type BookingFilter = 'upcoming' | 'past' | 'cancelled' | 'all';

const BOOKING_FILTERS: Array<{ id: BookingFilter; label: string }> = [
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'past', label: 'Past' },
    { id: 'cancelled', label: 'Cancelled' },
    { id: 'all', label: 'All' },
];

function bookingState(b: BookingRecord, now: number): 'upcoming' | 'past' | 'cancelled' {
    if (b.status !== 'confirmed') return 'cancelled';
    return new Date(b.ends_at || b.starts_at).getTime() < now ? 'past' : 'upcoming';
}

function relativeDay(d: Date): string {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const day = new Date(d);
    day.setHours(0, 0, 0, 0);
    const diff = Math.round((day.getTime() - start.getTime()) / 86400000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff === -1) return 'Yesterday';
    if (diff > 1 && diff < 7) return `In ${diff} days`;
    if (diff < -1 && diff > -7) return `${-diff} days ago`;
    return '';
}

function guestInitials(name: string) {
    return name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase())
        .join('');
}

function GuestBookingsTable({ bookings }: { bookings: BookingRecord[] }) {
    const [filter, setFilter] = useState<BookingFilter>('upcoming');
    const [query, setQuery] = useState('');
    const [confirmId, setConfirmId] = useState<number | null>(null);
    const [cancellingId, setCancellingId] = useState<number | null>(null);
    const now = Date.now();

    const counts = useMemo(() => {
        const c = { upcoming: 0, past: 0, cancelled: 0, all: bookings.length };
        bookings.forEach((b) => {
            c[bookingState(b, now)] += 1;
        });
        return c;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [bookings]);

    const rows = useMemo(() => {
        const q = query.trim().toLowerCase();
        const list = bookings.filter((b) => {
            if (filter !== 'all' && bookingState(b, now) !== filter) return false;
            if (!q) return true;
            return [b.guest_name, b.guest_email, b.guest_phone, b.booking_page?.title]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(q));
        });
        // Upcoming soonest first; everything else most recent first.
        return list.sort((a, b) => {
            const diff = new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime();
            return filter === 'upcoming' ? diff : -diff;
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [bookings, filter, query]);

    const cancel = (id: number) => {
        setCancellingId(id);
        router.post(
            `/bookings/${id}/cancel`,
            {},
            {
                preserveScroll: true,
                onFinish: () => {
                    setCancellingId(null);
                    setConfirmId(null);
                },
            },
        );
    };

    const emptyText =
        bookings.length === 0
            ? 'No one has booked yet. Share a booking link to start getting meetings.'
            : query
              ? `No bookings match “${query}”.`
              : filter === 'upcoming'
                ? 'No upcoming meetings.'
                : filter === 'past'
                  ? 'No past meetings yet.'
                  : filter === 'cancelled'
                    ? 'No cancelled bookings.'
                    : 'No bookings yet.';

    return (
        <div className="polaris-card overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-[var(--crm-border)] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                    <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">Guest bookings</h2>
                    <p className="mt-0.5 text-[13px] text-[var(--crm-text-muted)]">
                        Meetings booked through your booking links.
                    </p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="inline-flex rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-0.5" role="tablist">
                        {BOOKING_FILTERS.map((f) => {
                            const active = filter === f.id;
                            return (
                                <button
                                    key={f.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => setFilter(f.id)}
                                    className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition ${
                                        active
                                            ? 'bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-sm'
                                            : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    {f.label}
                                    <span className="tabular-nums text-[12px] text-[var(--crm-text-muted)]">{counts[f.id]}</span>
                                </button>
                            );
                        })}
                    </div>
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search guests"
                            aria-label="Search guest bookings"
                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[13.5px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] outline-none focus:border-[var(--crm-accent)] sm:w-56"
                        />
                    </div>
                </div>
            </div>

            {rows.length === 0 ? (
                <div className="flex flex-col items-center px-5 py-12 text-center">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]">
                        <Calendar className="h-5 w-5" />
                    </span>
                    <p className="mt-3 max-w-sm text-[14px] text-[var(--crm-text-muted)]">{emptyText}</p>
                </div>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[820px] text-left text-[13.5px]">
                        <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                            <tr>
                                <th scope="col" className="px-5 py-2.5 font-medium">When</th>
                                <th scope="col" className="px-4 py-2.5 font-medium">Guest</th>
                                <th scope="col" className="px-4 py-2.5 font-medium">Meeting</th>
                                <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                                <th scope="col" className="px-5 py-2.5 text-right font-medium">
                                    <span className="sr-only">Actions</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--crm-border)]">
                            {rows.map((b) => {
                                const start = new Date(b.starts_at);
                                const end = b.ends_at ? new Date(b.ends_at) : null;
                                const state = bookingState(b, now);
                                const rel = relativeDay(start);
                                const provider = b.booking_page?.meeting_provider ?? '';
                                const ProviderIcon = provider === 'phone' ? Phone : provider === 'in_person' ? MapPin : Video;
                                const muted = state !== 'upcoming';
                                return (
                                    <tr key={b.id} className="align-top transition hover:bg-[var(--crm-surface-muted)]/60">
                                        {/* When */}
                                        <td className="px-5 py-3.5">
                                            <div className="flex items-start gap-3">
                                                <div
                                                    className={`flex w-12 shrink-0 flex-col items-center rounded-lg border py-1 ${
                                                        muted
                                                            ? 'border-[var(--crm-border)] text-[var(--crm-text-muted)]'
                                                            : 'border-[var(--crm-primary)]/30 bg-[var(--crm-primary)]/5 text-[var(--crm-primary)]'
                                                    }`}
                                                >
                                                    <span className="text-[11px] font-medium leading-none">
                                                        {start.toLocaleDateString(undefined, { month: 'short' })}
                                                    </span>
                                                    <span className="mt-0.5 text-[18px] font-semibold leading-none tabular-nums">
                                                        {start.getDate()}
                                                    </span>
                                                </div>
                                                <div className="min-w-0">
                                                    <div className={`font-medium tabular-nums ${state === 'cancelled' ? 'text-[var(--crm-text-muted)] line-through' : 'text-[var(--crm-text)]'}`}>
                                                        {start.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                                                        {end && ` – ${end.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`}
                                                    </div>
                                                    <div className="text-[12.5px] text-[var(--crm-text-muted)]">
                                                        {start.toLocaleDateString(undefined, { weekday: 'long' })}
                                                        {rel && ` · ${rel}`}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>

                                        {/* Guest */}
                                        <td className="px-4 py-3.5">
                                            <div className="flex items-start gap-3">
                                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--crm-surface-muted)] text-[12.5px] font-semibold text-[var(--crm-text)]">
                                                    {guestInitials(b.guest_name)}
                                                </span>
                                                <div className="min-w-0">
                                                    {b.contact ? (
                                                        <Link
                                                            href={`/contacts/${b.contact.id}`}
                                                            className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)] hover:underline"
                                                        >
                                                            {b.guest_name}
                                                        </Link>
                                                    ) : (
                                                        <span className="font-semibold text-[var(--crm-text)]">{b.guest_name}</span>
                                                    )}
                                                    <div className="flex flex-wrap gap-x-3 text-[12.5px] text-[var(--crm-text-muted)]">
                                                        <a href={`mailto:${b.guest_email}`} className="truncate hover:text-[var(--crm-text)] hover:underline">
                                                            {b.guest_email}
                                                        </a>
                                                        {b.guest_phone && (
                                                            <a href={`tel:${b.guest_phone}`} className="hover:text-[var(--crm-text)] hover:underline">
                                                                {b.guest_phone}
                                                            </a>
                                                        )}
                                                    </div>
                                                    {b.guest_notes && (
                                                        <p
                                                            className="mt-1 line-clamp-2 max-w-xs text-[12.5px] italic text-[var(--crm-text-muted)]"
                                                            title={b.guest_notes}
                                                        >
                                                            &ldquo;{b.guest_notes}&rdquo;
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        </td>

                                        {/* Meeting */}
                                        <td className="px-4 py-3.5">
                                            <div className="font-medium text-[var(--crm-text)]">{b.booking_page?.title ?? 'Deleted booking page'}</div>
                                            <div className="mt-0.5 inline-flex items-center gap-1.5 text-[12.5px] text-[var(--crm-text-muted)]">
                                                <ProviderIcon className="h-3.5 w-3.5" />
                                                {PROVIDER_LABELS[provider] ?? 'Meeting'}
                                                {b.booking_page?.duration_minutes ? ` · ${b.booking_page.duration_minutes} min` : ''}
                                            </div>
                                        </td>

                                        {/* Status */}
                                        <td className="px-4 py-3.5">
                                            <span
                                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12.5px] font-medium ${
                                                    state === 'upcoming'
                                                        ? 'bg-[#E6F4EC] text-[#1C7A4A]'
                                                        : state === 'past'
                                                          ? 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                                          : 'bg-[#FEF3F2] text-[#B42318]'
                                                }`}
                                            >
                                                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                                                {state === 'upcoming' ? 'Upcoming' : state === 'past' ? 'Completed' : 'Cancelled'}
                                            </span>
                                        </td>

                                        {/* Actions */}
                                        <td className="px-5 py-3.5 text-right">
                                            {state === 'upcoming' &&
                                                (confirmId === b.id ? (
                                                    <div className="inline-flex items-center gap-2">
                                                        <span className="text-[12.5px] text-[var(--crm-text-muted)]">Cancel meeting?</span>
                                                        <button
                                                            type="button"
                                                            disabled={cancellingId === b.id}
                                                            onClick={() => cancel(b.id)}
                                                            className="h-8 rounded-lg bg-[#B42318] px-3 text-[12.5px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                                                        >
                                                            {cancellingId === b.id ? 'Cancelling...' : 'Yes, cancel'}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={cancellingId === b.id}
                                                            onClick={() => setConfirmId(null)}
                                                            className="h-8 rounded-lg border border-[var(--crm-border-strong)] px-3 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                        >
                                                            Keep
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div className="inline-flex items-center gap-2">
                                                        {b.meeting_url && (
                                                            <a
                                                                href={b.meeting_url}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                                            >
                                                                <Video className="h-3.5 w-3.5" />
                                                                Join
                                                            </a>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => setConfirmId(b.id)}
                                                            className="inline-flex h-8 items-center rounded-lg border border-[var(--crm-border-strong)] px-3 text-[12.5px] font-medium text-[var(--crm-text)] hover:border-[#F5C2C7] hover:bg-[#FEF3F2] hover:text-[#B42318]"
                                                        >
                                                            Cancel
                                                        </button>
                                                    </div>
                                                ))}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
