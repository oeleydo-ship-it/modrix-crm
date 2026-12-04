import React, { useId, useState } from 'react';

export interface LineSeries {
    name: string;
    color: string;
    data: number[];
}

export interface LineChartProps {
    labels: string[];
    series: LineSeries[];
    height?: number;
    formatValue?: (value: number) => string;
    showArea?: boolean;
    emptyText?: string;
}

const defaultFormat = (v: number) => String(Math.round(v * 10) / 10);

export default function LineChart({
    labels,
    series,
    height = 240,
    formatValue = defaultFormat,
    showArea = true,
    emptyText = 'No trend data available',
}: LineChartProps) {
    const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
    const uid = useId().replace(/:/g, '');

    if (labels.length === 0 || series.length === 0) {
        return (
            <div
                className="flex items-center justify-center rounded-[var(--crm-radius)] border border-dashed border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/40 text-[13px] text-[var(--crm-text-muted)]"
                style={{ height }}
            >
                {emptyText}
            </div>
        );
    }

    const width = 640;
    const padTop = 18;
    const padRight = 18;
    const padBottom = 38;
    const padLeft = 48;
    const plotWidth = width - padLeft - padRight;
    const plotHeight = height - padTop - padBottom;

    const allValues = series.flatMap((s) => s.data);
    const maxVal = Math.max(1, ...allValues);
    const gridTicks = [0, 0.25, 0.5, 0.75, 1];

    const getX = (idx: number) =>
        labels.length === 1
            ? padLeft + plotWidth / 2
            : padLeft + (idx / (labels.length - 1)) * plotWidth;

    const getY = (val: number) =>
        padTop + plotHeight - (val / maxVal) * plotHeight;

    return (
        <div className="relative select-none">
            <div className="mb-2 flex flex-wrap items-center justify-end gap-4 text-xs text-[var(--crm-text-muted)]">
                {series.map((s) => (
                    <span
                        key={s.name}
                        className="inline-flex items-center gap-1.5"
                    >
                        <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: s.color }}
                        />
                        {s.name}
                    </span>
                ))}
            </div>

            <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full overflow-visible"
                role="img"
                aria-label="Trend line chart"
            >
                <defs>
                    {series.map((s, sIdx) => (
                        <linearGradient
                            key={s.name}
                            id={`line-grad-${uid}-${sIdx}`}
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                        >
                            <stop
                                offset="0%"
                                stopColor={s.color}
                                stopOpacity={0.22}
                            />
                            <stop
                                offset="100%"
                                stopColor={s.color}
                                stopOpacity={0.0}
                            />
                        </linearGradient>
                    ))}
                </defs>

                {gridTicks.map((ratio) => {
                    const y = padTop + plotHeight * (1 - ratio);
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
                                {formatValue(maxVal * ratio)}
                            </text>
                        </g>
                    );
                })}

                {series.map((s, sIdx) => {
                    const points = s.data.map((val, idx) => ({
                        x: getX(idx),
                        y: getY(val),
                    }));
                    const linePath = points
                        .map(
                            (p, idx) =>
                                `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`,
                        )
                        .join(' ');
                    const areaPath =
                        points.length > 0
                            ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotHeight).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotHeight).toFixed(1)} Z`
                            : '';

                    return (
                        <g key={s.name}>
                            {showArea && points.length > 1 && (
                                <path
                                    d={areaPath}
                                    fill={`url(#line-grad-${uid}-${sIdx})`}
                                />
                            )}
                            {points.length > 1 && (
                                <path
                                    d={linePath}
                                    fill="none"
                                    stroke={s.color}
                                    strokeWidth={2.25}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            )}
                            {points.map((p, idx) => (
                                <circle
                                    key={idx}
                                    cx={p.x}
                                    cy={p.y}
                                    r={hoveredIndex === idx ? 5 : 3.25}
                                    fill={s.color}
                                    stroke="var(--crm-surface)"
                                    strokeWidth={1.5}
                                />
                            ))}
                        </g>
                    );
                })}

                {/* Interactive vertical columns & X-axis labels */}
                {labels.map((label, idx) => {
                    const x = getX(idx);
                    const colWidth = plotWidth / Math.max(1, labels.length);
                    const showLabel =
                        labels.length <= 8 ||
                        idx % Math.ceil(labels.length / 8) === 0 ||
                        idx === labels.length - 1;

                    return (
                        <g
                            key={`${label}-${idx}`}
                            onMouseEnter={() => setHoveredIndex(idx)}
                            onMouseLeave={() => setHoveredIndex(null)}
                            className="cursor-pointer"
                        >
                            {hoveredIndex === idx && (
                                <line
                                    x1={x}
                                    x2={x}
                                    y1={padTop}
                                    y2={padTop + plotHeight}
                                    stroke="var(--crm-border-strong)"
                                    strokeDasharray="2 2"
                                />
                            )}
                            <rect
                                x={x - colWidth / 2}
                                y={padTop}
                                width={colWidth}
                                height={plotHeight}
                                fill="transparent"
                            />
                            {showLabel && (
                                <text
                                    x={x}
                                    y={height - 14}
                                    textAnchor="middle"
                                    fill="var(--crm-text-muted)"
                                    className="text-[10px]"
                                >
                                    {label}
                                </text>
                            )}
                        </g>
                    );
                })}
            </svg>

            {hoveredIndex !== null && (
                <div className="pointer-events-none mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-1.5 text-[13px] shadow-xs">
                    <span className="font-medium text-[var(--crm-text)]">
                        {labels[hoveredIndex]}
                    </span>
                    <div className="flex flex-wrap items-center gap-3">
                        {series.map((s) => (
                            <span
                                key={s.name}
                                className="inline-flex items-center gap-1.5 font-semibold text-[var(--crm-text)]"
                            >
                                <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: s.color }}
                                />
                                {s.name}:{' '}
                                {formatValue(s.data[hoveredIndex] ?? 0)}
                            </span>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
