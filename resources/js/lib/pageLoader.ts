import { router } from '@inertiajs/react';

/** Pages that open faster than this show no spinner, so it does not flash. */
const DELAY = 250;

/** Shows a round spinner in the centre of the screen while a page loads. */
export function setupPageLoader() {
    const loader = document.createElement('div');
    loader.className = 'page-loader';
    loader.setAttribute('role', 'status');
    document.body.append(loader);

    let running = 0;
    let timer: number | undefined;

    router.on('start', ({ detail: { visit } }) => {
        if (!visit.showProgress) return;
        running++;
        if (running > 1) return;
        timer = window.setTimeout(() => {
            loader.textContent = 'Loading';
            loader.classList.add('is-visible');
        }, DELAY);
    });

    router.on('finish', ({ detail: { visit } }) => {
        if (!visit.showProgress || running === 0) return;
        running--;
        if (running > 0) return;
        window.clearTimeout(timer);
        loader.textContent = '';
        loader.classList.remove('is-visible');
    });
}
