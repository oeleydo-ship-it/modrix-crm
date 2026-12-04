import React, { useEffect, useRef, useState } from 'react';
import { Link } from '@inertiajs/react';
import { ChevronDown } from 'lucide-react';

export interface ActionDropdownItem {
    key: string;
    label: string;
    icon?: React.ReactNode;
    onClick?: () => void;
    href?: string;
    danger?: boolean;
    disabled?: boolean;
    hidden?: boolean;
    dividerBefore?: boolean;
}

interface ActionDropdownProps {
    label: string;
    items: ActionDropdownItem[];
    align?: 'left' | 'right';
    variant?: 'default' | 'primary';
    icon?: React.ReactNode;
    disabled?: boolean;
}

export default function ActionDropdown({
    label,
    items,
    align = 'right',
    variant = 'default',
    icon,
    disabled = false,
}: ActionDropdownProps) {
    const [open, setOpen] = useState(false);
    const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const buttonRef = useRef<HTMLButtonElement | null>(null);

    const visibleItems = items.filter((item) => !item.hidden);

    const updateCoords = () => {
        const rect = buttonRef.current?.getBoundingClientRect();
        if (!rect) return;
        const menuWidth = 224;
        const left =
            align === 'right'
                ? Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8))
                : Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8));
        setCoords({
            top: rect.bottom + 6,
            left,
        });
    };

    useEffect(() => {
        if (!open) return;

        const handleClickOutside = (event: MouseEvent) => {
            if (
                containerRef.current &&
                !containerRef.current.contains(event.target as Node)
            ) {
                setOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
            }
        };

        const handleReposition = () => updateCoords();

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        window.addEventListener('scroll', handleReposition, true);
        window.addEventListener('resize', handleReposition);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('scroll', handleReposition, true);
            window.removeEventListener('resize', handleReposition);
        };
    }, [open, align]);

    if (visibleItems.length === 0) {
        return null;
    }

    const triggerCls =
        variant === 'primary'
            ? 'inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50'
            : 'inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50';

    return (
        <div className="relative inline-block text-left" ref={containerRef}>
            <button
                ref={buttonRef}
                type="button"
                disabled={disabled}
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => {
                    if (!open) {
                        updateCoords();
                    }
                    setOpen((prev) => !prev);
                }}
                className={triggerCls}
            >
                {icon}
                <span>{label}</span>
                <ChevronDown
                    className={`h-3.5 w-3.5 opacity-70 transition-transform ${
                        open ? 'rotate-180' : ''
                    }`}
                />
            </button>

            {open && coords && (
                <div
                    role="menu"
                    style={{
                        top: `${coords.top}px`,
                        left: `${coords.left}px`,
                    }}
                    className="fixed z-50 max-h-[75vh] w-56 overflow-y-auto rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] py-1.5 shadow-xl"
                >
                    {visibleItems.map((item, idx) => (
                        <React.Fragment key={item.key}>
                            {item.dividerBefore && idx > 0 && (
                                <div className="my-1 border-t border-[var(--crm-border)]" />
                            )}
                            {item.href ? (
                                <Link
                                    href={item.href}
                                    role="menuitem"
                                    onClick={() => setOpen(false)}
                                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-[12.5px] font-medium transition ${
                                        item.danger
                                            ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10'
                                            : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                    }`}
                                >
                                    {item.icon && (
                                        <span className="shrink-0 opacity-80">{item.icon}</span>
                                    )}
                                    <span className="truncate">{item.label}</span>
                                </Link>
                            ) : (
                                <button
                                    type="button"
                                    role="menuitem"
                                    disabled={item.disabled}
                                    onClick={() => {
                                        if (item.disabled) return;
                                        setOpen(false);
                                        item.onClick?.();
                                    }}
                                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-[12.5px] font-medium transition disabled:opacity-50 ${
                                        item.danger
                                            ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10'
                                            : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                    }`}
                                >
                                    {item.icon && (
                                        <span className="shrink-0 opacity-80">{item.icon}</span>
                                    )}
                                    <span className="truncate">{item.label}</span>
                                </button>
                            )}
                        </React.Fragment>
                    ))}
                </div>
            )}
        </div>
    );
}
