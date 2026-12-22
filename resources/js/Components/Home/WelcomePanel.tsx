import React, { useState } from 'react';
import { ChartSpline, ChevronDown, ChevronRight, GraduationCap, ShieldCheck, X } from 'lucide-react';

export interface Suggestion {
    key: string;
    title: string;
    text: string;
    icon: 'learn' | 'insight' | 'security';
    onOpen: () => void;
    onDismiss: () => void;
}

const ICONS = {
    learn: { icon: GraduationCap, color: '#FCC003' },
    insight: { icon: ChartSpline, color: '#1B96FF' },
    security: { icon: ShieldCheck, color: '#3BA755' },
};

export function WelcomePanel({
    name,
    suggestions,
    collapsed,
    onCollapse,
}: {
    name: string;
    suggestions: Suggestion[];
    collapsed: boolean;
    onCollapse: (collapsed: boolean) => void;
}) {
    const [showAll, setShowAll] = useState(false);
    const shown = showAll ? suggestions : suggestions.slice(0, 3);
    const Arrow = collapsed ? ChevronRight : ChevronDown;

    return (
        <section
            aria-label="Welcome"
            className="rounded-[20px] bg-[var(--home-hero)] p-4 shadow-[0_2px_8px_rgba(0,0,0,0.3)] sm:p-6 lg:pr-8"
        >
            <div className={`flex ${collapsed ? 'items-center gap-3' : 'flex-col gap-5 xl:flex-row'}`}>
                <div className={collapsed ? 'contents' : 'flex shrink-0 flex-col items-start xl:w-[33%]'}>
                    <button
                        type="button"
                        onClick={() => onCollapse(!collapsed)}
                        aria-expanded={!collapsed}
                        aria-label={collapsed ? 'Show suggestions' : 'Hide suggestions'}
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--list-link)] hover:bg-[var(--list-hover)]"
                    >
                        <Arrow className="h-4 w-4" strokeWidth={2.5} />
                    </button>
                    <h1
                        className={`!m-0 !font-light !tracking-normal text-[var(--list-ink)] ${
                            collapsed ? 'text-[20px] leading-7' : '!mt-4 text-[32px] leading-10 xl:!mt-[56px]'
                        }`}
                    >
                        Welcome, {name}
                    </h1>
                    {!collapsed && (
                        <>
                            <p className="mt-1 text-[16px] leading-6 text-[var(--crm-text)]">
                                {suggestions.length > 0
                                    ? 'Check out these suggestions to kick off your day.'
                                    : 'You are all set. Here is where things stand today.'}
                            </p>
                            {suggestions.length > 3 && (
                                <button
                                    type="button"
                                    onClick={() => setShowAll((prev) => !prev)}
                                    className="mt-6 text-[13px] font-semibold text-[var(--list-link)] hover:underline xl:mt-[37px]"
                                >
                                    {showAll ? 'View Fewer Cards' : 'View All Cards'}
                                </button>
                            )}
                        </>
                    )}
                </div>
                {!collapsed && shown.length > 0 && (
                    <ul className="grid flex-1 grid-cols-1 gap-4 md:grid-cols-3 xl:pt-[28px]">
                        {shown.map((item) => {
                            const { icon: Icon, color } = ICONS[item.icon];
                            return (
                                <li
                                    key={item.key}
                                    className="flex flex-col gap-3 rounded-[20px] bg-[var(--crm-surface)] p-6 md:min-h-[217px]"
                                >
                                    <div className="flex items-start justify-between">
                                        <span
                                            aria-hidden="true"
                                            className="flex h-8 w-8 items-center justify-center rounded-full text-white"
                                            style={{ backgroundColor: color }}
                                        >
                                            <Icon className="h-[18px] w-[18px]" strokeWidth={2.25} />
                                        </span>
                                        <button
                                            type="button"
                                            onClick={item.onDismiss}
                                            aria-label={`Dismiss: ${item.title}`}
                                            className="-mr-1 -mt-1 inline-flex h-8 w-8 items-center justify-center rounded text-[var(--list-link)] hover:bg-[var(--list-hover)]"
                                        >
                                            <X className="h-6 w-6" strokeWidth={2.25} />
                                        </button>
                                    </div>
                                    <div className="flex flex-1 flex-col justify-center">
                                        <h2 className="!m-0 text-[20px] !font-light leading-[30px] !tracking-normal">
                                            <button
                                                type="button"
                                                onClick={item.onOpen}
                                                className="text-left text-[var(--list-link)] hover:underline"
                                            >
                                                {item.title}
                                            </button>
                                        </h2>
                                        <p className="mt-1 text-[14px] leading-[21px] text-[var(--crm-text)]">
                                            {item.text}
                                        </p>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </section>
    );
}
