import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

export interface EchoClientConfig {
    enabled: boolean;
    driver: 'reverb' | 'pusher' | string;
    key: string;
    host?: string;
    port?: number;
    cluster?: string;
    forceTLS?: boolean;
}

declare global {
    interface Window {
        Pusher?: typeof Pusher;
        __modrixEcho?: Echo<any> | null;
        __modrixEchoKey?: string;
    }
}

export function getEchoInstance(config?: EchoClientConfig | null): Echo<any> | null {
    if (typeof window === 'undefined' || !config?.enabled || !config.key) {
        return null;
    }

    const cacheKey = `${config.driver}:${config.key}:${config.host ?? ''}:${config.port ?? ''}:${config.cluster ?? ''}:${config.forceTLS ? '1' : '0'}`;
    if (window.__modrixEcho && window.__modrixEchoKey === cacheKey) {
        return window.__modrixEcho;
    }

    if (window.__modrixEcho) {
        try {
            window.__modrixEcho.disconnect();
        } catch {
            // ignore disconnect errors
        }
    }

    window.Pusher = Pusher;

    try {
        const csrfToken =
            document
                .querySelector('meta[name="csrf-token"]')
                ?.getAttribute('content') ?? '';
        const authConfig = {
            authEndpoint: '/broadcasting/auth',
            auth: {
                headers: {
                    'X-CSRF-TOKEN': csrfToken,
                    'X-Requested-With': 'XMLHttpRequest',
                },
            },
        };

        const isPusher = config.driver === 'pusher';
        const instance = new Echo(
            isPusher
                ? {
                      broadcaster: 'pusher',
                      key: config.key,
                      cluster: config.cluster || 'mt1',
                      forceTLS: config.forceTLS ?? true,
                      ...authConfig,
                  }
                : {
                      broadcaster: 'reverb',
                      key: config.key,
                      wsHost: config.host || window.location.hostname,
                      wsPort: config.port || 8080,
                      wssPort: config.port || 443,
                      forceTLS: Boolean(config.forceTLS),
                      enabledTransports: ['ws', 'wss'],
                      ...authConfig,
                  },
        );

        window.__modrixEcho = instance;
        window.__modrixEchoKey = cacheKey;

        return instance;
    } catch {
        return null;
    }
}
