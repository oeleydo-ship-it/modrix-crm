import React, { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';

interface PasswordFieldProps {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    autoComplete: 'current-password' | 'new-password';
    error?: string;
    /** Shown on the right of the label, for example a "Forgot password?" link. */
    aside?: React.ReactNode;
    describedBy?: string;
}

export default function PasswordField({
    id,
    label,
    value,
    onChange,
    autoComplete,
    error,
    aside,
    describedBy,
}: PasswordFieldProps) {
    const [visible, setVisible] = useState(false);
    const errorId = `${id}-error`;

    return (
        <div>
            <div className="mb-1.5 flex items-center justify-between">
                <label
                    htmlFor={id}
                    className="block text-[13px] font-medium text-[var(--crm-text)]"
                >
                    {label}
                </label>
                {aside}
            </div>
            <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                <input
                    id={id}
                    type={visible ? 'text' : 'password'}
                    required
                    autoComplete={autoComplete}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder="••••••••"
                    aria-invalid={Boolean(error)}
                    aria-describedby={
                        [error ? errorId : '', describedBy ?? ''].filter(Boolean).join(' ') ||
                        undefined
                    }
                    className="h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-10 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                />
                <button
                    type="button"
                    onClick={() => setVisible((v) => !v)}
                    aria-label={visible ? 'Hide password' : 'Show password'}
                    aria-controls={id}
                    className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--crm-accent)]"
                >
                    {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
            </div>
            {error && (
                <p
                    id={errorId}
                    role="alert"
                    className="mt-1.5 text-[12px] text-[#8E1F0B] dark:text-rose-400"
                >
                    {error}
                </p>
            )}
        </div>
    );
}
