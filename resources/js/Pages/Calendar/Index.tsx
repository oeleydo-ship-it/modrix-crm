import React, { useMemo, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Calendar as CalendarIcon,
    Check,
    ChevronLeft,
    ChevronRight,
    Clock,
    Copy,
    ExternalLink,
    MapPin,
    Plus,
    RefreshCw,
    Settings2,
    Trash2,
    Users,
    Video,
} from 'lucide-react';
import axios from 'axios';
import Badge, { type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import AppLayout from '@/Layouts/AppLayout';
import type { PageProps } from '@/types';
import type {
    CalendarEventData,
    CalendarEventType,
    CalendarItem,
    CalendarItemType,
    CalendarMember,
    CalendarSelectOption,
    CalendarViewMode,
    MeetingProviderType,
} from '@/types/calendar';

interface CalendarIndexProps {
    items: CalendarItem[];
    range: {
        start: string;
        end: string;
    };
    filters: {
        view: CalendarViewMode;
        date: string | null;
    };
    members: CalendarMember[];
    contacts: CalendarSelectOption[];
    deals: CalendarSelectOption[];
    projects: CalendarSelectOption[];
    calendarConnectionsCount?: number;
}

const TYPE_META: Record<
    CalendarItemType,
    { label: string; pill: string; badge: BadgeVariant; dot: string }
> = {
    meeting: {
        label: 'Meeting',
        pill: 'border-[#C7DAFC] bg-[#E8F0FE] text-[#1E40AF] hover:bg-[#DCE7FD] dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25',
        badge: 'indigo',
        dot: 'bg-[#1E40AF] dark:bg-indigo-400',
    },
    call: {
        label: 'Call',
        pill: 'border-[#A7F3C9] bg-[#CDFEE1] text-[#0C5132] hover:bg-[#B8FAD4] dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25',
        badge: 'emerald',
        dot: 'bg-[#0C5132] dark:bg-emerald-400',
    },
    reminder: {
        label: 'Reminder',
        pill: 'border-[#FDE2A1] bg-[#FFF1D0] text-[#66460D] hover:bg-[#FDE7B4] dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25',
        badge: 'amber',
        dot: 'bg-[#8A5A00] dark:bg-amber-400',
    },
    deadline: {
        label: 'Deadline',
        pill: 'border-[#FBC7CE] bg-[#FEE8EB] text-[#8E1F0B] hover:bg-[#FCD5DA] dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200 dark:hover:bg-rose-500/25',
        badge: 'rose',
        dot: 'bg-[#8E1F0B] dark:bg-rose-400',
    },
    task: {
        label: 'Task Due',
        pill: 'border-[#BAE6FD] bg-[#E0F2FE] text-[#0369A1] hover:bg-[#CCE9FC] dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-200 dark:hover:bg-sky-500/25',
        badge: 'sky',
        dot: 'bg-[#0369A1] dark:bg-sky-400',
    },
    deal: {
        label: 'Deal Close',
        pill: 'border-[#E2C7FE] bg-[#F3E8FF] text-[#6B21A8] hover:bg-[#EBD8FE] dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-200 dark:hover:bg-violet-500/25',
        badge: 'violet',
        dot: 'bg-[#6B21A8] dark:bg-violet-400',
    },
};

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toDateKey(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function parseDateKey(key: string): Date {
    const [y, m, d] = key.slice(0, 10).split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(date: Date, days: number): Date {
    const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    copy.setDate(copy.getDate() + days);
    return copy;
}

function startOfWeekMon(date: Date): Date {
    const day = date.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
    const diff = day === 0 ? -6 : 1 - day;
    return addDays(date, diff);
}

function endOfWeekSun(date: Date): Date {
    return addDays(startOfWeekMon(date), 6);
}

function itemDateKey(item: CalendarItem): string {
    if (!item.starts_at) return '';
    if (item.starts_at.length === 10) return item.starts_at;
    return toDateKey(new Date(item.starts_at));
}

function formatTimeLabel(iso: string, allDay: boolean): string {
    if (allDay || iso.length === 10) return 'All day';
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function toDatetimeLocalValue(
    iso: string | null | undefined,
    fallbackDate: string,
    hour = 9,
): string {
    if (!iso) {
        return `${fallbackDate}T${String(hour).padStart(2, '0')}:00`;
    }
    const d = new Date(iso);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day}T${hh}:${mm}`;
}

export default function CalendarIndex({
    items,
    range,
    filters,
    members,
    contacts,
    deals,
    projects,
}: CalendarIndexProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canEdit = currentRole !== 'viewer';

    const todayKey = toDateKey(new Date());
    const anchorDate = useMemo(() => {
        if (filters.date) return parseDateKey(filters.date);
        const rangeStart = parseDateKey(range.start);
        const rangeEnd = parseDateKey(range.end);
        const mid = addDays(
            rangeStart,
            Math.floor(
                (rangeEnd.getTime() - rangeStart.getTime()) / (2 * 86400000),
            ),
        );
        return mid;
    }, [filters.date, range.start, range.end]);

    const [view, setView] = useState<CalendarViewMode>(filters.view || 'month');
    const [activeTypes, setActiveTypes] = useState<Set<CalendarItemType>>(
        () =>
            new Set([
                'meeting',
                'call',
                'reminder',
                'deadline',
                'task',
                'deal',
            ]),
    );

    // Drag & drop state
    const [dragEventId, setDragEventId] = useState<number | null>(null);
    const [dragOverDate, setDragOverDate] = useState<string | null>(null);

    // Modal state
    const [modalOpen, setModalOpen] = useState(false);
    const [editingEvent, setEditingEvent] = useState<CalendarEventData | null>(
        null,
    );

    const form = useForm({
        title: '',
        description: '',
        type: 'meeting' as CalendarEventType,
        starts_at: `${todayKey}T09:00`,
        ends_at: `${todayKey}T10:00`,
        all_day: false,
        location: '',
        meeting_provider: '' as '' | MeetingProviderType,
        meeting_url: '',
        meeting_id: '',
        meeting_passcode: '',
        contact_id: '' as string | number,
        deal_id: '' as string | number,
        project_id: '' as string | number,
        attendees: [] as number[],
        reminder_minutes: '15' as string,
    });

    // Dedicated Instant / Scheduled Online Meeting (Zoom, Google Meet, Microsoft Teams) modal
    const [onlineMeetingOpen, setOnlineMeetingOpen] = useState(false);
    const [onlineProvider, setOnlineProvider] = useState<MeetingProviderType>('zoom');
    const [onlineMode, setOnlineMode] = useState<'instant' | 'schedule'>('instant');
    const [onlineTitle, setOnlineTitle] = useState('');
    const [onlineStartsAt, setOnlineStartsAt] = useState(`${todayKey}T10:00`);
    const [onlineDuration, setOnlineDuration] = useState(30);
    const [onlineContactId, setOnlineContactId] = useState<string>('');
    const [onlineDealId, setOnlineDealId] = useState<string>('');
    const [onlineProjectId, setOnlineProjectId] = useState<string>('');
    const [onlineAttendees, setOnlineAttendees] = useState<number[]>([]);
    const [onlineDesc, setOnlineDesc] = useState('');
    const [creatingOnline, setCreatingOnline] = useState(false);
    const [createdOnlineRoom, setCreatedOnlineRoom] = useState<{
        provider_label: string;
        meeting_url: string;
        meeting_id: string;
        meeting_passcode: string | null;
    } | null>(null);
    const [copiedLink, setCopiedLink] = useState<string | null>(null);
    const [expandedDates, setExpandedDates] = useState<Record<string, boolean>>({});

    const copyMeetingLink = (url: string) => {
        navigator.clipboard?.writeText(url);
        setCopiedLink(url);
        setTimeout(() => setCopiedLink(null), 1800);
    };

    const openOnlineMeetingModal = (provider: MeetingProviderType = 'zoom') => {
        setOnlineProvider(provider);
        setOnlineMode('instant');
        setOnlineTitle(
            provider === 'zoom'
                ? 'Zoom Meeting'
                : provider === 'google_meet'
                  ? 'Google Meet Session'
                  : 'Microsoft Teams Meeting',
        );
        setOnlineStartsAt(`${todayKey}T10:00`);
        setOnlineDuration(30);
        setOnlineContactId('');
        setOnlineDealId('');
        setOnlineProjectId('');
        setOnlineAttendees([]);
        setOnlineDesc('');
        setCreatedOnlineRoom(null);
        setOnlineMeetingOpen(true);
    };

    const handleCreateOnlineMeeting = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canEdit || creatingOnline) return;
        setCreatingOnline(true);
        setCreatedOnlineRoom(null);
        try {
            const res = await axios.post(
                '/calendar/online-meetings',
                {
                    provider: onlineProvider,
                    mode: onlineMode,
                    title: onlineTitle,
                    starts_at: onlineMode === 'schedule' ? onlineStartsAt : null,
                    duration_minutes: onlineDuration,
                    contact_id: onlineContactId ? Number(onlineContactId) : null,
                    deal_id: onlineDealId ? Number(onlineDealId) : null,
                    project_id: onlineProjectId ? Number(onlineProjectId) : null,
                    attendees: onlineAttendees,
                    description: onlineDesc,
                },
                { headers: { Accept: 'application/json' } },
            );
            if (res.data?.ok && res.data.room) {
                setCreatedOnlineRoom(res.data.room);
                router.reload({ only: ['items'] });
            }
        } finally {
            setCreatingOnline(false);
        }
    };

    const filteredItems = useMemo(
        () => items.filter((item) => activeTypes.has(item.type)),
        [items, activeTypes],
    );

    const itemsByDate = useMemo(() => {
        const map = new Map<string, CalendarItem[]>();
        for (const item of filteredItems) {
            const key = itemDateKey(item);
            if (!key) continue;
            const list = map.get(key) ?? [];
            list.push(item);
            map.set(key, list);
        }
        return map;
    }, [filteredItems]);

    const monthDays = useMemo(() => {
        const monthStart = new Date(
            anchorDate.getFullYear(),
            anchorDate.getMonth(),
            1,
        );
        const monthEnd = new Date(
            anchorDate.getFullYear(),
            anchorDate.getMonth() + 1,
            0,
        );
        const gridStart = startOfWeekMon(monthStart);
        const gridEnd = endOfWeekSun(monthEnd);
        const days: Date[] = [];
        for (
            let cur = gridStart;
            cur.getTime() <= gridEnd.getTime();
            cur = addDays(cur, 1)
        ) {
            days.push(cur);
        }
        return days;
    }, [anchorDate]);

    const weekDays = useMemo(() => {
        const start = startOfWeekMon(anchorDate);
        return Array.from({ length: 7 }, (_, i) => addDays(start, i));
    }, [anchorDate]);

    const agendaGroups = useMemo(() => {
        const sorted = [...filteredItems].sort((a, b) =>
            (a.starts_at || '').localeCompare(b.starts_at || ''),
        );
        const groups: Array<{ dateKey: string; items: CalendarItem[] }> = [];
        for (const item of sorted) {
            const key = itemDateKey(item);
            if (!key) continue;
            const last = groups[groups.length - 1];
            if (last && last.dateKey === key) {
                last.items.push(item);
            } else {
                groups.push({ dateKey: key, items: [item] });
            }
        }
        return groups;
    }, [filteredItems]);

    const navigateRange = (nextAnchor: Date, nextView: CalendarViewMode) => {
        setView(nextView);
        let start: Date;
        let end: Date;
        if (nextView === 'week') {
            start = startOfWeekMon(nextAnchor);
            end = addDays(start, 6);
        } else if (nextView === 'agenda') {
            start = addDays(nextAnchor, -3);
            end = addDays(nextAnchor, 30);
        } else {
            const ms = new Date(
                nextAnchor.getFullYear(),
                nextAnchor.getMonth(),
                1,
            );
            const me = new Date(
                nextAnchor.getFullYear(),
                nextAnchor.getMonth() + 1,
                0,
            );
            start = startOfWeekMon(ms);
            end = endOfWeekSun(me);
        }

        router.get(
            '/calendar',
            {
                view: nextView,
                date: toDateKey(nextAnchor),
                start: toDateKey(start),
                end: toDateKey(end),
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    const handleShiftPeriod = (direction: -1 | 1) => {
        if (view === 'week') {
            navigateRange(addDays(anchorDate, direction * 7), view);
        } else if (view === 'agenda') {
            navigateRange(addDays(anchorDate, direction * 14), view);
        } else {
            const next = new Date(
                anchorDate.getFullYear(),
                anchorDate.getMonth() + direction,
                1,
            );
            navigateRange(next, view);
        }
    };

    const periodLabel = useMemo(() => {
        if (view === 'week') {
            const s = weekDays[0];
            const e = weekDays[6];
            return `${s.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${e.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
        }
        if (view === 'agenda') {
            return `Agenda · ${anchorDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`;
        }
        return anchorDate.toLocaleDateString(undefined, {
            month: 'long',
            year: 'numeric',
        });
    }, [anchorDate, view, weekDays]);

    const toggleType = (type: CalendarItemType) => {
        setActiveTypes((prev) => {
            const next = new Set(prev);
            if (next.has(type)) {
                next.delete(type);
            } else {
                next.add(type);
            }
            return next;
        });
    };

    const openCreateModal = (dateKey = todayKey) => {
        if (!canEdit) return;
        setEditingEvent(null);
        form.clearErrors();
        form.setData({
            title: '',
            description: '',
            type: 'meeting',
            starts_at: `${dateKey}T09:00`,
            ends_at: `${dateKey}T10:00`,
            all_day: false,
            location: '',
            meeting_provider: '',
            meeting_url: '',
            meeting_id: '',
            meeting_passcode: '',
            contact_id: '',
            deal_id: '',
            project_id: '',
            attendees: [],
            reminder_minutes: '15',
        });
        setModalOpen(true);
    };

    const openEditModal = (ev: CalendarEventData) => {
        setEditingEvent(ev);
        form.clearErrors();
        const fallbackDate = ev.starts_at.slice(0, 10) || todayKey;
        form.setData({
            title: ev.title,
            description: ev.description ?? '',
            type: ev.type,
            starts_at: toDatetimeLocalValue(ev.starts_at, fallbackDate, 9),
            ends_at: ev.ends_at
                ? toDatetimeLocalValue(ev.ends_at, fallbackDate, 10)
                : '',
            all_day: ev.all_day,
            location: ev.location ?? '',
            meeting_provider: (ev.meeting_provider ?? '') as '' | MeetingProviderType,
            meeting_url: ev.meeting_url ?? '',
            meeting_id: ev.meeting_id ?? '',
            meeting_passcode: ev.meeting_passcode ?? '',
            contact_id: ev.contact_id ?? '',
            deal_id: ev.deal_id ?? '',
            project_id: ev.project_id ?? '',
            attendees: ev.attendees ?? [],
            reminder_minutes:
                ev.reminder_minutes !== null &&
                ev.reminder_minutes !== undefined
                    ? String(ev.reminder_minutes)
                    : '',
        });
        setModalOpen(true);
    };

    const handleItemClick = (item: CalendarItem, e: React.MouseEvent) => {
        e.stopPropagation();
        if (item.source === 'event' && item.event) {
            openEditModal(item.event);
        } else if (item.url) {
            router.visit(item.url);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!canEdit) return;

        form.transform((data) => ({
            ...data,
            meeting_provider: data.meeting_provider || null,
            meeting_url: data.meeting_url || null,
            meeting_id: data.meeting_id || null,
            meeting_passcode: data.meeting_passcode || null,
            contact_id: data.contact_id ? Number(data.contact_id) : null,
            deal_id: data.deal_id ? Number(data.deal_id) : null,
            project_id: data.project_id ? Number(data.project_id) : null,
            ends_at: data.ends_at || null,
            reminder_minutes:
                data.reminder_minutes !== ''
                    ? Number(data.reminder_minutes)
                    : null,
        }));

        const options = {
            preserveScroll: true,
            onSuccess: () => setModalOpen(false),
        };

        if (editingEvent) {
            form.put(`/events/${editingEvent.id}`, options);
        } else {
            form.post('/events', options);
        }
    };

    const handleDelete = () => {
        if (!editingEvent || !canEdit) return;
        if (!window.confirm(`Delete event "${editingEvent.title}"?`)) return;
        router.delete(`/events/${editingEvent.id}`, {
            preserveScroll: true,
            onSuccess: () => setModalOpen(false),
        });
    };

    const toggleAttendee = (memberId: number) => {
        const exists = form.data.attendees.includes(memberId);
        form.setData(
            'attendees',
            exists
                ? form.data.attendees.filter((id) => id !== memberId)
                : [...form.data.attendees, memberId],
        );
    };

    const handleDropOnDate = (targetDateKey: string) => {
        setDragOverDate(null);
        if (!dragEventId || !canEdit) return;
        const dragged = items.find(
            (i) => i.source === 'event' && i.id === dragEventId,
        );
        setDragEventId(null);
        if (!dragged) return;

        const prevTime =
            dragged.starts_at && dragged.starts_at.length > 10
                ? new Date(dragged.starts_at).toTimeString().slice(0, 8)
                : '09:00:00';
        const nextStartsAt = dragged.all_day
            ? `${targetDateKey} 00:00:00`
            : `${targetDateKey} ${prevTime}`;

        router.patch(
            `/events/${dragged.id}/move`,
            { starts_at: nextStartsAt },
            { preserveScroll: true },
        );
    };

    return (
        <AppLayout
            title="Calendar"
            subtitle="Meetings, reminders, task due dates, and expected deal closes across your workspace."
            headerIcon={<CalendarIcon className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex items-center gap-2">
                    <Link
                        href="/setup?section=integrations"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Settings2 className="h-3.5 w-3.5" />
                        Sync Setup
                    </Link>
                    <button
                        type="button"
                        onClick={() => router.post('/calendar/sync', {}, { preserveScroll: true })}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Sync Now
                    </button>
                    {canEdit && (
                        <>
                            <button
                                type="button"
                                onClick={() => openOnlineMeetingModal('zoom')}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-[12.5px] font-semibold text-indigo-800 transition hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-200"
                            >
                                <Video className="h-3.5 w-3.5" />
                                Online Meeting
                            </button>
                            <button
                                type="button"
                                onClick={() => openCreateModal(todayKey)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                New Event
                            </button>
                        </>
                    )}
                </div>
            }
        >
            {/* Toolbar */}
            <div className="polaris-card mb-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="flex items-center gap-2">
                    <div className="inline-flex items-center rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                        <button
                            type="button"
                            onClick={() => handleShiftPeriod(-1)}
                            className="rounded-md p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                            aria-label="Previous period"
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => navigateRange(new Date(), view)}
                            className="rounded-md px-2.5 py-1 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            Today
                        </button>
                        <button
                            type="button"
                            onClick={() => handleShiftPeriod(1)}
                            className="rounded-md p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                            aria-label="Next period"
                        >
                            <ChevronRight className="h-4 w-4" />
                        </button>
                    </div>
                    <h2 className="ml-1 text-[15px] font-semibold text-[var(--crm-text)] sm:text-[17px]">
                        {periodLabel}
                    </h2>
                </div>

                {/* Type filter legend */}
                <div className="flex flex-wrap items-center gap-1.5">
                    {(Object.keys(TYPE_META) as CalendarItemType[]).map(
                        (type) => {
                            const meta = TYPE_META[type];
                            const active = activeTypes.has(type);
                            return (
                                <button
                                    key={type}
                                    type="button"
                                    onClick={() => toggleType(type)}
                                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium transition ${
                                        active
                                            ? meta.pill
                                            : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)] opacity-60 hover:opacity-100'
                                    }`}
                                >
                                    <span
                                        className={`h-1.5 w-1.5 rounded-full ${meta.dot}`}
                                    />
                                    {meta.label}
                                </button>
                            );
                        },
                    )}
                </div>

                {/* View switcher */}
                <div className="inline-flex rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                    {(['month', 'week', 'agenda'] as CalendarViewMode[]).map(
                        (m) => (
                            <button
                                key={m}
                                type="button"
                                onClick={() => navigateRange(anchorDate, m)}
                                className={`rounded-md px-3 py-1 text-[13px] font-medium capitalize transition ${
                                    view === m
                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                        : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                }`}
                            >
                                {m}
                            </button>
                        ),
                    )}
                </div>
            </div>

            {/* Month View */}
            {view === 'month' && (
                <div className="polaris-card overflow-hidden">
                    <div className="grid grid-cols-7 border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]">
                        {WEEKDAYS.map((wd) => (
                            <div
                                key={wd}
                                className="px-3 py-2 text-center text-[12px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]"
                            >
                                {wd}
                            </div>
                        ))}
                    </div>
                    <div className="grid grid-cols-7 divide-x divide-y divide-[var(--crm-border)]">
                        {monthDays.map((day) => {
                            const key = toDateKey(day);
                            const isCurrentMonth =
                                day.getMonth() === anchorDate.getMonth();
                            const isToday = key === todayKey;
                            const dayItems = itemsByDate.get(key) ?? [];
                            const isDragTarget = dragOverDate === key;

                            return (
                                <div
                                    key={key}
                                    onClick={() => openCreateModal(key)}
                                    onDragOver={(e) => {
                                        if (!canEdit) return;
                                        e.preventDefault();
                                        setDragOverDate(key);
                                    }}
                                    onDragLeave={() => {
                                        if (dragOverDate === key)
                                            setDragOverDate(null);
                                    }}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        handleDropOnDate(key);
                                    }}
                                    className={`group min-h-[120px] p-2 transition ${
                                        canEdit ? 'cursor-pointer' : ''
                                    } ${
                                        isDragTarget
                                            ? 'bg-[var(--crm-accent)]/10 ring-1 ring-inset ring-[var(--crm-accent)]'
                                            : isCurrentMonth
                                              ? 'bg-[var(--crm-surface)] hover:bg-[var(--crm-surface-muted)]'
                                              : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                    }`}
                                >
                                    <div className="mb-1.5 flex items-center justify-between">
                                        <span
                                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums ${
                                                isToday
                                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                    : isCurrentMonth
                                                      ? 'text-[var(--crm-text)]'
                                                      : 'text-[var(--crm-text-muted)] opacity-60'
                                            }`}
                                        >
                                            {day.getDate()}
                                        </span>
                                        {canEdit && (
                                            <span className="hidden rounded p-0.5 text-[var(--crm-text-muted)] group-hover:inline-flex group-hover:text-[var(--crm-text)]">
                                                <Plus className="h-3 w-3" />
                                            </span>
                                        )}
                                    </div>
                                    <div className="space-y-1">
                                        {(expandedDates[key]
                                            ? dayItems
                                            : dayItems.slice(0, 4)
                                        ).map((item) => {
                                            const meta = TYPE_META[item.type];
                                            const draggable =
                                                item.source === 'event' &&
                                                canEdit;
                                            return (
                                                <button
                                                    key={item.key}
                                                    type="button"
                                                    draggable={draggable}
                                                    onDragStart={(e) => {
                                                        if (!draggable) return;
                                                        e.stopPropagation();
                                                        setDragEventId(item.id);
                                                    }}
                                                    onDragEnd={() => {
                                                        setDragEventId(null);
                                                        setDragOverDate(null);
                                                    }}
                                                    onClick={(e) =>
                                                        handleItemClick(item, e)
                                                    }
                                                    title={item.title}
                                                    className={`flex w-full items-center gap-1.5 truncate rounded-md border px-1.5 py-0.5 text-left text-[12px] font-medium transition ${meta.pill}`}
                                                >
                                                    <span
                                                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dot}`}
                                                    />
                                                    {!item.all_day && (
                                                        <span className="shrink-0 text-[11px] opacity-80">
                                                            {formatTimeLabel(
                                                                item.starts_at,
                                                                false,
                                                            )}
                                                        </span>
                                                    )}
                                                    <span className="truncate">
                                                        {item.title}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                        {dayItems.length > 4 && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setExpandedDates((prev) => ({
                                                        ...prev,
                                                        [key]: !prev[key],
                                                    }));
                                                }}
                                                className="w-full rounded px-1.5 py-0.5 text-left text-[11px] font-semibold text-[var(--crm-accent)] transition hover:bg-[var(--crm-accent)]/10"
                                            >
                                                {expandedDates[key]
                                                    ? 'Show less'
                                                    : `+${dayItems.length - 4} more`}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Week View */}
            {view === 'week' && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
                    {weekDays.map((day) => {
                        const key = toDateKey(day);
                        const isToday = key === todayKey;
                        const dayItems = itemsByDate.get(key) ?? [];
                        const isDragTarget = dragOverDate === key;

                        return (
                            <div
                                key={key}
                                onClick={() => openCreateModal(key)}
                                onDragOver={(e) => {
                                    if (!canEdit) return;
                                    e.preventDefault();
                                    setDragOverDate(key);
                                }}
                                onDragLeave={() => {
                                    if (dragOverDate === key)
                                        setDragOverDate(null);
                                }}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    handleDropOnDate(key);
                                }}
                                className={`polaris-card flex min-h-[340px] flex-col p-3 transition ${
                                    canEdit ? 'cursor-pointer' : ''
                                } ${
                                    isDragTarget
                                        ? 'border-[var(--crm-accent)] ring-1 ring-[var(--crm-accent)]'
                                        : isToday
                                          ? 'border-[var(--crm-accent)]'
                                          : 'hover:border-[var(--crm-border-strong)]'
                                }`}
                            >
                                <div className="mb-3 flex items-center justify-between border-b border-[var(--crm-border)] pb-2">
                                    <div>
                                        <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            {day.toLocaleDateString(undefined, {
                                                weekday: 'short',
                                            })}
                                        </div>
                                        <div
                                            className={`mt-0.5 text-[17px] font-bold tabular-nums ${
                                                isToday
                                                    ? 'text-[var(--crm-accent)]'
                                                    : 'text-[var(--crm-text)]'
                                            }`}
                                        >
                                            {day.getDate()}
                                        </div>
                                    </div>
                                    {canEdit && (
                                        <Plus className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                    )}
                                </div>

                                <div className="flex-1 space-y-2">
                                    {dayItems.length === 0 && (
                                        <p className="pt-4 text-center text-[12px] text-[var(--crm-text-muted)]">
                                            No items
                                        </p>
                                    )}
                                    {dayItems.map((item) => {
                                        const meta = TYPE_META[item.type];
                                        const draggable =
                                            item.source === 'event' && canEdit;
                                        return (
                                            <button
                                                key={item.key}
                                                type="button"
                                                draggable={draggable}
                                                onDragStart={(e) => {
                                                    if (!draggable) return;
                                                    e.stopPropagation();
                                                    setDragEventId(item.id);
                                                }}
                                                onClick={(e) =>
                                                    handleItemClick(item, e)
                                                }
                                                className={`w-full rounded-lg border p-2 text-left transition ${meta.pill}`}
                                            >
                                                <div className="flex items-center justify-between gap-1 text-[11px] opacity-85">
                                                    <span>{meta.label}</span>
                                                    <span>
                                                        {formatTimeLabel(
                                                            item.starts_at,
                                                            item.all_day,
                                                        )}
                                                    </span>
                                                </div>
                                                <div className="mt-1 truncate text-[13px] font-semibold">
                                                    {item.title}
                                                </div>
                                                {item.meta.location && (
                                                    <div className="mt-1 flex items-center gap-1 truncate text-[11px] opacity-80">
                                                        <MapPin className="h-2.5 w-2.5 shrink-0" />
                                                        {item.meta.location}
                                                    </div>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Agenda View */}
            {view === 'agenda' && (
                <div className="space-y-4">
                    {agendaGroups.length === 0 && (
                        <div className="polaris-card py-14 text-center">
                            <CalendarIcon className="mx-auto mb-3 h-8 w-8 text-[var(--crm-text-muted)] opacity-60" />
                            <p className="text-[14px] font-medium text-[var(--crm-text)]">
                                No scheduled events, tasks, or deal closes in
                                this window.
                            </p>
                            {canEdit && (
                                <button
                                    type="button"
                                    onClick={() => openCreateModal(todayKey)}
                                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    Schedule Event
                                </button>
                            )}
                        </div>
                    )}

                    {agendaGroups.map((group) => {
                        const dateObj = parseDateKey(group.dateKey);
                        const isToday = group.dateKey === todayKey;
                        return (
                            <div
                                key={group.dateKey}
                                className="polaris-card overflow-hidden"
                            >
                                <div className="flex items-center justify-between border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-4 py-2.5">
                                    <div className="flex items-center gap-2">
                                        <span
                                            className={`text-[13px] font-semibold ${isToday ? 'text-[var(--crm-accent)]' : 'text-[var(--crm-text)]'}`}
                                        >
                                            {dateObj.toLocaleDateString(
                                                undefined,
                                                {
                                                    weekday: 'long',
                                                    month: 'short',
                                                    day: 'numeric',
                                                    year: 'numeric',
                                                },
                                            )}
                                        </span>
                                        {isToday && (
                                            <Badge variant="indigo" size="sm">
                                                Today
                                            </Badge>
                                        )}
                                    </div>
                                    <span className="text-[12px] text-[var(--crm-text-muted)]">
                                        {group.items.length} item
                                        {group.items.length === 1 ? '' : 's'}
                                    </span>
                                </div>
                                <div className="divide-y divide-[var(--crm-border)]">
                                    {group.items.map((item) => {
                                        const meta = TYPE_META[item.type];
                                        return (
                                            <div
                                                key={item.key}
                                                onClick={(e) =>
                                                    handleItemClick(item, e)
                                                }
                                                className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <div className="flex min-w-0 items-start gap-3">
                                                    <div className="mt-0.5 flex w-20 shrink-0 items-center gap-1 text-[13px] text-[var(--crm-text-muted)]">
                                                        <Clock className="h-3.5 w-3.5" />
                                                        <span>
                                                            {formatTimeLabel(
                                                                item.starts_at,
                                                                item.all_day,
                                                            )}
                                                        </span>
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <Badge
                                                                variant={
                                                                    meta.badge
                                                                }
                                                                dot
                                                            >
                                                                {meta.label}
                                                            </Badge>
                                                            <span className="truncate text-[14px] font-medium text-[var(--crm-text)]">
                                                                {item.title}
                                                            </span>
                                                            {item.meta.meeting_url && (
                                                                <a
                                                                    href={item.meta.meeting_url}
                                                                    target="_blank"
                                                                    rel="noreferrer"
                                                                    onClick={(e) => e.stopPropagation()}
                                                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-accent)]/30 bg-[var(--crm-accent)]/10 px-2 py-0.5 text-[11px] font-semibold text-[var(--crm-accent)] hover:bg-[var(--crm-accent)]/20"
                                                                >
                                                                    <Video className="h-3 w-3" />
                                                                    Join {item.meta.meeting_provider_label || 'Meeting'}
                                                                    <ExternalLink className="h-2.5 w-2.5" />
                                                                </a>
                                                            )}
                                                        </div>
                                                        <div className="mt-1 flex flex-wrap items-center gap-3 text-[13px] text-[var(--crm-text-muted)]">
                                                            {item.meta
                                                                .location && (
                                                                <span className="inline-flex items-center gap-1">
                                                                    <MapPin className="h-3 w-3" />
                                                                    {
                                                                        item
                                                                            .meta
                                                                            .location
                                                                    }
                                                                </span>
                                                            )}
                                                            {item.meta
                                                                .contact && (
                                                                <span>
                                                                    Contact:{' '}
                                                                    {
                                                                        item
                                                                            .meta
                                                                            .contact
                                                                    }
                                                                </span>
                                                            )}
                                                            {item.meta.deal && (
                                                                <span>
                                                                    Deal:{' '}
                                                                    {
                                                                        item
                                                                            .meta
                                                                            .deal
                                                                    }
                                                                </span>
                                                            )}
                                                            {item.meta
                                                                .project && (
                                                                <span>
                                                                    Project:{' '}
                                                                    {
                                                                        item
                                                                            .meta
                                                                            .project
                                                                    }
                                                                </span>
                                                            )}
                                                            {item.meta
                                                                .assignee && (
                                                                <span>
                                                                    Assignee:{' '}
                                                                    {
                                                                        item
                                                                            .meta
                                                                            .assignee
                                                                    }
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                                {item.url && (
                                                    <ExternalLink className="h-4 w-4 shrink-0 text-[var(--crm-text-muted)]" />
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Create / Edit Event Modal */}
            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editingEvent ? 'Edit Event' : 'Schedule Event'}
                subtitle="Events are visible to your workspace and can trigger reminders."
                maxWidth="xl"
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="sm:col-span-2">
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Title
                            </label>
                            <input
                                type="text"
                                required
                                disabled={!canEdit}
                                value={form.data.title}
                                onChange={(e) =>
                                    form.setData('title', e.target.value)
                                }
                                placeholder="e.g. Executive Demo with Acme"
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                            {form.errors.title && (
                                <p className="mt-1 text-[13px] text-[#8E1F0B] dark:text-rose-400">
                                    {form.errors.title}
                                </p>
                            )}
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Type
                            </label>
                            <select
                                disabled={!canEdit}
                                value={form.data.type}
                                onChange={(e) =>
                                    form.setData(
                                        'type',
                                        e.target.value as CalendarEventType,
                                    )
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="meeting">Meeting</option>
                                <option value="call">Call</option>
                                <option value="reminder">Reminder</option>
                                <option value="deadline">Deadline</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Starts At
                            </label>
                            <input
                                type="datetime-local"
                                required
                                disabled={!canEdit}
                                value={form.data.starts_at}
                                onChange={(e) =>
                                    form.setData('starts_at', e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                            {form.errors.starts_at && (
                                <p className="mt-1 text-[13px] text-[#8E1F0B] dark:text-rose-400">
                                    {form.errors.starts_at}
                                </p>
                            )}
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Ends At
                            </label>
                            <input
                                type="datetime-local"
                                disabled={!canEdit}
                                value={form.data.ends_at}
                                onChange={(e) =>
                                    form.setData('ends_at', e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                            {form.errors.ends_at && (
                                <p className="mt-1 text-[13px] text-[#8E1F0B] dark:text-rose-400">
                                    {form.errors.ends_at}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="flex items-center gap-2 pt-2">
                            <input
                                id="event-all-day"
                                type="checkbox"
                                disabled={!canEdit}
                                checked={form.data.all_day}
                                onChange={(e) =>
                                    form.setData('all_day', e.target.checked)
                                }
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] text-[var(--crm-accent)] focus:ring-[var(--crm-accent)]"
                            />
                            <label
                                htmlFor="event-all-day"
                                className="text-[13px] font-medium text-[var(--crm-text)]"
                            >
                                All-day event
                            </label>
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Location / Link
                            </label>
                            <input
                                type="text"
                                disabled={!canEdit}
                                value={form.data.location}
                                onChange={(e) =>
                                    form.setData('location', e.target.value)
                                }
                                placeholder="Zoom, Room 2A, Phone..."
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            />
                        </div>
                        <div>
                            <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-[var(--crm-text)]">
                                <Video className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                Online Video Meeting
                            </label>
                            <select
                                disabled={!canEdit}
                                value={form.data.meeting_provider}
                                onChange={(e) =>
                                    form.setData(
                                        'meeting_provider',
                                        e.target.value as '' | MeetingProviderType,
                                    )
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">None (In-person / Custom)</option>
                                <option value="zoom">Zoom Meeting</option>
                                <option value="google_meet">Google Meet</option>
                                <option value="microsoft_teams">Microsoft Teams</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Reminder
                            </label>
                            <select
                                disabled={!canEdit}
                                value={form.data.reminder_minutes}
                                onChange={(e) =>
                                    form.setData(
                                        'reminder_minutes',
                                        e.target.value,
                                    )
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">No reminder</option>
                                <option value="0">At start time</option>
                                <option value="15">15 minutes before</option>
                                <option value="30">30 minutes before</option>
                                <option value="60">1 hour before</option>
                                <option value="1440">1 day before</option>
                            </select>
                        </div>
                    </div>

                    {form.data.meeting_url && (
                        <div className="rounded-lg border border-[var(--crm-accent)]/30 bg-[var(--crm-accent)]/5 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--crm-text)]">
                                        <Video className="h-4 w-4 text-[var(--crm-accent)]" />
                                        <span>
                                            {form.data.meeting_provider === 'zoom'
                                                ? 'Zoom Meeting'
                                                : form.data.meeting_provider === 'google_meet'
                                                  ? 'Google Meet'
                                                  : form.data.meeting_provider === 'microsoft_teams'
                                                    ? 'Microsoft Teams'
                                                    : 'Online Video Meeting'}
                                        </span>
                                        {form.data.meeting_id && (
                                            <span className="rounded bg-[var(--crm-surface)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--crm-text-muted)]">
                                                ID: {form.data.meeting_id}
                                            </span>
                                        )}
                                        {form.data.meeting_passcode && (
                                            <span className="rounded bg-[var(--crm-surface)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--crm-text-muted)]">
                                                Passcode: {form.data.meeting_passcode}
                                            </span>
                                        )}
                                    </div>
                                    <p className="mt-1 truncate font-mono text-[12px] text-[var(--crm-accent)]">
                                        {form.data.meeting_url}
                                    </p>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => copyMeetingLink(form.data.meeting_url)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        {copiedLink === form.data.meeting_url ? (
                                            <>
                                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                                Copied
                                            </>
                                        ) : (
                                            <>
                                                <Copy className="h-3.5 w-3.5" />
                                                Copy Link
                                            </>
                                        )}
                                    </button>
                                    <a
                                        href={form.data.meeting_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-3 py-1 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                    >
                                        Join Meeting
                                        <ExternalLink className="h-3.5 w-3.5" />
                                    </a>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Linked Records */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Contact
                            </label>
                            <select
                                disabled={!canEdit}
                                value={form.data.contact_id}
                                onChange={(e) =>
                                    form.setData('contact_id', e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">None</option>
                                {contacts.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Deal
                            </label>
                            <select
                                disabled={!canEdit}
                                value={form.data.deal_id}
                                onChange={(e) =>
                                    form.setData('deal_id', e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">None</option>
                                {deals.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.title}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Project
                            </label>
                            <select
                                disabled={!canEdit}
                                value={form.data.project_id}
                                onChange={(e) =>
                                    form.setData('project_id', e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                            >
                                <option value="">None</option>
                                {projects.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Attendees */}
                    {members.length > 0 && (
                        <div>
                            <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-[var(--crm-text)]">
                                <Users className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                Attendees
                            </label>
                            <div className="flex flex-wrap gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-2.5">
                                {members.map((m) => {
                                    const selected =
                                        form.data.attendees.includes(m.id);
                                    return (
                                        <button
                                            key={m.id}
                                            type="button"
                                            disabled={!canEdit}
                                            onClick={() => toggleAttendee(m.id)}
                                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[13px] font-medium transition ${
                                                selected
                                                    ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                    : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                            }`}
                                        >
                                            <span
                                                className="h-2 w-2 rounded-full"
                                                style={{
                                                    backgroundColor:
                                                        m.avatar_color ||
                                                        '#6366f1',
                                                }}
                                            />
                                            {m.name}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Description / Agenda
                        </label>
                        <textarea
                            rows={3}
                            disabled={!canEdit}
                            value={form.data.description}
                            onChange={(e) =>
                                form.setData('description', e.target.value)
                            }
                            placeholder="Notes, agenda, dial-in details..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>

                    <div className="flex items-center justify-between pt-2">
                        {editingEvent && canEdit ? (
                            <button
                                type="button"
                                onClick={handleDelete}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-3.5 py-1.5 text-[13px] font-medium text-[#8E1F0B] transition hover:opacity-90 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                            </button>
                        ) : (
                            <div />
                        )}
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setModalOpen(false)}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                {canEdit ? 'Cancel' : 'Close'}
                            </button>
                            {canEdit && (
                                <button
                                    type="submit"
                                    disabled={form.processing}
                                    className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                >
                                    {form.processing
                                        ? 'Saving...'
                                        : editingEvent
                                          ? 'Save Changes'
                                          : 'Create Event'}
                                </button>
                            )}
                        </div>
                    </div>
                </form>
            </Modal>

            {/* Quick Create / Schedule Online Meeting Modal (Zoom, Google Meet, Microsoft Teams) */}
            <Modal
                open={onlineMeetingOpen}
                onClose={() => setOnlineMeetingOpen(false)}
                title="Create or Schedule Online Meeting"
                maxWidth="xl"
            >
                <form onSubmit={handleCreateOnlineMeeting} className="space-y-4">
                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]"><span className="mr-0.5 text-[#BA0517] dark:text-[#FDA29B]">*</span>
                            Video Platform
                        </label>
                        <div className="grid grid-cols-3 gap-2.5">
                            {(
                                [
                                    { key: 'zoom' as const, label: 'Zoom Meeting', sub: 'zoom.us' },
                                    { key: 'google_meet' as const, label: 'Google Meet', sub: 'meet.google.com' },
                                    { key: 'microsoft_teams' as const, label: 'Microsoft Teams', sub: 'teams.microsoft.com' },
                                ]
                            ).map((p) => {
                                const selected = onlineProvider === p.key;
                                return (
                                    <button
                                        key={p.key}
                                        type="button"
                                        onClick={() => setOnlineProvider(p.key)}
                                        className={`flex flex-col items-start rounded-lg border p-3 text-left transition ${
                                            selected
                                                ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)]/5 ring-1 ring-[var(--crm-primary)]'
                                                : 'border-[var(--crm-border)] bg-[var(--crm-surface)] hover:bg-[var(--crm-surface-muted)]'
                                        }`}
                                    >
                                        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--crm-text)]">
                                            <Video className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                            {p.label}
                                        </div>
                                        <span className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                                            {p.sub}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="flex items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-1">
                        <button
                            type="button"
                            onClick={() => setOnlineMode('instant')}
                            className={`flex-1 rounded-md py-1.5 text-[13px] font-medium transition ${
                                onlineMode === 'instant'
                                    ? 'bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-sm'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            Start Instant Meeting Now
                        </button>
                        <button
                            type="button"
                            onClick={() => setOnlineMode('schedule')}
                            className={`flex-1 rounded-md py-1.5 text-[13px] font-medium transition ${
                                onlineMode === 'schedule'
                                    ? 'bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-sm'
                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            Schedule for Later
                        </button>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Meeting Topic / Title
                        </label>
                        <input
                            type="text"
                            required
                            value={onlineTitle}
                            onChange={(e) => setOnlineTitle(e.target.value)}
                            placeholder="Product Demo & Discovery Call"
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)]"
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {onlineMode === 'schedule' && (
                            <div>
                                <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                    Start Date & Time
                                </label>
                                <input
                                    type="datetime-local"
                                    required
                                    value={onlineStartsAt}
                                    onChange={(e) => setOnlineStartsAt(e.target.value)}
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)]"
                                />
                            </div>
                        )}
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Duration
                            </label>
                            <select
                                value={onlineDuration}
                                onChange={(e) => setOnlineDuration(Number(e.target.value))}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)]"
                            >
                                <option value={15}>15 minutes</option>
                                <option value={30}>30 minutes</option>
                                <option value={45}>45 minutes</option>
                                <option value={60}>60 minutes</option>
                                <option value={90}>90 minutes</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Link to Contact
                            </label>
                            <select
                                value={onlineContactId}
                                onChange={(e) => setOnlineContactId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)]"
                            >
                                <option value="">None</option>
                                {contacts.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Link to Deal
                            </label>
                            <select
                                value={onlineDealId}
                                onChange={(e) => setOnlineDealId(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)]"
                            >
                                <option value="">None</option>
                                {deals.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.title}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {createdOnlineRoom && (
                        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <p className="text-[13px] font-semibold text-emerald-900 dark:text-emerald-200">
                                        {createdOnlineRoom.provider_label} Room Ready!
                                    </p>
                                    <p className="mt-0.5 font-mono text-[12px] text-emerald-800 dark:text-emerald-300">
                                        {createdOnlineRoom.meeting_url}
                                    </p>
                                    <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-emerald-800/90 dark:text-emerald-300/90">
                                        {createdOnlineRoom.meeting_id && (
                                            <span>ID: {createdOnlineRoom.meeting_id}</span>
                                        )}
                                        {createdOnlineRoom.meeting_passcode && (
                                            <span>Passcode: {createdOnlineRoom.meeting_passcode}</span>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => copyMeetingLink(createdOnlineRoom.meeting_url)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-600/30 bg-white px-2.5 py-1.5 text-[12px] font-medium text-emerald-900 hover:bg-emerald-50 dark:bg-slate-900 dark:text-emerald-200"
                                    >
                                        {copiedLink === createdOnlineRoom.meeting_url ? (
                                            <>
                                                <Check className="h-3.5 w-3.5" />
                                                Copied
                                            </>
                                        ) : (
                                            <>
                                                <Copy className="h-3.5 w-3.5" />
                                                Copy
                                            </>
                                        )}
                                    </button>
                                    <a
                                        href={createdOnlineRoom.meeting_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-700"
                                    >
                                        Join Now
                                        <ExternalLink className="h-3.5 w-3.5" />
                                    </a>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setOnlineMeetingOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Close
                        </button>
                        <button
                            type="submit"
                            disabled={creatingOnline}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            <Video className="h-3.5 w-3.5" />
                            {creatingOnline
                                ? 'Creating Room...'
                                : onlineMode === 'instant'
                                  ? 'Create & Get Join Link'
                                  : 'Schedule Online Meeting'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
