import { useState } from 'react';
import { router } from '@inertiajs/react';
import type { FlashMessages, PageProps } from '@/types';

type Payload = Parameters<typeof router.post>[1];

/** Saves a record form and keeps the window open, with the reason, when the save is refused. */
export function useRecordSave(shownErrors: string[]) {
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const save = (method: 'post' | 'put', url: string, payload: Payload, onSaved: (flash?: FlashMessages) => void) => {
        setErrors({});
        router[method](url, payload, {
            preserveScroll: true,
            preserveState: true,
            onStart: () => setSaving(true),
            onFinish: () => setSaving(false),
            onError: (messages) => setErrors(messages),
            onSuccess: (page) => {
                // A refused save (a full plan, for example) comes back as a message.
                const flash = (page.props as unknown as PageProps).flash;
                if (flash?.error) setErrors({ form: flash.error });
                else onSaved(flash);
            },
        });
    };

    /** Messages for anything that has no field on the form. */
    const otherErrors = Object.entries(errors)
        .filter(([key]) => !shownErrors.includes(key))
        .map(([, message]) => message);

    return { saving, errors, otherErrors, save };
}
