import React from 'react';
import { Link } from '@inertiajs/react';

const PRIORITIES = [
    { key: 'urgent', label: 'Urgent', color: '#BA0517' },
    { key: 'high', label: 'High', color: '#DD7A01' },
    { key: 'medium', label: 'Medium', color: '#0176D3' },
    { key: 'low', label: 'Low', color: '#7AB8E8' },
];

const RADIUS = 105;
const STROKE = 51;
const LENGTH = 2 * Math.PI * RADIUS;

/** Ticket count per priority. The legend carries the numbers and the links. */
export function TicketDonut({ counts }: { counts: Record<string, number> }) {
    const parts = PRIORITIES.map((p) => ({ ...p, count: counts[p.key] ?? 0 })).filter((p) => p.count > 0);
    const total = parts.reduce((sum, part) => sum + part.count, 0);
    let start = 0;

    return (
        <div className="relative flex min-h-0 flex-1 flex-col items-center">
            <p className="text-[12px] leading-[18px] text-[var(--list-muted)]">Record Count</p>
            <svg
                viewBox="0 0 262 262"
                className="mt-1 min-h-0 w-full flex-1"
                role="img"
                aria-label={`${total} tickets: ${parts.map((p) => `${p.count} ${p.label}`).join(', ')}`}
            >
                <g transform="rotate(-90 131 131)">
                    {parts.map((part) => {
                        const size = (part.count / total) * LENGTH;
                        const gap = parts.length > 1 ? 2 : 0;
                        const offset = start;
                        start += size;
                        return (
                            <circle
                                key={part.key}
                                cx="131"
                                cy="131"
                                r={RADIUS}
                                fill="none"
                                stroke={part.color}
                                strokeWidth={STROKE}
                                strokeDasharray={`${Math.max(1, size - gap)} ${LENGTH}`}
                                strokeDashoffset={-offset}
                            >
                                <title>{`${part.label}: ${part.count} (${Math.round((part.count / total) * 100)}%)`}</title>
                            </circle>
                        );
                    })}
                </g>
                <text
                    x="131"
                    y="131"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="28"
                    fill="var(--crm-text)"
                >
                    {total}
                </text>
            </svg>
            <div className="absolute right-4 top-0 text-right text-[12px]">
                <p className="border-b border-[var(--list-line)] pb-1 pl-8 text-[var(--list-muted)]">Priority</p>
                <ul className="mt-1.5 space-y-1.5">
                    {parts.map((part) => (
                        <li key={part.key}>
                            <Link
                                href={`/tickets?priority=${part.key}`}
                                className="inline-flex items-center gap-2 text-[var(--crm-text)] hover:underline"
                            >
                                {part.label} ({part.count})
                                <span
                                    aria-hidden="true"
                                    className="h-3 w-3 rounded-full"
                                    style={{ backgroundColor: part.color }}
                                />
                            </Link>
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}
