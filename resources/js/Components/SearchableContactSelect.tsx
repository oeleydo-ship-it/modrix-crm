import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, User, X } from 'lucide-react';

export interface SearchableContactOption {
    id: number;
    company_id?: number | null;
    name: string;
    email?: string | null;
    phone?: string | null;
    property_role?: string | null;
}

export interface SearchableContactSelectProps {
    contacts: SearchableContactOption[];
    value: string;
    onChange: (contactId: string) => void;
    placeholder?: string;
    emptyOptionLabel?: string;
    required?: boolean;
    disabled?: boolean;
    allowClear?: boolean;
    className?: string;
    ariaLabel?: string;
    /** What the list holds, for its messages. */
    noun?: string;
}

const ROLE_BADGE_STYLES: Record<string, string> = {
    tenant: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300',
    landlord: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
    owner: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
    buyer: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
    both: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-300',
};

function formatRoleLabel(role: string | null | undefined): string | null {
    if (!role) return null;
    return role
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function SearchableContactSelect({
    contacts,
    value,
    onChange,
    placeholder = 'Search contact by name, email, phone, or role...',
    emptyOptionLabel,
    required = false,
    disabled = false,
    allowClear,
    className = '',
    ariaLabel,
    noun = 'contacts',
}: SearchableContactSelectProps) {
    const canClear = allowClear ?? !required;
    const containerRef = useRef<HTMLDivElement | null>(null);
    const inputRef = useRef<HTMLInputElement | null>(null);
    const listRef = useRef<HTMLDivElement | null>(null);

    const [isOpen, setIsOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [highlightedIndex, setHighlightedIndex] = useState<number>(0);

    const selectedContact = useMemo(() => {
        if (!value) return null;
        return contacts.find((c) => String(c.id) === String(value)) ?? null;
    }, [contacts, value]);

    const filteredContacts = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return contacts;
        return contacts.filter((c) => {
            const nameMatch = c.name?.toLowerCase().includes(q);
            const emailMatch = c.email?.toLowerCase().includes(q);
            const phoneMatch = c.phone?.toLowerCase().includes(q);
            const roleMatch = c.property_role?.toLowerCase().includes(q);
            return Boolean(nameMatch || emailMatch || phoneMatch || roleMatch);
        });
    }, [contacts, query]);

    const visibleContacts = useMemo(() => filteredContacts.slice(0, 50), [filteredContacts]);

    useEffect(() => {
        if (!isOpen) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
                setQuery('');
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    useEffect(() => {
        setHighlightedIndex(0);
    }, [query, isOpen]);

    const openAndFocus = () => {
        if (disabled) return;
        setIsOpen(true);
        setTimeout(() => {
            inputRef.current?.focus();
        }, 0);
    };

    const handleSelect = (contactId: string) => {
        onChange(contactId);
        setIsOpen(false);
        setQuery('');
    };

    const handleClear = (e: React.MouseEvent) => {
        e.stopPropagation();
        onChange('');
        setQuery('');
        setIsOpen(false);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (!isOpen) {
                setIsOpen(true);
                return;
            }
            setHighlightedIndex((prev) =>
                visibleContacts.length > 0 ? (prev + 1) % visibleContacts.length : 0,
            );
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (!isOpen) {
                setIsOpen(true);
                return;
            }
            setHighlightedIndex((prev) =>
                visibleContacts.length > 0
                    ? (prev - 1 + visibleContacts.length) % visibleContacts.length
                    : 0,
            );
        } else if (e.key === 'Enter') {
            if (isOpen) {
                e.preventDefault();
                const item = visibleContacts[highlightedIndex];
                if (item) {
                    handleSelect(String(item.id));
                }
            }
        } else if (e.key === 'Escape') {
            if (isOpen) {
                e.preventDefault();
                e.stopPropagation();
                e.nativeEvent.stopImmediatePropagation?.();
                setIsOpen(false);
                setQuery('');
            }
        }
    };

    const roleKey = selectedContact?.property_role?.toLowerCase() ?? '';
    const roleBadgeCls =
        ROLE_BADGE_STYLES[roleKey] ??
        'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]';

    return (
        <div ref={containerRef} className={`relative ${className}`}>
            {/* Hidden input for native HTML5 required validation */}
            {required && (
                <input
                    tabIndex={-1}
                    required={required}
                    value={value}
                    onChange={() => {}}
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 left-1/2 h-px w-px opacity-0"
                />
            )}

            {/* Selected Contact Trigger (when closed and a contact is chosen) */}
            {!isOpen && selectedContact ? (
                <div
                    role="button"
                    tabIndex={disabled ? -1 : 0}
                    aria-label={ariaLabel}
                    onClick={openAndFocus}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openAndFocus();
                        }
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] focus:border-[var(--crm-accent)] focus:outline-none ${
                        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                    }`}
                >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                        <User className="h-3.5 w-3.5 shrink-0 text-[var(--crm-accent)]" />
                        <span className="truncate font-medium text-[var(--crm-text)]">
                            {selectedContact.name}
                        </span>
                        {selectedContact.email && (
                            <span className="hidden truncate text-[11.5px] text-[var(--crm-text-muted)] sm:inline">
                                ({selectedContact.email})
                            </span>
                        )}
                        {selectedContact.property_role && (
                            <span
                                className={`shrink-0 rounded-full px-2 py-0.2 text-[10px] font-semibold ${roleBadgeCls}`}
                            >
                                {formatRoleLabel(selectedContact.property_role)}
                            </span>
                        )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                        {canClear && !disabled && (
                            <button
                                type="button"
                                onClick={handleClear}
                                title="Clear selection"
                                className="rounded p-0.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        )}
                        <ChevronDown className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                    </div>
                </div>
            ) : (
                /* Search Input */
                <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                    <input
                        ref={inputRef}
                        type="text"
                        disabled={disabled}
                        aria-label={ariaLabel}
                        value={query}
                        onFocus={() => setIsOpen(true)}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            if (!isOpen) setIsOpen(true);
                        }}
                        onKeyDown={handleKeyDown}
                        placeholder={
                            selectedContact
                                ? `${selectedContact.name}${
                                      selectedContact.email ? ` (${selectedContact.email})` : ''
                                  }`
                                : placeholder
                        }
                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-8 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-60"
                    />
                    {query ? (
                        <button
                            type="button"
                            onClick={() => {
                                setQuery('');
                                inputRef.current?.focus();
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                            title="Clear search"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    ) : (
                        <button
                            type="button"
                            tabIndex={-1}
                            disabled={disabled}
                            onClick={() => setIsOpen((prev) => !prev)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--crm-text-muted)]"
                        >
                            <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>
            )}

            {/* Dropdown Menu */}
            {isOpen && !disabled && (
                <div
                    ref={listRef}
                    className="absolute left-0 right-0 z-50 mt-1 max-h-60 overflow-y-auto rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1 shadow-xl"
                >
                    {emptyOptionLabel && canClear && !query.trim() && (
                        <button
                            type="button"
                            onClick={() => handleSelect('')}
                            className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-[12.5px] transition hover:bg-[var(--crm-surface-muted)] ${
                                !value
                                    ? 'font-semibold text-[var(--crm-accent)]'
                                    : 'text-[var(--crm-text-muted)]'
                            }`}
                        >
                            <span>{emptyOptionLabel}</span>
                            {!value && <Check className="h-3.5 w-3.5 text-[var(--crm-accent)]" />}
                        </button>
                    )}

                    {visibleContacts.length === 0 ? (
                        <div className="px-3 py-3 text-center text-[12.5px] text-[var(--crm-text-muted)]">
                            {query.trim()
                                ? `No ${noun} matching "${query.trim()}"`
                                : `No ${noun} available`}
                        </div>
                    ) : (
                        visibleContacts.map((c, idx) => {
                            const isSelected = String(c.id) === String(value);
                            const isHighlighted = idx === highlightedIndex;
                            const cRoleKey = c.property_role?.toLowerCase() ?? '';
                            const cRoleBadge =
                                ROLE_BADGE_STYLES[cRoleKey] ??
                                'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]';

                            return (
                                <button
                                    key={c.id}
                                    type="button"
                                    onMouseEnter={() => setHighlightedIndex(idx)}
                                    onClick={() => handleSelect(String(c.id))}
                                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[12.5px] transition ${
                                        isHighlighted
                                            ? 'bg-[var(--crm-surface-muted)]'
                                            : 'hover:bg-[var(--crm-surface-muted)]/60'
                                    }`}
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2">
                                            <span
                                                className={`truncate ${
                                                    isSelected
                                                        ? 'font-semibold text-[var(--crm-accent)]'
                                                        : 'font-medium text-[var(--crm-text)]'
                                                }`}
                                            >
                                                {c.name}
                                            </span>
                                            {c.property_role && (
                                                <span
                                                    className={`shrink-0 rounded-full px-2 py-0.2 text-[10px] font-semibold ${cRoleBadge}`}
                                                >
                                                    {formatRoleLabel(c.property_role)}
                                                </span>
                                            )}
                                        </div>
                                        {(c.email || c.phone) && (
                                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--crm-text-muted)]">
                                                {c.email && <span className="truncate">{c.email}</span>}
                                                {c.email && c.phone && <span>·</span>}
                                                {c.phone && <span>{c.phone}</span>}
                                            </div>
                                        )}
                                    </div>
                                    {isSelected && (
                                        <Check className="h-3.5 w-3.5 shrink-0 text-[var(--crm-accent)]" />
                                    )}
                                </button>
                            );
                        })
                    )}

                    {filteredContacts.length > 50 && (
                        <div className="border-t border-[var(--crm-border)] px-3 py-1.5 text-center text-[11px] text-[var(--crm-text-muted)]">
                            Showing top 50 of {filteredContacts.length} matches — keep typing to refine
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
