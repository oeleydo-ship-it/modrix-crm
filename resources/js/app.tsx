import './bootstrap';
import { createInertiaApp, type ResolvedComponent } from '@inertiajs/react';
import { createRoot } from 'react-dom/client';
import { setupPageLoader } from './lib/pageLoader';

const appName = import.meta.env.VITE_APP_NAME || 'ModrixCRM';

const pages = import.meta.glob<{ default: ResolvedComponent }>('./Pages/**/*.tsx');

setupPageLoader();

createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    resolve: async (name) => {
        const importer = pages[`./Pages/${name}.tsx`];

        if (importer) {
            const module = await importer();
            return module.default;
        }

        // Fallback for newly created page files before Vite restarts its glob cache
        if (import.meta.env.DEV) {
            try {
                const dynamicModule = await import(/* @vite-ignore */ `./Pages/${name}.tsx`);
                if (dynamicModule?.default) {
                    return dynamicModule.default as ResolvedComponent;
                }
            } catch {
                // Fall through to explicit error below
            }
        }

        throw new Error(`Inertia page not found: ./Pages/${name}.tsx`);
    },
    setup({ el, App, props }) {
        createRoot(el).render(<App {...props} />);
    },
    // The round spinner of setupPageLoader takes the place of the bar at the top.
    progress: false,
});
