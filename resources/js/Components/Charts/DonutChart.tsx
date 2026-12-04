import React, { useState } from 'react';

export interface DonutSegment {
    label: string;
    value: number;
    color: string;
}

export interface DonutChartProps {
    segments: DonutSegment[];
    size?: number;
    centerLabel?: string;
    centerValue?: string;
    formatValue?: (value: number) => string;
    emptyText?: string;
}

const defaultFormat = (v: number) => String(Math.round(v * 10) / 10);

export default function DonutChart({
    segments,
    size = 176,
    centerLabel = 'Total',
    centerValue,
    formatValue = defaultFormat,
    emptyText = 'No records available',
}: DonutChartProps) {
    const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

    const total = segments.reduce((acc, seg) => acc + Math.max(0, seg.value), 0);

    if (segments.length === 0 || total === 0) {
        return (
            <div
                className="flex items-center justify-center rounded-[var(--crm-radius)] border border-dashed border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/40 text-[13px] text-[var(--crm-text-muted)]"
                style={{ minHeight: size }}
            >
                {emptyText}
            </div>
        );
    }

    const strokeWidth = 24;
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;

    let cumulative = 0;
    const arcs = segments.map((seg, idx) => {
        const val = Math.max(0, seg.value);
        const fraction = val / total;
        const dashLength = fraction * circumference;
        const dashOffset = -cumulative * circumference;
        cumulative += fraction;

        return {
            ...seg,
            idx,
            fraction,
            dashLength,
            dashOffset,
        };
    });

    const active = hoveredIndex !== null ? arcs[hoveredIndex] : null;

    return (
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
            <div
                className="relative shrink-0"
                style={{ width: size, height: size }}
            >
                <svg
                    width={size}
                    height={size}
                    viewBox={`0 0 ${size} ${size}`}
                    className="-rotate-90"
                    role="img"
                    aria-label={centerLabel}
                >
                    <circle
                        cx={size / 2}
                        cy={size / 2}
                        r={radius}
                        fill="none"
                        stroke="var(--crm-border)"
                        strokeWidth={strokeWidth}
                    />
                    {arcs.map((arc) => {
                        const isHovered = hoveredIndex === arc.idx;
                        return (
                            <circle
                                key={arc.label}
                                cx={size / 2}
                                cy={size / 2}
                                r={radius}
                                fill="none"
                                stroke={arc.color}
                                strokeWidth={
                                    isHovered ? strokeWidth + 4 : strokeWidth
                                }
                                strokeDasharray={`${arc.dashLength} ${circumference}`}
                                strokeDashoffset={arc.dashOffset}
                                className="cursor-pointer transition-all duration-150"
                                opacity={
                                    hoveredIndex === null || isHovered
                                        ? 1
                                        : 0.45
                                }
                                onMouseEnter={() => setHoveredIndex(arc.idx)}
                                onMouseLeave={() => setHoveredIndex(null)}
                            />
                        );
                    })}
                </svg>

                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                        {active ? active.label : centerLabel}
                    </span>
                    <span className="mt-0.5 text-lg font-bold tabular-nums text-[var(--crm-text)]">
                        {active
                            ? formatValue(active.value)
                            : (centerValue ?? formatValue(total))}
                    </span>
                    {active && (
                        <span className="text-[10px] text-[var(--crm-text-muted)]">
                            {(active.fraction * 100).toFixed(1)}%
                        </span>
                    )}
                </div>
            </div>

            <div className="w-full flex-1 space-y-1.5">
                {arcs.map((arc) => {
                    const isHovered = hoveredIndex === arc.idx;
                    return (
                        <div
                            key={arc.label}
                            onMouseEnter={() => setHoveredIndex(arc.idx)}
                            onMouseLeave={() => setHoveredIndex(null)}
                            className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] transition ${
                                isHovered
                                    ? 'bg-[var(--crm-surface-muted)] text-[var(--crm-text)]'
                                    : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]/60'
                            }`}
                        >
                            <span className="flex items-center gap-2">
                                <span
                                    className="h-2.5 w-2.5 rounded-full"
                                    style={{ backgroundColor: arc.color }}
                                />
                                <span>{arc.label}</span>
                            </span>
                            <span className="font-mono text-[11px] text-[var(--crm-text-muted)]">
                                <strong className="font-semibold text-[var(--crm-text)]">
                                    {formatValue(arc.value)}
                                </strong>{' '}
                                ({(arc.fraction * 100).toFixed(0)}%)
                            </span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
