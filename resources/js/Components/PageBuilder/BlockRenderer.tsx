import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import axios from 'axios';
import {
    ArrowRight,
    Award,
    BarChart3,
    Briefcase,
    Check,
    CheckCircle2,
    ChevronDown,
    Clock,
    Globe,
    Heart,
    ImagePlus,
    Layers,
    Lock,
    Mail,
    MapPin,
    Menu,
    Phone,
    Play,
    Shield,
    Sparkles,
    Star,
    TrendingUp,
    Users,
    X,
    Zap,
    ZoomIn,
} from 'lucide-react';
import BlockStyleWrapper from '@/Components/PageBuilder/BlockStyleEngine';
import type {
    BlockSpacing,
    BlockVariant,
    BuilderLeadFormOption,
    PageBlock,
    PageTheme,
} from '@/types/websites';

interface BlockRendererProps {
    block: PageBlock;
    theme?: Partial<PageTheme> | null;
    pageSlug?: string;
    leadForms?: BuilderLeadFormOption[];
    pageLeadFormId?: number | null;
    isBuilder?: boolean;
    inStudioPreview?: boolean;
    viewport?: 'desktop' | 'tablet' | 'mobile';
    replayToken?: number;
    onPropChange?: (key: string, value: any) => void;
    onPickImage?: (applyUrl: (url: string) => void) => void;
}

interface InlineEditableProps {
    value: string;
    enabled: boolean;
    onCommit: (next: string) => void;
    as?: 'span' | 'div' | 'p' | 'h1' | 'h2' | 'h3';
    multiline?: boolean;
    className?: string;
    style?: React.CSSProperties;
    placeholder?: string;
}

/**
 * Real-time live contentEditable wrapper with zero cursor jump:
 * DOM text is managed imperatively while focused so React never resets the caret,
 * while every keystroke syncs live to the inspector, layers, and page state.
 */
function InlineEditable({
    value,
    enabled,
    onCommit,
    as: Tag = 'span',
    multiline = false,
    className = '',
    style,
    placeholder = 'Click to edit...',
}: InlineEditableProps) {
    const ref = useRef<HTMLElement | null>(null);
    const focusedRef = useRef(false);

    useLayoutEffect(() => {
        if (!enabled) return;
        if (!focusedRef.current && ref.current) {
            const desired = value ?? '';
            if (ref.current.innerText !== desired) {
                ref.current.innerText = desired;
            }
        }
    }, [value, enabled]);

    if (!enabled) {
        return (
            <Tag className={className} style={style}>
                {value}
            </Tag>
        );
    }

    return (
        <Tag
            ref={ref as any}
            contentEditable
            suppressContentEditableWarning
            spellCheck
            data-placeholder={placeholder}
            onFocus={() => {
                focusedRef.current = true;
            }}
            onInput={(e: React.FormEvent<HTMLElement>) => {
                const raw = e.currentTarget.innerText.replace(/\u00A0/g, ' ');
                const next = multiline ? raw : raw.replace(/\n/g, ' ');
                if (next !== (value ?? '')) {
                    onCommit(next);
                }
            }}
            onBlur={(e: React.FocusEvent<HTMLElement>) => {
                focusedRef.current = false;
                const next = e.currentTarget.innerText
                    .replace(/\u00A0/g, ' ')
                    .trim();
                if (next !== (value ?? '')) {
                    onCommit(next);
                }
            }}
            onKeyDown={(e: React.KeyboardEvent<HTMLElement>) => {
                e.stopPropagation();
                if (!multiline && e.key === 'Enter') {
                    e.preventDefault();
                    e.currentTarget.blur();
                }
                if (e.key === 'Escape') {
                    if (ref.current) {
                        ref.current.innerText = value ?? '';
                    }
                    e.currentTarget.blur();
                }
            }}
            onClick={(e: React.MouseEvent) => {
                e.stopPropagation();
            }}
            className={`cursor-text rounded-sm transition-shadow hover:outline-dashed hover:outline-1 hover:outline-blue-400/80 focus:outline-none focus:ring-2 focus:ring-blue-500/80 ${className}`}
            style={style}
            title="Click and type to edit live"
        />
    );
}

function getSectionStyle(
    variant: BlockVariant | undefined,
    primaryColor: string,
    accentColor: string,
): { className: string; style?: React.CSSProperties; isDark: boolean } {
    switch (variant) {
        case 'dark':
            return {
                className: 'bg-slate-950 text-white',
                style: { backgroundColor: '#020617', color: '#FFFFFF' },
                isDark: true,
            };
        case 'brand':
            return {
                className: 'text-white',
                style: { backgroundColor: primaryColor, color: '#FFFFFF' },
                isDark: true,
            };
        case 'brand_gradient':
            return {
                className: 'text-white',
                style: {
                    background: `linear-gradient(135deg, ${primaryColor} 0%, ${accentColor} 100%)`,
                    color: '#FFFFFF',
                },
                isDark: true,
            };
        case 'muted':
            return {
                className: 'bg-slate-50 text-slate-900',
                style: { backgroundColor: '#F8FAFC', color: '#0F172A' },
                isDark: false,
            };
        case 'light':
        default:
            return {
                className: 'bg-white text-slate-900',
                style: { backgroundColor: '#FFFFFF', color: '#0F172A' },
                isDark: false,
            };
    }
}

function getPaddingClass(spacing?: BlockSpacing, isHero = false): string {
    if (spacing === 'compact') {
        return isHero ? 'py-12 md:py-16' : 'py-10 md:py-12';
    }
    if (spacing === 'spacious') {
        return isHero ? 'py-24 md:py-36' : 'py-24 md:py-28';
    }
    return isHero ? 'py-20 md:py-28' : 'py-16 md:py-20';
}

function getFontClass(font?: PageTheme['fontFamily']): string {
    if (font === 'serif') return 'font-serif';
    if (font === 'mono') return 'font-mono';
    return 'font-sans';
}

function getThemeFontFamilyCss(font?: PageTheme['fontFamily']): string | undefined {
    switch (font) {
        case 'poppins':
            return '"Plus Jakarta Sans", "Poppins", Inter, system-ui, sans-serif';
        case 'dm_sans':
            return '"DM Sans", Inter, system-ui, sans-serif';
        case 'space_grotesk':
            return '"Space Grotesk", Inter, system-ui, sans-serif';
        case 'serif':
            return '"Playfair Display", Georgia, Cambria, serif';
        case 'mono':
            return '"JetBrains Mono", ui-monospace, monospace';
        default:
            return undefined;
    }
}

function toEmbedUrl(raw?: string): string | null {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const ytMatch = trimmed.match(
        /(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/,
    );
    if (ytMatch) {
        return `https://www.youtube.com/embed/${ytMatch[1]}`;
    }
    const vimeoMatch = trimmed.match(/vimeo\.com\/(\d+)/);
    if (vimeoMatch) {
        return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
    }
    return trimmed;
}

function FeatureIcon({ name, color }: { name?: string; color: string }) {
    const cls = 'h-5 w-5';
    switch (name) {
        case 'briefcase':
            return <Briefcase className={cls} style={{ color }} />;
        case 'layers':
            return <Layers className={cls} style={{ color }} />;
        case 'shield':
            return <Shield className={cls} style={{ color }} />;
        case 'zap':
            return <Zap className={cls} style={{ color }} />;
        case 'globe':
            return <Globe className={cls} style={{ color }} />;
        case 'bar-chart':
            return <BarChart3 className={cls} style={{ color }} />;
        case 'users':
            return <Users className={cls} style={{ color }} />;
        case 'heart':
            return <Heart className={cls} style={{ color }} />;
        case 'clock':
            return <Clock className={cls} style={{ color }} />;
        case 'award':
            return <Award className={cls} style={{ color }} />;
        case 'lock':
            return <Lock className={cls} style={{ color }} />;
        case 'sparkles':
        default:
            return <Sparkles className={cls} style={{ color }} />;
    }
}

export default function BlockRenderer({
    block,
    theme,
    pageSlug,
    leadForms = [],
    pageLeadFormId = null,
    isBuilder = false,
    inStudioPreview = false,
    viewport = 'desktop',
    replayToken = 0,
    onPropChange,
    onPickImage,
}: BlockRendererProps) {
    const primary = theme?.primaryColor || '#102D84';
    const accent = block.style?.accentColor || theme?.accentColor || '#2563EB';
    const btnRadius = theme?.buttonRadius || 'rounded-xl';
    const fontCls = getFontClass(theme?.fontFamily);
    const themeFontCss = getThemeFontFamilyCss(theme?.fontFamily);
    const p = block.props || {};
    const baseSec = getSectionStyle(block.variant, primary, accent);
    const sec = {
        ...baseSec,
        style: themeFontCss
            ? { fontFamily: themeFontCss, ...(baseSec.style || {}) }
            : baseSec.style,
    };
    const inlineOn = Boolean(isBuilder && onPropChange);
    const forceMobileNav = isBuilder && viewport === 'mobile';

    const setProp = (key: string, val: any) => {
        onPropChange?.(key, val);
    };

    const setArrayItemField = (
        arrKey: string,
        idx: number,
        field: string,
        val: any,
    ) => {
        if (!onPropChange || !Array.isArray(p[arrKey])) return;
        const next = [...p[arrKey]];
        next[idx] = { ...next[idx], [field]: val };
        onPropChange(arrKey, next);
    };

    const setStringArrayItem = (arrKey: string, idx: number, val: string) => {
        if (!onPropChange || !Array.isArray(p[arrKey])) return;
        const next = [...p[arrKey]];
        next[idx] = val;
        onPropChange(arrKey, next);
    };

    // Interactive FAQ, Mobile Nav, Lightbox, Countdown & Lead Form states
    const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
    const [mobileNavOpen, setMobileNavOpen] = useState(false);
    const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
    const [nowTick, setNowTick] = useState<number>(() => Date.now());
    const [leadName, setLeadName] = useState('');
    const [leadEmail, setLeadEmail] = useState('');
    const [leadPhone, setLeadPhone] = useState('');
    const [leadCompany, setLeadCompany] = useState('');
    const [leadMessage, setLeadMessage] = useState('');
    const [customAnswers, setCustomAnswers] = useState<Record<string, string>>(
        {},
    );
    const [newsletterEmail, setNewsletterEmail] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
    const [submitError, setSubmitError] = useState<string | null>(null);

    useEffect(() => {
        if (block.type !== 'countdown_banner') return;
        const id = window.setInterval(() => setNowTick(Date.now()), 1000);
        return () => window.clearInterval(id);
    }, [block.type]);

    const activeFormId = Number(p.leadFormId || pageLeadFormId || 0);
    const linkedLeadForm =
        activeFormId > 0
            ? leadForms.find(
                  (lf) =>
                      lf.id === activeFormId &&
                      Array.isArray(lf.fields) &&
                      lf.fields.length > 0,
              ) || null
            : null;

    const preventNavInBuilder = (e: React.MouseEvent) => {
        if (isBuilder) {
            e.preventDefault();
        }
    };

    const handleNewsletterSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isBuilder) {
            setSubmittedMsg(
                p.successMessage ||
                    'Preview: Newsletter subscription simulated successfully!',
            );
            return;
        }
        if (!pageSlug || !newsletterEmail.trim()) return;

        setSubmitting(true);
        setSubmitError(null);
        try {
            const res = await axios.post<{ message?: string }>(
                `/p/${pageSlug}/submit`,
                {
                    email: newsletterEmail.trim(),
                    source_block: 'newsletter',
                    lead_tag: p.leadTag || 'newsletter',
                },
            );
            setSubmittedMsg(
                p.successMessage ||
                    res.data?.message ||
                    'You are subscribed! Thank you for joining.',
            );
            setNewsletterEmail('');
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setSubmitError(
                    err.response?.data?.message ||
                        'Please enter a valid email address.',
                );
            } else {
                setSubmitError('Unable to subscribe right now.');
            }
        } finally {
            setSubmitting(false);
        }
    };

    const handleLeadSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isBuilder) {
            setSubmittedMsg(
                p.successMessage ||
                    'Preview: Lead form submission simulated successfully!',
            );
            return;
        }
        if (!pageSlug) return;

        setSubmitting(true);
        setSubmitError(null);
        try {
            let resolvedName = leadName.trim();
            let resolvedEmail = leadEmail.trim();
            let resolvedPhone = leadPhone.trim();
            let resolvedCompany = leadCompany.trim();
            let resolvedMessage = leadMessage.trim();

            if (linkedLeadForm?.fields) {
                for (const f of linkedLeadForm.fields) {
                    const val = (customAnswers[f.key] || '').trim();
                    if (!val) continue;
                    const kLow = f.key.toLowerCase();
                    if (!resolvedEmail && (f.type === 'email' || kLow.includes('email'))) {
                        resolvedEmail = val;
                    } else if (!resolvedName && (kLow === 'name' || kLow === 'full_name' || kLow.includes('name'))) {
                        resolvedName = val;
                    } else if (!resolvedPhone && (f.type === 'phone' || kLow.includes('phone'))) {
                        resolvedPhone = val;
                    } else if (!resolvedCompany && kLow.includes('company')) {
                        resolvedCompany = val;
                    } else if (!resolvedMessage && (f.type === 'textarea' || kLow.includes('message') || kLow.includes('note'))) {
                        resolvedMessage = val;
                    }
                }
            }

            const res = await axios.post<{ message?: string }>(
                `/p/${pageSlug}/submit`,
                {
                    name: resolvedName || 'Website Visitor',
                    email: resolvedEmail,
                    phone: resolvedPhone || undefined,
                    company: resolvedCompany || undefined,
                    message: resolvedMessage || undefined,
                    lead_form_id: linkedLeadForm?.id || undefined,
                    custom_fields: linkedLeadForm ? customAnswers : undefined,
                    lead_tag: p.leadTag || undefined,
                    deal_value:
                        p.dealValue !== undefined && p.dealValue !== ''
                            ? Number(p.dealValue)
                            : undefined,
                },
            );
            setSubmittedMsg(
                p.successMessage ||
                    res.data?.message ||
                    'Thank you! We will be in touch soon.',
            );
            setLeadName('');
            setLeadEmail('');
            setLeadPhone('');
            setLeadCompany('');
            setLeadMessage('');
            setCustomAnswers({});
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                setSubmitError(
                    err.response?.data?.message ||
                        'Please check your details and try again.',
                );
            } else {
                setSubmitError('Unable to submit right now. Please try again.');
            }
        } finally {
            setSubmitting(false);
        }
    };

    const renderInner = () => {
    switch (block.type) {
        case 'navbar': {
            const links: Array<{ label: string; href: string }> = Array.isArray(
                p.links,
            )
                ? p.links
                : [];
            const isSticky = Boolean(p.sticky);
            return (
                <header
                    className={`border-b ${fontCls} ${
                        isSticky
                            ? isBuilder
                                ? 'sticky top-0 z-10 backdrop-blur-md'
                                : 'sticky top-0 z-30 backdrop-blur-md'
                            : ''
                    } ${
                        sec.isDark ? 'border-white/10' : 'border-slate-200/80'
                    } ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
                        <div className="flex items-center gap-2.5">
                            {p.logoUrl ? (
                                <img
                                    src={p.logoUrl}
                                    alt={p.brand || 'Logo'}
                                    className="h-8 w-auto max-w-[140px] object-contain"
                                />
                            ) : (
                                <span
                                    className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold text-white shadow-xs"
                                    style={{
                                        backgroundColor: sec.isDark
                                            ? 'rgba(255,255,255,0.18)'
                                            : primary,
                                    }}
                                >
                                    {(p.brand || 'M').charAt(0).toUpperCase()}
                                </span>
                            )}
                            <InlineEditable
                                value={p.brand || 'ModrixCRM'}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('brand', v)}
                                className="text-[16px] font-bold tracking-tight"
                            />
                        </div>

                        <nav
                            className={`items-center gap-6 text-[13.5px] font-medium ${
                                forceMobileNav ? 'hidden' : 'hidden md:flex'
                            }`}
                        >
                            {links.map((lnk, i) => (
                                <a
                                    key={i}
                                    href={lnk.href || '#'}
                                    onClick={preventNavInBuilder}
                                    className="opacity-80 transition hover:opacity-100"
                                >
                                    <InlineEditable
                                        value={lnk.label}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setArrayItemField(
                                                'links',
                                                i,
                                                'label',
                                                v,
                                            )
                                        }
                                    />
                                </a>
                            ))}
                        </nav>

                        <div
                            className={`items-center gap-3 ${
                                forceMobileNav ? 'hidden' : 'hidden md:flex'
                            }`}
                        >
                            {p.secondaryText && (
                                <a
                                    href={p.secondaryHref || '/login'}
                                    onClick={preventNavInBuilder}
                                    className="text-[13px] font-semibold opacity-85 hover:opacity-100"
                                >
                                    <InlineEditable
                                        value={p.secondaryText}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setProp('secondaryText', v)
                                        }
                                    />
                                </a>
                            )}
                            {p.ctaText && (
                                <a
                                    href={p.ctaHref || '#lead-capture'}
                                    onClick={preventNavInBuilder}
                                    className={`inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold shadow-xs transition hover:opacity-90 ${btnRadius} ${
                                        sec.isDark
                                            ? 'bg-white text-slate-900'
                                            : 'text-white'
                                    }`}
                                    style={
                                        sec.isDark
                                            ? undefined
                                            : { backgroundColor: primary }
                                    }
                                >
                                    <InlineEditable
                                        value={p.ctaText}
                                        enabled={inlineOn}
                                        onCommit={(v) => setProp('ctaText', v)}
                                    />
                                </a>
                            )}
                        </div>

                        {/* Mobile Hamburger Toggle */}
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                setMobileNavOpen((o) => !o);
                            }}
                            aria-label="Toggle Menu"
                            className={`rounded-lg border p-2 transition ${
                                forceMobileNav ? 'inline-flex' : 'inline-flex md:hidden'
                            } ${
                                sec.isDark
                                    ? 'border-white/20 text-white hover:bg-white/10'
                                    : 'border-slate-200 text-slate-800 hover:bg-slate-100'
                            }`}
                        >
                            {mobileNavOpen ? (
                                <X className="h-4 w-4" />
                            ) : (
                                <Menu className="h-4 w-4" />
                            )}
                        </button>
                    </div>

                    {/* Collapsible Mobile Navigation Menu */}
                    {mobileNavOpen && (
                        <div
                            className={`border-t px-6 py-4 ${
                                forceMobileNav ? 'block' : 'md:hidden'
                            } ${
                                sec.isDark
                                    ? 'border-white/10 bg-slate-950/95'
                                    : 'border-slate-200 bg-white'
                            }`}
                        >
                            <div className="flex flex-col space-y-3 text-sm font-medium">
                                {links.map((lnk, i) => (
                                    <a
                                        key={i}
                                        href={lnk.href || '#'}
                                        onClick={(e) => {
                                            preventNavInBuilder(e);
                                            if (!isBuilder) {
                                                setMobileNavOpen(false);
                                            }
                                        }}
                                        className="py-1 opacity-85 hover:opacity-100"
                                    >
                                        {lnk.label}
                                    </a>
                                ))}
                                <div className="flex flex-col gap-2 pt-2">
                                    {p.secondaryText && (
                                        <a
                                            href={p.secondaryHref || '/login'}
                                            onClick={preventNavInBuilder}
                                            className={`border px-4 py-2 text-center text-xs font-semibold ${btnRadius} ${
                                                sec.isDark
                                                    ? 'border-white/25 text-white'
                                                    : 'border-slate-300 text-slate-800'
                                            }`}
                                        >
                                            {p.secondaryText}
                                        </a>
                                    )}
                                    {p.ctaText && (
                                        <a
                                            href={p.ctaHref || '#lead-capture'}
                                            onClick={preventNavInBuilder}
                                            className={`px-4 py-2.5 text-center text-xs font-semibold ${btnRadius} ${
                                                sec.isDark
                                                    ? 'bg-white text-slate-900'
                                                    : 'text-white'
                                            }`}
                                            style={
                                                sec.isDark
                                                    ? undefined
                                                    : { backgroundColor: primary }
                                            }
                                        >
                                            {p.ctaText}
                                        </a>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </header>
            );
        }

        case 'hero_centered': {
            const pad = getPaddingClass(block.spacing, true);
            return (
                <section
                    id={p.anchor || undefined}
                    className={`relative overflow-hidden px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-white/10 blur-3xl" />
                    <div className="relative mx-auto max-w-4xl text-center">
                        {p.badge && (
                            <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-[12px] font-semibold ${
                                    sec.isDark
                                        ? 'border-white/20 bg-white/10 text-white'
                                        : 'border-slate-200 bg-slate-100 text-slate-700'
                                }`}
                            >
                                <Sparkles className="h-3.5 w-3.5" />
                                <InlineEditable
                                    value={p.badge}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('badge', v)}
                                />
                            </span>
                        )}

                        <InlineEditable
                            as="h1"
                            multiline
                            value={
                                p.headline ||
                                'Build stronger customer relationships'
                            }
                            enabled={inlineOn}
                            onCommit={(v) => setProp('headline', v)}
                            className="mt-6 text-3xl font-extrabold tracking-tight sm:text-5xl md:leading-[1.12]"
                        />

                        {(p.subheadline || inlineOn) && (
                            <InlineEditable
                                as="p"
                                multiline
                                value={p.subheadline || ''}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('subheadline', v)}
                                className={`mx-auto mt-5 max-w-2xl text-base leading-relaxed sm:text-lg ${
                                    sec.isDark
                                        ? 'text-white/85'
                                        : 'text-slate-600'
                                }`}
                            />
                        )}

                        <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
                            {p.primaryCtaText && (
                                <a
                                    href={p.primaryCtaHref || '#lead-capture'}
                                    onClick={preventNavInBuilder}
                                    className={`inline-flex items-center gap-2 px-6 py-3 text-[14px] font-semibold shadow-sm transition hover:opacity-95 ${btnRadius} ${
                                        sec.isDark
                                            ? 'bg-white text-slate-950'
                                            : 'text-white'
                                    }`}
                                    style={
                                        sec.isDark
                                            ? undefined
                                            : { backgroundColor: primary }
                                    }
                                >
                                    <InlineEditable
                                        value={p.primaryCtaText}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setProp('primaryCtaText', v)
                                        }
                                    />
                                    <ArrowRight className="h-4 w-4" />
                                </a>
                            )}
                            {p.secondaryCtaText && (
                                <a
                                    href={p.secondaryCtaHref || '#features'}
                                    onClick={preventNavInBuilder}
                                    className={`inline-flex items-center gap-2 border px-6 py-3 text-[14px] font-semibold transition ${btnRadius} ${
                                        sec.isDark
                                            ? 'border-white/30 bg-white/10 text-white hover:bg-white/20'
                                            : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                                    }`}
                                >
                                    <InlineEditable
                                        value={p.secondaryCtaText}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setProp('secondaryCtaText', v)
                                        }
                                    />
                                </a>
                            )}
                        </div>

                        {p.trustNote && (
                            <InlineEditable
                                as="p"
                                value={p.trustNote}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('trustNote', v)}
                                className={`mt-6 text-[12.5px] ${
                                    sec.isDark
                                        ? 'text-white/70'
                                        : 'text-slate-500'
                                }`}
                            />
                        )}
                    </div>
                </section>
            );
        }

        case 'hero_split': {
            const bullets: string[] = Array.isArray(p.bullets) ? p.bullets : [];
            const pad = getPaddingClass(block.spacing, true);
            return (
                <section
                    id={p.anchor || undefined}
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-12">
                        <div className="lg:col-span-7">
                            {p.badge && (
                                <span
                                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold"
                                    style={{
                                        backgroundColor: sec.isDark
                                            ? 'rgba(255,255,255,0.14)'
                                            : `${primary}14`,
                                        color: sec.isDark ? '#fff' : primary,
                                    }}
                                >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    <InlineEditable
                                        value={p.badge}
                                        enabled={inlineOn}
                                        onCommit={(v) => setProp('badge', v)}
                                    />
                                </span>
                            )}
                            <InlineEditable
                                as="h1"
                                multiline
                                value={p.headline || ''}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('headline', v)}
                                className="mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl sm:leading-[1.12]"
                            />
                            {p.subheadline && (
                                <InlineEditable
                                    as="p"
                                    multiline
                                    value={p.subheadline}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('subheadline', v)}
                                    className={`mt-4 text-base leading-relaxed sm:text-lg ${
                                        sec.isDark
                                            ? 'text-white/80'
                                            : 'text-slate-600'
                                    }`}
                                />
                            )}
                            {bullets.length > 0 && (
                                <ul className="mt-6 space-y-2.5">
                                    {bullets.map((b, i) => (
                                        <li
                                            key={i}
                                            className="flex items-center gap-2.5 text-[14px] font-medium"
                                        >
                                            <CheckCircle2
                                                className="h-4 w-4 shrink-0"
                                                style={{
                                                    color: sec.isDark
                                                        ? '#6EE7B7'
                                                        : accent,
                                                }}
                                            />
                                            <InlineEditable
                                                value={b}
                                                enabled={inlineOn}
                                                onCommit={(v) =>
                                                    setStringArrayItem(
                                                        'bullets',
                                                        i,
                                                        v,
                                                    )
                                                }
                                            />
                                        </li>
                                    ))}
                                </ul>
                            )}
                            <div className="mt-8 flex flex-wrap items-center gap-3">
                                {p.primaryCtaText && (
                                    <a
                                        href={p.primaryCtaHref || '#lead-capture'}
                                        onClick={preventNavInBuilder}
                                        className={`inline-flex items-center gap-2 px-6 py-3 text-[14px] font-semibold shadow-sm transition hover:opacity-95 ${btnRadius} ${
                                            sec.isDark
                                                ? 'bg-white text-slate-950'
                                                : 'text-white'
                                        }`}
                                        style={
                                            sec.isDark
                                                ? undefined
                                                : { backgroundColor: primary }
                                        }
                                    >
                                        <InlineEditable
                                            value={p.primaryCtaText}
                                            enabled={inlineOn}
                                            onCommit={(v) =>
                                                setProp('primaryCtaText', v)
                                            }
                                        />
                                        <ArrowRight className="h-4 w-4" />
                                    </a>
                                )}
                                {p.secondaryCtaText && (
                                    <a
                                        href={p.secondaryCtaHref || '#features'}
                                        onClick={preventNavInBuilder}
                                        className={`inline-flex items-center border px-5 py-3 text-[14px] font-semibold ${btnRadius} ${
                                            sec.isDark
                                                ? 'border-white/25 text-white hover:bg-white/10'
                                                : 'border-slate-300 text-slate-800 hover:bg-slate-50'
                                        }`}
                                    >
                                        <InlineEditable
                                            value={p.secondaryCtaText}
                                            enabled={inlineOn}
                                            onCommit={(v) =>
                                                setProp('secondaryCtaText', v)
                                            }
                                        />
                                    </a>
                                )}
                            </div>
                        </div>

                        <div className="lg:col-span-5">
                            {p.imageUrl ? (
                                <div className="group/media relative">
                                    <img
                                        src={p.imageUrl}
                                        alt={p.headline || 'Showcase'}
                                        className="w-full rounded-2xl border border-slate-200/60 object-cover shadow-xl"
                                    />
                                    {inlineOn && onPickImage && (
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onPickImage((url) =>
                                                    setProp('imageUrl', url),
                                                );
                                            }}
                                            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900/85 px-3 py-1.5 text-xs font-semibold text-white opacity-0 shadow-lg backdrop-blur transition group-hover/media:opacity-100 hover:bg-slate-900"
                                        >
                                            <ImagePlus className="h-3.5 w-3.5" />
                                            Change Photo
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div
                                    data-pb-card="1"
                                    className="relative rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl"
                                >
                                    {inlineOn && onPickImage && (
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onPickImage((url) =>
                                                    setProp('imageUrl', url),
                                                );
                                            }}
                                            className="mb-3 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-50"
                                        >
                                            <ImagePlus className="h-3 w-3" />
                                            Replace Card with Photo
                                        </button>
                                    )}
                                    <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                                        <div>
                                            <InlineEditable
                                                as="div"
                                                value={
                                                    p.cardMetricLabel ||
                                                    'Live Revenue Radar'
                                                }
                                                enabled={inlineOn}
                                                onCommit={(v) =>
                                                    setProp(
                                                        'cardMetricLabel',
                                                        v,
                                                    )
                                                }
                                                className="text-xs font-semibold uppercase tracking-wider text-slate-400"
                                            />
                                            <InlineEditable
                                                as="div"
                                                value={
                                                    p.cardMetricValue ||
                                                    '$284,500'
                                                }
                                                enabled={inlineOn}
                                                onCommit={(v) =>
                                                    setProp(
                                                        'cardMetricValue',
                                                        v,
                                                    )
                                                }
                                                className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900"
                                            />
                                        </div>
                                        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                                            <TrendingUp className="h-5 w-5" />
                                        </span>
                                    </div>
                                    <div className="mt-4 space-y-2.5">
                                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                                            <div
                                                className="h-full w-4/5 rounded-full"
                                                style={{
                                                    backgroundColor: primary,
                                                }}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between text-xs font-semibold text-emerald-600">
                                            <InlineEditable
                                                value={
                                                    p.cardMetricTrend ||
                                                    '+38% vs prior period'
                                                }
                                                enabled={inlineOn}
                                                onCommit={(v) =>
                                                    setProp(
                                                        'cardMetricTrend',
                                                        v,
                                                    )
                                                }
                                            />
                                            <span>Active</span>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </section>
            );
        }

        case 'logo_cloud': {
            const logos: string[] = Array.isArray(p.logos) ? p.logos : [];
            return (
                <section
                    className={`border-y border-slate-200/60 px-6 py-10 ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto max-w-6xl text-center">
                        {p.headline && (
                            <InlineEditable
                                as="p"
                                value={p.headline}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('headline', v)}
                                className="text-[11px] font-bold uppercase tracking-widest opacity-60"
                            />
                        )}
                        <div className="mt-5 flex flex-wrap items-center justify-center gap-8 sm:gap-12">
                            {logos.map((logo, i) => (
                                <InlineEditable
                                    key={i}
                                    value={logo}
                                    enabled={inlineOn}
                                    onCommit={(v) =>
                                        setStringArrayItem('logos', i, v)
                                    }
                                    className="text-base font-bold tracking-tight opacity-60 transition hover:opacity-100 sm:text-lg"
                                />
                            ))}
                        </div>
                    </div>
                </section>
            );
        }

        case 'stats_bar': {
            const items: Array<{ value: string; label: string }> = Array.isArray(
                p.items,
            )
                ? p.items
                : [];
            return (
                <section
                    className={`border-b border-slate-200/60 px-6 py-12 ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 md:grid-cols-4">
                        {items.map((stat, i) => (
                            <div key={i} className="text-center">
                                <InlineEditable
                                    as="div"
                                    value={stat.value}
                                    enabled={inlineOn}
                                    onCommit={(v) =>
                                        setArrayItemField(
                                            'items',
                                            i,
                                            'value',
                                            v,
                                        )
                                    }
                                    className="pb-stat-value text-3xl font-extrabold tracking-tight sm:text-4xl"
                                    style={
                                        sec.isDark
                                            ? undefined
                                            : { color: primary }
                                    }
                                />
                                <InlineEditable
                                    as="div"
                                    value={stat.label}
                                    enabled={inlineOn}
                                    onCommit={(v) =>
                                        setArrayItemField(
                                            'items',
                                            i,
                                            'label',
                                            v,
                                        )
                                    }
                                    className="mt-1 text-xs font-medium opacity-75 sm:text-sm"
                                />
                            </div>
                        ))}
                    </div>
                </section>
            );
        }

        case 'features_grid': {
            const items: Array<{
                icon?: string;
                title: string;
                description: string;
            }> = Array.isArray(p.items) ? p.items : [];
            const cols =
                Number(p.columns) === 2
                    ? 'md:grid-cols-2'
                    : Number(p.columns) === 4
                      ? 'md:grid-cols-2 lg:grid-cols-4'
                      : 'md:grid-cols-3';
            const pad = getPaddingClass(block.spacing);
            return (
                <section
                    id={p.anchor || undefined}
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto max-w-6xl">
                        <div className="mx-auto max-w-2xl text-center">
                            {p.eyebrow && (
                                <InlineEditable
                                    as="div"
                                    value={p.eyebrow}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('eyebrow', v)}
                                    className="text-xs font-bold uppercase tracking-wider"
                                    style={{
                                        color: sec.isDark ? '#93C5FD' : accent,
                                    }}
                                />
                            )}
                            <InlineEditable
                                as="h2"
                                multiline
                                value={p.headline || ''}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('headline', v)}
                                className="mt-2 text-2xl font-extrabold tracking-tight sm:text-4xl"
                            />
                            {p.subheadline && (
                                <InlineEditable
                                    as="p"
                                    multiline
                                    value={p.subheadline}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('subheadline', v)}
                                    className="mt-3 text-base opacity-75"
                                />
                            )}
                        </div>

                        <div className={`mt-12 grid gap-6 ${cols}`}>
                            {items.map((item, i) => (
                                <div
                                    key={i}
                                    className={`rounded-2xl border p-6 transition ${
                                        sec.isDark
                                            ? 'border-white/10 bg-white/5'
                                            : 'border-slate-200/80 bg-white shadow-xs hover:shadow-md'
                                    }`}
                                >
                                    <div
                                        className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl"
                                        style={{
                                            backgroundColor: sec.isDark
                                                ? 'rgba(255,255,255,0.12)'
                                                : `${primary}14`,
                                        }}
                                    >
                                        <FeatureIcon
                                            name={item.icon}
                                            color={sec.isDark ? '#fff' : primary}
                                        />
                                    </div>
                                    <InlineEditable
                                        as="h3"
                                        value={item.title}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setArrayItemField(
                                                'items',
                                                i,
                                                'title',
                                                v,
                                            )
                                        }
                                        className="text-base font-bold"
                                    />
                                    <InlineEditable
                                        as="p"
                                        multiline
                                        value={item.description}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setArrayItemField(
                                                'items',
                                                i,
                                                'description',
                                                v,
                                            )
                                        }
                                        className="mt-2 text-sm leading-relaxed opacity-75"
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            );
        }

        case 'bento_showcase': {
            const items: Array<{
                badge?: string;
                title: string;
                description: string;
                span?: 'wide' | 'normal';
            }> = Array.isArray(p.items) ? p.items : [];
            const pad = getPaddingClass(block.spacing);
            return (
                <section
                    id={p.anchor || undefined}
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto max-w-6xl">
                        <div className="max-w-2xl">
                            {p.eyebrow && (
                                <InlineEditable
                                    as="div"
                                    value={p.eyebrow}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('eyebrow', v)}
                                    className="text-xs font-bold uppercase tracking-wider opacity-75"
                                />
                            )}
                            <InlineEditable
                                as="h2"
                                multiline
                                value={p.headline || ''}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('headline', v)}
                                className="mt-2 text-2xl font-extrabold tracking-tight sm:text-4xl"
                            />
                            {p.subheadline && (
                                <InlineEditable
                                    as="p"
                                    multiline
                                    value={p.subheadline}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('subheadline', v)}
                                    className="mt-2 text-base opacity-75"
                                />
                            )}
                        </div>

                        <div className="mt-10 grid gap-5 md:grid-cols-3">
                            {items.map((item, i) => (
                                <div
                                    key={i}
                                    className={`rounded-2xl border p-6 ${
                                        item.span === 'wide'
                                            ? 'md:col-span-2'
                                            : 'md:col-span-1'
                                    } ${
                                        sec.isDark
                                            ? 'border-white/10 bg-white/[0.06]'
                                            : 'border-slate-200 bg-slate-50'
                                    }`}
                                >
                                    {item.badge && (
                                        <span
                                            className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                                            style={{
                                                backgroundColor: sec.isDark
                                                    ? 'rgba(255,255,255,0.14)'
                                                    : `${accent}18`,
                                                color: sec.isDark
                                                    ? '#fff'
                                                    : accent,
                                            }}
                                        >
                                            <InlineEditable
                                                value={item.badge}
                                                enabled={inlineOn}
                                                onCommit={(v) =>
                                                    setArrayItemField(
                                                        'items',
                                                        i,
                                                        'badge',
                                                        v,
                                                    )
                                                }
                                            />
                                        </span>
                                    )}
                                    <InlineEditable
                                        as="h3"
                                        value={item.title}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setArrayItemField(
                                                'items',
                                                i,
                                                'title',
                                                v,
                                            )
                                        }
                                        className="mt-3 text-lg font-bold"
                                    />
                                    <InlineEditable
                                        as="p"
                                        multiline
                                        value={item.description}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setArrayItemField(
                                                'items',
                                                i,
                                                'description',
                                                v,
                                            )
                                        }
                                        className="mt-2 text-sm leading-relaxed opacity-80"
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            );
        }

        case 'content_media': {
            const bullets: string[] = Array.isArray(p.bullets) ? p.bullets : [];
            const mediaFirst = p.mediaPosition === 'left';
            const pad = getPaddingClass(block.spacing);
            return (
                <section
                    id={p.anchor || undefined}
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto grid max-w-6xl items-center gap-12 md:grid-cols-2">
                        <div className={mediaFirst ? 'md:order-2' : ''}>
                            {p.eyebrow && (
                                <InlineEditable
                                    as="div"
                                    value={p.eyebrow}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('eyebrow', v)}
                                    className="text-xs font-bold uppercase tracking-wider"
                                    style={{
                                        color: sec.isDark ? '#93C5FD' : accent,
                                    }}
                                />
                            )}
                            <InlineEditable
                                as="h2"
                                multiline
                                value={p.headline || ''}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('headline', v)}
                                className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl"
                            />
                            {p.body && (
                                <InlineEditable
                                    as="p"
                                    multiline
                                    value={p.body}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('body', v)}
                                    className="mt-4 text-sm leading-relaxed opacity-80 sm:text-base"
                                />
                            )}
                            {bullets.length > 0 && (
                                <ul className="mt-5 space-y-2">
                                    {bullets.map((b, i) => (
                                        <li
                                            key={i}
                                            className="flex items-center gap-2 text-sm font-medium"
                                        >
                                            <Check
                                                className="h-4 w-4 shrink-0"
                                                style={{
                                                    color: sec.isDark
                                                        ? '#6EE7B7'
                                                        : primary,
                                                }}
                                            />
                                            <InlineEditable
                                                value={b}
                                                enabled={inlineOn}
                                                onCommit={(v) =>
                                                    setStringArrayItem(
                                                        'bullets',
                                                        i,
                                                        v,
                                                    )
                                                }
                                            />
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {p.ctaText && (
                                <a
                                    data-pb-btn="1"
                                    href={p.ctaHref || '#lead-capture'}
                                    onClick={preventNavInBuilder}
                                    className={`mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white shadow-xs ${btnRadius}`}
                                    style={{ backgroundColor: primary }}
                                >
                                    <InlineEditable
                                        value={p.ctaText}
                                        enabled={inlineOn}
                                        onCommit={(v) => setProp('ctaText', v)}
                                    />
                                    <ArrowRight className="h-4 w-4" />
                                </a>
                            )}
                        </div>

                        <div className={mediaFirst ? 'md:order-1' : ''}>
                            {p.imageUrl ? (
                                <div className="group/media relative">
                                    <img
                                        src={p.imageUrl}
                                        alt={p.headline || 'Media'}
                                        className="w-full rounded-2xl border border-slate-200 object-cover shadow-lg"
                                    />
                                    {inlineOn && onPickImage && (
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onPickImage((url) =>
                                                    setProp('imageUrl', url),
                                                );
                                            }}
                                            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900/85 px-3 py-1.5 text-xs font-semibold text-white opacity-0 shadow-lg backdrop-blur transition group-hover/media:opacity-100 hover:bg-slate-900"
                                        >
                                            <ImagePlus className="h-3.5 w-3.5" />
                                            Change Image
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div
                                    onClick={(e) => {
                                        if (inlineOn && onPickImage) {
                                            e.stopPropagation();
                                            onPickImage((url) =>
                                                setProp('imageUrl', url),
                                            );
                                        }
                                    }}
                                    className={`flex aspect-video w-full flex-col items-center justify-center rounded-2xl border p-8 text-center text-white shadow-lg ${
                                        inlineOn && onPickImage
                                            ? 'cursor-pointer transition hover:opacity-95'
                                            : ''
                                    }`}
                                    style={{
                                        background: `linear-gradient(135deg, ${primary} 0%, ${accent} 100%)`,
                                    }}
                                >
                                    <ImagePlus className="h-10 w-10 opacity-90" />
                                    <div className="mt-3 text-lg font-bold">
                                        {inlineOn
                                            ? 'Click to Choose or Upload Image'
                                            : 'Connected CRM & Delivery Timeline'}
                                    </div>
                                    <p className="mt-1 max-w-xs text-xs text-white/80">
                                        {inlineOn
                                            ? 'Pick from your Media Library, Stock Photos, or upload a screenshot.'
                                            : 'Unified customer lifecycle from lead to invoice.'}
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                </section>
            );
        }

        case 'video_showcase': {
            const embed = toEmbedUrl(p.videoUrl);
            const pad = getPaddingClass(block.spacing);
            return (
                <section
                    id={p.anchor || undefined}
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto max-w-5xl text-center">
                        {p.eyebrow && (
                            <InlineEditable
                                as="div"
                                value={p.eyebrow}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('eyebrow', v)}
                                className="text-xs font-bold uppercase tracking-wider opacity-80"
                            />
                        )}
                        <InlineEditable
                            as="h2"
                            multiline
                            value={p.headline || 'Product Tour'}
                            enabled={inlineOn}
                            onCommit={(v) => setProp('headline', v)}
                            className="mt-2 text-2xl font-extrabold tracking-tight sm:text-4xl"
                        />
                        {p.subheadline && (
                            <InlineEditable
                                as="p"
                                multiline
                                value={p.subheadline}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('subheadline', v)}
                                className="mx-auto mt-3 max-w-2xl text-base opacity-80"
                            />
                        )}

                        <div className="mt-10 overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl">
                            {embed ? (
                                <iframe
                                    src={embed}
                                    title={p.headline || 'Video Tour'}
                                    className="aspect-video w-full"
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                    allowFullScreen
                                />
                            ) : (
                                <div
                                    onClick={(e) => {
                                        if (!inlineOn) return;
                                        e.stopPropagation();
                                        const nextUrl = window.prompt(
                                            'Paste a YouTube or Vimeo video URL:',
                                            p.videoUrl || '',
                                        );
                                        if (nextUrl !== null) {
                                            setProp('videoUrl', nextUrl.trim());
                                        }
                                    }}
                                    className={`flex aspect-video w-full flex-col items-center justify-center p-8 text-white ${
                                        inlineOn
                                            ? 'cursor-pointer transition hover:opacity-95'
                                            : ''
                                    }`}
                                    style={{
                                        background: `radial-gradient(circle at center, ${accent}55 0%, #0F172A 75%)`,
                                    }}
                                >
                                    <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-slate-950 shadow-xl">
                                        <Play className="ml-1 h-6 w-6 fill-current" />
                                    </span>
                                    <p className="mt-4 text-sm font-semibold">
                                        {inlineOn
                                            ? 'Click here to set YouTube or Vimeo URL'
                                            : 'Interactive Video Walkthrough'}
                                    </p>
                                </div>
                            )}
                        </div>
                        {p.caption && (
                            <InlineEditable
                                as="p"
                                value={p.caption}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('caption', v)}
                                className="mt-3 text-xs opacity-70"
                            />
                        )}
                    </div>
                </section>
            );
        }

        case 'team_grid': {
            const items: Array<{ name: string; role?: string; bio?: string }> =
                Array.isArray(p.items) ? p.items : [];
            const pad = getPaddingClass(block.spacing);
            return (
                <section
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto max-w-6xl">
                        <div className="mx-auto max-w-2xl text-center">
                            {p.eyebrow && (
                                <InlineEditable
                                    as="div"
                                    value={p.eyebrow}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('eyebrow', v)}
                                    className="text-xs font-bold uppercase tracking-wider"
                                    style={{
                                        color: sec.isDark ? '#93C5FD' : accent,
                                    }}
                                />
                            )}
                            <InlineEditable
                                as="h2"
                                multiline
                                value={p.headline || 'Our Team'}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('headline', v)}
                                className="mt-2 text-2xl font-extrabold tracking-tight sm:text-4xl"
                            />
                            {p.subheadline && (
                                <InlineEditable
                                    as="p"
                                    multiline
                                    value={p.subheadline}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('subheadline', v)}
                                    className="mt-2 text-base opacity-75"
                                />
                            )}
                        </div>

                        <div className="mt-12 grid gap-6 md:grid-cols-3">
                            {items.map((member, i) => (
                                <div
                                    key={i}
                                    className={`rounded-2xl border p-6 text-center ${
                                        sec.isDark
                                            ? 'border-white/10 bg-white/5'
                                            : 'border-slate-200 bg-white shadow-xs'
                                    }`}
                                >
                                    <div
                                        className="mx-auto flex h-14 w-14 items-center justify-center rounded-full text-lg font-bold text-white"
                                        style={{ backgroundColor: primary }}
                                    >
                                        {(member.name || 'T')
                                            .split(' ')
                                            .map((w) => w[0])
                                            .join('')
                                            .slice(0, 2)
                                            .toUpperCase()}
                                    </div>
                                    <InlineEditable
                                        as="h3"
                                        value={member.name}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setArrayItemField(
                                                'items',
                                                i,
                                                'name',
                                                v,
                                            )
                                        }
                                        className="mt-4 text-base font-bold"
                                    />
                                    {member.role && (
                                        <InlineEditable
                                            as="div"
                                            value={member.role}
                                            enabled={inlineOn}
                                            onCommit={(v) =>
                                                setArrayItemField(
                                                    'items',
                                                    i,
                                                    'role',
                                                    v,
                                                )
                                            }
                                            className="mt-0.5 text-xs font-semibold opacity-70"
                                        />
                                    )}
                                    {member.bio && (
                                        <InlineEditable
                                            as="p"
                                            multiline
                                            value={member.bio}
                                            enabled={inlineOn}
                                            onCommit={(v) =>
                                                setArrayItemField(
                                                    'items',
                                                    i,
                                                    'bio',
                                                    v,
                                                )
                                            }
                                            className="mt-2.5 text-xs leading-relaxed opacity-80"
                                        />
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            );
        }

        case 'pricing_table': {
            const tiers: Array<{
                name: string;
                price: string;
                period?: string;
                description?: string;
                highlighted?: boolean;
                badge?: string;
                ctaText?: string;
                ctaHref?: string;
                features?: string[];
            }> = Array.isArray(p.tiers) ? p.tiers : [];
            const pad = getPaddingClass(block.spacing);
            return (
                <section
                    id={p.anchor || undefined}
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto max-w-6xl">
                        <div className="mx-auto max-w-2xl text-center">
                            {p.eyebrow && (
                                <InlineEditable
                                    as="div"
                                    value={p.eyebrow}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('eyebrow', v)}
                                    className="text-xs font-bold uppercase tracking-wider"
                                    style={{
                                        color: sec.isDark ? '#93C5FD' : accent,
                                    }}
                                />
                            )}
                            <InlineEditable
                                as="h2"
                                multiline
                                value={p.headline || ''}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('headline', v)}
                                className="mt-2 text-2xl font-extrabold tracking-tight sm:text-4xl"
                            />
                            {p.subheadline && (
                                <InlineEditable
                                    as="p"
                                    multiline
                                    value={p.subheadline}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('subheadline', v)}
                                    className="mt-3 text-base opacity-75"
                                />
                            )}
                        </div>

                        <div className="mt-12 grid gap-6 lg:grid-cols-3">
                            {tiers.map((t, i) => (
                                <div
                                    key={i}
                                    className={`relative flex flex-col justify-between rounded-2xl border bg-white p-7 text-slate-900 shadow-xs ${
                                        t.highlighted
                                            ? 'ring-2 shadow-xl'
                                            : 'border-slate-200'
                                    }`}
                                    style={
                                        t.highlighted
                                            ? {
                                                  borderColor: primary,
                                                  boxShadow: `0 12px 32px -12px ${primary}40`,
                                              }
                                            : undefined
                                    }
                                >
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <InlineEditable
                                                as="h3"
                                                value={t.name}
                                                enabled={inlineOn}
                                                onCommit={(v) =>
                                                    setArrayItemField(
                                                        'tiers',
                                                        i,
                                                        'name',
                                                        v,
                                                    )
                                                }
                                                className="text-lg font-bold"
                                            />
                                            {t.badge && (
                                                <span
                                                    className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                                                    style={{
                                                        backgroundColor: primary,
                                                    }}
                                                >
                                                    <InlineEditable
                                                        value={t.badge}
                                                        enabled={inlineOn}
                                                        onCommit={(v) =>
                                                            setArrayItemField(
                                                                'tiers',
                                                                i,
                                                                'badge',
                                                                v,
                                                            )
                                                        }
                                                    />
                                                </span>
                                            )}
                                        </div>
                                        {t.description && (
                                            <InlineEditable
                                                as="p"
                                                multiline
                                                value={t.description}
                                                enabled={inlineOn}
                                                onCommit={(v) =>
                                                    setArrayItemField(
                                                        'tiers',
                                                        i,
                                                        'description',
                                                        v,
                                                    )
                                                }
                                                className="mt-2 text-xs text-slate-500"
                                            />
                                        )}
                                        <div className="mt-5 flex items-baseline gap-1">
                                            <InlineEditable
                                                value={t.price}
                                                enabled={inlineOn}
                                                onCommit={(v) =>
                                                    setArrayItemField(
                                                        'tiers',
                                                        i,
                                                        'price',
                                                        v,
                                                    )
                                                }
                                                className="text-4xl font-extrabold tracking-tight"
                                            />
                                            {t.period && (
                                                <span className="text-xs font-medium text-slate-500">
                                                    {t.period}
                                                </span>
                                            )}
                                        </div>
                                        <ul className="mt-6 space-y-2.5 text-sm text-slate-700">
                                            {(t.features || []).map((f, fi) => (
                                                <li
                                                    key={fi}
                                                    className="flex items-start gap-2"
                                                >
                                                    <Check
                                                        className="mt-0.5 h-4 w-4 shrink-0"
                                                        style={{
                                                            color: primary,
                                                        }}
                                                    />
                                                    <InlineEditable
                                                        value={f}
                                                        enabled={inlineOn}
                                                        onCommit={(v) => {
                                                            const nextFeatures =
                                                                [
                                                                    ...(t.features ||
                                                                        []),
                                                                ];
                                                            nextFeatures[fi] = v;
                                                            setArrayItemField(
                                                                'tiers',
                                                                i,
                                                                'features',
                                                                nextFeatures,
                                                            );
                                                        }}
                                                    />
                                                </li>
                                            ))}
                                        </ul>
                                    </div>

                                    <a
                                        href={t.ctaHref || '#lead-capture'}
                                        onClick={preventNavInBuilder}
                                        className={`mt-8 flex w-full items-center justify-center px-4 py-2.5 text-sm font-semibold transition ${btnRadius} ${
                                            t.highlighted
                                                ? 'text-white hover:opacity-90'
                                                : 'border border-slate-300 bg-slate-50 text-slate-900 hover:bg-slate-100'
                                        }`}
                                        style={
                                            t.highlighted
                                                ? { backgroundColor: primary }
                                                : undefined
                                        }
                                    >
                                        <InlineEditable
                                            value={t.ctaText || 'Get Started'}
                                            enabled={inlineOn}
                                            onCommit={(v) =>
                                                setArrayItemField(
                                                    'tiers',
                                                    i,
                                                    'ctaText',
                                                    v,
                                                )
                                            }
                                        />
                                    </a>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            );
        }

        case 'testimonials': {
            const items: Array<{
                quote: string;
                author: string;
                role?: string;
            }> = Array.isArray(p.items) ? p.items : [];
            const pad = getPaddingClass(block.spacing);
            return (
                <section
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto max-w-6xl">
                        <div className="mx-auto max-w-2xl text-center">
                            {p.eyebrow && (
                                <InlineEditable
                                    as="div"
                                    value={p.eyebrow}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('eyebrow', v)}
                                    className="text-xs font-bold uppercase tracking-wider"
                                    style={{
                                        color: sec.isDark ? '#93C5FD' : accent,
                                    }}
                                />
                            )}
                            <InlineEditable
                                as="h2"
                                multiline
                                value={p.headline || ''}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('headline', v)}
                                className="mt-2 text-2xl font-extrabold tracking-tight sm:text-4xl"
                            />
                        </div>

                        <div className="mt-12 grid gap-6 md:grid-cols-3">
                            {items.map((item, i) => (
                                <div
                                    key={i}
                                    className={`flex flex-col justify-between rounded-2xl border p-6 ${
                                        sec.isDark
                                            ? 'border-white/10 bg-white/5'
                                            : 'border-slate-200 bg-white shadow-xs'
                                    }`}
                                >
                                    <div>
                                        <div className="mb-3 flex items-center gap-0.5 text-amber-400">
                                            {[0, 1, 2, 3, 4].map((s) => (
                                                <Star
                                                    key={s}
                                                    className="h-4 w-4 fill-current"
                                                />
                                            ))}
                                        </div>
                                        <p className="text-sm leading-relaxed opacity-90">
                                            &ldquo;
                                            <InlineEditable
                                                multiline
                                                value={item.quote}
                                                enabled={inlineOn}
                                                onCommit={(v) =>
                                                    setArrayItemField(
                                                        'items',
                                                        i,
                                                        'quote',
                                                        v,
                                                    )
                                                }
                                            />
                                            &rdquo;
                                        </p>
                                    </div>
                                    <div className="mt-5 border-t border-slate-200/50 pt-3">
                                        <InlineEditable
                                            as="div"
                                            value={item.author}
                                            enabled={inlineOn}
                                            onCommit={(v) =>
                                                setArrayItemField(
                                                    'items',
                                                    i,
                                                    'author',
                                                    v,
                                                )
                                            }
                                            className="text-sm font-bold"
                                        />
                                        {item.role && (
                                            <InlineEditable
                                                as="div"
                                                value={item.role}
                                                enabled={inlineOn}
                                                onCommit={(v) =>
                                                    setArrayItemField(
                                                        'items',
                                                        i,
                                                        'role',
                                                        v,
                                                    )
                                                }
                                                className="text-xs opacity-70"
                                            />
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            );
        }

        case 'lead_form': {
            const pad = getPaddingClass(block.spacing);
            return (
                <section
                    id={p.anchor || 'lead-capture'}
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto max-w-xl">
                        <div className="text-center">
                            {p.eyebrow && (
                                <InlineEditable
                                    as="div"
                                    value={p.eyebrow}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('eyebrow', v)}
                                    className="text-xs font-bold uppercase tracking-wider"
                                    style={{
                                        color: sec.isDark ? '#93C5FD' : accent,
                                    }}
                                />
                            )}
                            <InlineEditable
                                as="h2"
                                multiline
                                value={p.headline || 'Get in touch with our team'}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('headline', v)}
                                className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl"
                            />
                            {p.subheadline && (
                                <InlineEditable
                                    as="p"
                                    multiline
                                    value={p.subheadline}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('subheadline', v)}
                                    className="mt-2 text-sm opacity-75"
                                />
                            )}
                        </div>

                        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-lg sm:p-8">
                            {submittedMsg ? (
                                <div className="py-6 text-center">
                                    <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                                    <p className="mt-3 text-base font-semibold text-slate-900">
                                        {submittedMsg}
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => setSubmittedMsg(null)}
                                        className="mt-4 text-xs font-semibold underline opacity-70 hover:opacity-100"
                                    >
                                        Submit another response
                                    </button>
                                </div>
                            ) : (
                                <form
                                    onSubmit={handleLeadSubmit}
                                    className="space-y-4"
                                >
                                    {linkedLeadForm &&
                                    Array.isArray(linkedLeadForm.fields) &&
                                    linkedLeadForm.fields.length > 0 ? (
                                        <>
                                            {isBuilder && (
                                                <div className="rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-1.5 text-[11px] font-semibold text-blue-700">
                                                    Connected CRM Form: {linkedLeadForm.name}
                                                </div>
                                            )}
                                            <div className="space-y-3.5">
                                                {linkedLeadForm.fields.map(
                                                    (field) => (
                                                        <div key={field.key}>
                                                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                                                                {field.label}
                                                                {field.required
                                                                    ? ' *'
                                                                    : ''}
                                                            </label>
                                                            {field.type ===
                                                            'textarea' ? (
                                                                <textarea
                                                                    rows={3}
                                                                    required={Boolean(
                                                                        field.required,
                                                                    )}
                                                                    value={
                                                                        customAnswers[
                                                                            field
                                                                                .key
                                                                        ] || ''
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        setCustomAnswers(
                                                                            (
                                                                                prev,
                                                                            ) => ({
                                                                                ...prev,
                                                                                [field.key]:
                                                                                    e
                                                                                        .target
                                                                                        .value,
                                                                            }),
                                                                        )
                                                                    }
                                                                    placeholder={
                                                                        field.placeholder ||
                                                                        ''
                                                                    }
                                                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                                                                />
                                                            ) : field.type ===
                                                              'select' ? (
                                                                <select
                                                                    required={Boolean(
                                                                        field.required,
                                                                    )}
                                                                    value={
                                                                        customAnswers[
                                                                            field
                                                                                .key
                                                                        ] || ''
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        setCustomAnswers(
                                                                            (
                                                                                prev,
                                                                            ) => ({
                                                                                ...prev,
                                                                                [field.key]:
                                                                                    e
                                                                                        .target
                                                                                        .value,
                                                                            }),
                                                                        )
                                                                    }
                                                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                                                                >
                                                                    <option value="">
                                                                        {field.placeholder ||
                                                                            'Select an option...'}
                                                                    </option>
                                                                    {(
                                                                        field.options ||
                                                                        []
                                                                    ).map(
                                                                        (
                                                                            opt,
                                                                            oi,
                                                                        ) => (
                                                                            <option
                                                                                key={
                                                                                    oi
                                                                                }
                                                                                value={
                                                                                    opt
                                                                                }
                                                                            >
                                                                                {
                                                                                    opt
                                                                                }
                                                                            </option>
                                                                        ),
                                                                    )}
                                                                </select>
                                                            ) : field.type ===
                                                              'checkbox' ? (
                                                                <label className="flex items-center gap-2 text-xs text-slate-700">
                                                                    <input
                                                                        type="checkbox"
                                                                        required={Boolean(
                                                                            field.required,
                                                                        )}
                                                                        checked={
                                                                            customAnswers[
                                                                                field
                                                                                    .key
                                                                            ] ===
                                                                            'Yes'
                                                                        }
                                                                        onChange={(
                                                                            e,
                                                                        ) =>
                                                                            setCustomAnswers(
                                                                                (
                                                                                    prev,
                                                                                ) => ({
                                                                                    ...prev,
                                                                                    [field.key]:
                                                                                        e
                                                                                            .target
                                                                                            .checked
                                                                                            ? 'Yes'
                                                                                            : '',
                                                                                }),
                                                                            )
                                                                        }
                                                                        className="rounded border-slate-300"
                                                                    />
                                                                    <span>
                                                                        {field.placeholder ||
                                                                            field.label}
                                                                    </span>
                                                                </label>
                                                            ) : (
                                                                <input
                                                                    type={
                                                                        field.type ===
                                                                        'phone'
                                                                            ? 'tel'
                                                                            : field.type
                                                                    }
                                                                    required={Boolean(
                                                                        field.required,
                                                                    )}
                                                                    value={
                                                                        customAnswers[
                                                                            field
                                                                                .key
                                                                        ] || ''
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        setCustomAnswers(
                                                                            (
                                                                                prev,
                                                                            ) => ({
                                                                                ...prev,
                                                                                [field.key]:
                                                                                    e
                                                                                        .target
                                                                                        .value,
                                                                            }),
                                                                        )
                                                                    }
                                                                    placeholder={
                                                                        field.placeholder ||
                                                                        ''
                                                                    }
                                                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                                                                />
                                                            )}
                                                        </div>
                                                    ),
                                                )}
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <div className="grid gap-4 sm:grid-cols-2">
                                                <div>
                                                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                                                        Full Name *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={leadName}
                                                        onChange={(e) =>
                                                            setLeadName(
                                                                e.target.value,
                                                            )
                                                        }
                                                        placeholder="Jane Doe"
                                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                                                        Work Email *
                                                    </label>
                                                    <input
                                                        type="email"
                                                        required
                                                        value={leadEmail}
                                                        onChange={(e) =>
                                                            setLeadEmail(
                                                                e.target.value,
                                                            )
                                                        }
                                                        placeholder="jane@company.com"
                                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                                                    />
                                                </div>
                                            </div>

                                            {(p.collectPhone !== false ||
                                                p.collectCompany !== false) && (
                                                <div className="grid gap-4 sm:grid-cols-2">
                                                    {p.collectPhone !==
                                                        false && (
                                                        <div>
                                                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                                                                Phone Number
                                                            </label>
                                                            <input
                                                                type="tel"
                                                                value={
                                                                    leadPhone
                                                                }
                                                                onChange={(e) =>
                                                                    setLeadPhone(
                                                                        e.target
                                                                            .value,
                                                                    )
                                                                }
                                                                placeholder="+1 (555) 000-0000"
                                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                                                            />
                                                        </div>
                                                    )}
                                                    {p.collectCompany !==
                                                        false && (
                                                        <div>
                                                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                                                                Company
                                                            </label>
                                                            <input
                                                                type="text"
                                                                value={
                                                                    leadCompany
                                                                }
                                                                onChange={(e) =>
                                                                    setLeadCompany(
                                                                        e.target
                                                                            .value,
                                                                    )
                                                                }
                                                                placeholder="Acme Inc."
                                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {p.collectMessage !== false && (
                                                <div>
                                                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                                                        How can we help?
                                                    </label>
                                                    <textarea
                                                        rows={3}
                                                        value={leadMessage}
                                                        onChange={(e) =>
                                                            setLeadMessage(
                                                                e.target.value,
                                                            )
                                                        }
                                                        placeholder="Tell us about your goals..."
                                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                                                    />
                                                </div>
                                            )}
                                        </>
                                    )}

                                    {submitError && (
                                        <p className="text-xs font-medium text-rose-600">
                                            {submitError}
                                        </p>
                                    )}

                                    <button
                                        type="submit"
                                        disabled={submitting}
                                        className={`w-full px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50 ${btnRadius}`}
                                        style={{ backgroundColor: primary }}
                                    >
                                        {submitting ? (
                                            'Submitting...'
                                        ) : (
                                            <InlineEditable
                                                value={
                                                    p.submitText ||
                                                    'Send Request'
                                                }
                                                enabled={inlineOn}
                                                onCommit={(v) =>
                                                    setProp('submitText', v)
                                                }
                                            />
                                        )}
                                    </button>
                                </form>
                            )}
                        </div>
                    </div>
                </section>
            );
        }

        case 'faq': {
            const items: Array<{ question: string; answer: string }> =
                Array.isArray(p.items) ? p.items : [];
            const pad = getPaddingClass(block.spacing);
            return (
                <section
                    id={p.anchor || 'faq'}
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto max-w-3xl">
                        <div className="text-center">
                            {p.eyebrow && (
                                <InlineEditable
                                    as="div"
                                    value={p.eyebrow}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('eyebrow', v)}
                                    className="text-xs font-bold uppercase tracking-wider"
                                    style={{
                                        color: sec.isDark ? '#93C5FD' : accent,
                                    }}
                                />
                            )}
                            <InlineEditable
                                as="h2"
                                multiline
                                value={
                                    p.headline || 'Frequently Asked Questions'
                                }
                                enabled={inlineOn}
                                onCommit={(v) => setProp('headline', v)}
                                className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl"
                            />
                        </div>

                        <div className="mt-10 space-y-3">
                            {items.map((faq, i) => {
                                const open = openFaqIdx === i;
                                return (
                                    <div
                                        key={i}
                                        className={`rounded-xl border ${
                                            sec.isDark
                                                ? 'border-white/15 bg-white/5'
                                                : 'border-slate-200 bg-white'
                                        }`}
                                    >
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setOpenFaqIdx(open ? null : i)
                                            }
                                            className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold"
                                        >
                                            <InlineEditable
                                                value={faq.question}
                                                enabled={inlineOn}
                                                onCommit={(v) =>
                                                    setArrayItemField(
                                                        'items',
                                                        i,
                                                        'question',
                                                        v,
                                                    )
                                                }
                                            />
                                            <ChevronDown
                                                className={`h-4 w-4 shrink-0 transition-transform ${
                                                    open ? 'rotate-180' : ''
                                                }`}
                                            />
                                        </button>
                                        {open && (
                                            <div className="border-t border-slate-200/50 px-5 py-3.5 text-sm leading-relaxed opacity-80">
                                                <InlineEditable
                                                    as="div"
                                                    multiline
                                                    value={faq.answer}
                                                    enabled={inlineOn}
                                                    onCommit={(v) =>
                                                        setArrayItemField(
                                                            'items',
                                                            i,
                                                            'answer',
                                                            v,
                                                        )
                                                    }
                                                />
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </section>
            );
        }

        case 'cta_banner': {
            return (
                <section
                    className={`px-6 py-16 ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto max-w-4xl text-center">
                        <InlineEditable
                            as="h2"
                            multiline
                            value={p.headline || ''}
                            enabled={inlineOn}
                            onCommit={(v) => setProp('headline', v)}
                            className="text-2xl font-extrabold tracking-tight sm:text-4xl"
                        />
                        {p.subheadline && (
                            <InlineEditable
                                as="p"
                                multiline
                                value={p.subheadline}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('subheadline', v)}
                                className="mx-auto mt-3 max-w-2xl text-base opacity-85"
                            />
                        )}
                        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                            {p.primaryCtaText && (
                                <a
                                    href={p.primaryCtaHref || '#lead-capture'}
                                    onClick={preventNavInBuilder}
                                    className={`inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold shadow-sm ${btnRadius} ${
                                        sec.isDark
                                            ? 'bg-white text-slate-950'
                                            : 'text-white'
                                    }`}
                                    style={
                                        sec.isDark
                                            ? undefined
                                            : { backgroundColor: primary }
                                    }
                                >
                                    <InlineEditable
                                        value={p.primaryCtaText}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setProp('primaryCtaText', v)
                                        }
                                    />
                                    <ArrowRight className="h-4 w-4" />
                                </a>
                            )}
                            {p.secondaryCtaText && (
                                <a
                                    href={p.secondaryCtaHref || '/login'}
                                    onClick={preventNavInBuilder}
                                    className={`inline-flex items-center border px-5 py-3 text-sm font-semibold ${btnRadius} ${
                                        sec.isDark
                                            ? 'border-white/30 text-white hover:bg-white/10'
                                            : 'border-slate-300 text-slate-800'
                                    }`}
                                >
                                    <InlineEditable
                                        value={p.secondaryCtaText}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setProp('secondaryCtaText', v)
                                        }
                                    />
                                </a>
                            )}
                        </div>
                    </div>
                </section>
            );
        }

        case 'timeline_steps': {
            const items: Array<{
                step?: string;
                title: string;
                description: string;
            }> = Array.isArray(p.items) ? p.items : [];
            const pad = getPaddingClass(block.spacing);
            const gridCls =
                items.length === 4
                    ? 'md:grid-cols-2 lg:grid-cols-4'
                    : 'md:grid-cols-3';
            return (
                <section
                    id={p.anchor || undefined}
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto max-w-6xl">
                        <div className="mx-auto max-w-2xl text-center">
                            {p.eyebrow && (
                                <InlineEditable
                                    as="div"
                                    value={p.eyebrow}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('eyebrow', v)}
                                    className="text-xs font-bold uppercase tracking-wider"
                                    style={{
                                        color: sec.isDark ? '#93C5FD' : accent,
                                    }}
                                />
                            )}
                            <InlineEditable
                                as="h2"
                                multiline
                                value={p.headline || 'How It Works'}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('headline', v)}
                                className="mt-2 text-2xl font-extrabold tracking-tight sm:text-4xl"
                            />
                            {p.subheadline && (
                                <InlineEditable
                                    as="p"
                                    multiline
                                    value={p.subheadline}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('subheadline', v)}
                                    className="mt-3 text-base opacity-75"
                                />
                            )}
                        </div>

                        <div className={`mt-12 grid gap-6 ${gridCls}`}>
                            {items.map((item, i) => (
                                <div
                                    key={i}
                                    className={`relative rounded-2xl border p-6 ${
                                        sec.isDark
                                            ? 'border-white/10 bg-white/5'
                                            : 'border-slate-200 bg-white shadow-xs'
                                    }`}
                                >
                                    <div className="mb-4 flex items-center gap-3">
                                        <span
                                            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-sm font-extrabold text-white shadow-xs"
                                            style={{ backgroundColor: primary }}
                                        >
                                            <InlineEditable
                                                value={
                                                    item.step ||
                                                    String(i + 1).padStart(
                                                        2,
                                                        '0',
                                                    )
                                                }
                                                enabled={inlineOn}
                                                onCommit={(v) =>
                                                    setArrayItemField(
                                                        'items',
                                                        i,
                                                        'step',
                                                        v,
                                                    )
                                                }
                                            />
                                        </span>
                                        <div
                                            className="h-0.5 flex-1 rounded-full opacity-25"
                                            style={{ backgroundColor: accent }}
                                        />
                                    </div>
                                    <InlineEditable
                                        as="h3"
                                        value={item.title}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setArrayItemField(
                                                'items',
                                                i,
                                                'title',
                                                v,
                                            )
                                        }
                                        className="text-base font-bold"
                                    />
                                    <InlineEditable
                                        as="p"
                                        multiline
                                        value={item.description}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setArrayItemField(
                                                'items',
                                                i,
                                                'description',
                                                v,
                                            )
                                        }
                                        className="mt-2 text-sm leading-relaxed opacity-75"
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            );
        }

        case 'comparison_table': {
            const rows: Array<{
                feature: string;
                us: string;
                them: string;
            }> = Array.isArray(p.items) ? p.items : [];
            const pad = getPaddingClass(block.spacing);
            return (
                <section
                    id={p.anchor || undefined}
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto max-w-5xl">
                        <div className="mx-auto max-w-2xl text-center">
                            {p.eyebrow && (
                                <InlineEditable
                                    as="div"
                                    value={p.eyebrow}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('eyebrow', v)}
                                    className="text-xs font-bold uppercase tracking-wider"
                                    style={{
                                        color: sec.isDark ? '#93C5FD' : accent,
                                    }}
                                />
                            )}
                            <InlineEditable
                                as="h2"
                                multiline
                                value={p.headline || 'Side-by-Side Comparison'}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('headline', v)}
                                className="mt-2 text-2xl font-extrabold tracking-tight sm:text-4xl"
                            />
                            {p.subheadline && (
                                <InlineEditable
                                    as="p"
                                    multiline
                                    value={p.subheadline}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('subheadline', v)}
                                    className="mt-3 text-base opacity-75"
                                />
                            )}
                        </div>

                        <div className="mt-10 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-lg">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead>
                                        <tr className="border-b border-slate-200 bg-slate-50">
                                            <th className="px-5 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">
                                                Capability
                                            </th>
                                            <th
                                                className="px-5 py-4 text-sm font-extrabold text-white"
                                                style={{
                                                    backgroundColor: primary,
                                                }}
                                            >
                                                <InlineEditable
                                                    value={
                                                        p.ourLabel ||
                                                        'Our Platform'
                                                    }
                                                    enabled={inlineOn}
                                                    onCommit={(v) =>
                                                        setProp('ourLabel', v)
                                                    }
                                                />
                                            </th>
                                            <th className="px-5 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">
                                                <InlineEditable
                                                    value={
                                                        p.competitorLabel ||
                                                        'Traditional Tools'
                                                    }
                                                    enabled={inlineOn}
                                                    onCommit={(v) =>
                                                        setProp(
                                                            'competitorLabel',
                                                            v,
                                                        )
                                                    }
                                                />
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200">
                                        {rows.map((row, i) => (
                                            <tr
                                                key={i}
                                                className="hover:bg-slate-50/70"
                                            >
                                                <td className="px-5 py-3.5 font-semibold text-slate-800">
                                                    <InlineEditable
                                                        value={row.feature}
                                                        enabled={inlineOn}
                                                        onCommit={(v) =>
                                                            setArrayItemField(
                                                                'items',
                                                                i,
                                                                'feature',
                                                                v,
                                                            )
                                                        }
                                                    />
                                                </td>
                                                <td
                                                    className="px-5 py-3.5 font-semibold"
                                                    style={{
                                                        backgroundColor: `${primary}08`,
                                                    }}
                                                >
                                                    <span className="inline-flex items-center gap-2 text-emerald-700">
                                                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                                                        <InlineEditable
                                                            value={row.us}
                                                            enabled={inlineOn}
                                                            onCommit={(v) =>
                                                                setArrayItemField(
                                                                    'items',
                                                                    i,
                                                                    'us',
                                                                    v,
                                                                )
                                                            }
                                                        />
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3.5 text-slate-500">
                                                    <InlineEditable
                                                        value={row.them}
                                                        enabled={inlineOn}
                                                        onCommit={(v) =>
                                                            setArrayItemField(
                                                                'items',
                                                                i,
                                                                'them',
                                                                v,
                                                            )
                                                        }
                                                    />
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </section>
            );
        }

        case 'gallery_grid': {
            const items: Array<{
                imageUrl: string;
                title?: string;
                caption?: string;
            }> = Array.isArray(p.items) ? p.items : [];
            const cols =
                Number(p.columns) === 2
                    ? 'sm:grid-cols-2'
                    : Number(p.columns) === 4
                      ? 'sm:grid-cols-2 lg:grid-cols-4'
                      : 'sm:grid-cols-2 lg:grid-cols-3';
            const pad = getPaddingClass(block.spacing);
            const activePhoto =
                lightboxIdx !== null ? items[lightboxIdx] : null;
            return (
                <section
                    id={p.anchor || undefined}
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto max-w-6xl">
                        <div className="mx-auto max-w-2xl text-center">
                            {p.eyebrow && (
                                <InlineEditable
                                    as="div"
                                    value={p.eyebrow}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('eyebrow', v)}
                                    className="text-xs font-bold uppercase tracking-wider"
                                    style={{
                                        color: sec.isDark ? '#93C5FD' : accent,
                                    }}
                                />
                            )}
                            <InlineEditable
                                as="h2"
                                multiline
                                value={p.headline || 'Gallery Showcase'}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('headline', v)}
                                className="mt-2 text-2xl font-extrabold tracking-tight sm:text-4xl"
                            />
                            {p.subheadline && (
                                <InlineEditable
                                    as="p"
                                    multiline
                                    value={p.subheadline}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('subheadline', v)}
                                    className="mt-3 text-base opacity-75"
                                />
                            )}
                        </div>

                        <div className={`mt-10 grid gap-5 ${cols}`}>
                            {items.map((img, i) => (
                                <div
                                    key={i}
                                    className={`group overflow-hidden rounded-2xl border ${
                                        sec.isDark
                                            ? 'border-white/10 bg-white/5'
                                            : 'border-slate-200 bg-white shadow-xs'
                                    }`}
                                >
                                    <div
                                        onClick={() => setLightboxIdx(i)}
                                        className="relative aspect-[4/3] cursor-pointer overflow-hidden bg-slate-100"
                                    >
                                        {img.imageUrl ? (
                                            <img
                                                src={img.imageUrl}
                                                alt={img.title || `Photo ${i + 1}`}
                                                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                                            />
                                        ) : (
                                            <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                                                No image set
                                            </div>
                                        )}
                                        <span className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white opacity-0 transition group-hover:opacity-100">
                                            <ZoomIn className="h-4 w-4" />
                                        </span>
                                    </div>
                                    {(img.title || img.caption) && (
                                        <div className="p-4">
                                            {img.title && (
                                                <InlineEditable
                                                    as="h3"
                                                    value={img.title}
                                                    enabled={inlineOn}
                                                    onCommit={(v) =>
                                                        setArrayItemField(
                                                            'items',
                                                            i,
                                                            'title',
                                                            v,
                                                        )
                                                    }
                                                    className="text-sm font-bold"
                                                />
                                            )}
                                            {img.caption && (
                                                <InlineEditable
                                                    as="p"
                                                    value={img.caption}
                                                    enabled={inlineOn}
                                                    onCommit={(v) =>
                                                        setArrayItemField(
                                                            'items',
                                                            i,
                                                            'caption',
                                                            v,
                                                        )
                                                    }
                                                    className="mt-1 text-xs opacity-70"
                                                />
                                            )}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    {activePhoto && (
                        <div
                            onClick={() => setLightboxIdx(null)}
                            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
                        >
                            <div
                                onClick={(e) => e.stopPropagation()}
                                className="relative max-w-4xl overflow-hidden rounded-2xl bg-slate-950 text-white shadow-2xl"
                            >
                                <button
                                    type="button"
                                    onClick={() => setLightboxIdx(null)}
                                    className="absolute right-3 top-3 z-10 rounded-full bg-black/65 p-2 text-white hover:bg-black"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                                <img
                                    src={activePhoto.imageUrl}
                                    alt={activePhoto.title || 'Preview'}
                                    className="max-h-[75vh] w-full object-contain"
                                />
                                {(activePhoto.title || activePhoto.caption) && (
                                    <div className="border-t border-white/10 px-5 py-3.5">
                                        {activePhoto.title && (
                                            <div className="text-sm font-bold">
                                                {activePhoto.title}
                                            </div>
                                        )}
                                        {activePhoto.caption && (
                                            <div className="mt-0.5 text-xs text-white/70">
                                                {activePhoto.caption}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </section>
            );
        }

        case 'countdown_banner': {
            const targetMs = p.targetDate
                ? new Date(p.targetDate).getTime()
                : nowTick + 3 * 86400000;
            const diff = Math.max(0, (isNaN(targetMs) ? 0 : targetMs) - nowTick);
            const days = Math.floor(diff / 86400000);
            const hours = Math.floor((diff % 86400000) / 3600000);
            const minutes = Math.floor((diff % 3600000) / 60000);
            const seconds = Math.floor((diff % 60000) / 1000);
            return (
                <section
                    id={p.anchor || undefined}
                    className={`px-6 py-10 ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 lg:flex-row">
                        <div className="max-w-xl text-center lg:text-left">
                            {p.badge && (
                                <span
                                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider"
                                    style={{
                                        backgroundColor: sec.isDark
                                            ? 'rgba(255,255,255,0.14)'
                                            : `${accent}18`,
                                        color: sec.isDark ? '#FDE68A' : accent,
                                    }}
                                >
                                    <Clock className="h-3 w-3" />
                                    <InlineEditable
                                        value={p.badge}
                                        enabled={inlineOn}
                                        onCommit={(v) => setProp('badge', v)}
                                    />
                                </span>
                            )}
                            <InlineEditable
                                as="h2"
                                multiline
                                value={p.headline || 'Limited-Time Offer'}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('headline', v)}
                                className="mt-2 text-xl font-extrabold tracking-tight sm:text-2xl"
                            />
                            {p.subheadline && (
                                <InlineEditable
                                    as="p"
                                    multiline
                                    value={p.subheadline}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('subheadline', v)}
                                    className="mt-1 text-xs opacity-80 sm:text-sm"
                                />
                            )}
                        </div>

                        <div className="flex flex-wrap items-center justify-center gap-4">
                            <div className="flex items-center gap-2">
                                {[
                                    ['Days', days],
                                    ['Hours', hours],
                                    ['Mins', minutes],
                                    ['Secs', seconds],
                                ].map(([lbl, num]) => (
                                    <div
                                        key={String(lbl)}
                                        className={`flex min-w-[60px] flex-col items-center rounded-xl border px-3 py-2 tabular-nums ${
                                            sec.isDark
                                                ? 'border-white/15 bg-white/10'
                                                : 'border-slate-200 bg-slate-100'
                                        }`}
                                    >
                                        <span className="text-xl font-extrabold leading-none">
                                            {String(num).padStart(2, '0')}
                                        </span>
                                        <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider opacity-70">
                                            {lbl}
                                        </span>
                                    </div>
                                ))}
                            </div>

                            {p.ctaText && (
                                <a
                                    href={p.ctaHref || '#lead-capture'}
                                    onClick={preventNavInBuilder}
                                    className={`inline-flex items-center gap-1.5 px-5 py-3 text-xs font-bold shadow-sm transition hover:opacity-95 sm:text-sm ${btnRadius} ${
                                        sec.isDark
                                            ? 'bg-white text-slate-950'
                                            : 'text-white'
                                    }`}
                                    style={
                                        sec.isDark
                                            ? undefined
                                            : { backgroundColor: primary }
                                    }
                                >
                                    <InlineEditable
                                        value={p.ctaText}
                                        enabled={inlineOn}
                                        onCommit={(v) => setProp('ctaText', v)}
                                    />
                                    <ArrowRight className="h-4 w-4" />
                                </a>
                            )}
                        </div>
                    </div>
                </section>
            );
        }

        case 'newsletter_signup': {
            const pad = getPaddingClass(block.spacing);
            return (
                <section
                    id={p.anchor || undefined}
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto max-w-4xl rounded-2xl border border-white/15 bg-black/5 p-8 text-center backdrop-blur-xs sm:p-10">
                        {p.eyebrow && (
                            <InlineEditable
                                as="div"
                                value={p.eyebrow}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('eyebrow', v)}
                                className="text-xs font-bold uppercase tracking-wider opacity-85"
                            />
                        )}
                        <InlineEditable
                            as="h2"
                            multiline
                            value={
                                p.headline ||
                                'Subscribe for updates & insights'
                            }
                            enabled={inlineOn}
                            onCommit={(v) => setProp('headline', v)}
                            className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl"
                        />
                        {p.subheadline && (
                            <InlineEditable
                                as="p"
                                multiline
                                value={p.subheadline}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('subheadline', v)}
                                className="mx-auto mt-2 max-w-xl text-sm opacity-85 sm:text-base"
                            />
                        )}

                        {submittedMsg ? (
                            <div className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-500/20 px-4 py-2.5 text-sm font-semibold">
                                <CheckCircle2 className="h-4 w-4" />
                                <span>{submittedMsg}</span>
                            </div>
                        ) : (
                            <form
                                onSubmit={handleNewsletterSubmit}
                                className="mx-auto mt-6 flex max-w-md flex-col gap-2.5 sm:flex-row"
                            >
                                <input
                                    type="email"
                                    required
                                    value={newsletterEmail}
                                    onChange={(e) =>
                                        setNewsletterEmail(e.target.value)
                                    }
                                    placeholder={
                                        p.placeholder ||
                                        'Enter your work email...'
                                    }
                                    className={`min-w-0 flex-1 border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none ${btnRadius}`}
                                />
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className={`shrink-0 px-6 py-3 text-sm font-semibold shadow-sm transition hover:opacity-95 disabled:opacity-50 ${btnRadius} ${
                                        sec.isDark
                                            ? 'bg-white text-slate-950'
                                            : 'text-white'
                                    }`}
                                    style={
                                        sec.isDark
                                            ? undefined
                                            : { backgroundColor: primary }
                                    }
                                >
                                    {submitting ? (
                                        'Joining...'
                                    ) : (
                                        <InlineEditable
                                            value={
                                                p.buttonText || 'Subscribe'
                                            }
                                            enabled={inlineOn}
                                            onCommit={(v) =>
                                                setProp('buttonText', v)
                                            }
                                        />
                                    )}
                                </button>
                            </form>
                        )}
                        {submitError && (
                            <p className="mt-2 text-xs text-rose-400">
                                {submitError}
                            </p>
                        )}
                        {p.privacyNote && (
                            <InlineEditable
                                as="p"
                                value={p.privacyNote}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('privacyNote', v)}
                                className="mt-3 text-xs opacity-70"
                            />
                        )}
                    </div>
                </section>
            );
        }

        case 'contact_info_map': {
            const pad = getPaddingClass(block.spacing);
            const mapQ = encodeURIComponent(
                p.mapQuery || p.address || 'New York, NY',
            );
            return (
                <section
                    id={p.anchor || undefined}
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-12">
                        <div className="lg:col-span-5">
                            {p.eyebrow && (
                                <InlineEditable
                                    as="div"
                                    value={p.eyebrow}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('eyebrow', v)}
                                    className="text-xs font-bold uppercase tracking-wider"
                                    style={{
                                        color: sec.isDark ? '#93C5FD' : accent,
                                    }}
                                />
                            )}
                            <InlineEditable
                                as="h2"
                                multiline
                                value={p.headline || 'Contact & Location'}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('headline', v)}
                                className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl"
                            />
                            {p.subheadline && (
                                <InlineEditable
                                    as="p"
                                    multiline
                                    value={p.subheadline}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('subheadline', v)}
                                    className="mt-2 text-sm opacity-75"
                                />
                            )}

                            <div className="mt-6 space-y-3.5 text-sm">
                                {p.address && (
                                    <div className="flex items-start gap-3">
                                        <MapPin
                                            className="mt-0.5 h-4 w-4 shrink-0"
                                            style={{
                                                color: sec.isDark
                                                    ? '#93C5FD'
                                                    : primary,
                                            }}
                                        />
                                        <InlineEditable
                                            multiline
                                            value={p.address}
                                            enabled={inlineOn}
                                            onCommit={(v) =>
                                                setProp('address', v)
                                            }
                                        />
                                    </div>
                                )}
                                {p.phone && (
                                    <div className="flex items-center gap-3">
                                        <Phone
                                            className="h-4 w-4 shrink-0"
                                            style={{
                                                color: sec.isDark
                                                    ? '#93C5FD'
                                                    : primary,
                                            }}
                                        />
                                        <a
                                            href={`tel:${p.phone}`}
                                            onClick={preventNavInBuilder}
                                            className="font-semibold hover:underline"
                                        >
                                            <InlineEditable
                                                value={p.phone}
                                                enabled={inlineOn}
                                                onCommit={(v) =>
                                                    setProp('phone', v)
                                                }
                                            />
                                        </a>
                                    </div>
                                )}
                                {p.email && (
                                    <div className="flex items-center gap-3">
                                        <Mail
                                            className="h-4 w-4 shrink-0"
                                            style={{
                                                color: sec.isDark
                                                    ? '#93C5FD'
                                                    : primary,
                                            }}
                                        />
                                        <a
                                            href={`mailto:${p.email}`}
                                            onClick={preventNavInBuilder}
                                            className="font-semibold hover:underline"
                                        >
                                            <InlineEditable
                                                value={p.email}
                                                enabled={inlineOn}
                                                onCommit={(v) =>
                                                    setProp('email', v)
                                                }
                                            />
                                        </a>
                                    </div>
                                )}
                                {p.hours && (
                                    <div className="flex items-center gap-3 opacity-80">
                                        <Clock
                                            className="h-4 w-4 shrink-0"
                                            style={{
                                                color: sec.isDark
                                                    ? '#93C5FD'
                                                    : primary,
                                            }}
                                        />
                                        <InlineEditable
                                            value={p.hours}
                                            enabled={inlineOn}
                                            onCommit={(v) =>
                                                setProp('hours', v)
                                            }
                                        />
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-lg lg:col-span-7">
                            <iframe
                                title={p.headline || 'Location Map'}
                                src={`https://maps.google.com/maps?q=${mapQ}&t=&z=14&ie=UTF8&iwloc=&output=embed`}
                                className="h-[340px] w-full border-0"
                                loading="lazy"
                            />
                        </div>
                    </div>
                </section>
            );
        }

        case 'richtext_article': {
            const pad = getPaddingClass(block.spacing);
            return (
                <section
                    id={p.anchor || undefined}
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <article className="mx-auto max-w-3xl">
                        {p.eyebrow && (
                            <InlineEditable
                                as="div"
                                value={p.eyebrow}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('eyebrow', v)}
                                className="text-xs font-bold uppercase tracking-wider"
                                style={{
                                    color: sec.isDark ? '#93C5FD' : accent,
                                }}
                            />
                        )}
                        <InlineEditable
                            as="h2"
                            multiline
                            value={p.headline || 'Editorial Story'}
                            enabled={inlineOn}
                            onCommit={(v) => setProp('headline', v)}
                            className="mt-2 text-2xl font-extrabold tracking-tight sm:text-4xl"
                        />
                        <InlineEditable
                            as="div"
                            multiline
                            value={p.content || ''}
                            enabled={inlineOn}
                            onCommit={(v) => setProp('content', v)}
                            className="mt-6 whitespace-pre-line text-base leading-relaxed opacity-85"
                        />
                        {(p.authorName || p.authorRole) && (
                            <div className="mt-8 border-t border-slate-200/60 pt-4">
                                {p.authorName && (
                                    <InlineEditable
                                        as="div"
                                        value={p.authorName}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setProp('authorName', v)
                                        }
                                        className="text-sm font-bold"
                                    />
                                )}
                                {p.authorRole && (
                                    <InlineEditable
                                        as="div"
                                        value={p.authorRole}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setProp('authorRole', v)
                                        }
                                        className="text-xs opacity-70"
                                    />
                                )}
                            </div>
                        )}
                    </article>
                </section>
            );
        }

        case 'custom_html': {
            const pad = getPaddingClass(block.spacing);
            return (
                <section
                    id={p.anchor || undefined}
                    className={`px-6 ${pad} ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto max-w-5xl">
                        {(p.eyebrow || p.headline || p.subheadline) && (
                            <div className="mx-auto mb-8 max-w-2xl text-center">
                                {p.eyebrow && (
                                    <InlineEditable
                                        as="div"
                                        value={p.eyebrow}
                                        enabled={inlineOn}
                                        onCommit={(v) => setProp('eyebrow', v)}
                                        className="text-xs font-bold uppercase tracking-wider"
                                        style={{
                                            color: sec.isDark
                                                ? '#93C5FD'
                                                : accent,
                                        }}
                                    />
                                )}
                                {p.headline && (
                                    <InlineEditable
                                        as="h2"
                                        multiline
                                        value={p.headline}
                                        enabled={inlineOn}
                                        onCommit={(v) => setProp('headline', v)}
                                        className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl"
                                    />
                                )}
                                {p.subheadline && (
                                    <InlineEditable
                                        as="p"
                                        multiline
                                        value={p.subheadline}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setProp('subheadline', v)
                                        }
                                        className="mt-2 text-sm opacity-75"
                                    />
                                )}
                            </div>
                        )}
                        <div
                            dangerouslySetInnerHTML={{
                                __html:
                                    p.html ||
                                    '<div style="padding:24px;text-align:center;opacity:0.7">Paste custom HTML or iframe embed code in the Block Content tab.</div>',
                            }}
                        />
                    </div>
                </section>
            );
        }

        case 'footer':
        default: {
            const links: Array<{ label: string; href: string }> = Array.isArray(
                p.links,
            )
                ? p.links
                : [];
            return (
                <footer
                    className={`px-6 py-12 ${fontCls} ${sec.className}`}
                    style={sec.style}
                >
                    <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 border-b border-white/10 pb-8 sm:flex-row">
                        <div>
                            <InlineEditable
                                as="div"
                                value={p.brand || 'ModrixCRM'}
                                enabled={inlineOn}
                                onCommit={(v) => setProp('brand', v)}
                                className="text-base font-bold"
                            />
                            {p.tagline && (
                                <InlineEditable
                                    as="div"
                                    value={p.tagline}
                                    enabled={inlineOn}
                                    onCommit={(v) => setProp('tagline', v)}
                                    className="mt-1 text-xs opacity-70"
                                />
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-6 text-xs font-medium opacity-80">
                            {links.map((lnk, i) => (
                                <a
                                    key={i}
                                    href={lnk.href || '#'}
                                    onClick={preventNavInBuilder}
                                    className="hover:opacity-100"
                                >
                                    <InlineEditable
                                        value={lnk.label}
                                        enabled={inlineOn}
                                        onCommit={(v) =>
                                            setArrayItemField(
                                                'links',
                                                i,
                                                'label',
                                                v,
                                            )
                                        }
                                    />
                                </a>
                            ))}
                        </div>
                    </div>
                    <InlineEditable
                        as="div"
                        value={
                            p.copyright ||
                            `© ${new Date().getFullYear()} ${p.brand || 'ModrixCRM'}. All rights reserved.`
                        }
                        enabled={inlineOn}
                        onCommit={(v) => setProp('copyright', v)}
                        className="mx-auto mt-6 max-w-6xl text-center text-xs opacity-60 sm:text-left"
                    />
                </footer>
            );
        }
    }
    };

    return (
        <BlockStyleWrapper
            blockId={block.id}
            styleConfig={block.style}
            isBuilder={isBuilder}
            inStudioPreview={inStudioPreview}
            viewport={viewport}
            replayToken={replayToken}
        >
            {renderInner()}
        </BlockStyleWrapper>
    );
}
