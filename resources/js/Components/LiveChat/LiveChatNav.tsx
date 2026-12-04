import React, { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';

interface LiveChatNavProps {
    presenceStatus?: 'online' | 'away' | 'offline';
}

export function formatDuration(seconds?: number | null): string {
    const s = Math.max(0, Math.round(Number(seconds || 0)));
    if (!s) return '—';
    if (s < 60) return `${s}s`;
    const mins = Math.floor(s / 60);
    if (mins < 60) return `${mins}m ${s % 60}s`;
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
}

/**
 * Lightweight Agent Presence switcher — avoids duplicating the top AppLayout Chat & Live Support navigation bar.
 * Renders only when `presenceStatus` is explicitly provided by the page.
 */
export default function LiveChatNav({ presenceStatus }: LiveChatNavProps) {
    const [status, setStatus] = useState<'online' | 'away' | 'offline'>(
        presenceStatus ?? 'online',
    );

    useEffect(() => {
        if (presenceStatus) {
            setStatus(presenceStatus);
        }
    }, [presenceStatus]);

    if (!presenceStatus) {
        return null;
    }

    const changePresence = (next: 'online' | 'away' | 'offline') => {
        setStatus(next);
        router.post(
            '/livechat/presence',
            { status: next },
            { preserveScroll: true, preserveState: true },
        );
    };

    const dotColor =
        status === 'online'
            ? 'bg-emerald-500'
            : status === 'away'
              ? 'bg-amber-500'
              : 'bg-slate-400';

    return (
        <div className="mb-3 flex justify-end">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1 text-xs shadow-2xs">
                <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                <span className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                    Agent Status:
                </span>
                <select
                    value={status}
                    onChange={(e) =>
                        changePresence(e.target.value as 'online' | 'away' | 'offline')
                    }
                    className="cursor-pointer bg-transparent text-xs font-semibold text-[var(--crm-text)] focus:outline-none"
                >
                    <option value="online">Online</option>
                    <option value="away">Away</option>
                    <option value="offline">Offline</option>
                </select>
            </div>
        </div>
    );
}
