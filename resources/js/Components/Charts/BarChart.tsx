import React, { useState } from 'react';

export interface BarChartDatum {
    label: string;
    value: number;
    secondaryValue?: number;
    color?: string;
    hint?: string;
}

export interface BarChartProps {
    data: BarChartDatum[];
    height?: number;
    primaryLabel?: string;
    secondaryLabel?: string;
    primaryColor?: string;
    secondaryColor?: string;
    formatValue?: (value: number) => string;
    emptyText?: string;
}

const defaultFormat = (v: number) =>
    v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v * 10) / 10);

export default function BarChart({
    data,
    height = 240,
    primaryLabel = 'Value',
    secondaryLabel,
    primaryColor = 'var(--crm-accent, #008060)',
    secondaryColor = '#3B82F6',
    formatValue = defaultFormat,
    emptyText = 'No data in selected range',
}: BarChartProps) {
    const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

    if (data.length === 0) {
        return (
            <div
                className="flex items-center justify-center rounded-[var(--crm-radius)] border border-dashed border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/40 text-[13px] text-[var(--crm-text-muted)]"
                style={{ height }}
            >
                {emptyText}
            </div>
        );
    }

    const hasSecondary =
        secondaryLabel !== undefined &&
        data.some((d) => d.secondaryValue !== undefined);

    const width = 640;
    const padTop = 18;
    const padRight = 16;
    const padBottom = 38;
    const padLeft = 56;
    const plotWidth = width - padLeft - padRight;
    const plotHeight = height - padTop - padBottom;

    const maxVal = Math.max(
        1,
        ...data.flatMap((d) => [d.value, d.secondaryValue ?? 0]),
    );

    const gridTicks = [0, 0.25, 0.5, 0.75, 1];
    const slotWidth = plotWidth / Math.max(1, data.length);
    const barGap = hasSecondary ? 4 : 0;
    const maxSingleWidth = hasSecondary ? 18 : 30;
    const barWidth = Math.min(
        maxSingleWidth,
        Math.max(6, (slotWidth * 0.68 - barGap) / (hasSecondary ? 2 : 1)),
    );

    const hovered = hoveredIndex !== null ? data[hoveredIndex] : null;

    return (
        <div className="relative select-none">
            {hasSecondary && (
                <div className="mb-2 flex items-center justify-end gap-4 text-xs text-[var(--crm-text-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                        <span
                            className="h-2.5 w-2.5 rounded-sm"
                            style={{ backgroundColor: primaryColor }}
                        />
                        {primaryLabel}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span
                            className="h-2.5 w-2.5 rounded-sm"
                            style={{ backgroundColor: secondaryColor }}
                        />
                        {secondaryLabel}
                    </span>
                </div>
            )}

            <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full overflow-visible"
                role="img"
                aria-label={primaryLabel}
            >
                {/* Horizontal Gridlines & Y Labels */}
                {gridTicks.map((ratio) => {
                    const y = padTop + plotHeight * (1 - ratio);
                    const tickVal = maxVal * ratio;
                    return (
                        <g key={ratio}>
                            <line
                                x1={padLeft}
                                x2={width - padRight}
                                y1={y}
                                y2={y}
                                stroke="var(--crm-border)"
                                strokeDasharray={ratio === 0 ? undefined : '3 3'}
                                strokeWidth={1}
                            />
                            <text
                                x={padLeft - 8}
                                y={y + 3}
                                textAnchor="end"
                                fill="var(--crm-text-muted)"
                                className="text-[10px]"
                            >
                                {formatValue(tickVal)}
                            </text>
                        </g>
                    );
                })}

                {/* Bars */}
                {data.map((d, i) => {
                    const centerX = padLeft + slotWidth * i + slotWidth / 2;
                    const primaryH = Math.max(
                        d.value > 0 ? 3 : 0,
                        (d.value / maxVal) * plotHeight,
                    );
                    const secondaryVal = d.secondaryValue ?? 0;
                    const secondaryH = Math.max(
                        secondaryVal > 0 ? 3 : 0,
                        (secondaryVal / maxVal) * plotHeight,
                    );
                    const isHovered = hoveredIndex === i;

                    const groupW = hasSecondary
                        ? barWidth * 2 + barGap
                        : barWidth;
                    const x1 = centerX - groupW / 2;
                    const x2 = x1 + barWidth + barGap;

                    const showLabel =
                        data.length <= 8 ||
                        i % Math.ceil(data.length / 8) === 0 ||
                        i === data.length - 1;

                    return (
                        <g
                            key={`${d.label}-${i}`}
                            onMouseEnter={() => setHoveredIndex(i)}
                            onMouseLeave={() => setHoveredIndex(null)}
                            className="cursor-pointer"
                        >
                            {/* Hover column highlight */}
                            <rect
                                x={padLeft + slotWidth * i}
                                y={padTop}
                                width={slotWidth}
                                height={plotHeight}
                                fill={
                                    isHovered
                                        ? 'var(--crm-surface-muted)'
                                        : 'transparent'
                                }
                                fillOpacity={0.9}
                                rx={4}
                            />

                            <rect
                                x={x1}
                                y={padTop + plotHeight - primaryH}
                                width={barWidth}
                                height={primaryH}
                                rx={3}
                                fill={d.color ?? primaryColor}
                                fillOpacity={isHovered ? 1 : 0.88}
                            />

                            {hasSecondary && (
                                <rect
                                    x={x2}
                                    y={padTop + plotHeight - secondaryH}
                                    width={barWidth}
                                    height={secondaryH}
                                    rx={3}
                                    fill={secondaryColor}
                                    fillOpacity={isHovered ? 1 : 0.8}
                                />
                            )}

                            {showLabel && (
                                <text
                                    x={centerX}
                                    y={height - 14}
                                    textAnchor="middle"
                                    fill="var(--crm-text-muted)"
                                    className="text-[10px]"
                                >
                                    {d.label.length > 10
                                        ? `${d.label.slice(0, 9)}…`
                                        : d.label}
                                </text>
                            )}
                        </g>
                    );
                })}
            </svg>

            {hovered && (
                <div className="pointer-events-none mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-1.5 text-[13px] shadow-xs">
                    <span className="font-medium text-[var(--crm-text)]">
                        {hovered.label}
                        {hovered.hint ? ` · ${hovered.hint}` : ''}
                    </span>
                    <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--crm-text)]">
                            <span
                                className="h-2 w-2 rounded-full"
                                style={{
                                    backgroundColor:
                                        hovered.color ?? primaryColor,
                                }}
                            />
                            {primaryLabel}: {formatValue(hovered.value)}
                        </span>
                        {hasSecondary &&
                            hovered.secondaryValue !== undefined && (
                                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--crm-text)]">
                                    <span
                                        className="h-2 w-2 rounded-full"
                                        style={{
                                            backgroundColor: secondaryColor,
                                        }}
                                    />
                                    {secondaryLabel}:{' '}
                                    {formatValue(hovered.secondaryValue)}
                                </span>
                            )}
                    </div>
                </div>
            )}
        </div>
    );
}
