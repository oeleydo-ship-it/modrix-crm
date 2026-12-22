import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Pin } from 'lucide-react';

export type SortDir = 'asc' | 'desc';

export interface MenuItem {
    label: string;
    onSelect?: () => void;
    href?: string;
    active?: boolean;
    danger?: boolean;
}

/** Button that opens a small list of actions. Closes on outside click or Escape. */
export function ListMenu({
    label,
    items,
    children,
    className,
    align = 'right',
    wrapperClassName = '',
}: {
    label: string;
    items: MenuItem[];
    children: React.ReactNode;
    className: string;
    align?: 'left' | 'right';
    wrapperClassName?: string;
}) {
    const [coords, setCoords] = useState<React.CSSProperties | null>(null);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!coords) return;
        const close = () => setCoords(null);
        const onDown = (e: MouseEvent) => {
            if (!ref.current?.contains(e.target as Node)) close();
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') close();
        };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        window.addEventListener('scroll', close, true);
        window.addEventListener('resize', close);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
            window.removeEventListener('scroll', close, true);
            window.removeEventListener('resize', close);
        };
    }, [coords]);

    // Fixed position, so the scrolling table cannot cut the menu off.
    const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
        if (coords) {
            setCoords(null);
            return;
        }
        const rect = e.currentTarget.getBoundingClientRect();
        const height = items.length * 34 + 10;
        const top =
            rect.bottom + height + 8 > window.innerHeight
                ? Math.max(8, rect.top - height - 4)
                : rect.bottom + 4;
        setCoords(
            align === 'right'
                ? { top, right: Math.max(8, document.documentElement.clientWidth - rect.right) }
                : { top, left: rect.left },
        );
    };

    const itemClass = (item: MenuItem) =>
        `block w-full px-4 py-2 text-left text-[13px] leading-[18px] hover:bg-[var(--list-hover)] ${
            item.danger ? 'text-rose-700' : 'text-[var(--crm-text)]'
        } ${item.active ? 'font-semibold' : ''}`;

    return (
        <div ref={ref} className={`relative inline-flex ${wrapperClassName}`}>
            <button
                type="button"
                onClick={toggle}
                aria-label={label}
                title={label}
                aria-haspopup="menu"
                aria-expanded={coords !== null}
                className={className}
            >
                {children}
            </button>
            {coords && (
                <div
                    role="menu"
                    style={coords}
                    className="fixed z-50 min-w-[200px] rounded-lg border border-[var(--list-line)] bg-[var(--crm-surface)] py-1 shadow-lg"
                >
                    {items.map((item) =>
                        item.href ? (
                            <a key={item.label} role="menuitem" href={item.href} className={itemClass(item)}>
                                {item.label}
                            </a>
                        ) : (
                            <button
                                key={item.label}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                    setCoords(null);
                                    item.onSelect?.();
                                }}
                                className={itemClass(item)}
                            >
                                {item.label}
                            </button>
                        ),
                    )}
                </div>
            )}
        </div>
    );
}

/** Solid triangle used on dropdown buttons. */
export function Caret({ size = 10 }: { size?: number }) {
    return (
        <svg width={size} height={size * 0.6} viewBox="0 0 10 6" aria-hidden="true">
            <path d="M.6 0h8.8c.5 0 .8.6.4 1L5.5 5.7a.7.7 0 0 1-1 0L.2 1C-.2.6.1 0 .6 0Z" fill="currentColor" />
        </svg>
    );
}

export const roundButtonClass =
    'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[var(--list-control)] bg-[var(--crm-surface)] text-[var(--list-link)] transition hover:bg-[var(--list-hover)]';

export function useTimeAgo(marker: unknown): string {
    const [since, setSince] = useState(() => Date.now());
    const [, tick] = useState(0);

    useEffect(() => {
        setSince(Date.now());
        const timer = window.setInterval(() => tick((n) => n + 1), 30000);
        return () => window.clearInterval(timer);
    }, [marker]);

    const minutes = Math.floor((Date.now() - since) / 60000);
    if (minutes < 1) return 'a few seconds ago';
    if (minutes === 1) return 'a minute ago';
    if (minutes < 60) return `${minutes} minutes ago`;
    const hours = Math.floor(minutes / 60);
    return hours === 1 ? 'an hour ago' : `${hours} hours ago`;
}

export function ListTitle({
    label,
    icon,
    views,
    activeLabel,
    pinned,
    onPin,
    meta,
}: {
    label: string;
    /** Round, coloured record icon. */
    icon: React.ReactNode;
    views: MenuItem[];
    activeLabel: string;
    pinned: boolean;
    onPin: () => void;
    meta: string;
}) {
    return (
        <div className="min-w-0">
            <div className="flex items-center gap-3">
                {icon}
                <div className="min-w-0">
                    <p className="text-[13px] leading-[18px] text-[var(--list-muted)]">{label}</p>
                    <div className="mt-1 flex items-center gap-5">
                        <h1 className="!m-0 min-w-0 !font-normal !tracking-normal">
                            <ListMenu
                                label="Select a list view"
                                align="left"
                                items={views}
                                className="inline-flex items-center gap-2.5 text-left text-[22px] font-normal leading-[35px] text-[var(--list-ink)] sm:text-[28px]"
                            >
                                <span>{activeLabel}</span>
                                <Caret size={11} />
                            </ListMenu>
                        </h1>
                        <button
                            type="button"
                            onClick={onPin}
                            aria-pressed={pinned}
                            aria-label={pinned ? 'This list view is pinned' : 'Pin this list view'}
                            title={pinned ? `Opens first when you visit ${label}` : 'Pin this list view'}
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--list-control)] bg-[var(--crm-surface)] text-[var(--list-link)] hover:bg-[var(--list-hover)]"
                        >
                            <Pin className="h-3.5 w-3.5" fill={pinned ? 'currentColor' : 'none'} />
                        </button>
                    </div>
                </div>
            </div>
            <p className="mt-6 text-[12px] leading-[18px] text-[var(--list-muted)]">{meta}</p>
        </div>
    );
}

export function ColumnHeader<K extends string>({
    column,
    sort,
    dir,
    onSort,
}: {
    column: { key: K; label: string };
    sort: K | '';
    dir: SortDir;
    onSort: (key: K, dir: SortDir) => void;
}) {
    const sorted = sort === column.key;
    const SortIcon = dir === 'asc' ? ArrowUp : ArrowDown;

    return (
        <th
            scope="col"
            aria-sort={sorted ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
            className="h-8 border-r border-[var(--list-line)] p-0 font-semibold"
        >
            <div className="flex items-center justify-between pl-2 pr-1.5">
                <button
                    type="button"
                    onClick={() => onSort(column.key, sorted && dir === 'asc' ? 'desc' : 'asc')}
                    className="flex min-w-0 flex-1 items-center gap-1 text-left hover:text-[var(--list-link)]"
                >
                    <span className="truncate">{column.label}</span>
                    {sorted && <SortIcon className="h-3.5 w-3.5 shrink-0" />}
                </button>
                <ListMenu
                    label={`${column.label} column options`}
                    items={[
                        {
                            label: 'Sort ascending',
                            active: sorted && dir === 'asc',
                            onSelect: () => onSort(column.key, 'asc'),
                        },
                        {
                            label: 'Sort descending',
                            active: sorted && dir === 'desc',
                            onSelect: () => onSort(column.key, 'desc'),
                        },
                    ]}
                    className="inline-flex h-5 w-5 items-center justify-center text-[var(--list-link)]"
                >
                    <ChevronDown className="h-4 w-4" strokeWidth={2.25} />
                </ListMenu>
            </div>
        </th>
    );
}

/** One segment of the joined action buttons above a list. */
export const groupButtonClass =
    'relative -ml-px inline-flex h-8 items-center whitespace-nowrap border border-[var(--list-control)] bg-[var(--crm-surface)] px-4 text-[13px] font-semibold text-[var(--list-link)] transition first:ml-0 first:rounded-l-full hover:bg-[var(--list-hover)]';

export function TableIllustration({ color = '#87C4F9' }: { color?: string }) {
    return (
        <svg width="166" height="142" viewBox="0 0 166 142" aria-hidden="true">
            <circle cx="71" cy="71" r="71" fill={color} />
            <rect x="29" y="36" width="136" height="84" rx="4" fill="#fff" />
            {[41, 64, 87.5, 111, 134].map((x, i) => (
                <g key={x}>
                    <rect x={x} y="48" width="19.5" height="10" fill={i === 3 ? '#1B96FF' : '#DDD'} />
                    <rect x={x} y="61" width="19.5" height="48" fill="#DDD" />
                </g>
            ))}
        </svg>
    );
}

export function EmptyList({
    title,
    text,
    color,
    action,
}: {
    title: string;
    text: string;
    color?: string;
    action?: { label: string; onClick: () => void };
}) {
    return (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
            <TableIllustration color={color} />
            <h2 className="!mt-0 text-[24px] !font-normal leading-[34px] !tracking-normal text-[var(--list-muted)]">
                {title}
            </h2>
            <p className="mt-3 text-[13px] leading-[20px] text-[var(--list-muted)]">{text}</p>
            {action && (
                <button
                    type="button"
                    onClick={action.onClick}
                    className="mt-[15px] inline-flex h-[30px] items-center rounded-full bg-[#066AFE] px-4 text-[13px] font-semibold text-white transition hover:bg-[#0250D9]"
                >
                    {action.label}
                </button>
            )}
        </div>
    );
}
