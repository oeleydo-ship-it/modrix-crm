import React from 'react';
import { Check, Circle } from 'lucide-react';

interface PasswordChecklistProps {
    id: string;
    password: string;
    confirmation: string;
}

/**
 * Live view of the main rules in app/Rules/StrongPassword.php. The server also
 * refuses common passwords and passwords that contain the email name.
 */
export default function PasswordChecklist({ id, password, confirmation }: PasswordChecklistProps) {
    const rules = [
        { label: 'At least 10 characters', met: [...password].length >= 10 },
        {
            label: 'A letter and a number',
            met: /\p{L}/u.test(password) && /\p{N}/u.test(password),
        },
        { label: 'Both passwords match', met: password !== '' && password === confirmation },
    ];

    return (
        <ul id={id} className="space-y-1 text-[12px]">
            {rules.map((rule) => (
                <li
                    key={rule.label}
                    className={`flex items-center gap-1.5 ${
                        rule.met
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[var(--crm-text-muted)]'
                    }`}
                >
                    {rule.met ? <Check className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
                    {rule.label}
                    <span className="sr-only">{rule.met ? '(done)' : '(not yet)'}</span>
                </li>
            ))}
        </ul>
    );
}
