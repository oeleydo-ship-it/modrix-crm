import React, { useEffect, useMemo, useRef, useState } from 'react';
import CanvasFrame, { queryCanvas } from '@/Components/PageBuilder/CanvasFrame';
import { Link } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowDown,
    ArrowLeft,
    ArrowUp,
    BookmarkPlus,
    Check,
    CheckCircle2,
    Copy,
    Download,
    ExternalLink,
    Eye,
    EyeOff,
    FolderOpen,
    Globe,
    GripVertical,
    Image as ImageIcon,
    Layers,
    Loader2,
    Lock,
    MessageCircle,
    Monitor,
    Palette,
    PanelLeftClose,
    PanelLeftOpen,
    PanelRightClose,
    PanelRightOpen,
    PencilLine,
    Phone,
    Plus,
    Redo2,
    RefreshCw,
    Save,
    Search,
    ShieldCheck,
    SlidersHorizontal,
    Smartphone,
    Sparkles,
    Tablet,
    Trash2,
    Undo2,
    Upload,
    Wand2,
    X,
    ZoomIn,
} from 'lucide-react';
import Modal from '@/Components/Modal';
import BlockRenderer from '@/Components/PageBuilder/BlockRenderer';
import BlockStyleInspector from '@/Components/PageBuilder/BlockStyleInspector';
import {
    instantiatePreset,
    makeBlockId,
    READY_BLOCK_CATALOG,
    STARTER_PAGE_TEMPLATES,
} from '@/Components/PageBuilder/blockCatalog';
import type { User } from '@/types';
import type {
    BlockStyleConfig,
    BuilderLeadFormOption,
    PageBlock,
    PageSeo,
    PageTheme,
    ReadyBlockPreset,
    WebsitePageRecord,
} from '@/types/websites';

export interface SavePagePayload {
    title: string;
    slug: string;
    page_type: 'landing_page' | 'website_page';
    status: 'draft' | 'published';
    blocks: PageBlock[];
    theme: PageTheme;
    seo: PageSeo;
    lead_form_id?: number | null;
    assign_to_id?: number | null;
    create_deal_on_submit?: boolean;
}

interface SavedUserBlock {
    savedId: string;
    name: string;
    block: PageBlock;
}

interface MediaLibraryAsset {
    id: string | number;
    name: string;
    url?: string;
    folder?: string;
    readable_size?: string;
    source: 'uploaded' | 'workspace_library' | 'stock';
}

interface PageBuilderStudioProps {
    initialPage: WebsitePageRecord;
    /** May return the saved page so the editor can sync server-normalised values (e.g. slug). */
    onSave: (payload: SavePagePayload) => Promise<void | { slug?: string } | null | undefined>;
    backHref?: string;
    publicUrl?: string;
    leadForms?: BuilderLeadFormOption[];
    members?: Array<Pick<User, 'id' | 'name' | 'email'>>;
    isPlatformMode?: boolean;
}

const DEFAULT_THEME: PageTheme = {
    primaryColor: '#102D84',
    accentColor: '#2563EB',
    backgroundColor: '#FFFFFF',
    textColor: '#0F172A',
    fontFamily: 'inter',
    buttonRadius: 'rounded-xl',
    smoothScroll: true,
};

const THEME_PALETTES: Array<{
    name: string;
    primary: string;
    accent: string;
}> = [
    { name: 'Royal Navy', primary: '#102D84', accent: '#2563EB' },
    { name: 'Emerald SaaS', primary: '#047857', accent: '#10B981' },
    { name: 'Violet AI', primary: '#5B21B6', accent: '#8B5CF6' },
    { name: 'Coral Studio', primary: '#BE123C', accent: '#F43F5E' },
    { name: 'Amber Luxury', primary: '#92400E', accent: '#D97706' },
    { name: 'Sky Healthcare', primary: '#0369A1', accent: '#0EA5E9' },
    { name: 'Teal Advisory', primary: '#0F766E', accent: '#14B8A6' },
    { name: 'Obsidian', primary: '#0F172A', accent: '#475569' },
];

const CURATED_STOCK_PHOTOS: MediaLibraryAsset[] = [
    {
        id: 'stk_1',
        name: 'Modern SaaS Team Workspace',
        url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1400&q=80',
        source: 'stock',
    },
    {
        id: 'stk_2',
        name: 'Executive Collaboration Meeting',
        url: 'https://images.unsplash.com/photo-1551434678-e076c223a692?auto=format&fit=crop&w=1400&q=80',
        source: 'stock',
    },
    {
        id: 'stk_3',
        name: 'Luxury Architectural Residence',
        url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80',
        source: 'stock',
    },
    {
        id: 'stk_4',
        name: 'Abstract Gradient Mesh',
        url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1400&q=80',
        source: 'stock',
    },
    {
        id: 'stk_5',
        name: 'Dark Neural Network Tech',
        url: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1400&q=80',
        source: 'stock',
    },
    {
        id: 'stk_6',
        name: 'Analytics & Financial Strategy',
        url: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1400&q=80',
        source: 'stock',
    },
    {
        id: 'stk_7',
        name: 'Modern Architecture Exterior',
        url: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1400&q=80',
        source: 'stock',
    },
    {
        id: 'stk_8',
        name: 'Creative Design Studio',
        url: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1400&q=80',
        source: 'stock',
    },
];

const SAVED_BLOCKS_STORAGE_KEY = 'modrix_pb_saved_blocks_v1';

const EDITOR_GOOGLE_FONT_HREF_MAP: Record<string, string> = {
    poppins:
        'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap',
    dm_sans:
        'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap',
    space_grotesk:
        'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&display=swap',
    serif:
        'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600;700;800&display=swap',
    mono: 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&display=swap',
};

const CATEGORIES = [
    'All',
    'Heroes',
    'Features & Content',
    'Media & Interactive',
    'Social Proof',
    'Conversion & Pricing',
    'Navigation',
] as const;

const inputCls =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none';

const labelCls =
    'mb-1 block text-[11px] font-semibold text-[var(--crm-text-muted)]';

export default function PageBuilderStudio({
    initialPage,
    onSave,
    backHref,
    publicUrl,
    leadForms = [],
    members = [],
    isPlatformMode = false,
}: PageBuilderStudioProps) {
    const [title, setTitle] = useState(initialPage.title);
    const [slug, setSlug] = useState(initialPage.slug);
    const [pageType, setPageType] = useState<'landing_page' | 'website_page'>(
        initialPage.page_type || 'landing_page',
    );
    const [status, setStatus] = useState<'draft' | 'published'>(
        initialPage.status || 'draft',
    );
    const [blocks, setBlocks] = useState<PageBlock[]>(
        Array.isArray(initialPage.blocks) ? initialPage.blocks : [],
    );
    const [theme, setTheme] = useState<PageTheme>({
        ...DEFAULT_THEME,
        ...(initialPage.theme ?? {}),
    });
    const [seo, setSeo] = useState<PageSeo>({
        meta_title: initialPage.seo?.meta_title ?? initialPage.title,
        meta_description: initialPage.seo?.meta_description ?? '',
        og_image: initialPage.seo?.og_image ?? '',
        favicon_url: initialPage.seo?.favicon_url ?? '',
        canonical_url: initialPage.seo?.canonical_url ?? '',
        noindex: Boolean(initialPage.seo?.noindex),
        ga_measurement_id: initialPage.seo?.ga_measurement_id ?? '',
        meta_pixel_id: initialPage.seo?.meta_pixel_id ?? '',
        custom_head_html: initialPage.seo?.custom_head_html ?? '',
    });
    const [leadFormId, setLeadFormId] = useState<string>(
        initialPage.lead_form_id ? String(initialPage.lead_form_id) : '',
    );
    const [assignToId, setAssignToId] = useState<string>(
        initialPage.assign_to_id ? String(initialPage.assign_to_id) : '',
    );
    const [createDealOnSubmit, setCreateDealOnSubmit] = useState<boolean>(
        Boolean(initialPage.create_deal_on_submit),
    );
    const [isDirty, setIsDirty] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);

    // AI Full-Page Generator Modal state
    const [aiModalOpen, setAiModalOpen] = useState(false);
    const [aiIndustry, setAiIndustry] = useState('saas');
    const [aiGoal, setAiGoal] = useState('leads');
    const [aiTone, setAiTone] = useState('Persuasive & Modern');
    const [aiBrand, setAiBrand] = useState(
        initialPage.blocks?.[0]?.props?.brand || initialPage.title || 'ModrixCRM',
    );
    const [aiPrompt, setAiPrompt] = useState('');
    const [aiGenerating, setAiGenerating] = useState(false);

    // Quick Canvas Block Inserter Modal state
    const [insertModalIndex, setInsertModalIndex] = useState<number | null>(
        null,
    );

    // Saved User Blocks state (persisted in localStorage)
    const [savedBlocks, setSavedBlocks] = useState<SavedUserBlock[]>(() => {
        if (typeof window === 'undefined') return [];
        try {
            const raw = window.localStorage.getItem(SAVED_BLOCKS_STORAGE_KEY);
            return raw ? (JSON.parse(raw) as SavedUserBlock[]) : [];
        } catch {
            return [];
        }
    });

    // Media Library Picker Modal state
    const [mediaPickerCallback, setMediaPickerCallback] = useState<
        ((url: string) => void) | null
    >(null);
    const [mediaTab, setMediaTab] = useState<'uploaded' | 'workspace' | 'stock'>(
        'uploaded',
    );
    const [mediaUploaded, setMediaUploaded] = useState<MediaLibraryAsset[]>([]);
    const [mediaWorkspace, setMediaWorkspace] = useState<MediaLibraryAsset[]>(
        [],
    );
    const [mediaLoading, setMediaLoading] = useState(false);
    const [mediaUploading, setMediaUploading] = useState(false);
    const jsonImportInputRef = useRef<HTMLInputElement | null>(null);
    const mediaUploadInputRef = useRef<HTMLInputElement | null>(null);
    const canvasScrollRef = useRef<HTMLDivElement | null>(null);
    const lastLivePropEditAtRef = useRef<number>(0);

    // Dynamically load selected Google Font in Editor so typography matches Live 1:1
    useEffect(() => {
        if (typeof document === 'undefined') return;
        const href = EDITOR_GOOGLE_FONT_HREF_MAP[theme.fontFamily || 'inter'];
        if (!href) return;
        const linkId = `pb-gfont-${theme.fontFamily}`;
        if (!document.getElementById(linkId)) {
            const link = document.createElement('link');
            link.id = linkId;
            link.rel = 'stylesheet';
            link.href = href;
            document.head.appendChild(link);
        }
    }, [theme.fontFamily]);

    // Ensure outer AppLayout scroll container starts at top even if URL had a #hash (e.g. #pricing)
    useEffect(() => {
        if (typeof window === 'undefined' || isPlatformMode) return;
        if (window.location.hash) {
            window.history.replaceState(
                null,
                '',
                window.location.pathname + window.location.search,
            );
        }
        const outerScroller = document.querySelector('.crm-main-canvas');
        if (outerScroller) {
            outerScroller.scrollTop = 0;
        }
    }, [isPlatformMode]);

    const activateBlockForEditing = (blockId: string) => {
        if (previewMode) return;
        setSelectedBlockId(blockId);
        setRightTab('inspector');
        setRightCollapsed(false);
        setLeftCollapsed(false);
    };

    // Custom Domain state
    const [customDomain, setCustomDomain] = useState<string>(
        initialPage.custom_domain ?? '',
    );
    const [domainDraft, setDomainDraft] = useState<string>(
        initialPage.custom_domain ?? '',
    );
    const [domainStatus, setDomainStatus] = useState<
        'pending_dns' | 'active' | 'failed' | null
    >(initialPage.domain_status ?? null);
    const [cnameTarget, setCnameTarget] = useState<string>(
        initialPage.domain_cname_target ?? 'cname.modrixcrm.io',
    );
    const [txtToken, setTxtToken] = useState<string>(
        initialPage.domain_txt_token ?? '',
    );
    const [confirmDns, setConfirmDns] = useState(false);
    const [domainBusy, setDomainBusy] = useState(false);
    const [domainMsg, setDomainMsg] = useState<{
        ok: boolean;
        text: string;
    } | null>(null);
    const [copiedDnsKey, setCopiedDnsKey] = useState<string | null>(null);

    // Mark page dirty when page-level settings change (theme, SEO, slug, lead routing)
    const settingsMountedRef = useRef(false);
    useEffect(() => {
        if (!settingsMountedRef.current) {
            settingsMountedRef.current = true;
            return;
        }
        setIsDirty(true);
    }, [theme, seo, slug, pageType, leadFormId, assignToId, createDealOnSubmit]);

    // Undo / Redo stacks
    const [past, setPast] = useState<PageBlock[][]>([]);
    const [future, setFuture] = useState<PageBlock[][]>([]);

    // UI states
    const [leftTab, setLeftTab] = useState<'blocks' | 'layers' | 'templates'>(
        'blocks',
    );
    const [rightTab, setRightTab] = useState<
        'inspector' | 'page' | 'seo' | 'domain'
    >('inspector');
    const [blockSearch, setBlockSearch] = useState('');
    const [activeCategory, setActiveCategory] = useState<string>('All');
    const [selectedBlockId, setSelectedBlockId] = useState<string | null>(
        blocks[0]?.id ?? null,
    );
    const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>(
        'desktop',
    );
    const [zoomOut, setZoomOut] = useState(false);
    const [previewMode, setPreviewMode] = useState(false);
    const [leftCollapsed, setLeftCollapsed] = useState(false);
    const [rightCollapsed, setRightCollapsed] = useState(false);
    const [copiedBlockStyle, setCopiedBlockStyle] =
        useState<BlockStyleConfig | null>(null);
    const [replayTokens, setReplayTokens] = useState<Record<string, number>>(
        {},
    );
    const [saving, setSaving] = useState(false);
    const [toast, setToast] = useState<string | null>(null);

    // HTML5 Drag & Drop state (supports dragging presets, canvas blocks, and layer rows)
    const [draggingPreset, setDraggingPreset] =
        useState<ReadyBlockPreset | null>(null);
    const [draggingBlockId, setDraggingBlockId] = useState<string | null>(null);
    const [dropIndex, setDropIndex] = useState<number | null>(null);

    const commitBlocks = (next: PageBlock[]) => {
        setPast((p) => [...p.slice(-24), blocks]);
        setFuture([]);
        setBlocks(next);
        setIsDirty(true);
    };

    const handleUndo = () => {
        if (past.length === 0) return;
        const previous = past[past.length - 1];
        setPast((p) => p.slice(0, -1));
        setFuture((f) => [blocks, ...f]);
        setBlocks(previous);
        setIsDirty(true);
    };

    const handleRedo = () => {
        if (future.length === 0) return;
        const next = future[0];
        setFuture((f) => f.slice(1));
        setPast((p) => [...p, blocks]);
        setBlocks(next);
        setIsDirty(true);
    };

    useEffect(() => {
        if (!isDirty) return;
        const onBeforeUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [isDirty]);

    // Keyboard shortcuts: Save, Undo, Redo, Duplicate (Ctrl+D), Delete, Escape
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            const inEditable =
                target?.isContentEditable ||
                target?.tagName === 'INPUT' ||
                target?.tagName === 'TEXTAREA' ||
                target?.tagName === 'SELECT';

            const modalOpen =
                aiModalOpen ||
                insertModalIndex !== null ||
                mediaPickerCallback !== null ||
                Boolean(document.querySelector('[role="dialog"], [aria-modal="true"]'));
            const isModKey = e.ctrlKey || e.metaKey;
            if (modalOpen && !(isModKey && e.key.toLowerCase() === 's')) {
                return;
            }

            if (e.key === 'Escape' && !inEditable) {
                if (previewMode) {
                    setPreviewMode(false);
                } else {
                    setSelectedBlockId(null);
                }
                return;
            }

            if (
                !inEditable &&
                !e.ctrlKey &&
                !e.metaKey &&
                (e.key === 'Delete' || e.key === 'Backspace') &&
                selectedBlockId
            ) {
                e.preventDefault();
                deleteBlock(selectedBlockId);
                return;
            }

            const isMod = e.ctrlKey || e.metaKey;
            if (!isMod) return;

            if (e.key.toLowerCase() === 's') {
                e.preventDefault();
                void triggerSave();
            } else if (!inEditable && e.key.toLowerCase() === 'z' && !e.shiftKey) {
                e.preventDefault();
                handleUndo();
            } else if (
                !inEditable &&
                (e.key.toLowerCase() === 'y' ||
                    (e.key.toLowerCase() === 'z' && e.shiftKey))
            ) {
                e.preventDefault();
                handleRedo();
            } else if (!inEditable && e.key.toLowerCase() === 'd') {
                const blk = blocks.find((b) => b.id === selectedBlockId);
                if (blk) {
                    e.preventDefault();
                    duplicateBlock(blk);
                }
            }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    });

    const selectedBlock = useMemo(
        () => blocks.find((b) => b.id === selectedBlockId) ?? null,
        [blocks, selectedBlockId],
    );

    const filteredCatalog = useMemo(() => {
        const q = blockSearch.trim().toLowerCase();
        return READY_BLOCK_CATALOG.filter((preset) => {
            if (activeCategory !== 'All' && preset.category !== activeCategory) {
                return false;
            }
            if (!q) return true;
            return (
                preset.name.toLowerCase().includes(q) ||
                preset.description.toLowerCase().includes(q) ||
                preset.category.toLowerCase().includes(q)
            );
        });
    }, [blockSearch, activeCategory]);

    const insertPresetAt = (preset: ReadyBlockPreset, index?: number) => {
        const fresh = instantiatePreset(preset);
        const targetIdx =
            index !== undefined && index >= 0 && index <= blocks.length
                ? index
                : blocks.length;
        const next = [...blocks];
        next.splice(targetIdx, 0, fresh);
        commitBlocks(next);
        setSelectedBlockId(fresh.id);
    };

    const moveBlock = (fromIdx: number, toIdx: number) => {
        if (
            fromIdx === toIdx ||
            fromIdx < 0 ||
            toIdx < 0 ||
            fromIdx >= blocks.length ||
            toIdx >= blocks.length
        ) {
            return;
        }
        const next = [...blocks];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        commitBlocks(next);
    };

    const handleDropAt = (targetIndex: number) => {
        if (draggingPreset) {
            insertPresetAt(draggingPreset, targetIndex);
        } else if (draggingBlockId) {
            const fromIdx = blocks.findIndex((b) => b.id === draggingBlockId);
            if (fromIdx >= 0) {
                const next = [...blocks];
                const [moved] = next.splice(fromIdx, 1);
                const adjusted =
                    fromIdx < targetIndex ? targetIndex - 1 : targetIndex;
                next.splice(Math.max(0, adjusted), 0, moved);
                commitBlocks(next);
            }
        }
        setDraggingPreset(null);
        setDraggingBlockId(null);
        setDropIndex(null);
    };

    const duplicateBlock = (block: PageBlock) => {
        const idx = blocks.findIndex((b) => b.id === block.id);
        const clone: PageBlock = {
            ...JSON.parse(JSON.stringify(block)),
            id: makeBlockId(block.type),
        };
        const next = [...blocks];
        next.splice(idx + 1, 0, clone);
        commitBlocks(next);
        setSelectedBlockId(clone.id);
    };

    const deleteBlock = (id: string) => {
        const next = blocks.filter((b) => b.id !== id);
        commitBlocks(next);
        if (selectedBlockId === id) {
            setSelectedBlockId(next[0]?.id ?? null);
        }
    };

    const toggleBlockVisible = (id: string) => {
        commitBlocks(
            blocks.map((b) =>
                b.id === id ? { ...b, visible: b.visible === false } : b,
            ),
        );
    };

    const updateSelectedBlock = (patch: Partial<PageBlock>) => {
        if (!selectedBlock) return;
        commitBlocks(
            blocks.map((b) =>
                b.id === selectedBlock.id ? { ...b, ...patch } : b,
            ),
        );
    };

    const updateBlockPropById = (blockId: string, key: string, value: any) => {
        const now = Date.now();
        const isRapidEdit = now - lastLivePropEditAtRef.current < 700;
        lastLivePropEditAtRef.current = now;

        const next = blocks.map((b) =>
            b.id === blockId
                ? { ...b, props: { ...b.props, [key]: value } }
                : b,
        );

        if (isRapidEdit) {
            setBlocks(next);
            setIsDirty(true);
        } else {
            commitBlocks(next);
        }
    };

    const updateSelectedProp = (key: string, value: any) => {
        if (!selectedBlock) return;
        updateBlockPropById(selectedBlock.id, key, value);
    };

    const updateSelectedStyle = (stylePatch: Partial<BlockStyleConfig>) => {
        if (!selectedBlock) return;
        commitBlocks(
            blocks.map((b) =>
                b.id === selectedBlock.id
                    ? { ...b, style: { ...(b.style ?? {}), ...stylePatch } }
                    : b,
            ),
        );
    };

    const resetSelectedStyle = () => {
        if (!selectedBlock) return;
        commitBlocks(
            blocks.map((b) =>
                b.id === selectedBlock.id ? { ...b, style: {} } : b,
            ),
        );
    };

    const replaySelectedAnimation = () => {
        if (!selectedBlock) return;
        setReplayTokens((prev) => ({
            ...prev,
            [selectedBlock.id]: (prev[selectedBlock.id] ?? 0) + 1,
        }));
    };

    const applyStarterTemplate = (templateKey: string) => {
        const tpl = STARTER_PAGE_TEMPLATES.find((t) => t.key === templateKey);
        if (!tpl) return;
        if (
            blocks.length > 0 &&
            !confirm(
                `Replace current blocks with the "${tpl.name}" template? (You can Undo anytime.)`,
            )
        ) {
            return;
        }
        const built = tpl.buildBlocks(title || 'ModrixCRM');
        commitBlocks(built);
        setTheme((prev) => ({ ...prev, primaryColor: tpl.accent, ...(tpl.theme ?? {}) }));
        setSelectedBlockId(built[0]?.id ?? null);
    };

    const exportJsonLayout = () => {
        const blob = new Blob(
            [JSON.stringify({ title, theme, seo, blocks }, null, 2)],
            { type: 'application/json' },
        );
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${slug || 'page'}-layout.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const importJsonLayout = (file: File) => {
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = JSON.parse(String(reader.result || '{}'));
                if (Array.isArray(parsed.blocks)) {
                    commitBlocks(parsed.blocks);
                    if (parsed.theme && typeof parsed.theme === 'object') {
                        setTheme((prev) => ({ ...prev, ...parsed.theme }));
                    }
                    if (parsed.seo && typeof parsed.seo === 'object') {
                        setSeo((prev) => ({ ...prev, ...parsed.seo }));
                    }
                    setToast('Layout JSON imported!');
                    setTimeout(() => setToast(null), 2400);
                }
            } catch {
                alert('Invalid Page Builder JSON file.');
            }
        };
        reader.readAsText(file);
    };

    const persistSavedBlocks = (next: SavedUserBlock[]) => {
        setSavedBlocks(next);
        try {
            window.localStorage.setItem(
                SAVED_BLOCKS_STORAGE_KEY,
                JSON.stringify(next),
            );
        } catch {
            // ignore storage quota errors
        }
    };

    const saveBlockToUserLibrary = (blk: PageBlock) => {
        const defaultName =
            blk.props?.headline ||
            blk.props?.brand ||
            `Custom ${blk.type.replace('_', ' ')}`;
        const name = window.prompt(
            'Save this customized section to My Saved Blocks as:',
            String(defaultName).slice(0, 48),
        );
        if (!name || !name.trim()) return;
        const entry: SavedUserBlock = {
            savedId: `saved_${Date.now()}`,
            name: name.trim(),
            block: JSON.parse(JSON.stringify(blk)),
        };
        persistSavedBlocks([entry, ...savedBlocks.slice(0, 29)]);
        setToast('Saved to My Blocks!');
        setTimeout(() => setToast(null), 2000);
    };

    const insertSavedUserBlock = (entry: SavedUserBlock, index?: number) => {
        const clone: PageBlock = {
            ...JSON.parse(JSON.stringify(entry.block)),
            id: makeBlockId(entry.block.type),
        };
        const targetIdx =
            index !== undefined && index >= 0 && index <= blocks.length
                ? index
                : blocks.length;
        const next = [...blocks];
        next.splice(targetIdx, 0, clone);
        commitBlocks(next);
        setSelectedBlockId(clone.id);
    };

    const openMediaPicker = (onPick: (url: string) => void) => {
        setMediaPickerCallback(() => onPick);
        setMediaLoading(true);
        axios
            .get<{
                uploaded: MediaLibraryAsset[];
                workspace: MediaLibraryAsset[];
            }>('/website-pages/media-library')
            .then((res) => {
                setMediaUploaded(res.data.uploaded || []);
                setMediaWorkspace(res.data.workspace || []);
            })
            .catch(() => {
                // keep existing lists
            })
            .finally(() => setMediaLoading(false));
    };

    const handlePickMediaAsset = async (asset: MediaLibraryAsset) => {
        if (!mediaPickerCallback) return;
        if (asset.url) {
            mediaPickerCallback(asset.url);
            setMediaPickerCallback(null);
            return;
        }
        if (asset.source === 'workspace_library') {
            setMediaLoading(true);
            try {
                const res = await axios.post<{ url: string }>(
                    `/website-pages/import-media/${asset.id}`,
                );
                if (res.data?.url) {
                    mediaPickerCallback(res.data.url);
                    setMediaPickerCallback(null);
                }
            } finally {
                setMediaLoading(false);
            }
        }
    };

    const handleUploadInsideMediaModal = async (file: File) => {
        setMediaUploading(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            const res = await axios.post<{ url: string; name?: string }>(
                '/website-pages/upload-media',
                fd,
            );
            if (res.data?.url) {
                const created: MediaLibraryAsset = {
                    id: `up_${Date.now()}`,
                    name: res.data.name || file.name,
                    url: res.data.url,
                    source: 'uploaded',
                };
                setMediaUploaded((prev) => [created, ...prev]);
                if (mediaPickerCallback) {
                    mediaPickerCallback(res.data.url);
                    setMediaPickerCallback(null);
                }
            }
        } finally {
            setMediaUploading(false);
        }
    };

    const handleGenerateFullPageWithAi = async (e: React.FormEvent) => {
        e.preventDefault();
        setAiGenerating(true);
        try {
            const res = await axios.post<{
                title?: string;
                seo?: PageSeo;
                theme?: Partial<PageTheme>;
                blocks: PageBlock[];
                source?: string;
            }>('/website-pages/ai-generate', {
                mode: 'full_page',
                industry: aiIndustry,
                goal: aiGoal,
                tone: aiTone,
                brand_name: aiBrand.trim() || title || 'ModrixCRM',
                prompt: aiPrompt.trim(),
            });
            if (Array.isArray(res.data?.blocks) && res.data.blocks.length > 0) {
                commitBlocks(res.data.blocks);
                if (res.data.theme) {
                    setTheme((prev) => ({ ...prev, ...res.data.theme }));
                }
                if (res.data.seo) {
                    setSeo((prev) => ({ ...prev, ...res.data.seo }));
                }
                setSelectedBlockId(res.data.blocks[0]?.id ?? null);
                setAiModalOpen(false);
                setToast(
                    res.data.source === 'ai'
                        ? 'AI Page Generated!'
                        : 'Smart Page Blueprint Generated!',
                );
                setTimeout(() => setToast(null), 2800);
            } else {
                setSaveError('AI returned an empty page. Try a more specific prompt.');
            }
        } catch (err: unknown) {
            const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
            setSaveError(msg || 'AI page generation failed. Please try again.');
        } finally {
            setAiGenerating(false);
        }
    };

    const triggerSave = async (overrideStatus?: 'draft' | 'published') => {
        if (saving) return;
        const previousStatus = status;
        const nextStatus = overrideStatus ?? status;
        setSaving(true);
        setSaveError(null);
        try {
            const saved = await onSave({
                title,
                slug,
                page_type: pageType,
                status: nextStatus,
                blocks,
                theme,
                seo,
                lead_form_id: leadFormId ? Number(leadFormId) : null,
                assign_to_id: assignToId ? Number(assignToId) : null,
                create_deal_on_submit: createDealOnSubmit,
            });
            setStatus(nextStatus);
            if (saved && typeof saved === 'object' && saved.slug && saved.slug !== slug) {
                setSlug(saved.slug);
                settingsMountedRef.current = false; // slug sync is not a user edit
            }
            setIsDirty(false);
            setToast(
                nextStatus === 'published' ? 'Published live!' : 'Saved!',
            );
            setTimeout(() => setToast(null), 2600);
        } catch (err: unknown) {
            setStatus(previousStatus);
            const data = (err as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } })
                ?.response?.data;
            const firstFieldError = data?.errors ? Object.values(data.errors)[0]?.[0] : undefined;
            setSaveError(
                firstFieldError ||
                    data?.message ||
                    'Could not save the page. Check your connection and try again.',
            );
        } finally {
            setSaving(false);
        }
    };

    // Custom Domain actions
    const handleConnectDomain = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!domainDraft.trim()) return;
        setDomainBusy(true);
        setDomainMsg(null);
        try {
            const res = await axios.post<{
                page: WebsitePageRecord;
                message: string;
            }>(`/website-pages/${initialPage.id}/domain`, {
                custom_domain: domainDraft.trim(),
            });
            const pg = res.data.page;
            setCustomDomain(pg.custom_domain ?? '');
            setDomainDraft(pg.custom_domain ?? '');
            setDomainStatus(pg.domain_status ?? 'pending_dns');
            setCnameTarget(pg.domain_cname_target ?? 'cname.modrixcrm.io');
            setTxtToken(pg.domain_txt_token ?? '');
            setDomainMsg({ ok: true, text: res.data.message });
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const errs = err.response?.data?.errors as
                    | Record<string, string[]>
                    | undefined;
                const first = errs ? Object.values(errs).flat()[0] : undefined;
                setDomainMsg({
                    ok: false,
                    text:
                        first ||
                        err.response?.data?.message ||
                        'Failed to connect domain.',
                });
            } else {
                setDomainMsg({ ok: false, text: 'Failed to connect domain.' });
            }
        } finally {
            setDomainBusy(false);
        }
    };

    const handleVerifyDomain = async () => {
        setDomainBusy(true);
        setDomainMsg(null);
        try {
            const res = await axios.post<{
                verified: boolean;
                page: WebsitePageRecord;
                message: string;
            }>(`/website-pages/${initialPage.id}/domain/verify`, {
                confirm_dns: confirmDns,
            });
            setDomainStatus(res.data.page.domain_status ?? 'active');
            setDomainMsg({ ok: true, text: res.data.message });
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setDomainMsg({
                    ok: false,
                    text:
                        err.response?.data?.message ||
                        'DNS verification pending.',
                });
            }
        } finally {
            setDomainBusy(false);
        }
    };

    const handleDisconnectDomain = async () => {
        if (!confirm(`Disconnect custom domain "${customDomain}"?`)) return;
        setDomainBusy(true);
        setDomainMsg(null);
        try {
            const res = await axios.delete<{ message: string }>(
                `/website-pages/${initialPage.id}/domain`,
            );
            setCustomDomain('');
            setDomainDraft('');
            setDomainStatus(null);
            setTxtToken('');
            setDomainMsg({ ok: true, text: res.data.message });
        } finally {
            setDomainBusy(false);
        }
    };

    const copyText = (key: string, val: string) => {
        navigator.clipboard?.writeText(val);
        setCopiedDnsKey(key);
        setTimeout(() => setCopiedDnsKey(null), 1600);
    };

    const resolvedPublicHref =
        customDomain && domainStatus === 'active'
            ? `https://${customDomain}`
            : publicUrl || (isPlatformMode ? '/' : `/p/${slug}`);

    const displayAddressUrl =
        customDomain && domainStatus === 'active'
            ? `https://${customDomain}`
            : typeof window !== 'undefined'
              ? `${window.location.origin}${isPlatformMode ? '/' : `/p/${slug}`}`
              : resolvedPublicHref;

    const isDraggingAny = Boolean(draggingPreset || draggingBlockId);

    return (
        <div
            className={`flex flex-col rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-xs ${
                isPlatformMode
                    ? 'lg:h-[calc(100vh-110px)] lg:min-h-[640px] lg:overflow-hidden'
                    : 'lg:h-[calc(100vh-148px)] lg:min-h-[600px] lg:overflow-hidden'
            }`}
        >
            {/* Top Builder Control Bar */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                    {backHref && (
                        <Link
                            href={backHref}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Back
                        </Link>
                    )}
                    <input
                        type="text"
                        value={title}
                        onChange={(e) => {
                            setTitle(e.target.value);
                            setIsDirty(true);
                        }}
                        className="w-44 rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-bold text-[var(--crm-text)] hover:border-[var(--crm-border)] focus:border-[var(--crm-accent)] focus:bg-[var(--crm-surface)] focus:outline-none sm:w-60"
                        placeholder="Page title..."
                    />
                    <span
                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            status === 'published'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                        }`}
                    >
                        {status === 'published' ? 'Published' : 'Draft'}
                    </span>
                    {isDirty && (
                        <span className="hidden rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300 sm:inline-block">
                            Unsaved edits
                        </span>
                    )}
                    {!isPlatformMode && customDomain && (
                        <button
                            type="button"
                            onClick={() => {
                                setRightTab('domain');
                                setRightCollapsed(false);
                            }}
                            className={`hidden items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold sm:inline-flex ${
                                domainStatus === 'active'
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            }`}
                        >
                            <Globe className="h-3 w-3" />
                            {customDomain}
                        </button>
                    )}
                </div>

                {/* Center Viewport, Sidebars & Undo/Redo Controls */}
                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => setLeftCollapsed((v) => !v)}
                        disabled={previewMode}
                        className={`rounded-lg border p-1.5 transition disabled:opacity-35 ${
                            !leftCollapsed && !previewMode
                                ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/10 text-[var(--crm-accent)]'
                                : 'border-[var(--crm-border)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                        }`}
                        title={
                            leftCollapsed
                                ? 'Expand Blocks Sidebar'
                                : 'Collapse Blocks Sidebar'
                        }
                    >
                        {leftCollapsed ? (
                            <PanelLeftOpen className="h-3.5 w-3.5" />
                        ) : (
                            <PanelLeftClose className="h-3.5 w-3.5" />
                        )}
                    </button>

                    <button
                        type="button"
                        disabled={past.length === 0}
                        onClick={handleUndo}
                        className="rounded-lg border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] disabled:opacity-35"
                        title="Undo (Ctrl+Z)"
                    >
                        <Undo2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        disabled={future.length === 0}
                        onClick={handleRedo}
                        className="rounded-lg border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] disabled:opacity-35"
                        title="Redo (Ctrl+Y)"
                    >
                        <Redo2 className="h-3.5 w-3.5" />
                    </button>

                    <div className="mx-0.5 flex items-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-0.5">
                        {(
                            [
                                ['desktop', Monitor, 'Desktop (100%)'],
                                ['tablet', Tablet, 'Tablet (768px)'],
                                ['mobile', Smartphone, 'Mobile (390px)'],
                            ] as const
                        ).map(([vp, Icon, label]) => (
                            <button
                                key={vp}
                                type="button"
                                onClick={() => setViewport(vp)}
                                className={`rounded-md p-1.5 transition ${
                                    viewport === vp
                                        ? 'bg-[var(--crm-surface)] text-[var(--crm-accent)] shadow-xs'
                                        : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                }`}
                                title={label}
                            >
                                <Icon className="h-3.5 w-3.5" />
                            </button>
                        ))}
                    </div>

                    <button
                        type="button"
                        onClick={() => setZoomOut((v) => !v)}
                        className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                            zoomOut
                                ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/10 text-[var(--crm-accent)]'
                                : 'border-[var(--crm-border)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]'
                        }`}
                        title="Toggle 85% overview zoom"
                    >
                        <ZoomIn className="inline h-3.5 w-3.5" />{' '}
                        {zoomOut ? '85%' : '100%'}
                    </button>

                    <button
                        type="button"
                        onClick={() => setPreviewMode((v) => !v)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                            previewMode
                                ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/10 text-[var(--crm-accent)]'
                                : 'border-[var(--crm-border-strong)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                        }`}
                    >
                        <Eye className="h-3.5 w-3.5" />
                        {previewMode ? 'Exit Preview' : 'Preview'}
                    </button>

                    <button
                        type="button"
                        onClick={() => setRightCollapsed((v) => !v)}
                        disabled={previewMode}
                        className={`rounded-lg border p-1.5 transition disabled:opacity-35 ${
                            !rightCollapsed && !previewMode
                                ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/10 text-[var(--crm-accent)]'
                                : 'border-[var(--crm-border)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                        }`}
                        title={
                            rightCollapsed
                                ? 'Expand Settings Sidebar'
                                : 'Collapse Settings Sidebar'
                        }
                    >
                        {rightCollapsed ? (
                            <PanelRightOpen className="h-3.5 w-3.5" />
                        ) : (
                            <PanelRightClose className="h-3.5 w-3.5" />
                        )}
                    </button>
                </div>

                {/* Right Save, AI, Import/Export, Domain & Publish Buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
                    {saveError && (
                        <span
                            role="alert"
                            className="inline-flex max-w-[320px] items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                        >
                            <span className="truncate" title={saveError}>{saveError}</span>
                            <button
                                type="button"
                                onClick={() => setSaveError(null)}
                                className="shrink-0 rounded px-1 hover:bg-rose-100 dark:hover:bg-rose-500/20"
                                aria-label="Dismiss error"
                            >
                                ×
                            </button>
                        </span>
                    )}
                    {toast && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {toast}
                        </span>
                    )}
                    <button
                        type="button"
                        onClick={() => setAiModalOpen(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50/70 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300"
                        title="Generate a complete multi-section page with AI"
                    >
                        <Wand2 className="h-3.5 w-3.5" />
                        AI Page
                    </button>
                    {!isPlatformMode && (
                        <button
                            type="button"
                            onClick={() => {
                                setRightTab('domain');
                                setRightCollapsed(false);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1.5 text-xs font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            title="Connect own custom domain"
                        >
                            <Globe className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                            Domain
                        </button>
                    )}
                    <input
                        ref={jsonImportInputRef}
                        type="file"
                        accept=".json,application/json"
                        className="hidden"
                        onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) importJsonLayout(f);
                            e.target.value = '';
                        }}
                    />
                    <button
                        type="button"
                        onClick={() => jsonImportInputRef.current?.click()}
                        className="rounded-lg border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                        title="Import page layout JSON"
                    >
                        <Upload className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={exportJsonLayout}
                        className="rounded-lg border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                        title="Export page layout JSON"
                    >
                        <Download className="h-3.5 w-3.5" />
                    </button>
                    <a
                        href={resolvedPublicHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] px-2.5 py-1.5 text-xs font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        title="Open live/preview URL"
                    >
                        <ExternalLink className="h-3.5 w-3.5" />
                        View URL
                    </a>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={() => triggerSave()}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                    >
                        <Save className="h-3.5 w-3.5" />
                        {saving ? 'Saving...' : 'Save'}
                    </button>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={() => triggerSave('published')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                    >
                        <Sparkles className="h-3.5 w-3.5" />
                        Publish Live
                    </button>
                </div>
            </div>

            {/* Main 3-Column Builder Workspace */}
            <div className="flex min-h-0 flex-1 flex-col lg:flex-row lg:overflow-hidden">
                {/* LEFT SIDEBAR: Ready Design Blocks, Layers & Starter Templates */}
                {!previewMode &&
                    (leftCollapsed ? (
                        <aside className="flex items-center justify-between gap-2 border-b border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-2 lg:h-full lg:w-11 lg:shrink-0 lg:flex-col lg:justify-start lg:border-b-0 lg:border-r lg:px-1.5 lg:py-3">
                            <button
                                type="button"
                                onClick={() => setLeftCollapsed(false)}
                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-accent)]"
                                title="Expand Blocks & Layers Sidebar"
                            >
                                <PanelLeftOpen className="h-4 w-4" />
                            </button>
                            <div className="flex items-center gap-1.5 lg:mt-2 lg:flex-col">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setLeftTab('blocks');
                                        setLeftCollapsed(false);
                                    }}
                                    className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                    title="Ready Blocks"
                                >
                                    <Plus className="h-4 w-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setLeftTab('layers');
                                        setLeftCollapsed(false);
                                    }}
                                    className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                    title={`Layers (${blocks.length})`}
                                >
                                    <Layers className="h-4 w-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setLeftTab('templates');
                                        setLeftCollapsed(false);
                                    }}
                                    className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                    title="Starter Templates"
                                >
                                    <Sparkles className="h-4 w-4" />
                                </button>
                            </div>
                        </aside>
                    ) : (
                        <aside className="flex max-h-[420px] min-h-0 flex-col border-b border-[var(--crm-border)] bg-[var(--crm-surface)] lg:h-full lg:max-h-none lg:w-[290px] lg:shrink-0 lg:border-b-0 lg:border-r xl:w-[310px]">
                            <div className="flex shrink-0 items-center gap-1 border-b border-[var(--crm-border)] p-1.5 text-xs font-semibold">
                                <div className="grid flex-1 grid-cols-3 gap-0.5">
                                    {(
                                        [
                                            ['blocks', 'Ready Blocks'],
                                            ['layers', `Layers (${blocks.length})`],
                                            ['templates', 'Templates'],
                                        ] as const
                                    ).map(([id, label]) => (
                                        <button
                                            key={id}
                                            type="button"
                                            onClick={() => setLeftTab(id)}
                                            className={`truncate rounded-md px-1.5 py-1.5 transition ${
                                                leftTab === id
                                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setLeftCollapsed(true)}
                                    className="shrink-0 rounded-md p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                    title="Collapse Left Sidebar"
                                >
                                    <PanelLeftClose className="h-3.5 w-3.5" />
                                </button>
                            </div>

                            {leftTab === 'blocks' && (
                                <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-3">
                                    <div className="relative mb-2.5 shrink-0">
                                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                        <input
                                            type="text"
                                            value={blockSearch}
                                            onChange={(e) =>
                                                setBlockSearch(e.target.value)
                                            }
                                            placeholder="Search ready design blocks..."
                                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-2.5 text-xs text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                                        />
                                    </div>

                                    <div className="mb-2.5 flex flex-wrap gap-1">
                                        {CATEGORIES.map((cat) => (
                                            <button
                                                key={cat}
                                                type="button"
                                                onClick={() =>
                                                    setActiveCategory(cat)
                                                }
                                                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold transition ${
                                                    activeCategory === cat
                                                        ? 'bg-[var(--crm-accent)] text-white'
                                                        : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                                }`}
                                            >
                                                {cat}
                                            </button>
                                        ))}
                                    </div>

                                    <p className="mb-2 shrink-0 text-[11px] text-[var(--crm-text-muted)]">
                                        Drag &amp; drop onto canvas or click{' '}
                                        <strong>+ Add</strong>:
                                    </p>

                                    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                                        {savedBlocks.length > 0 &&
                                            activeCategory === 'All' &&
                                            !blockSearch.trim() && (
                                                <div className="mb-3 space-y-1.5 rounded-xl border border-indigo-200 bg-indigo-50/40 p-2.5 dark:border-indigo-500/30 dark:bg-indigo-500/10">
                                                    <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                                                        <span>
                                                            My Saved Blocks ({savedBlocks.length})
                                                        </span>
                                                    </div>
                                                    {savedBlocks.map((sb) => (
                                                        <div
                                                            key={sb.savedId}
                                                            className="flex items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs"
                                                        >
                                                            <div className="min-w-0">
                                                                <div className="truncate font-semibold text-[var(--crm-text)]">
                                                                    {sb.name}
                                                                </div>
                                                                <div className="text-[10px] text-[var(--crm-text-muted)]">
                                                                    {sb.block.type.replace(
                                                                        '_',
                                                                        ' ',
                                                                    )}
                                                                </div>
                                                            </div>
                                                            <div className="flex shrink-0 items-center gap-1">
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        insertSavedUserBlock(
                                                                            sb,
                                                                        )
                                                                    }
                                                                    className="rounded bg-[var(--crm-primary)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--crm-primary-fg)]"
                                                                >
                                                                    + Add
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        persistSavedBlocks(
                                                                            savedBlocks.filter(
                                                                                (
                                                                                    x,
                                                                                ) =>
                                                                                    x.savedId !==
                                                                                    sb.savedId,
                                                                            ),
                                                                        )
                                                                    }
                                                                    className="rounded p-1 text-rose-600 hover:bg-rose-500/10"
                                                                    title="Delete saved block"
                                                                >
                                                                    <Trash2 className="h-3 w-3" />
                                                                </button>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                        {filteredCatalog.map((preset) => (
                                            <div
                                                key={preset.presetId}
                                                draggable
                                                onDragStart={(e) => {
                                                    e.dataTransfer.effectAllowed =
                                                        'copy';
                                                    e.dataTransfer.setData(
                                                        'text/plain',
                                                        preset.presetId,
                                                    );
                                                    setDraggingPreset(preset);
                                                    setDraggingBlockId(null);
                                                }}
                                                onDragEnd={() => {
                                                    setDraggingPreset(null);
                                                    setDropIndex(null);
                                                }}
                                                className="group cursor-grab rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-2.5 transition hover:border-[var(--crm-accent)] hover:shadow-xs active:cursor-grabbing"
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--crm-text)]">
                                                            <GripVertical className="h-3.5 w-3.5 shrink-0 text-[var(--crm-text-muted)] group-hover:text-[var(--crm-accent)]" />
                                                            <span className="truncate">
                                                                {preset.name}
                                                            </span>
                                                        </div>
                                                        <span className="ml-5 mt-0.5 inline-block rounded bg-[var(--crm-surface)] px-1.5 py-0.2 text-[9.5px] font-semibold text-[var(--crm-text-muted)]">
                                                            {preset.category}
                                                        </span>
                                                        <p className="mt-1 pl-5 text-[11px] leading-snug text-[var(--crm-text-muted)]">
                                                            {preset.description}
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            insertPresetAt(
                                                                preset,
                                                            )
                                                        }
                                                        className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--crm-accent)] shadow-2xs ring-1 ring-[var(--crm-border-strong)] hover:bg-[var(--crm-accent)] hover:text-white"
                                                    >
                                                        <Plus className="h-3 w-3" />
                                                        Add
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {leftTab === 'layers' && (
                                <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
                                    <p className="mb-1 text-[11px] text-[var(--crm-text-muted)]">
                                        Drag layers to reorder or click to inspect:
                                    </p>
                                    {blocks.map((blk, idx) => (
                                        <div
                                            key={blk.id}
                                            draggable
                                            onDragStart={() => {
                                                setDraggingBlockId(blk.id);
                                                setDraggingPreset(null);
                                            }}
                                            onDragOver={(e) => {
                                                e.preventDefault();
                                                setDropIndex(idx);
                                            }}
                                            onDrop={(e) => {
                                                e.preventDefault();
                                                handleDropAt(idx);
                                            }}
                                            onDragEnd={() => {
                                                setDraggingBlockId(null);
                                                setDropIndex(null);
                                            }}
                                            onClick={() => {
                                                setSelectedBlockId(blk.id);
                                                setRightTab('inspector');
                                            }}
                                            className={`flex cursor-grab items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                                                selectedBlockId === blk.id
                                                    ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/10 font-semibold text-[var(--crm-accent)]'
                                                    : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 text-[var(--crm-text)]'
                                            }`}
                                        >
                                            <span className="flex min-w-0 items-center gap-1.5 truncate">
                                                <GripVertical className="h-3.5 w-3.5 shrink-0 opacity-60" />
                                                <span className="truncate">
                                                    {idx + 1}.{' '}
                                                    {blk.props?.headline ||
                                                        blk.props?.brand ||
                                                        blk.type.replace(
                                                            '_',
                                                            ' ',
                                                        )}
                                                </span>
                                            </span>
                                            <div className="flex shrink-0 items-center gap-0.5">
                                                <button
                                                    type="button"
                                                    disabled={idx === 0}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        moveBlock(idx, idx - 1);
                                                    }}
                                                    className="rounded p-0.5 hover:bg-black/5 disabled:opacity-30"
                                                >
                                                    <ArrowUp className="h-3 w-3" />
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={
                                                        idx ===
                                                        blocks.length - 1
                                                    }
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        moveBlock(idx, idx + 1);
                                                    }}
                                                    className="rounded p-0.5 hover:bg-black/5 disabled:opacity-30"
                                                >
                                                    <ArrowDown className="h-3 w-3" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        duplicateBlock(blk);
                                                    }}
                                                    className="rounded p-0.5 hover:bg-black/5"
                                                    title="Duplicate"
                                                >
                                                    <Copy className="h-3 w-3" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        toggleBlockVisible(
                                                            blk.id,
                                                        );
                                                    }}
                                                    className="rounded p-0.5 hover:bg-black/5"
                                                    title="Toggle Visibility"
                                                >
                                                    {blk.visible === false ? (
                                                        <EyeOff className="h-3 w-3 opacity-50" />
                                                    ) : (
                                                        <Eye className="h-3 w-3" />
                                                    )}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        deleteBlock(blk.id);
                                                    }}
                                                    className="rounded p-0.5 text-rose-600 hover:bg-rose-500/10"
                                                    title="Delete"
                                                >
                                                    <Trash2 className="h-3 w-3" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {leftTab === 'templates' && (
                                <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
                                    <p className="text-[11px] text-[var(--crm-text-muted)]">
                                        Load a complete pre-designed page layout in one click:
                                    </p>
                                    {STARTER_PAGE_TEMPLATES.map((tpl) => (
                                        <div
                                            key={tpl.key}
                                            className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-xs font-bold text-[var(--crm-text)]">
                                                    {tpl.name}
                                                </span>
                                                <span
                                                    className="h-3 w-3 rounded-full"
                                                    style={{
                                                        backgroundColor:
                                                            tpl.accent,
                                                    }}
                                                />
                                            </div>
                                            <p className="mt-1 text-[11px] text-[var(--crm-text-muted)]">
                                                {tpl.description}
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    applyStarterTemplate(
                                                        tpl.key,
                                                    )
                                                }
                                                className="mt-2.5 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 text-xs font-semibold text-[var(--crm-text)] hover:border-[var(--crm-accent)] hover:text-[var(--crm-accent)]"
                                            >
                                                Load Template
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </aside>
                    ))}

                {/* CENTER INTERACTIVE DRAG-AND-DROP & LIVE INLINE EDITING CANVAS */}
                <div
                    ref={canvasScrollRef}
                    onClickCapture={(e) => {
                        const anchor = (e.target as HTMLElement | null)?.closest(
                            'a[href^="#"]',
                        ) as HTMLAnchorElement | null;
                        if (!anchor) return;
                        const href = anchor.getAttribute('href') || '';
                        if (href.length > 1 && canvasScrollRef.current) {
                            e.preventDefault();
                            const targetEl = queryCanvas(
                                canvasScrollRef.current,
                                href,
                            );
                            targetEl?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'start',
                            });
                        }
                    }}
                    className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-slate-200/75 p-4 dark:bg-slate-900/70"
                >
                    <div
                        data-pb-live-canvas="1"
                        className={`mx-auto overflow-hidden rounded-xl border border-slate-300 antialiased shadow-xl transition-all ${
                            viewport === 'mobile'
                                ? 'max-w-[390px]'
                                : viewport === 'tablet'
                                  ? 'max-w-[768px]'
                                  : 'w-full'
                        }`}
                        style={{
                            backgroundColor:
                                theme.backgroundColor || '#FFFFFF',
                            color: theme.textColor || '#0F172A',
                            ...(zoomOut
                                ? {
                                      transform: 'scale(0.85)',
                                      transformOrigin: 'top center',
                                  }
                                : {}),
                        }}
                    >
                        {/* Simulated Browser Chrome Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100 px-3.5 py-2 text-xs text-slate-600">
                            <div className="flex items-center gap-1.5">
                                <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                            </div>
                            <div className="flex min-w-0 flex-1 items-center justify-center">
                                <div className="flex max-w-md items-center gap-1.5 truncate rounded-md border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-600 shadow-2xs">
                                    <Lock className="h-3 w-3 shrink-0 text-emerald-600" />
                                    <span className="truncate">
                                        {displayAddressUrl}
                                    </span>
                                </div>
                            </div>
                            {!previewMode && (
                                <span className="hidden items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[10.5px] font-semibold text-blue-700 sm:inline-flex">
                                    <PencilLine className="h-3 w-3" />
                                    Click any text to edit inline
                                </span>
                            )}
                        </div>

                        <CanvasFrame
                            enabled={viewport !== 'desktop'}
                            backgroundColor={theme.backgroundColor || '#FFFFFF'}
                            textColor={theme.textColor || '#0F172A'}
                            title={`${viewport === 'mobile' ? 'Mobile' : 'Tablet'} preview`}
                        >
                            {/* Optional Top Announcement Bar Preview */}
                            {theme.announcementEnabled &&
                                theme.announcementText && (
                                    <div
                                        className="flex flex-wrap items-center justify-center gap-2 px-4 py-2 text-center text-xs font-semibold text-white"
                                        style={{
                                            backgroundColor:
                                                theme.primaryColor || '#102D84',
                                        }}
                                    >
                                        <span>{theme.announcementText}</span>
                                        {theme.announcementCtaText && (
                                            <a
                                                href={
                                                    theme.announcementCtaHref || '#'
                                                }
                                                onClick={(e) => e.preventDefault()}
                                                className="underline opacity-95 hover:opacity-100"
                                            >
                                                {theme.announcementCtaText} &rarr;
                                            </a>
                                        )}
                                    </div>
                                )}

                            {blocks.length === 0 ? (
                                <div
                                    onDragOver={(e) => {
                                        e.preventDefault();
                                        setDropIndex(0);
                                    }}
                                    onDragLeave={() => setDropIndex(null)}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        handleDropAt(0);
                                    }}
                                    className={`flex min-h-[420px] flex-col items-center justify-center border-2 border-dashed p-10 text-center transition ${
                                        dropIndex === 0
                                            ? 'border-blue-600 bg-blue-50/70'
                                            : 'border-slate-300 bg-slate-50'
                                    }`}
                                >
                                    <Layers className="h-10 w-10 text-slate-400" />
                                    <h3 className="mt-3 text-base font-bold text-slate-800">
                                        Drop Ready Design Blocks Here
                                    </h3>
                                    <p className="mt-1 max-w-sm text-xs text-slate-500">
                                        Drag blocks from the left library onto this canvas, or load a full-page Starter Template.
                                    </p>
                                </div>
                            ) : (
                                blocks.map((blk, idx) => {
                                    if (previewMode && blk.visible === false) {
                                        return null;
                                    }
                                    const isSelected =
                                        !previewMode && selectedBlockId === blk.id;
                                    return (
                                        <React.Fragment key={blk.id}>
                                            {/* Drop Slot + Hover Quick-Insert Pill Before Block */}
                                            {!previewMode && (
                                                <div
                                                    onDragOver={(e) => {
                                                        e.preventDefault();
                                                        setDropIndex(idx);
                                                    }}
                                                    onDragLeave={() =>
                                                        setDropIndex(null)
                                                    }
                                                    onDrop={(e) => {
                                                        e.preventDefault();
                                                        handleDropAt(idx);
                                                    }}
                                                    className={`group/slot relative flex items-center justify-center text-[11px] font-semibold transition-all ${
                                                        dropIndex === idx
                                                            ? 'h-11 border-y-2 border-dashed border-blue-600 bg-blue-500/15 text-blue-700'
                                                            : isDraggingAny
                                                              ? 'h-5 bg-blue-500/5 text-blue-500 hover:h-9 hover:bg-blue-500/15'
                                                              : 'h-0 hover:h-7'
                                                    }`}
                                                >
                                                    {dropIndex === idx ? (
                                                        'Drop here to insert block'
                                                    ) : !isDraggingAny ? (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setInsertModalIndex(
                                                                    idx,
                                                                )
                                                            }
                                                            className="z-20 hidden items-center gap-1 rounded-full border border-blue-300 bg-white px-2.5 py-0.5 text-[10.5px] font-bold text-blue-700 shadow-sm group-hover/slot:inline-flex hover:bg-blue-600 hover:text-white"
                                                        >
                                                            <Plus className="h-3 w-3" />
                                                            Insert Section Here
                                                        </button>
                                                    ) : null}
                                                </div>
                                            )}

                                            <div
                                                onDragOver={(e) => {
                                                    if (
                                                        !previewMode &&
                                                        isDraggingAny
                                                    ) {
                                                        e.preventDefault();
                                                    }
                                                }}
                                                onMouseDownCapture={(e) => {
                                                    if (previewMode) return;
                                                    const onToolbar = (
                                                        e.target as HTMLElement | null
                                                    )?.closest(
                                                        '[data-pb-block-toolbar]',
                                                    );
                                                    if (!onToolbar) {
                                                        activateBlockForEditing(
                                                            blk.id,
                                                        );
                                                    }
                                                }}
                                                onFocusCapture={(e) => {
                                                    if (previewMode) return;
                                                    const onToolbar = (
                                                        e.target as HTMLElement | null
                                                    )?.closest(
                                                        '[data-pb-block-toolbar]',
                                                    );
                                                    if (!onToolbar) {
                                                        activateBlockForEditing(
                                                            blk.id,
                                                        );
                                                    }
                                                }}
                                                onClick={() => {
                                                    activateBlockForEditing(blk.id);
                                                }}
                                                className={`group relative transition ${
                                                    blk.visible === false
                                                        ? 'opacity-40'
                                                        : ''
                                                } ${
                                                    isSelected
                                                        ? 'ring-2 ring-inset ring-blue-600'
                                                        : !previewMode
                                                          ? 'hover:ring-1 hover:ring-inset hover:ring-blue-400'
                                                          : ''
                                                }`}
                                            >
                                                {/* Floating Drag Handle + Action Toolbar */}
                                                {!previewMode && (
                                                    <div
                                                        data-pb-block-toolbar="1"
                                                        onClick={(e) =>
                                                            e.stopPropagation()
                                                        }
                                                        className={`absolute right-3 z-30 flex items-center gap-1 rounded-lg border border-slate-200 bg-white/95 px-2 py-1 text-xs text-slate-700 shadow-md backdrop-blur transition ${
                                                            idx === 0
                                                                ? 'bottom-0 translate-y-1/2'
                                                                : 'top-0 -translate-y-1/2'
                                                        } ${
                                                            isSelected
                                                                ? 'opacity-100'
                                                                : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100'
                                                        }`}
                                                    >
                                                        <span
                                                            draggable
                                                            onDragStart={(e) => {
                                                                e.stopPropagation();
                                                                e.dataTransfer.effectAllowed =
                                                                    'move';
                                                                e.dataTransfer.setData(
                                                                    'text/plain',
                                                                    blk.id,
                                                                );
                                                                setDraggingBlockId(
                                                                    blk.id,
                                                                );
                                                                setDraggingPreset(
                                                                    null,
                                                                );
                                                            }}
                                                            onDragEnd={() => {
                                                                setDraggingBlockId(
                                                                    null,
                                                                );
                                                                setDropIndex(null);
                                                            }}
                                                            className="inline-flex cursor-grab items-center gap-1 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-blue-700 active:cursor-grabbing"
                                                            title="Drag to reorder block"
                                                        >
                                                            <GripVertical className="h-3 w-3" />
                                                            {blk.type.replace(
                                                                '_',
                                                                ' ',
                                                            )}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            disabled={idx === 0}
                                                            onClick={() =>
                                                                moveBlock(
                                                                    idx,
                                                                    idx - 1,
                                                                )
                                                            }
                                                            className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"
                                                            title="Move Up"
                                                        >
                                                            <ArrowUp className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={
                                                                idx ===
                                                                blocks.length - 1
                                                            }
                                                            onClick={() =>
                                                                moveBlock(
                                                                    idx,
                                                                    idx + 1,
                                                                )
                                                            }
                                                            className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"
                                                            title="Move Down"
                                                        >
                                                            <ArrowDown className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setSelectedBlockId(
                                                                    blk.id,
                                                                );
                                                                setRightTab(
                                                                    'inspector',
                                                                );
                                                                setRightCollapsed(
                                                                    false,
                                                                );
                                                            }}
                                                            className="rounded p-1 hover:bg-slate-100"
                                                            title="Open Block Settings"
                                                        >
                                                            <SlidersHorizontal className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                saveBlockToUserLibrary(
                                                                    blk,
                                                                )
                                                            }
                                                            className="rounded p-1 hover:bg-slate-100"
                                                            title="Save Block to My Reusable Library"
                                                        >
                                                            <BookmarkPlus className="h-3.5 w-3.5 text-indigo-600" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                duplicateBlock(blk)
                                                            }
                                                            className="rounded p-1 hover:bg-slate-100"
                                                            title="Duplicate Block (Ctrl+D)"
                                                        >
                                                            <Copy className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                toggleBlockVisible(
                                                                    blk.id,
                                                                )
                                                            }
                                                            className="rounded p-1 hover:bg-slate-100"
                                                            title="Show / Hide"
                                                        >
                                                            {blk.visible ===
                                                            false ? (
                                                                <EyeOff className="h-3.5 w-3.5" />
                                                            ) : (
                                                                <Eye className="h-3.5 w-3.5" />
                                                            )}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                deleteBlock(blk.id)
                                                            }
                                                            className="rounded p-1 text-rose-600 hover:bg-rose-50"
                                                            title="Delete Block"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                )}

                                                <BlockRenderer
                                                    block={blk}
                                                    theme={theme}
                                                    pageSlug={slug}
                                                    leadForms={leadForms}
                                                    pageLeadFormId={
                                                        leadFormId
                                                            ? Number(leadFormId)
                                                            : null
                                                    }
                                                    isBuilder={!previewMode}
                                                    inStudioPreview={previewMode}
                                                    viewport={viewport}
                                                    replayToken={
                                                        replayTokens[blk.id] ?? 0
                                                    }
                                                    onPropChange={
                                                        !previewMode
                                                            ? (k, v) =>
                                                                  updateBlockPropById(
                                                                      blk.id,
                                                                      k,
                                                                      v,
                                                                  )
                                                            : undefined
                                                    }
                                                    onPickImage={
                                                        !previewMode
                                                            ? (apply) =>
                                                                  openMediaPicker(
                                                                      apply,
                                                                  )
                                                            : undefined
                                                    }
                                                />
                                            </div>
                                        </React.Fragment>
                                    );
                                })
                            )}

                            {/* Final Bottom Drop Zone + Quick Add Button */}
                            {!previewMode && blocks.length > 0 && (
                                <div
                                    onDragOver={(e) => {
                                        e.preventDefault();
                                        setDropIndex(blocks.length);
                                    }}
                                    onDragLeave={() => setDropIndex(null)}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        handleDropAt(blocks.length);
                                    }}
                                    className={`flex items-center justify-center gap-3 border-t border-dashed border-slate-300 text-xs font-medium text-slate-500 transition-all ${
                                        dropIndex === blocks.length
                                            ? 'h-14 bg-blue-500/15 font-semibold text-blue-700'
                                            : 'h-12 bg-slate-50 hover:bg-slate-100'
                                    }`}
                                >
                                    <span>
                                        Drop a Ready Design Block here or
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setInsertModalIndex(blocks.length)
                                        }
                                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                                    >
                                        <Plus className="h-3 w-3" />
                                        Browse &amp; Add Section
                                    </button>
                                </div>
                            )}

                            {/* Floating Conversion CTA / WhatsApp Preview */}
                            {theme.floatingCtaEnabled && (
                                <div className="sticky bottom-4 z-20 flex justify-end px-4 pb-3 pointer-events-none">
                                    <span
                                        className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-bold text-white shadow-xl"
                                        style={{
                                            backgroundColor:
                                                theme.floatingCtaType === 'whatsapp'
                                                    ? '#16A34A'
                                                    : theme.primaryColor ||
                                                      '#102D84',
                                        }}
                                    >
                                        {theme.floatingCtaType === 'whatsapp' ? (
                                            <MessageCircle className="h-4 w-4" />
                                        ) : theme.floatingCtaType === 'phone' ? (
                                            <Phone className="h-4 w-4" />
                                        ) : (
                                            <Sparkles className="h-4 w-4" />
                                        )}
                                        {theme.floatingCtaLabel || 'Chat with Us'}
                                    </span>
                                </div>
                            )}
                        </CanvasFrame>
                    </div>
                </div>

                {/* RIGHT INSPECTOR SIDEBAR (Block Settings | Page & Theme | Custom Domain) */}
                {!previewMode &&
                    (rightCollapsed ? (
                        <aside className="flex items-center justify-between gap-2 border-t border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-2 lg:h-full lg:w-11 lg:shrink-0 lg:flex-col lg:justify-start lg:border-l lg:border-t-0 lg:px-1.5 lg:py-3">
                            <button
                                type="button"
                                onClick={() => setRightCollapsed(false)}
                                className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-accent)]"
                                title="Expand Settings Sidebar"
                            >
                                <PanelRightOpen className="h-4 w-4" />
                            </button>
                            <div className="flex items-center gap-1.5 lg:mt-2 lg:flex-col">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setRightTab('inspector');
                                        setRightCollapsed(false);
                                    }}
                                    className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                    title="Block Settings"
                                >
                                    <SlidersHorizontal className="h-4 w-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setRightTab('page');
                                        setRightCollapsed(false);
                                    }}
                                    className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                    title="Page & Theme Settings"
                                >
                                    <Palette className="h-4 w-4" />
                                </button>
                                {!isPlatformMode && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setRightTab('domain');
                                            setRightCollapsed(false);
                                        }}
                                        className="rounded-lg p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                        title="Custom Domain"
                                    >
                                        <Globe className="h-4 w-4" />
                                    </button>
                                )}
                            </div>
                        </aside>
                    ) : (
                        <aside className="flex max-h-[520px] min-h-0 flex-col border-t border-[var(--crm-border)] bg-[var(--crm-surface)] lg:h-full lg:max-h-none lg:w-[300px] lg:shrink-0 lg:border-l lg:border-t-0 xl:w-[320px]">
                            <div className="flex shrink-0 items-center gap-1 border-b border-[var(--crm-border)] p-1.5 text-xs font-semibold">
                                <button
                                    type="button"
                                    onClick={() => setRightCollapsed(true)}
                                    className="shrink-0 rounded-md p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                    title="Collapse Right Sidebar"
                                >
                                    <PanelRightClose className="h-3.5 w-3.5" />
                                </button>
                                <div
                                    className={`grid flex-1 gap-0.5 ${
                                        isPlatformMode
                                            ? 'grid-cols-3'
                                            : 'grid-cols-4'
                                    }`}
                                >
                                    <button
                                        type="button"
                                        onClick={() => setRightTab('inspector')}
                                        className={`truncate rounded-md px-1 py-1.5 transition ${
                                            rightTab === 'inspector'
                                                ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                        }`}
                                    >
                                        Block
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setRightTab('page')}
                                        className={`truncate rounded-md px-1 py-1.5 transition ${
                                            rightTab === 'page'
                                                ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                        }`}
                                    >
                                        Theme
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setRightTab('seo')}
                                        className={`truncate rounded-md px-1 py-1.5 transition ${
                                            rightTab === 'seo'
                                                ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                        }`}
                                    >
                                        SEO
                                    </button>
                                    {!isPlatformMode && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setRightTab('domain')
                                            }
                                            className={`truncate rounded-md px-1 py-1.5 transition ${
                                                rightTab === 'domain'
                                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                            }`}
                                        >
                                            Domain
                                        </button>
                                    )}
                                </div>
                            </div>

                            {rightTab === 'inspector' && (
                                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                                    {!selectedBlock ? (
                                        <p className="p-6 py-12 text-center text-xs text-[var(--crm-text-muted)]">
                                            Click any block on the canvas to customize its colors, background, typography, spacing, gaps, content, and animations.
                                        </p>
                                    ) : (
                                        <BlockStyleInspector
                                            block={selectedBlock}
                                            theme={theme}
                                            leadForms={leadForms}
                                            brandName={title}
                                            onUpdateBlock={updateSelectedBlock}
                                            onUpdateProp={updateSelectedProp}
                                            onUpdateStyle={updateSelectedStyle}
                                            onResetStyle={resetSelectedStyle}
                                            onDeleteBlock={() =>
                                                deleteBlock(selectedBlock.id)
                                            }
                                            onReplayAnimation={
                                                replaySelectedAnimation
                                            }
                                            copiedStyle={copiedBlockStyle}
                                            onCopyStyle={(st) => {
                                                setCopiedBlockStyle(
                                                    JSON.parse(
                                                        JSON.stringify(st),
                                                    ),
                                                );
                                                setToast('Block style copied!');
                                                setTimeout(
                                                    () => setToast(null),
                                                    1800,
                                                );
                                            }}
                                            onPasteStyle={() => {
                                                if (!copiedBlockStyle) return;
                                                commitBlocks(
                                                    blocks.map((b) =>
                                                        b.id ===
                                                        selectedBlock.id
                                                            ? {
                                                                  ...b,
                                                                  style: JSON.parse(
                                                                      JSON.stringify(
                                                                          copiedBlockStyle,
                                                                      ),
                                                                  ),
                                                              }
                                                            : b,
                                                    ),
                                                );
                                                setToast(
                                                    'Block style applied!',
                                                );
                                                setTimeout(
                                                    () => setToast(null),
                                                    1800,
                                                );
                                            }}
                                            onOpenMediaPicker={openMediaPicker}
                                        />
                                    )}
                                </div>
                            )}

                            {rightTab === 'page' && (
                                <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-3.5">
                                    {/* Curated Color Palettes */}
                                    <div>
                                        <label className={labelCls}>
                                            1-Click Brand Palettes
                                        </label>
                                        <div className="grid grid-cols-2 gap-1.5">
                                            {THEME_PALETTES.map((pal) => (
                                                <button
                                                    key={pal.name}
                                                    type="button"
                                                    onClick={() =>
                                                        setTheme((prev) => ({
                                                            ...prev,
                                                            primaryColor:
                                                                pal.primary,
                                                            accentColor:
                                                                pal.accent,
                                                        }))
                                                    }
                                                    className="flex items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-2 py-1.5 text-left text-[11px] font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                                >
                                                    <span className="flex shrink-0 -space-x-1">
                                                        <span
                                                            className="h-3.5 w-3.5 rounded-full ring-1 ring-white"
                                                            style={{
                                                                backgroundColor:
                                                                    pal.primary,
                                                            }}
                                                        />
                                                        <span
                                                            className="h-3.5 w-3.5 rounded-full ring-1 ring-white"
                                                            style={{
                                                                backgroundColor:
                                                                    pal.accent,
                                                            }}
                                                        />
                                                    </span>
                                                    <span className="truncate">
                                                        {pal.name}
                                                    </span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2.5">
                                        <div>
                                            <label className={labelCls}>
                                                Primary Color
                                            </label>
                                            <div className="flex items-center gap-1.5">
                                                <input
                                                    type="color"
                                                    value={theme.primaryColor}
                                                    onChange={(e) =>
                                                        setTheme((prev) => ({
                                                            ...prev,
                                                            primaryColor:
                                                                e.target.value,
                                                        }))
                                                    }
                                                    className="h-8 w-9 cursor-pointer rounded border border-[var(--crm-border)]"
                                                />
                                                <input
                                                    type="text"
                                                    value={theme.primaryColor}
                                                    onChange={(e) =>
                                                        setTheme((prev) => ({
                                                            ...prev,
                                                            primaryColor:
                                                                e.target.value,
                                                        }))
                                                    }
                                                    className={inputCls}
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className={labelCls}>
                                                Accent Color
                                            </label>
                                            <div className="flex items-center gap-1.5">
                                                <input
                                                    type="color"
                                                    value={theme.accentColor}
                                                    onChange={(e) =>
                                                        setTheme((prev) => ({
                                                            ...prev,
                                                            accentColor:
                                                                e.target.value,
                                                        }))
                                                    }
                                                    className="h-8 w-9 cursor-pointer rounded border border-[var(--crm-border)]"
                                                />
                                                <input
                                                    type="text"
                                                    value={theme.accentColor}
                                                    onChange={(e) =>
                                                        setTheme((prev) => ({
                                                            ...prev,
                                                            accentColor:
                                                                e.target.value,
                                                        }))
                                                    }
                                                    className={inputCls}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className={labelCls}>
                                                Typography
                                            </label>
                                            <select
                                                value={
                                                    theme.fontFamily || 'inter'
                                                }
                                                onChange={(e) =>
                                                    setTheme((prev) => ({
                                                        ...prev,
                                                        fontFamily: e.target
                                                            .value as PageTheme['fontFamily'],
                                                    }))
                                                }
                                                className={inputCls}
                                            >
                                                <option value="inter">
                                                    Inter Sans
                                                </option>
                                                <option value="poppins">
                                                    Plus Jakarta / Geometric
                                                </option>
                                                <option value="dm_sans">
                                                    DM Sans
                                                </option>
                                                <option value="space_grotesk">
                                                    Space Grotesk
                                                </option>
                                                <option value="serif">
                                                    Playfair / Serif
                                                </option>
                                                <option value="mono">
                                                    JetBrains Mono
                                                </option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className={labelCls}>
                                                Button Style
                                            </label>
                                            <select
                                                value={
                                                    theme.buttonRadius ||
                                                    'rounded-xl'
                                                }
                                                onChange={(e) =>
                                                    setTheme((prev) => ({
                                                        ...prev,
                                                        buttonRadius: e.target
                                                            .value as PageTheme['buttonRadius'],
                                                    }))
                                                }
                                                className={inputCls}
                                            >
                                                <option value="rounded-none">
                                                    Sharp
                                                </option>
                                                <option value="rounded-lg">
                                                    Subtle
                                                </option>
                                                <option value="rounded-xl">
                                                    Rounded
                                                </option>
                                                <option value="rounded-full">
                                                    Pill
                                                </option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2.5">
                                        <div>
                                            <label className={labelCls}>
                                                Page Background
                                            </label>
                                            <div className="flex items-center gap-1.5">
                                                <input
                                                    type="color"
                                                    value={
                                                        theme.backgroundColor ||
                                                        '#FFFFFF'
                                                    }
                                                    onChange={(e) =>
                                                        setTheme((prev) => ({
                                                            ...prev,
                                                            backgroundColor:
                                                                e.target.value,
                                                        }))
                                                    }
                                                    className="h-8 w-9 cursor-pointer rounded border border-[var(--crm-border)]"
                                                />
                                                <input
                                                    type="text"
                                                    value={
                                                        theme.backgroundColor ||
                                                        '#FFFFFF'
                                                    }
                                                    onChange={(e) =>
                                                        setTheme((prev) => ({
                                                            ...prev,
                                                            backgroundColor:
                                                                e.target.value,
                                                        }))
                                                    }
                                                    className={inputCls}
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className={labelCls}>
                                                Default Text
                                            </label>
                                            <div className="flex items-center gap-1.5">
                                                <input
                                                    type="color"
                                                    value={
                                                        theme.textColor ||
                                                        '#0F172A'
                                                    }
                                                    onChange={(e) =>
                                                        setTheme((prev) => ({
                                                            ...prev,
                                                            textColor:
                                                                e.target.value,
                                                        }))
                                                    }
                                                    className="h-8 w-9 cursor-pointer rounded border border-[var(--crm-border)]"
                                                />
                                                <input
                                                    type="text"
                                                    value={
                                                        theme.textColor ||
                                                        '#0F172A'
                                                    }
                                                    onChange={(e) =>
                                                        setTheme((prev) => ({
                                                            ...prev,
                                                            textColor:
                                                                e.target.value,
                                                        }))
                                                    }
                                                    className={inputCls}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* Top Announcement Bar & Floating Sticky CTA */}
                                    <div className="space-y-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-2.5">
                                        <label className="flex items-center justify-between text-xs font-semibold text-[var(--crm-text)]">
                                            <span>Top Announcement Bar</span>
                                            <input
                                                type="checkbox"
                                                checked={Boolean(
                                                    theme.announcementEnabled,
                                                )}
                                                onChange={(e) =>
                                                    setTheme((prev) => ({
                                                        ...prev,
                                                        announcementEnabled:
                                                            e.target.checked,
                                                        announcementText:
                                                            prev.announcementText ||
                                                            'New release live! Claim 20% launch savings today.',
                                                        announcementCtaText:
                                                            prev.announcementCtaText ||
                                                            'Learn More',
                                                        announcementCtaHref:
                                                            prev.announcementCtaHref ||
                                                            '#lead-capture',
                                                    }))
                                                }
                                                className="rounded border-[var(--crm-border-strong)]"
                                            />
                                        </label>
                                        {theme.announcementEnabled && (
                                            <div className="space-y-1.5 pt-1">
                                                <input
                                                    type="text"
                                                    value={
                                                        theme.announcementText ||
                                                        ''
                                                    }
                                                    onChange={(e) =>
                                                        setTheme((prev) => ({
                                                            ...prev,
                                                            announcementText:
                                                                e.target.value,
                                                        }))
                                                    }
                                                    placeholder="Announcement text..."
                                                    className={inputCls}
                                                />
                                                <div className="grid grid-cols-2 gap-1.5">
                                                    <input
                                                        type="text"
                                                        value={
                                                            theme.announcementCtaText ||
                                                            ''
                                                        }
                                                        onChange={(e) =>
                                                            setTheme((prev) => ({
                                                                ...prev,
                                                                announcementCtaText:
                                                                    e.target
                                                                        .value,
                                                            }))
                                                        }
                                                        placeholder="Link Label"
                                                        className={inputCls}
                                                    />
                                                    <input
                                                        type="text"
                                                        value={
                                                            theme.announcementCtaHref ||
                                                            ''
                                                        }
                                                        onChange={(e) =>
                                                            setTheme((prev) => ({
                                                                ...prev,
                                                                announcementCtaHref:
                                                                    e.target
                                                                        .value,
                                                            }))
                                                        }
                                                        placeholder="#lead-capture"
                                                        className={inputCls}
                                                    />
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    <div className="space-y-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-2.5">
                                        <label className="flex items-center justify-between text-xs font-semibold text-[var(--crm-text)]">
                                            <span>
                                                Sticky Floating CTA / WhatsApp
                                            </span>
                                            <input
                                                type="checkbox"
                                                checked={Boolean(
                                                    theme.floatingCtaEnabled,
                                                )}
                                                onChange={(e) =>
                                                    setTheme((prev) => ({
                                                        ...prev,
                                                        floatingCtaEnabled:
                                                            e.target.checked,
                                                        floatingCtaType:
                                                            prev.floatingCtaType ||
                                                            'whatsapp',
                                                        floatingCtaLabel:
                                                            prev.floatingCtaLabel ||
                                                            'Chat on WhatsApp',
                                                        floatingCtaTarget:
                                                            prev.floatingCtaTarget ||
                                                            '+15550199',
                                                    }))
                                                }
                                                className="rounded border-[var(--crm-border-strong)]"
                                            />
                                        </label>
                                        {theme.floatingCtaEnabled && (
                                            <div className="space-y-1.5 pt-1">
                                                <select
                                                    value={
                                                        theme.floatingCtaType ||
                                                        'whatsapp'
                                                    }
                                                    onChange={(e) =>
                                                        setTheme((prev) => ({
                                                            ...prev,
                                                            floatingCtaType: e
                                                                .target
                                                                .value as any,
                                                        }))
                                                    }
                                                    className={inputCls}
                                                >
                                                    <option value="whatsapp">
                                                        WhatsApp Direct Chat
                                                    </option>
                                                    <option value="phone">
                                                        Click-to-Call Phone
                                                    </option>
                                                    <option value="link">
                                                        Anchor / Custom URL
                                                    </option>
                                                </select>
                                                <div className="grid grid-cols-2 gap-1.5">
                                                    <input
                                                        type="text"
                                                        value={
                                                            theme.floatingCtaLabel ||
                                                            ''
                                                        }
                                                        onChange={(e) =>
                                                            setTheme((prev) => ({
                                                                ...prev,
                                                                floatingCtaLabel:
                                                                    e.target
                                                                        .value,
                                                            }))
                                                        }
                                                        placeholder="Button label"
                                                        className={inputCls}
                                                    />
                                                    <input
                                                        type="text"
                                                        value={
                                                            theme.floatingCtaTarget ||
                                                            ''
                                                        }
                                                        onChange={(e) =>
                                                            setTheme((prev) => ({
                                                                ...prev,
                                                                floatingCtaTarget:
                                                                    e.target
                                                                        .value,
                                                            }))
                                                        }
                                                        placeholder="+1555... or #id"
                                                        className={inputCls}
                                                    />
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {!isPlatformMode && (
                                        <>
                                            <div>
                                                <label className={labelCls}>
                                                    URL Slug (/p/{slug})
                                                </label>
                                                <input
                                                    type="text"
                                                    value={slug}
                                                    onChange={(e) =>
                                                        setSlug(e.target.value)
                                                    }
                                                    className={inputCls}
                                                />
                                            </div>

                                            <div>
                                                <label className={labelCls}>
                                                    Page Classification
                                                </label>
                                                <select
                                                    value={pageType}
                                                    onChange={(e) =>
                                                        setPageType(
                                                            e.target.value as
                                                                | 'landing_page'
                                                                | 'website_page',
                                                        )
                                                    }
                                                    className={inputCls}
                                                >
                                                    <option value="landing_page">
                                                        Landing Page
                                                    </option>
                                                    <option value="website_page">
                                                        Website Page
                                                    </option>
                                                </select>
                                            </div>

                                            {leadForms.length > 0 && (
                                                <div>
                                                    <label className={labelCls}>
                                                        Default CRM Lead Form
                                                    </label>
                                                    <select
                                                        value={leadFormId}
                                                        onChange={(e) =>
                                                            setLeadFormId(
                                                                e.target.value,
                                                            )
                                                        }
                                                        className={inputCls}
                                                    >
                                                        <option value="">
                                                            Built-in Quick Form
                                                        </option>
                                                        {leadForms.map((lf) => (
                                                            <option
                                                                key={lf.id}
                                                                value={lf.id}
                                                            >
                                                                {lf.name}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                            )}

                                            <div>
                                                <label className={labelCls}>
                                                    Assign Captured Leads To
                                                </label>
                                                <select
                                                    value={assignToId}
                                                    onChange={(e) =>
                                                        setAssignToId(
                                                            e.target.value,
                                                        )
                                                    }
                                                    className={inputCls}
                                                >
                                                    <option value="">
                                                        Unassigned
                                                    </option>
                                                    {members.map((m) => (
                                                        <option
                                                            key={m.id}
                                                            value={m.id}
                                                        >
                                                            {m.name}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            <label className="flex items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2 text-xs text-[var(--crm-text)]">
                                                <input
                                                    type="checkbox"
                                                    checked={createDealOnSubmit}
                                                    onChange={(e) =>
                                                        setCreateDealOnSubmit(
                                                            e.target.checked,
                                                        )
                                                    }
                                                    className="rounded border-[var(--crm-border-strong)]"
                                                />
                                                <span>
                                                    Auto-create Deal on submit
                                                </span>
                                            </label>
                                        </>
                                    )}
                                </div>
                            )}

                            {/* SEO, OPENGRAPH PREVIEW & ANALYTICS TAB */}
                            {rightTab === 'seo' && (
                                <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-3.5">
                                    {/* Live Google Search Snippet Preview */}
                                    <div className="rounded-xl border border-[var(--crm-border)] bg-white p-3 text-slate-900 shadow-2xs">
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                            Google Search Preview
                                        </div>
                                        <div className="mt-1 truncate text-[11px] text-emerald-700">
                                            {displayAddressUrl}
                                        </div>
                                        <div className="mt-0.5 line-clamp-1 text-[13.5px] font-semibold text-blue-700">
                                            {seo.meta_title || title || 'Untitled Page'}
                                        </div>
                                        <div className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-slate-600">
                                            {seo.meta_description ||
                                                'Add a compelling meta description below to boost search click-through rates.'}
                                        </div>
                                    </div>

                                    <div>
                                        <div className="mb-1 flex items-center justify-between">
                                            <span className="text-[11px] font-semibold text-[var(--crm-text-muted)]">
                                                SEO Meta Title
                                            </span>
                                            <span className="text-[10px] tabular-nums text-[var(--crm-text-muted)]">
                                                {(seo.meta_title || '').length}/60
                                            </span>
                                        </div>
                                        <input
                                            type="text"
                                            value={seo.meta_title || ''}
                                            onChange={(e) =>
                                                setSeo((prev) => ({
                                                    ...prev,
                                                    meta_title: e.target.value,
                                                }))
                                            }
                                            className={inputCls}
                                        />
                                    </div>

                                    <div>
                                        <div className="mb-1 flex items-center justify-between">
                                            <span className="text-[11px] font-semibold text-[var(--crm-text-muted)]">
                                                SEO Meta Description
                                            </span>
                                            <span className="text-[10px] tabular-nums text-[var(--crm-text-muted)]">
                                                {(seo.meta_description || '').length}/160
                                            </span>
                                        </div>
                                        <textarea
                                            rows={3}
                                            value={seo.meta_description || ''}
                                            onChange={(e) =>
                                                setSeo((prev) => ({
                                                    ...prev,
                                                    meta_description:
                                                        e.target.value,
                                                }))
                                            }
                                            className={inputCls}
                                        />
                                    </div>

                                    <div>
                                        <div className="mb-1 flex items-center justify-between">
                                            <span className="text-[11px] font-semibold text-[var(--crm-text-muted)]">
                                                Social Share Image (OpenGraph)
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    openMediaPicker((url) =>
                                                        setSeo((prev) => ({
                                                            ...prev,
                                                            og_image: url,
                                                        })),
                                                    )
                                                }
                                                className="text-[10.5px] font-semibold text-[var(--crm-accent)] hover:underline"
                                            >
                                                Browse Library
                                            </button>
                                        </div>
                                        <input
                                            type="text"
                                            value={seo.og_image || ''}
                                            onChange={(e) =>
                                                setSeo((prev) => ({
                                                    ...prev,
                                                    og_image: e.target.value,
                                                }))
                                            }
                                            placeholder="https://... (1200×630 recommended)"
                                            className={inputCls}
                                        />
                                        {seo.og_image && (
                                            <img
                                                src={seo.og_image}
                                                alt="OG Preview"
                                                className="mt-1.5 h-24 w-full rounded-lg border border-[var(--crm-border)] object-cover"
                                            />
                                        )}
                                    </div>

                                    <div>
                                        <div className="mb-1 flex items-center justify-between">
                                            <span className="text-[11px] font-semibold text-[var(--crm-text-muted)]">
                                                Custom Favicon URL
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    openMediaPicker((url) =>
                                                        setSeo((prev) => ({
                                                            ...prev,
                                                            favicon_url: url,
                                                        })),
                                                    )
                                                }
                                                className="text-[10.5px] font-semibold text-[var(--crm-accent)] hover:underline"
                                            >
                                                Pick Icon
                                            </button>
                                        </div>
                                        <input
                                            type="text"
                                            value={seo.favicon_url || ''}
                                            onChange={(e) =>
                                                setSeo((prev) => ({
                                                    ...prev,
                                                    favicon_url: e.target.value,
                                                }))
                                            }
                                            placeholder="/storage/..."
                                            className={inputCls}
                                        />
                                    </div>

                                    <div>
                                        <label className={labelCls}>
                                            Canonical URL (optional)
                                        </label>
                                        <input
                                            type="url"
                                            value={seo.canonical_url || ''}
                                            onChange={(e) =>
                                                setSeo((prev) => ({
                                                    ...prev,
                                                    canonical_url:
                                                        e.target.value,
                                                }))
                                            }
                                            placeholder="https://yourdomain.com/offer"
                                            className={inputCls}
                                        />
                                    </div>

                                    <label className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 px-2.5 py-2 text-xs text-[var(--crm-text)]">
                                        <span>
                                            Hide from Search Engines (noindex)
                                        </span>
                                        <input
                                            type="checkbox"
                                            checked={Boolean(seo.noindex)}
                                            onChange={(e) =>
                                                setSeo((prev) => ({
                                                    ...prev,
                                                    noindex: e.target.checked,
                                                }))
                                            }
                                            className="rounded border-[var(--crm-border-strong)]"
                                        />
                                    </label>

                                    <div className="space-y-2.5 border-t border-[var(--crm-border)] pt-3">
                                        <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            Analytics &amp; Pixels
                                        </span>
                                        <div>
                                            <label className={labelCls}>
                                                Google Analytics 4 ID
                                            </label>
                                            <input
                                                type="text"
                                                value={
                                                    seo.ga_measurement_id || ''
                                                }
                                                onChange={(e) =>
                                                    setSeo((prev) => ({
                                                        ...prev,
                                                        ga_measurement_id:
                                                            e.target.value,
                                                    }))
                                                }
                                                placeholder="G-XXXXXXXXXX"
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelCls}>
                                                Meta (Facebook) Pixel ID
                                            </label>
                                            <input
                                                type="text"
                                                value={seo.meta_pixel_id || ''}
                                                onChange={(e) =>
                                                    setSeo((prev) => ({
                                                        ...prev,
                                                        meta_pixel_id:
                                                            e.target.value,
                                                    }))
                                                }
                                                placeholder="123456789012345"
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelCls}>
                                                Custom Head / Tracking Snippet
                                            </label>
                                            <textarea
                                                rows={3}
                                                value={
                                                    seo.custom_head_html || ''
                                                }
                                                onChange={(e) =>
                                                    setSeo((prev) => ({
                                                        ...prev,
                                                        custom_head_html:
                                                            e.target.value,
                                                    }))
                                                }
                                                placeholder="<!-- Optional custom meta or analytics snippet -->"
                                                className={`${inputCls} font-mono text-[11px]`}
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* CUSTOM DOMAIN CONNECTION TAB */}
                            {rightTab === 'domain' && !isPlatformMode && (
                                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5">
                                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3">
                                        <div className="flex items-center gap-2 text-xs font-bold text-[var(--crm-text)]">
                                            <Globe className="h-4 w-4 text-[var(--crm-accent)]" />
                                            Connect Your Own Custom Domain
                                        </div>
                                        <p className="mt-1 text-[11px] leading-relaxed text-[var(--crm-text-muted)]">
                                            Publish this page directly on your own root domain or subdomain (e.g.{' '}
                                            <code>offer.yourbrand.com</code> or{' '}
                                            <code>www.yoursite.com</code>).
                                        </p>
                                    </div>

                                    <form
                                        onSubmit={handleConnectDomain}
                                        className="space-y-2.5"
                                    >
                                        <div>
                                            <label className={labelCls}>
                                                Custom Domain / Subdomain
                                            </label>
                                            <input
                                                type="text"
                                                value={domainDraft}
                                                onChange={(e) =>
                                                    setDomainDraft(
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="offer.yourdomain.com"
                                                className={inputCls}
                                            />
                                        </div>
                                        <button
                                            type="submit"
                                            disabled={domainBusy}
                                            className="w-full rounded-lg bg-[var(--crm-primary)] py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                        >
                                            {domainBusy
                                                ? 'Connecting...'
                                                : customDomain
                                                  ? 'Update Custom Domain'
                                                  : 'Connect Domain'}
                                        </button>
                                    </form>

                                    {domainMsg && (
                                        <div
                                            className={`rounded-lg border px-3 py-2 text-[11.5px] ${
                                                domainMsg.ok
                                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                                                    : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
                                            }`}
                                        >
                                            {domainMsg.text}
                                        </div>
                                    )}

                                    {customDomain && (
                                        <div className="space-y-3 rounded-xl border border-[var(--crm-border)] p-3">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="truncate text-xs font-bold text-[var(--crm-text)]">
                                                    {customDomain}
                                                </span>
                                                <span
                                                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                        domainStatus ===
                                                        'active'
                                                            ? 'bg-emerald-100 text-emerald-800'
                                                            : 'bg-amber-100 text-amber-800'
                                                    }`}
                                                >
                                                    <ShieldCheck className="h-3 w-3" />
                                                    {domainStatus === 'active'
                                                        ? 'Active & SSL Ready'
                                                        : 'Pending DNS'}
                                                </span>
                                            </div>

                                            <div className="space-y-2 text-[11px]">
                                                <p className="font-semibold text-[var(--crm-text-muted)]">
                                                    Add these DNS records at your registrar (Cloudflare, Namecheap, GoDaddy, Route53):
                                                </p>

                                                <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-2">
                                                    <div className="flex items-center justify-between font-semibold text-[var(--crm-text)]">
                                                        <span>
                                                            CNAME Record
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                copyText(
                                                                    'cname',
                                                                    cnameTarget,
                                                                )
                                                            }
                                                            className="inline-flex items-center gap-0.5 text-[10px] text-[var(--crm-accent)] hover:underline"
                                                        >
                                                            {copiedDnsKey ===
                                                            'cname' ? (
                                                                <>
                                                                    <Check className="h-2.5 w-2.5" />{' '}
                                                                    Copied
                                                                </>
                                                            ) : (
                                                                'Copy Target'
                                                            )}
                                                        </button>
                                                    </div>
                                                    <div className="mt-1 text-[10.5px] text-[var(--crm-text-muted)]">
                                                        Host:{' '}
                                                        <code>
                                                            {customDomain}
                                                        </code>
                                                        <br />
                                                        Points to:{' '}
                                                        <code>
                                                            {cnameTarget}
                                                        </code>
                                                    </div>
                                                </div>

                                                {txtToken && (
                                                    <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-2">
                                                        <div className="flex items-center justify-between font-semibold text-[var(--crm-text)]">
                                                            <span>
                                                                TXT Verification
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    copyText(
                                                                        'txt',
                                                                        txtToken,
                                                                    )
                                                                }
                                                                className="inline-flex items-center gap-0.5 text-[10px] text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                {copiedDnsKey ===
                                                                'txt' ? (
                                                                    <>
                                                                        <Check className="h-2.5 w-2.5" />{' '}
                                                                        Copied
                                                                    </>
                                                                ) : (
                                                                    'Copy Value'
                                                                )}
                                                            </button>
                                                        </div>
                                                        <div className="mt-1 break-all text-[10.5px] text-[var(--crm-text-muted)]">
                                                            Host:{' '}
                                                            <code>
                                                                _modrix-verify.
                                                                {customDomain}
                                                            </code>
                                                            <br />
                                                            Value:{' '}
                                                            <code>
                                                                {txtToken}
                                                            </code>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            {domainStatus !== 'active' && (
                                                <label className="flex items-center gap-2 text-[11px] text-[var(--crm-text-muted)]">
                                                    <input
                                                        type="checkbox"
                                                        checked={confirmDns}
                                                        onChange={(e) =>
                                                            setConfirmDns(
                                                                e.target
                                                                    .checked,
                                                            )
                                                        }
                                                        className="rounded border-[var(--crm-border-strong)]"
                                                    />
                                                    <span>
                                                        I have configured DNS / Local Sandbox verify
                                                    </span>
                                                </label>
                                            )}

                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    disabled={domainBusy}
                                                    onClick={handleVerifyDomain}
                                                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[var(--crm-accent)] bg-[var(--crm-accent)]/10 py-1.5 text-xs font-semibold text-[var(--crm-accent)] hover:bg-[var(--crm-accent)] hover:text-white disabled:opacity-50"
                                                >
                                                    <RefreshCw className="h-3 w-3" />
                                                    Verify DNS
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={domainBusy}
                                                    onClick={
                                                        handleDisconnectDomain
                                                    }
                                                    className="rounded-lg border border-rose-300 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                                                >
                                                    Disconnect
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </aside>
                    ))}
            </div>

            {/* 1. AI Full-Page Generator Modal */}
            <Modal
                open={aiModalOpen}
                onClose={() => setAiModalOpen(false)}
                title="AI Website & Landing Page Architect"
                subtitle="Describe your offer and target audience — AI will assemble a complete multi-section page, brand palette, and SEO metadata."
            >
                <form
                    onSubmit={handleGenerateFullPageWithAi}
                    className="space-y-3.5"
                >
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelCls}>Brand / Business Name</label>
                            <input
                                type="text"
                                value={aiBrand}
                                onChange={(e) => setAiBrand(e.target.value)}
                                placeholder="e.g. Apex Cloud"
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Industry</label>
                            <select
                                value={aiIndustry}
                                onChange={(e) => setAiIndustry(e.target.value)}
                                className={inputCls}
                            >
                                <option value="saas">Software &amp; SaaS</option>
                                <option value="agency">Agency &amp; Consulting</option>
                                <option value="real_estate">Real Estate &amp; Property</option>
                                <option value="healthcare">Healthcare, Clinic &amp; Local</option>
                                <option value="ecommerce">E-Commerce &amp; Retail</option>
                                <option value="finance">Financial &amp; Legal Services</option>
                                <option value="event">Event, Webinar &amp; Summit</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelCls}>Primary Conversion Goal</label>
                            <select
                                value={aiGoal}
                                onChange={(e) => setAiGoal(e.target.value)}
                                className={inputCls}
                            >
                                <option value="leads">Capture Qualified Leads</option>
                                <option value="demo">Book Product Demos</option>
                                <option value="booking">Schedule Appointments</option>
                                <option value="sales">Drive Promotional Sales</option>
                                <option value="newsletter">Grow Newsletter List</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Copywriting Tone</label>
                            <select
                                value={aiTone}
                                onChange={(e) => setAiTone(e.target.value)}
                                className={inputCls}
                            >
                                <option value="Persuasive & Modern">Persuasive &amp; Modern</option>
                                <option value="Executive & Enterprise">Executive &amp; Enterprise</option>
                                <option value="Warm & Approachable">Warm &amp; Approachable</option>
                                <option value="High-Urgency Promotional">High-Urgency Promotional</option>
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className={labelCls}>
                            What are you offering &amp; who is it for?
                        </label>
                        <textarea
                            rows={3}
                            value={aiPrompt}
                            onChange={(e) => setAiPrompt(e.target.value)}
                            placeholder="e.g. All-in-one B2B workflow automation for accounting firms that cuts monthly close time by 60%..."
                            className={inputCls}
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setAiModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] px-4 py-2 text-xs font-medium text-[var(--crm-text)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={aiGenerating}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {aiGenerating ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Wand2 className="h-3.5 w-3.5" />
                            )}
                            {aiGenerating
                                ? 'Generating Page...'
                                : 'Generate Complete Page'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* 2. Quick Inline Section Inserter Modal */}
            <Modal
                open={insertModalIndex !== null}
                onClose={() => setInsertModalIndex(null)}
                title="Insert Ready Design Section"
                subtitle="Choose any block below to insert directly at this position on your page."
            >
                <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
                    <div className="grid gap-2 sm:grid-cols-2">
                        {READY_BLOCK_CATALOG.map((preset) => (
                            <button
                                key={preset.presetId}
                                type="button"
                                onClick={() => {
                                    insertPresetAt(
                                        preset,
                                        insertModalIndex ?? blocks.length,
                                    );
                                    setInsertModalIndex(null);
                                }}
                                className="flex flex-col justify-between rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3 text-left transition hover:border-[var(--crm-accent)] hover:bg-[var(--crm-accent)]/5"
                            >
                                <div>
                                    <span className="inline-block rounded bg-[var(--crm-surface)] px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[var(--crm-accent)]">
                                        {preset.category}
                                    </span>
                                    <div className="mt-1 text-xs font-bold text-[var(--crm-text)]">
                                        {preset.name}
                                    </div>
                                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--crm-text-muted)]">
                                        {preset.description}
                                    </p>
                                </div>
                            </button>
                        ))}
                    </div>
                </div>
            </Modal>

            {/* 3. Workspace Media Library & Stock Asset Picker Modal */}
            <Modal
                open={Boolean(mediaPickerCallback)}
                onClose={() => setMediaPickerCallback(null)}
                title="Media Library & Visual Assets"
                subtitle="Select an uploaded image, import from your Workspace Media Library, or choose a curated high-res photo."
            >
                <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex gap-1 rounded-lg bg-[var(--crm-surface-muted)] p-1 text-xs font-semibold">
                            {(
                                [
                                    ['uploaded', `Page Uploads (${mediaUploaded.length})`],
                                    ['workspace', `CRM Media (${mediaWorkspace.length})`],
                                    ['stock', 'Stock Photos'],
                                ] as const
                            ).map(([tid, tlbl]) => (
                                <button
                                    key={tid}
                                    type="button"
                                    onClick={() => setMediaTab(tid)}
                                    className={`rounded-md px-2.5 py-1 transition ${
                                        mediaTab === tid
                                            ? 'bg-[var(--crm-surface)] text-[var(--crm-accent)] shadow-2xs'
                                            : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    {tlbl}
                                </button>
                            ))}
                        </div>

                        <button
                            type="button"
                            disabled={mediaUploading}
                            onClick={() => mediaUploadInputRef.current?.click()}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            <Upload className="h-3.5 w-3.5" />
                            {mediaUploading ? 'Uploading...' : 'Upload New'}
                        </button>
                        <input
                            ref={mediaUploadInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleUploadInsideMediaModal(f);
                                e.target.value = '';
                            }}
                        />
                    </div>

                    {mediaLoading ? (
                        <div className="flex items-center justify-center py-12 text-xs text-[var(--crm-text-muted)]">
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Loading media assets...
                        </div>
                    ) : mediaTab === 'workspace' ? (
                        mediaWorkspace.length === 0 ? (
                            <p className="py-10 text-center text-xs text-[var(--crm-text-muted)]">
                                No photo attachments found in your Workspace Media Library yet. Upload a new image above or choose from Stock Photos!
                            </p>
                        ) : (
                            <div className="max-h-[360px] space-y-1.5 overflow-y-auto pr-1">
                                {mediaWorkspace.map((item) => (
                                    <div
                                        key={item.id}
                                        className="flex items-center justify-between rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 px-3 py-2 text-xs"
                                    >
                                        <div className="flex min-w-0 items-center gap-2">
                                            <ImageIcon className="h-4 w-4 shrink-0 text-[var(--crm-accent)]" />
                                            <div className="min-w-0">
                                                <div className="truncate font-semibold text-[var(--crm-text)]">
                                                    {item.name}
                                                </div>
                                                <div className="text-[10.5px] text-[var(--crm-text-muted)]">
                                                    {item.folder} •{' '}
                                                    {item.readable_size}
                                                </div>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                void handlePickMediaAsset(item)
                                            }
                                            className="shrink-0 rounded-lg bg-[var(--crm-primary)] px-3 py-1 text-[11px] font-semibold text-[var(--crm-primary-fg)]"
                                        >
                                            Import &amp; Use
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )
                    ) : (
                        (() => {
                            const list =
                                mediaTab === 'uploaded'
                                    ? mediaUploaded
                                    : CURATED_STOCK_PHOTOS;
                            if (list.length === 0) {
                                return (
                                    <p className="py-10 text-center text-xs text-[var(--crm-text-muted)]">
                                        No uploaded page images yet. Click &ldquo;Upload New&rdquo; above or browse Stock Photos.
                                    </p>
                                );
                            }
                            return (
                                <div className="grid max-h-[380px] grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3">
                                    {list.map((asset) => (
                                        <button
                                            key={asset.id}
                                            type="button"
                                            onClick={() =>
                                                void handlePickMediaAsset(asset)
                                            }
                                            className="group overflow-hidden rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] text-left transition hover:border-[var(--crm-accent)]"
                                        >
                                            <div className="aspect-video overflow-hidden bg-slate-100">
                                                {asset.url && (
                                                    <img
                                                        src={asset.url}
                                                        alt={asset.name}
                                                        className="h-full w-full object-cover transition group-hover:scale-105"
                                                    />
                                                )}
                                            </div>
                                            <div className="truncate px-2.5 py-1.5 text-[11px] font-semibold text-[var(--crm-text)]">
                                                {asset.name}
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            );
                        })()
                    )}
                </div>
            </Modal>
        </div>
    );
}
