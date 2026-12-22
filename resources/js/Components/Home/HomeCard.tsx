import React from 'react';
import { Link } from '@inertiajs/react';
import { RotateCw, Search } from 'lucide-react';
import { Caret, ListMenu, roundButtonClass, type MenuItem } from '@/Components/ListView';
import { RecordIcon, type RecordType } from '@/Components/RecordIcon';


export const pillClass =
    'inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-[var(--list-control)] bg-[var(--crm-surface)] px-4 text-[13px] font-semibold text-[var(--list-link)] transition hover:bg-[var(--list-hover)]';

export function asOfLabel(iso: string): string {
    const date = new Date(iso);
    const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const isToday = date.toDateString() === new Date().toDateString();
    const day = isToday ? 'Today' : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `As of ${day} at ${time}`;
}

/** White card on the home page: header, a scrolling body and an optional footer. */
export function HomeCard({
    title,
    icon,
    views,
    activeView,
    action,
    menu,
    footer,
    divider = true,
    children,
}: {
    title: string;
    icon?: RecordType;
    /** Lists to choose from. Without them the title is plain text. */
    views?: MenuItem[];
    activeView?: string;
    action?: React.ReactNode;
    menu: MenuItem[];
    footer?: React.ReactNode;
    divider?: boolean;
    children: React.ReactNode;
}) {
    return (
        <section
            aria-label={title}
            className="flex h-[390px] min-w-0 flex-col overflow-hidden rounded-[20px] bg-[var(--crm-surface)] text-[13px] text-[var(--crm-text)]"
        >
            <header className="flex items-center gap-3 px-3 pb-3 pt-3">
                {views ? (
                    <>
                        {icon && <RecordIcon type={icon} />}
                        <ListMenu
                            label={`Choose a list for ${title}`}
                            align="left"
                            items={views}
                            wrapperClassName="min-w-0 flex-1"
                            className="flex h-8 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-[var(--list-control)] bg-[var(--crm-surface)] pl-2 pr-1.5 text-left text-[13px] text-[var(--crm-text)] hover:border-[var(--list-link)]"
                        >
                            <span className="truncate">{activeView ?? title}</span>
                            <Search className="h-4 w-4 shrink-0 text-[var(--list-muted)]" strokeWidth={2.25} />
                        </ListMenu>
                    </>
                ) : (
                    <h2 className="!m-0 min-w-0 flex-1 truncate pl-1 text-[20px] !font-normal leading-8 !tracking-normal text-[var(--list-ink)]">
                        {title}
                    </h2>
                )}
                <div className={`flex shrink-0 items-center gap-1 ${views ? 'sm:pl-3' : ''}`}>
                    {action}
                    <ListMenu label={`Actions for ${title}`} items={menu} className={`${roundButtonClass} w-8`}>
                        <Caret size={11} />
                    </ListMenu>
                </div>
            </header>
            <div className="flex min-h-0 flex-1 flex-col">{children}</div>
            {footer && (
                <footer
                    className={`flex shrink-0 items-center px-4 ${
                        divider ? 'h-[53px] border-t border-[var(--list-line)] pt-2' : 'h-[44px]'
                    }`}
                >
                    {footer}
                </footer>
            )}
        </section>
    );
}

export function ReportFooter({
    href,
    label = 'View Report',
    asOf,
    refreshing,
    onRefresh,
}: {
    href: string;
    label?: string;
    asOf: string;
    refreshing: boolean;
    onRefresh: () => void;
}) {
    return (
        <>
            <Link href={href} className="text-[13px] text-[var(--list-link)] hover:underline">
                {label}
            </Link>
            <span className="ml-auto text-[12.5px] text-[var(--list-muted)]">{asOfLabel(asOf)}</span>
            <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="Refresh"
                title="Refresh"
                className="ml-2 inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--list-link)] hover:bg-[var(--list-hover)]"
            >
                <RotateCw
                    className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
                    strokeWidth={2.75}
                />
            </button>
        </>
    );
}

export function CardEmpty({ children, text }: { children?: React.ReactNode; text: string }) {
    return (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 pb-4 text-center">
            {children}
            <p className="text-[13px] leading-5 text-[var(--list-muted)]">{text}</p>
        </div>
    );
}

/** Small bordered table. The first column is the bold link. */
export function CardTable({
    columns,
    rows,
}: {
    columns: string[];
    rows: Array<{ key: number; href: string; cells: React.ReactNode[] }>;
}) {
    return (
        <div className="mx-3 min-h-0 flex-1 overflow-auto rounded-t-lg border border-b-0 border-[var(--list-line)]">
            <table className="w-full min-w-[360px] table-fixed text-left text-[13px]">
                <thead className="text-[var(--list-muted)]">
                    <tr className="h-8 border-b border-[var(--list-line)]">
                        {columns.map((column) => (
                            <th key={column} scope="col" className="truncate px-2 py-0 font-semibold">
                                {column}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row) => (
                        <tr
                            key={row.key}
                            className="h-9 border-b border-[var(--list-line)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            {row.cells.map((cell, index) => (
                                <td key={columns[index]} className="truncate px-2 py-0">
                                    {index === 0 ? (
                                        <Link
                                            href={row.href}
                                            className="font-semibold text-[var(--list-link)] hover:underline"
                                        >
                                            {cell}
                                        </Link>
                                    ) : (
                                        cell
                                    )}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export function DealsIllustration() {
    return (
        <svg width="178" height="142" viewBox="0 0 178 142" aria-hidden="true">
            <circle cx="71" cy="71" r="71" fill="#FFAE96" />
            <rect x="31" y="46" width="146" height="64" rx="4" fill="#fff" />
            {[30, 33, 37, 36, 22, 32, 69].map((height, i) => (
                <rect key={i} x={44 + i * 18} y={101 - height} width="13" height={height} fill="#DDD" />
            ))}
        </svg>
    );
}

export function HomeCardIllustration() {
    const line = 'var(--list-muted)';
    return (
        <svg viewBox="0 0 492 136" className="w-full max-w-[492px]" aria-hidden="true">
            <rect x="5" y="5" width="482" height="126" rx="15" fill="none" stroke="#96CDEF" strokeWidth="10" />
            <circle cx="34" cy="33" r="13" fill="#1B96FF" />
            <rect x="57" y="20" width="328" height="26" rx="13" fill="none" stroke={line} strokeWidth="1.5" />
            <rect x="69" y="29" width="62" height="8" rx="4" fill="#AEAEAE" />
            <rect x="392" y="20" width="49" height="26" rx="13" fill="none" stroke={line} strokeWidth="1.5" />
            <rect x="404" y="29" width="25" height="8" rx="4" fill="#0250D9" />
            <circle cx="458" cy="33" r="13" fill="none" stroke={line} strokeWidth="1.5" />
            <path d="M453 31h10l-5 5z" fill="#0250D9" />
            <rect x="354" y="53" width="116" height="64" rx="6" fill="var(--crm-surface)" stroke="#C9C9C9" />
            <rect x="355" y="86" width="114" height="30" rx="5" fill="var(--crm-surface-muted)" />
            <rect x="365" y="66" width="90" height="8" rx="4" fill="#AEAEAE" />
            <rect x="365" y="96" width="62" height="8" rx="4" fill="#AEAEAE" />
        </svg>
    );
}
