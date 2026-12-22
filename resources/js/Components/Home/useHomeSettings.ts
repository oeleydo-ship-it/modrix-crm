import { useState } from 'react';

export const CARD_LABELS = {
    leads: 'Leads',
    deals: 'Deals',
    contacts: 'Contacts',
    recent: 'Recent Records',
    tickets: 'Tickets by Priority',
    customize: 'Make It Your Home',
    pipeline: 'Open Pipeline',
    tasks: 'Up Next',
    insights: 'AI Insights',
    activity: 'Recent Activity',
} as const;

export type CardKey = keyof typeof CARD_LABELS;

const DEFAULT_CARDS: CardKey[] = [
    'leads',
    'deals',
    'contacts',
    'recent',
    'tickets',
    'customize',
    'pipeline',
    'tasks',
    'insights',
];

interface HomeSettings {
    cards: CardKey[];
    /** Chosen list per card. */
    views: Record<string, string>;
    dismissed: string[];
    collapsed: boolean;
}

const DEFAULTS: HomeSettings = { cards: DEFAULT_CARDS, views: {}, dismissed: [], collapsed: false };

function read(key: string): HomeSettings {
    try {
        const saved = JSON.parse(window.localStorage.getItem(key) ?? '{}') as Partial<HomeSettings>;
        const cards = Array.isArray(saved.cards)
            ? saved.cards.filter((card, i, all) => card in CARD_LABELS && all.indexOf(card) === i)
            : [];
        return {
            cards: cards.length === DEFAULT_CARDS.length ? cards : DEFAULT_CARDS,
            views: saved.views && typeof saved.views === 'object' ? saved.views : {},
            dismissed: Array.isArray(saved.dismissed) ? saved.dismissed : [],
            collapsed: saved.collapsed === true,
        };
    } catch {
        return DEFAULTS;
    }
}

/** Home page choices, remembered in this browser for one person in one workspace. */
export function useHomeSettings(orgId: number | undefined, userId: number | undefined) {
    const key = `modrix_home_${orgId ?? 0}_${userId ?? 0}`;
    const [settings, setSettings] = useState<HomeSettings>(() => read(key));

    const update = (changes: Partial<HomeSettings>) => {
        const next = { ...settings, ...changes };
        setSettings(next);
        try {
            window.localStorage.setItem(key, JSON.stringify(next));
        } catch {
            // Storage can be blocked. The choice then lasts until the page is left.
        }
    };

    return {
        ...settings,
        setCollapsed: (collapsed: boolean) => update({ collapsed }),
        dismiss: (suggestion: string) => update({ dismissed: [...settings.dismissed, suggestion] }),
        setView: (card: CardKey, view: string) => update({ views: { ...settings.views, [card]: view } }),
        /** Put a card in this place. If it is already on the page, the two swap. */
        replaceCard: (from: CardKey, to: CardKey) =>
            update({
                cards: settings.cards.map((card) => (card === from ? to : card === to ? from : card)),
            }),
        resetCards: () => update({ cards: DEFAULT_CARDS, views: {}, dismissed: [] }),
    };
}
