import React from 'react';

/** Title area shared by every page: round icon, section name, large title and joined action buttons. */
export default function PageHeader({
    section,
    title,
    subtitle,
    icon,
    color,
    actions,
}: {
    section?: string;
    title?: string;
    subtitle?: string;
    icon: React.ReactNode;
    color: string;
    actions?: React.ReactNode;
}) {
    return (
        <div className="flex flex-col gap-3 px-4 pb-3 pt-6 sm:px-[33px] lg:flex-row lg:items-start lg:justify-between lg:pt-[31px]">
            {title && (
                <div className="min-w-0">
                    <div className="flex items-center gap-3">
                        <span
                            aria-hidden="true"
                            className="crm-page-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white"
                            style={{ backgroundColor: color }}
                        >
                            {icon}
                        </span>
                        <div className="min-w-0">
                            {section && (
                                <p className="text-[13px] leading-[18px] text-[var(--list-muted)]">{section}</p>
                            )}
                            <h1 className="!m-0 truncate text-[22px] !font-normal leading-[35px] !tracking-normal text-[var(--list-ink)] sm:text-[28px]">
                                {title}
                            </h1>
                        </div>
                    </div>
                    {subtitle && (
                        <p className="mt-2 text-[12px] leading-[18px] text-[var(--list-muted)]">{subtitle}</p>
                    )}
                </div>
            )}
            {actions && <div className="crm-page-actions lg:ml-auto">{actions}</div>}
        </div>
    );
}
