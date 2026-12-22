import type { AdminTheme, AdminThemeFontFamily } from '@/types';

export interface ThemePreset {
    id: string;
    name: string;
    description: string;
    theme: AdminTheme;
}

export const FONT_FAMILY_STACKS: Record<AdminThemeFontFamily, string> = {
    inter: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    plus_jakarta: "'Plus Jakarta Sans', 'Inter', -apple-system, sans-serif",
    dm_sans: "'DM Sans', 'Inter', -apple-system, sans-serif",
    system: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    ibm_plex: "'IBM Plex Sans', 'Inter', -apple-system, sans-serif",
    jetbrains_mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
};

export const DEFAULT_ADMIN_THEME: AdminTheme = {
    preset: 'polaris-classic',
    mode: 'light',
    sidebarBg: '#002775',
    sidebarText: '#FFFFFF',
    canvasBg: '#F3F3F3',
    cardBg: '#FFFFFF',
    primaryColor: '#102D84',
    accentColor: '#102D84',
    radius: '8',
    density: 'compact',
    fontFamily: 'inter',
    fontSize: '14',
};

export const THEME_PRESETS: ThemePreset[] = [
    {
        id: 'polaris-classic',
        name: 'Enterprise Navy & Blue',
        description: 'Deep navy app rail paired with crisp white headers and bright blue actions',
        theme: { ...DEFAULT_ADMIN_THEME },
    },
    {
        id: 'emerald-studio',
        name: 'Emerald Studio',
        description: 'Forest obsidian rail paired with mint-tinted neutral workspace',
        theme: {
            preset: 'emerald-studio',
            mode: 'light',
            sidebarBg: '#11221D',
            sidebarText: '#E2F1EC',
            canvasBg: '#F2F5F3',
            cardBg: '#FFFFFF',
            primaryColor: '#006E52',
            accentColor: '#008060',
            radius: '12',
            density: 'compact',
        },
    },
    {
        id: 'nordic-slate',
        name: 'Nordic Slate',
        description: 'Cool slate navigation rail with sapphire action highlights',
        theme: {
            preset: 'nordic-slate',
            mode: 'light',
            sidebarBg: '#1E293B',
            sidebarText: '#E2E8F0',
            canvasBg: '#F3F5F8',
            cardBg: '#FFFFFF',
            primaryColor: '#1E293B',
            accentColor: '#2563EB',
            radius: '10',
            density: 'comfortable',
        },
    },
    {
        id: 'midnight-obsidian',
        name: 'Midnight Obsidian',
        description: 'High-contrast dark studio surfaces with indigo & emerald accents',
        theme: {
            preset: 'midnight-obsidian',
            mode: 'dark',
            sidebarBg: '#111215',
            sidebarText: '#E5E7EB',
            canvasBg: '#0B0D11',
            cardBg: '#151820',
            primaryColor: '#6366F1',
            accentColor: '#10B981',
            radius: '12',
            density: 'compact',
        },
    },
    {
        id: 'royal-indigo',
        name: 'Royal Indigo',
        description: 'Deep indigo sidebar with bright studio cards and violet focus',
        theme: {
            preset: 'royal-indigo',
            mode: 'light',
            sidebarBg: '#1E1B4B',
            sidebarText: '#E0E7FF',
            canvasBg: '#F4F5FA',
            cardBg: '#FFFFFF',
            primaryColor: '#3730A3',
            accentColor: '#4F46E5',
            radius: '12',
            density: 'compact',
        },
    },
];

function parseHex(hex: string): [number, number, number] | null {
    const clean = hex.trim().replace('#', '');
    if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return null;
    return [
        parseInt(clean.slice(0, 2), 16),
        parseInt(clean.slice(2, 4), 16),
        parseInt(clean.slice(4, 6), 16),
    ];
}

function toHex(r: number, g: number, b: number): string {
    const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
    return (
        '#' +
        [clamp(r), clamp(g), clamp(b)]
            .map((v) => v.toString(16).padStart(2, '0'))
            .join('')
            .toUpperCase()
    );
}

function mixHex(hexA: string, hexB: string, ratioB: number): string {
    const a = parseHex(hexA);
    const b = parseHex(hexB);
    if (!a || !b) return hexA;
    const t = Math.max(0, Math.min(1, ratioB));
    return toHex(
        a[0] * (1 - t) + b[0] * t,
        a[1] * (1 - t) + b[1] * t,
        a[2] * (1 - t) + b[2] * t,
    );
}

function relativeLuminance(hex: string): number {
    const rgb = parseHex(hex);
    if (!rgb) return 0;
    const [r, g, b] = rgb.map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function normalizeTheme(theme?: Partial<AdminTheme> | null): AdminTheme {
    if (
        theme &&
        (theme.preset === 'polaris-classic' || !theme.preset) &&
        ((theme.sidebarBg === '#1A1A1A' && theme.primaryColor === '#303030') ||
            (theme.sidebarBg === '#032D60' && theme.primaryColor === '#0176D3') ||
            (theme.sidebarBg === '#102D84' && theme.primaryColor === '#102D84'))
    ) {
        return { ...DEFAULT_ADMIN_THEME };
    }
    return {
        ...DEFAULT_ADMIN_THEME,
        ...(theme ?? {}),
    };
}

export function applyAdminTheme(rawTheme?: Partial<AdminTheme> | null): void {
    if (typeof document === 'undefined') return;

    const theme = normalizeTheme(rawTheme);
    const root = document.documentElement;
    const isDark = theme.mode === 'dark';

    const sidebarIsLight = relativeLuminance(theme.sidebarBg) > 0.45;
    const sidebarSurface = sidebarIsLight
        ? mixHex(theme.sidebarBg, '#000000', 0.08)
        : mixHex(theme.sidebarBg, '#FFFFFF', 0.11);
    const sidebarMuted = mixHex(theme.sidebarText, theme.sidebarBg, 0.34);

    const primaryFg =
        relativeLuminance(theme.primaryColor) > 0.48 ? '#1A1A1A' : '#FFFFFF';

    const surfaceMuted = isDark
        ? mixHex(theme.cardBg, '#FFFFFF', 0.05)
        : mixHex(theme.cardBg, '#000000', 0.03);
    const border = isDark ? '#262A34' : '#E3E3E3';
    const borderStrong = isDark ? '#363C4A' : '#CCCCCC';
    const text = isDark ? '#F3F4F6' : '#303030';
    const textMuted = isDark ? '#9CA3AF' : '#616161';

    root.style.setProperty('--crm-canvas', theme.canvasBg);
    root.style.setProperty('--crm-surface', theme.cardBg);
    root.style.setProperty('--crm-surface-muted', surfaceMuted);
    root.style.setProperty('--crm-border', border);
    root.style.setProperty('--crm-border-strong', borderStrong);
    root.style.setProperty('--crm-text', text);
    root.style.setProperty('--crm-text-muted', textMuted);
    root.style.setProperty('--crm-sidebar-bg', theme.sidebarBg);
    root.style.setProperty('--crm-sidebar-surface', sidebarSurface);
    root.style.setProperty('--crm-sidebar-text', theme.sidebarText);
    root.style.setProperty('--crm-sidebar-muted', sidebarMuted);
    root.style.setProperty('--crm-primary', theme.primaryColor);
    root.style.setProperty('--crm-primary-fg', primaryFg);
    root.style.setProperty('--crm-accent', theme.accentColor);
    root.style.setProperty('--crm-radius', `${theme.radius}px`);

    const fontFamilyKey: AdminThemeFontFamily = theme.fontFamily ?? 'inter';
    const fontStack = FONT_FAMILY_STACKS[fontFamilyKey] ?? FONT_FAMILY_STACKS.inter;
    const fontSizePx = `${theme.fontSize ?? '14'}px`;
    root.style.setProperty('--crm-font-sans', fontStack);
    root.style.fontFamily = fontStack;
    root.style.fontSize = fontSizePx;
    if (document.body) {
        document.body.style.fontFamily = fontStack;
    }

    root.dataset.themeMode = theme.mode;
    root.dataset.density = theme.density;
    root.dataset.fontFamily = fontFamilyKey;
    root.dataset.fontSize = theme.fontSize ?? '14';

    if (isDark) {
        root.classList.add('dark');
    } else {
        root.classList.remove('dark');
    }
}

function previewStorageKey(orgId?: number | null): string {
    return `modrix_admin_theme_preview_${orgId ?? 'default'}`;
}

export function getLocalPreviewTheme(orgId?: number | null): AdminTheme | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = window.localStorage.getItem(previewStorageKey(orgId));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<AdminTheme>;
        return normalizeTheme(parsed);
    } catch {
        return null;
    }
}

export function setLocalPreviewTheme(
    theme: AdminTheme | null,
    orgId?: number | null,
): void {
    if (typeof window === 'undefined') return;
    try {
        const key = previewStorageKey(orgId);
        if (!theme) {
            window.localStorage.removeItem(key);
        } else {
            window.localStorage.setItem(key, JSON.stringify(theme));
        }
    } catch {
        // Ignore storage quota / privacy mode errors
    }
}
