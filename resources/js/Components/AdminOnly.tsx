import { Lock } from 'lucide-react';

type Level = 'admin' | 'owner';

function labelFor(level: Level, withChange: boolean) {
    const who = level === 'owner' ? 'Owner' : 'Admin';
    return withChange ? `${who} privilege required to change` : `${who} privilege required`;
}

/** Small pill shown next to a page or section title when the user cannot change it. */
export function AdminOnlyBadge({
    level = 'admin',
    withChange = false,
    className = '',
}: {
    level?: Level;
    withChange?: boolean;
    className?: string;
}) {
    return (
        <span
            title={labelFor(level, true)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text-muted)] ${className}`}
        >
            <Lock className="h-3 w-3" />
            {labelFor(level, withChange)}
        </span>
    );
}

/** One-line bar placed at the top of a locked area. */
export function AdminOnlyNotice({
    level = 'admin',
    className = '',
}: {
    level?: Level;
    className?: string;
}) {
    return (
        <div
            role="note"
            className={`flex items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-2 text-[12.5px] font-medium text-[var(--crm-text-muted)] ${className}`}
        >
            <Lock className="h-3.5 w-3.5 shrink-0" />
            {labelFor(level, true)}
        </div>
    );
}
