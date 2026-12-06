import React, { useState } from 'react';
import { Head, router, useForm } from '@inertiajs/react';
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
    Power,
    Trash2,
    Users,
    Video,
    XCircle,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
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
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                >
                    <Plus className="h-4 w-4" />
                    New Booking Page
                </button>
            }
        >
            <Head title="Booking Links" />

            <div className="space-y-6">
                {/* Summary KPIs */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="polaris-card p-4">
                        <div className="text-xs font-medium text-[var(--crm-text-muted)]">
                            Active Booking Links
                        </div>
                        <div className="mt-1 text-2xl font-bold tabular-nums text-[var(--crm-text)]">
                            {bookingPages.filter((p) => p.is_active).length}
                        </div>
                    </div>
                    <div className="polaris-card p-4">
                        <div className="text-xs font-medium text-[var(--crm-text-muted)]">
                            Total Scheduled Meetings
                        </div>
                        <div className="mt-1 text-2xl font-bold tabular-nums text-[var(--crm-text)]">
                            {bookings.filter((b) => b.status === 'confirmed').length}
                        </div>
                    </div>
                    <div className="polaris-card p-4">
                        <div className="text-xs font-medium text-[var(--crm-text-muted)]">
                            Total Lifetime Bookings
                        </div>
                        <div className="mt-1 text-2xl font-bold tabular-nums text-[var(--crm-text)]">
                            {bookingPages.reduce((sum, p) => sum + p.bookings_count, 0)}
                        </div>
                    </div>
                </div>

                {/* Booking Pages Grid */}
                <div className="polaris-card p-5">
                    <div className="mb-4 flex items-center justify-between">
                        <div>
                            <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                                Scheduling Links
                            </h2>
                            <p className="text-xs text-[var(--crm-text-muted)]">
                                Share a public booking URL with leads and clients to auto-schedule Zoom, Google Meet, or Microsoft Teams sessions.
                            </p>
                        </div>
                    </div>

                    {bookingPages.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[var(--crm-border)] py-10 text-center">
                            <Calendar className="mx-auto h-8 w-8 text-[var(--crm-text-muted)]" />
                            <h3 className="mt-2 text-sm font-semibold text-[var(--crm-text)]">
                                No booking links yet
                            </h3>
                            <p className="mt-1 text-xs text-[var(--crm-text-muted)]">
                                Create your first booking page to let prospects pick a time on your calendar.
                            </p>
                            <button
                                type="button"
                                onClick={openCreate}
                                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--crm-primary-fg)]"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Create Booking Page
                            </button>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                            {bookingPages.map((page) => (
                                <div
                                    key={page.id}
                                    className="flex flex-col justify-between rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 shadow-2xs"
                                >
                                    <div>
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                                                    {page.title}
                                                </h3>
                                                <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                                    Host: {page.host?.name ?? 'Workspace'}
                                                </p>
                                            </div>
                                            <Badge variant={page.is_active ? 'emerald' : 'neutral'}>
                                                {page.is_active ? 'Active' : 'Paused'}
                                            </Badge>
                                        </div>

                                        {page.description && (
                                            <p className="mt-2 line-clamp-2 text-xs text-[var(--crm-text-muted)]">
                                                {page.description}
                                            </p>
                                        )}

                                        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[var(--crm-text-muted)]">
                                            <span className="inline-flex items-center gap-1 rounded bg-[var(--crm-surface-muted)] px-2 py-0.5 font-medium">
                                                <Clock className="h-3 w-3" />
                                                {page.duration_minutes} min
                                            </span>
                                            <span className="inline-flex items-center gap-1 rounded bg-[var(--crm-surface-muted)] px-2 py-0.5 font-medium">
                                                <Video className="h-3 w-3" />
                                                {PROVIDER_LABELS[page.meeting_provider] ?? page.meeting_provider}
                                            </span>
                                            <span className="inline-flex items-center gap-1 rounded bg-[var(--crm-surface-muted)] px-2 py-0.5 font-medium tabular-nums">
                                                <Users className="h-3 w-3" />
                                                {page.bookings_count} booked
                                            </span>
                                        </div>

                                        <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-2.5 py-1.5 text-[11px]">
                                            <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--crm-text-muted)]" />
                                            <span className="flex-1 truncate font-mono text-[var(--crm-text)]">
                                                {page.public_url}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => copyLink(page)}
                                                className="inline-flex items-center gap-1 rounded bg-[var(--crm-surface)] px-2 py-0.5 font-semibold text-[var(--crm-text)] hover:opacity-80"
                                            >
                                                {copiedId === page.id ? (
                                                    <>
                                                        <Check className="h-3 w-3 text-emerald-600" />
                                                        Copied
                                                    </>
                                                ) : (
                                                    <>
                                                        <Copy className="h-3 w-3" />
                                                        Copy
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="mt-4 flex items-center justify-between border-t border-[var(--crm-border)] pt-3 text-xs">
                                        <a
                                            href={page.public_url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1 font-semibold text-[var(--crm-accent)] hover:underline"
                                        >
                                            Preview
                                            <ExternalLink className="h-3 w-3" />
                                        </a>
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    router.patch(
                                                        `/booking-pages/${page.id}/toggle`,
                                                        {},
                                                        { preserveScroll: true },
                                                    )
                                                }
                                                className="rounded p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                title={page.is_active ? 'Pause link' : 'Enable link'}
                                            >
                                                <Power className="h-3.5 w-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openEdit(page)}
                                                className="rounded p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                title="Edit"
                                            >
                                                <Pencil className="h-3.5 w-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (confirm(`Delete "${page.title}"?`)) {
                                                        router.delete(`/booking-pages/${page.id}`, {
                                                            preserveScroll: true,
                                                        });
                                                    }
                                                }}
                                                className="rounded p-1.5 text-rose-600 hover:bg-rose-50"
                                                title="Delete"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Recent Guest Bookings Table */}
                <div className="polaris-card overflow-hidden">
                    <div className="border-b border-[var(--crm-border)] px-5 py-4">
                        <h2 className="text-sm font-semibold text-[var(--crm-text)]">
                            Scheduled Guest Bookings
                        </h2>
                    </div>
                    {bookings.length === 0 ? (
                        <div className="px-5 py-8 text-center text-xs text-[var(--crm-text-muted)]">
                            No guest bookings recorded yet.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 text-[11px] font-semibold uppercase text-[var(--crm-text-muted)]">
                                    <tr>
                                        <th className="px-4 py-2.5">Guest</th>
                                        <th className="px-4 py-2.5">Booking Page</th>
                                        <th className="px-4 py-2.5">Scheduled Time</th>
                                        <th className="px-4 py-2.5">Status</th>
                                        <th className="px-4 py-2.5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {bookings.map((b) => (
                                        <tr key={b.id}>
                                            <td className="px-4 py-3">
                                                <div className="font-semibold text-[var(--crm-text)]">
                                                    {b.guest_name}
                                                </div>
                                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                    {b.guest_email}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 font-medium">
                                                {b.booking_page?.title ?? '—'}
                                            </td>
                                            <td className="px-4 py-3 tabular-nums">
                                                {new Date(b.starts_at).toLocaleString()}
                                            </td>
                                            <td className="px-4 py-3">
                                                <Badge
                                                    variant={
                                                        b.status === 'confirmed'
                                                            ? 'emerald'
                                                            : 'neutral'
                                                    }
                                                >
                                                    {b.status}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <div className="inline-flex items-center gap-2">
                                                    {b.meeting_url && b.status === 'confirmed' && (
                                                        <a
                                                            href={b.meeting_url}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="font-semibold text-[var(--crm-accent)] hover:underline"
                                                        >
                                                            Join
                                                        </a>
                                                    )}
                                                    {b.status === 'confirmed' && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                router.post(
                                                                    `/bookings/${b.id}/cancel`,
                                                                    {},
                                                                    { preserveScroll: true },
                                                                )
                                                            }
                                                            className="inline-flex items-center gap-1 text-rose-600 hover:underline"
                                                        >
                                                            <XCircle className="h-3.5 w-3.5" />
                                                            Cancel
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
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
