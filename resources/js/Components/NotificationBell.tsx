import React, { useCallback, useEffect, useRef, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Bell,
    CalendarClock,
    Check,
    CheckCheck,
    MessageSquare,
    Sparkles,
    SquareCheck,
} from 'lucide-react';
import type { PageProps } from '@/types';
import type { AppNotificationItem } from '@/types/calendar';

interface NotificationsResponse {
    notifications: AppNotificationItem[];
    unread_count: number;
}

export interface NotificationBellProps {
    placement?: 'down-right' | 'up-left';
    tone?: 'canvas' | 'sidebar';
}

function formatRelativeTime(iso: string): string {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(iso).toLocaleDateString();
}

function notificationIcon(type: string) {
    if (type.startsWith('event.')) {
        return <CalendarClock className="h-3.5 w-3.5 text-[#1E40AF] dark:text-indigo-400" />;
    }
    if (type.includes('comment') || type.includes('mentioned')) {
        return <MessageSquare className="h-3.5 w-3.5 text-[#66460D] dark:text-amber-400" />;
    }
    if (type.startsWith('task.')) {
        return <SquareCheck className="h-3.5 w-3.5 text-[#0369A1] dark:text-sky-400" />;
    }
    return <Sparkles className="h-3.5 w-3.5 text-[#0C5132] dark:text-emerald-400" />;
}

export default function NotificationBell({
    placement = 'down-right',
    tone = 'canvas',
}: NotificationBellProps) {
    const { currentOrg } = usePage<PageProps>().props;
    const [open, setOpen] = useState(false);
    const [notifications, setNotifications] = useState<AppNotificationItem[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    const fetchNotifications = useCallback(async (showSpinner = false) => {
        if (showSpinner) setLoading(true);
        try {
            const res = await axios.get<NotificationsResponse>('/notifications');
            setNotifications(res.data.notifications ?? []);
            setUnreadCount(res.data.unread_count ?? 0);
        } catch {
            // Silently ignore transient polling errors
        } finally {
            if (showSpinner) setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchNotifications();
        const interval = setInterval(() => {
            fetchNotifications();
        }, 30000);
        return () => clearInterval(interval);
    }, [fetchNotifications, currentOrg?.id]);

    useEffect(() => {
        const handleOutside = (e: MouseEvent) => {
            if (
                containerRef.current &&
                !containerRef.current.contains(e.target as Node)
            ) {
                setOpen(false);
            }
        };
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('keydown', handleEscape);
        };
    }, []);

    const handleToggle = () => {
        const next = !open;
        setOpen(next);
        if (next) {
            fetchNotifications(notifications.length === 0);
        }
    };

    const handleItemClick = async (item: AppNotificationItem) => {
        if (!item.read_at) {
            try {
                const res = await axios.patch<{
                    notification: AppNotificationItem;
                    unread_count: number;
                }>(`/notifications/${item.id}/read`);
                setNotifications((prev) =>
                    prev.map((n) =>
                        n.id === item.id ? res.data.notification : n,
                    ),
                );
                setUnreadCount(res.data.unread_count);
            } catch {
                // ignore
            }
        }
        setOpen(false);
        if (item.url) {
            router.visit(item.url);
        }
    };

    const handleMarkAllRead = async () => {
        try {
            await axios.post('/notifications/read-all');
            const nowIso = new Date().toISOString();
            setNotifications((prev) =>
                prev.map((n) => ({ ...n, read_at: n.read_at ?? nowIso })),
            );
            setUnreadCount(0);
        } catch {
            // ignore
        }
    };

    const buttonClass =
        tone === 'sidebar'
            ? 'relative flex h-8 w-8 items-center justify-center rounded-lg text-[var(--crm-sidebar-muted)] transition hover:bg-[var(--crm-sidebar-surface)] hover:text-[var(--crm-sidebar-text)] focus:outline-none focus:ring-2 focus:ring-[var(--crm-accent)]'
            : 'relative flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] focus:outline-none focus:ring-2 focus:ring-[var(--crm-accent)]';

    const dropdownPosition =
        placement === 'up-left'
            ? 'bottom-full left-0 mb-2'
            : 'right-0 top-full mt-2';

    return (
        <div className="relative" ref={containerRef}>
            <button
                type="button"
                onClick={handleToggle}
                aria-label="Notifications"
                aria-expanded={open}
                title="Notifications"
                className={buttonClass}
            >
                <Bell className={tone === 'sidebar' ? 'h-4 w-4' : 'h-5 w-5'} />
                {unreadCount > 0 && (
                    <span
                        className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E51C00] px-1 text-[10px] font-bold leading-none text-white ring-2 ${
                            tone === 'sidebar'
                                ? 'ring-[var(--crm-sidebar-bg)]'
                                : 'ring-[var(--crm-surface)]'
                        }`}
                    >
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
            </button>

            {open && (
                <div
                    className={`absolute z-50 w-80 overflow-hidden rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-xl sm:w-96 ${dropdownPosition}`}
                >
                    <div className="flex items-center justify-between border-b border-[var(--crm-border)] px-4 py-3">
                        <div className="flex items-center gap-2">
                            <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                                Notifications
                            </span>
                            {unreadCount > 0 && (
                                <span className="rounded-full bg-[#E8F0FE] px-2 py-0.5 text-[11px] font-semibold text-[#1E40AF] dark:bg-indigo-500/20 dark:text-indigo-300">
                                    {unreadCount} new
                                </span>
                            )}
                        </div>
                        {unreadCount > 0 && (
                            <button
                                type="button"
                                onClick={handleMarkAllRead}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--crm-accent)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                <CheckCheck className="h-3.5 w-3.5" />
                                Mark all read
                            </button>
                        )}
                    </div>

                    <div className="max-h-96 divide-y divide-[var(--crm-border)] overflow-y-auto">
                        {loading && (
                            <div className="py-8 text-center text-xs text-[var(--crm-text-muted)]">
                                Loading notifications...
                            </div>
                        )}

                        {!loading && notifications.length === 0 && (
                            <div className="px-4 py-10 text-center">
                                <Bell className="mx-auto mb-2 h-6 w-6 text-[var(--crm-text-muted)] opacity-60" />
                                <p className="text-xs font-medium text-[var(--crm-text)]">
                                    You&apos;re all caught up
                                </p>
                                <p className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                                    Reminders, task assignments, and mentions appear here.
                                </p>
                            </div>
                        )}

                        {!loading &&
                            notifications.map((item) => {
                                const unread = !item.read_at;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => handleItemClick(item)}
                                        className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-[var(--crm-surface-muted)] ${
                                            unread ? 'bg-[#E8F0FE]/40 dark:bg-indigo-500/[0.06]' : ''
                                        }`}
                                    >
                                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]">
                                            {notificationIcon(item.type)}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-start justify-between gap-2">
                                                <p
                                                    className={`text-xs leading-snug ${
                                                        unread
                                                            ? 'font-semibold text-[var(--crm-text)]'
                                                            : 'font-medium text-[var(--crm-text-muted)]'
                                                    }`}
                                                >
                                                    {item.title}
                                                </p>
                                                {unread ? (
                                                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--crm-accent)]" />
                                                ) : (
                                                    <Check className="mt-0.5 h-3 w-3 shrink-0 text-[var(--crm-text-muted)]" />
                                                )}
                                            </div>
                                            {item.body && (
                                                <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--crm-text-muted)]">
                                                    {item.body}
                                                </p>
                                            )}
                                            <p className="mt-1 text-[10px] text-[var(--crm-text-muted)]">
                                                {formatRelativeTime(item.created_at)}
                                            </p>
                                        </div>
                                    </button>
                                );
                            })}
                    </div>
                </div>
            )}
        </div>
    );
}
