import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export interface ModalProps {
    open: boolean;
    onClose: () => void;
    title?: string;
    subtitle?: string;
    maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | 'form' | 'wide';
    /** The content fills the window edge to edge and scrolls in its own areas. */
    flush?: boolean;
    children: React.ReactNode;
    footer?: React.ReactNode;
}

const maxWidthClasses: Record<NonNullable<ModalProps['maxWidth']>, string> = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
    form: 'max-w-[840px]',
    wide: 'max-w-[1440px]',
};

/** Open windows, the one on top last. */
const openWindows: symbol[] = [];
let pageOverflow = '';

export default function Modal({
    open,
    onClose,
    title,
    subtitle,
    maxWidth = 'lg',
    flush = false,
    children,
    footer,
}: ModalProps) {
    const close = useRef(onClose);
    useEffect(() => {
        close.current = onClose;
    });

    useEffect(() => {
        if (!open) return;

        const self = Symbol('window');
        if (openWindows.length === 0) {
            pageOverflow = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
        }
        openWindows.push(self);

        // With one window over another, Escape closes the top one only.
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && openWindows.at(-1) === self) close.current();
        };
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            openWindows.splice(openWindows.indexOf(self), 1);
            if (openWindows.length === 0) document.body.style.overflow = pageOverflow;
        };
    }, [open]);

    if (!open) return null;

    return (
        <div
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? 'modal-title' : undefined}
        >
            <div
                className="fixed inset-0 bg-black/45 backdrop-blur-[1px] transition-opacity"
                onClick={onClose}
                aria-hidden="true"
            />

            <div
                className={`crm-window crm-main-canvas relative z-10 flex max-h-[90vh] w-full flex-col rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-2xl ${maxWidthClasses[maxWidth]}`}
                onClick={(e) => e.stopPropagation()}
            >
                {(title || subtitle) && (
                    <div className="relative border-b border-[var(--crm-border)] px-6 py-3.5 text-center">
                        {title && (
                            <h2
                                id="modal-title"
                                className="text-[18px] font-normal tracking-tight text-[var(--crm-text)]"
                            >
                                {title}
                            </h2>
                        )}
                        {subtitle && (
                            <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                                {subtitle}
                            </p>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className="absolute -right-2.5 -top-2.5 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[var(--crm-primary)] bg-[var(--crm-surface)] text-[var(--crm-primary)] shadow-md transition hover:bg-[var(--crm-surface-muted)] focus:outline-none"
                            aria-label="Close modal"
                        >
                            <X className="h-4 w-4 stroke-[2.5]" />
                        </button>
                    </div>
                )}

                <div className={flush ? 'flex min-h-0 flex-1 flex-col' : 'crm-window-body flex-1 overflow-y-auto px-6 py-5'}>
                    {children}
                </div>

                {footer && (
                    <div className="crm-window-footer flex items-center justify-end gap-3 rounded-b-2xl border-t border-[var(--crm-border)] bg-[var(--crm-surface)] px-6 py-3 shadow-[0_-2px_4px_rgba(0,0,0,0.06)]">
                        {footer}
                    </div>
                )}
            </div>
        </div>
    );
}
