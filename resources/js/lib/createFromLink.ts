import { useEffect } from 'react';
import { router } from '@inertiajs/react';

/** Add to a list page's address to open its "New" form, for example /leads#new. */
export const CREATE_HASH = '#new';

export function useCreateFromLink(open: () => void, enabled: boolean) {
    useEffect(() => {
        if (window.location.hash !== CREATE_HASH) return;
        // Drop the hash so Back or a refresh does not open the form again.
        router.replace({
            url: window.location.pathname + window.location.search,
            preserveState: true,
            preserveScroll: true,
        });
        if (enabled) open();
        // Only when the page is first opened.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
}
