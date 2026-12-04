import React, { useEffect, useRef, useState } from 'react';
import type { BlockAnimationType, BlockStyleConfig } from '@/types/websites';

interface BlockStyleWrapperProps {
    blockId: string;
    styleConfig?: BlockStyleConfig;
    isBuilder?: boolean;
    inStudioPreview?: boolean;
    viewport?: 'desktop' | 'tablet' | 'mobile';
    replayToken?: number;
    children: React.ReactNode;
}

const SHADOW_MAP: Record<string, string> = {
    none: 'none',
    sm: '0 1px 3px rgba(15, 23, 42, 0.08)',
    md: '0 6px 16px -4px rgba(15, 23, 42, 0.12)',
    lg: '0 14px 28px -8px rgba(15, 23, 42, 0.16)',
    xl: '0 22px 42px -12px rgba(15, 23, 42, 0.22)',
    '2xl': '0 32px 64px -16px rgba(15, 23, 42, 0.30)',
};

const FONT_STACK_MAP: Record<string, string> = {
    inter: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    poppins: '"Plus Jakarta Sans", "Poppins", "Segoe UI", Roboto, sans-serif',
    dm_sans: '"DM Sans", Inter, -apple-system, BlinkMacSystemFont, sans-serif',
    space_grotesk: '"Space Grotesk", Inter, system-ui, sans-serif',
    serif: '"Playfair Display", Georgia, Cambria, "Times New Roman", Times, serif',
    mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
};

function getInitialTransform(anim?: BlockAnimationType): string {
    switch (anim) {
        case 'fade-up':
            return 'translate3d(0, 28px, 0)';
        case 'fade-down':
            return 'translate3d(0, -28px, 0)';
        case 'slide-left':
            return 'translate3d(36px, 0, 0)';
        case 'slide-right':
            return 'translate3d(-36px, 0, 0)';
        case 'zoom-in':
            return 'scale(0.92)';
        case 'zoom-out':
            return 'scale(1.08)';
        case 'flip-up':
            return 'perspective(900px) rotateX(16deg) translate3d(0, 20px, 0)';
        case 'blur-in':
        case 'fade-in':
        default:
            return 'translate3d(0, 0, 0)';
    }
}

function ShapeDivider({
    type,
    color = '#FFFFFF',
    position,
}: {
    type?: 'none' | 'wave' | 'tilt' | 'curve';
    color?: string;
    position: 'top' | 'bottom';
}) {
    if (!type || type === 'none') return null;

    const flipCls = position === 'top' ? 'top-0 rotate-180' : 'bottom-0';

    return (
        <div
            className={`pointer-events-none absolute left-0 right-0 z-10 overflow-hidden leading-none ${flipCls}`}
        >
            {type === 'wave' && (
                <svg
                    viewBox="0 0 1200 120"
                    preserveAspectRatio="none"
                    className="block h-10 w-full sm:h-14"
                    fill={color}
                >
                    <path d="M985.66,92.83C906.67,72,823.78,31,743.84,14.19c-82.26-17.34-168.06-16.33-250.45.39-57.84,11.73-114,31.07-172,41.86A600.21,600.21,0,0,1,0,27.35V120H1200V95.8C1132.19,118.92,1055.71,111.31,985.66,92.83Z" />
                </svg>
            )}
            {type === 'tilt' && (
                <svg
                    viewBox="0 0 1200 120"
                    preserveAspectRatio="none"
                    className="block h-9 w-full sm:h-12"
                    fill={color}
                >
                    <polygon points="0,120 1200,0 1200,120" />
                </svg>
            )}
            {type === 'curve' && (
                <svg
                    viewBox="0 0 1200 120"
                    preserveAspectRatio="none"
                    className="block h-10 w-full sm:h-14"
                    fill={color}
                >
                    <path d="M0,0 Q600,120 1200,0 L1200,120 L0,120 Z" />
                </svg>
            )}
        </div>
    );
}

export default function BlockStyleWrapper({
    blockId,
    styleConfig,
    isBuilder = false,
    inStudioPreview = false,
    viewport = 'desktop',
    replayToken = 0,
    children,
}: BlockStyleWrapperProps) {
    const s = styleConfig || {};
    const scopeId = `pb-scope-${blockId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const wrapperRef = useRef<HTMLDivElement | null>(null);

    const anim = s.animation || 'none';
    const hasAnim = anim !== 'none';
    const [revealed, setRevealed] = useState(!hasAnim);

    // Trigger entrance animation on scroll into view OR when changed/replayed in Builder
    useEffect(() => {
        if (!hasAnim) {
            setRevealed(true);
            return;
        }

        setRevealed(false);

        if (isBuilder) {
            const t = window.setTimeout(() => setRevealed(true), 45);
            return () => window.clearTimeout(t);
        }

        const el = wrapperRef.current;
        if (!el || typeof IntersectionObserver === 'undefined') {
            setRevealed(true);
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting) {
                    setRevealed(true);
                    observer.disconnect();
                }
            },
            { threshold: 0.12 },
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [anim, replayToken, isBuilder, hasAnim]);

    // Build scoped CSS rules overriding the inner section/header/footer cleanly
    const rules: string[] = [];
    // Rules are written against a single ROOT token and expanded afterwards into one
    // selector per root element, so descendant selectors like `ROOT h1` reach every
    // root (section/header/footer) and not only the last item of a comma list.
    const ROOT_TOKEN = '__PB_ROOT__';
    const rootSel = ROOT_TOKEN;
    const rootTargets = ['section', 'header', 'footer'].map((tag) => `#${scopeId} > ${tag}`);
    const expandRule = (rule: string): string => {
        const braceAt = rule.indexOf('{');
        if (braceAt < 0 || !rule.includes(ROOT_TOKEN)) return rule;
        const selectorPart = rule.slice(0, braceAt);
        const body = rule.slice(braceAt);
        const expanded = selectorPart
            .split(',')
            .map((sel) => sel.trim())
            .filter(Boolean)
            .flatMap((sel) =>
                sel.includes(ROOT_TOKEN)
                    ? rootTargets.map((root) => sel.split(ROOT_TOKEN).join(root))
                    : [sel],
            );
        return `${expanded.join(', ')} ${body}`;
    };

    // 1. Custom Backgrounds (Solid, Gradient, Image)
    if (s.bgType === 'solid' && s.bgColor) {
        rules.push(`${rootSel} { background: ${s.bgColor} !important; }`);
    } else if (s.bgType === 'gradient') {
        const from = s.gradientFrom || '#102D84';
        const to = s.gradientTo || '#2563EB';
        const angle = s.gradientAngle ?? 135;
        const grad =
            s.gradientType === 'radial'
                ? `radial-gradient(circle at center, ${from} 0%, ${to} 100%)`
                : `linear-gradient(${angle}deg, ${from} 0%, ${to} 100%)`;
        rules.push(`${rootSel} { background: ${grad} !important; }`);
    } else if (s.bgType === 'image' && s.bgImageUrl) {
        rules.push(`${rootSel} { background: transparent !important; position: relative; z-index: 2; }`);
    }

    // 2. Colors
    if (s.textColor) {
        rules.push(
            `${rootSel}, ${rootSel} li, ${rootSel} article, ${rootSel} td { color: ${s.textColor} !important; }`,
        );
    }
    if (s.headingColor) {
        rules.push(
            `${rootSel} h1, ${rootSel} h2, ${rootSel} h3, ${rootSel} .pb-stat-value { color: ${s.headingColor} !important; }`,
        );
    }
    if (s.mutedColor) {
        rules.push(
            `${rootSel} p { color: ${s.mutedColor} !important; opacity: 1 !important; }`,
        );
    }
    if (s.buttonBgColor || s.buttonTextColor) {
        const btnBg = s.buttonBgColor
            ? `background-color: ${s.buttonBgColor} !important;`
            : '';
        const btnFg = s.buttonTextColor
            ? `color: ${s.buttonTextColor} !important;`
            : '';
        rules.push(
            `${rootSel} [data-pb-btn], ${rootSel} a[class*="shadow-"], ${rootSel} button[type="submit"] { ${btnBg} ${btnFg} }`,
        );
    }
    if (s.cardBgColor || s.cardBorderColor) {
        const cBg = s.cardBgColor
            ? `background-color: ${s.cardBgColor} !important;`
            : '';
        const cBd = s.cardBorderColor
            ? `border-color: ${s.cardBorderColor} !important;`
            : '';
        rules.push(
            `${rootSel} [data-pb-card], ${rootSel} .rounded-2xl { ${cBg} ${cBd} }`,
        );
    }

    // 3. Typography & Font Settings
    if (s.fontFamily && s.fontFamily !== 'inherit' && FONT_STACK_MAP[s.fontFamily]) {
        rules.push(`${rootSel} { font-family: ${FONT_STACK_MAP[s.fontFamily]} !important; }`);
    }
    if (s.headingSizePx) {
        const minPx = Math.min(s.headingSizePx, Math.max(26, Math.round(s.headingSizePx * 0.6)));
        rules.push(
            `${rootSel} h1, ${rootSel} h2 { font-size: clamp(${minPx}px, 7.5vw, ${s.headingSizePx}px) !important; }`,
        );
    }
    if (s.bodySizePx) {
        rules.push(`${rootSel} p, ${rootSel} li { font-size: ${s.bodySizePx}px !important; }`);
    }
    if (s.fontWeight) {
        rules.push(`${rootSel} h1, ${rootSel} h2, ${rootSel} h3 { font-weight: ${s.fontWeight} !important; }`);
    }
    if (s.lineHeight) {
        rules.push(`${rootSel} h1, ${rootSel} h2 { line-height: ${s.lineHeight} !important; }`);
    }
    if (s.letterSpacing) {
        rules.push(`${rootSel} h1, ${rootSel} h2, ${rootSel} h3 { letter-spacing: ${s.letterSpacing} !important; }`);
    }
    if (s.textTransform && s.textTransform !== 'none') {
        rules.push(`${rootSel} h1, ${rootSel} h2, ${rootSel} h3 { text-transform: ${s.textTransform} !important; }`);
    }
    if (s.textAlign && s.textAlign !== 'inherit') {
        rules.push(`${rootSel}, ${rootSel} .text-center { text-align: ${s.textAlign} !important; }`);
    }

    // 4. Spacing, Container Width & Gaps
    if (s.paddingTop !== undefined) {
        rules.push(`${rootSel} { padding-top: ${s.paddingTop}px !important; }`);
    }
    if (s.paddingBottom !== undefined) {
        rules.push(`${rootSel} { padding-bottom: ${s.paddingBottom}px !important; }`);
    }
    if (s.paddingX !== undefined) {
        rules.push(`${rootSel} { padding-left: ${s.paddingX}px !important; padding-right: ${s.paddingX}px !important; }`);
    }
    if (s.containerWidth && s.containerWidth !== 'default') {
        const maxW =
            s.containerWidth === 'narrow'
                ? '768px'
                : s.containerWidth === 'standard'
                  ? '1152px'
                  : s.containerWidth === 'wide'
                    ? '1380px'
                    : '100%';
        rules.push(`${rootSel} > div[class*="mx-auto"] { max-width: ${maxW} !important; }`);
    }
    if (s.gap !== undefined) {
        rules.push(`${rootSel} .grid { gap: ${s.gap}px !important; }`);
    }
    if (s.contentGap !== undefined) {
        rules.push(`${rootSel} h1 + p, ${rootSel} h2 + p { margin-top: ${s.contentGap}px !important; }`);
    }

    // 5. Card Hover Effects
    if (s.hoverEffect === 'lift') {
        rules.push(`${rootSel} [data-pb-card], ${rootSel} .rounded-2xl { transition: transform 0.25s ease, box-shadow 0.25s ease !important; }`);
        rules.push(`${rootSel} [data-pb-card]:hover, ${rootSel} .rounded-2xl:hover { transform: translateY(-6px) !important; box-shadow: 0 20px 35px -10px rgba(15,23,42,0.18) !important; }`);
    } else if (s.hoverEffect === 'scale') {
        rules.push(`${rootSel} [data-pb-card], ${rootSel} .rounded-2xl { transition: transform 0.25s ease !important; }`);
        rules.push(`${rootSel} [data-pb-card]:hover, ${rootSel} .rounded-2xl:hover { transform: scale(1.025) !important; }`);
    } else if (s.hoverEffect === 'glow') {
        const glowColor = s.accentColor || '#2563EB';
        rules.push(`${rootSel} [data-pb-card], ${rootSel} .rounded-2xl { transition: box-shadow 0.25s ease, border-color 0.25s ease !important; }`);
        rules.push(`${rootSel} [data-pb-card]:hover, ${rootSel} .rounded-2xl:hover { border-color: ${glowColor} !important; box-shadow: 0 0 26px -4px ${glowColor}55 !important; }`);
    }

    // 6. Responsive Visibility (applied on public pages, or simulated in Studio Preview)
    if (!isBuilder && !inStudioPreview) {
        if (s.hideOnMobile) {
            rules.push(`@media (max-width: 639px) { #${scopeId} { display: none !important; } }`);
        }
        if (s.hideOnTablet) {
            rules.push(`@media (min-width: 640px) and (max-width: 1023px) { #${scopeId} { display: none !important; } }`);
        }
        if (s.hideOnDesktop) {
            rules.push(`@media (min-width: 1024px) { #${scopeId} { display: none !important; } }`);
        }
    }

    const hiddenInStudioPreview =
        inStudioPreview &&
        ((viewport === 'mobile' && s.hideOnMobile) ||
            (viewport === 'tablet' && s.hideOnTablet) ||
            (viewport === 'desktop' && s.hideOnDesktop));

    if (hiddenInStudioPreview) {
        return null;
    }

    const duration = s.animationDuration ?? 650;
    const delay = s.animationDelay ?? 0;
    const easing =
        s.animationEasing === 'spring'
            ? 'cubic-bezier(0.22, 1, 0.36, 1)'
            : s.animationEasing || 'ease-out';

    const outerStyle: React.CSSProperties = {
        position: 'relative',
        overflow: s.borderRadius ? 'hidden' : undefined,
        marginTop: s.marginTop ? `${s.marginTop}px` : undefined,
        marginBottom: s.marginBottom ? `${s.marginBottom}px` : undefined,
        borderRadius: s.borderRadius ? `${s.borderRadius}px` : undefined,
        borderWidth: s.borderWidth ? `${s.borderWidth}px` : undefined,
        borderStyle: s.borderWidth ? s.borderStyle || 'solid' : undefined,
        borderColor: s.borderWidth ? s.borderColor || '#E2E8F0' : undefined,
        boxShadow: s.boxShadow ? SHADOW_MAP[s.boxShadow] : undefined,
        opacity:
            s.opacity !== undefined
                ? (s.opacity / 100) * (hasAnim && !revealed ? 0 : 1)
                : hasAnim && !revealed
                  ? 0
                  : 1,
        transform: hasAnim
            ? revealed
                ? 'translate3d(0,0,0) scale(1)'
                : getInitialTransform(anim)
            : undefined,
        filter:
            anim === 'blur-in'
                ? revealed
                    ? 'blur(0px)'
                    : 'blur(10px)'
                : undefined,
        transition: hasAnim
            ? `opacity ${duration}ms ${easing} ${delay}ms, transform ${duration}ms ${easing} ${delay}ms, filter ${duration}ms ${easing} ${delay}ms`
            : undefined,
    };

    const hiddenForCurrentBuilderViewport =
        isBuilder &&
        ((viewport === 'mobile' && s.hideOnMobile) ||
            (viewport === 'tablet' && s.hideOnTablet) ||
            (viewport === 'desktop' && s.hideOnDesktop));

    const hiddenLabels: string[] = [];
    if (s.hideOnDesktop) hiddenLabels.push('Desktop');
    if (s.hideOnTablet) hiddenLabels.push('Tablet');
    if (s.hideOnMobile) hiddenLabels.push('Mobile');

    const overlayOpacity = (s.bgOverlayOpacity ?? 55) / 100;

    return (
        <div
            id={scopeId}
            ref={wrapperRef}
            style={outerStyle}
            className={`${s.customClass || ''} ${hiddenForCurrentBuilderViewport ? 'opacity-35 grayscale' : ''}`.trim() || undefined}
        >
            {rules.length > 0 && (
                <style dangerouslySetInnerHTML={{ __html: rules.map(expandRule).join('\n') }} />
            )}

            {isBuilder && hiddenLabels.length > 0 && (
                <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-md bg-slate-900/85 px-2 py-0.5 text-[10px] font-semibold text-amber-300 shadow-xs">
                    Hidden on: {hiddenLabels.join(', ')}
                </div>
            )}

            {/* Background Image + Overlay + Blur Layer */}
            {s.bgType === 'image' && s.bgImageUrl && (
                <>
                    <div
                        className="pointer-events-none absolute inset-0 z-0"
                        style={{
                            backgroundImage: `url("${s.bgImageUrl}")`,
                            backgroundSize: s.bgSize || 'cover',
                            backgroundPosition: s.bgPosition || 'center',
                            backgroundAttachment: s.bgAttachment || 'scroll',
                            backgroundRepeat: 'no-repeat',
                        }}
                    />
                    <div
                        className="pointer-events-none absolute inset-0 z-[1]"
                        style={{
                            backgroundColor: s.bgOverlayColor || '#0F172A',
                            opacity: overlayOpacity,
                            backdropFilter: s.bgBlur
                                ? `blur(${s.bgBlur}px)`
                                : undefined,
                        }}
                    />
                </>
            )}

            <ShapeDivider
                type={s.topDivider}
                color={s.topDividerColor || '#FFFFFF'}
                position="top"
            />

            {children}

            <ShapeDivider
                type={s.bottomDivider}
                color={s.bottomDividerColor || '#FFFFFF'}
                position="bottom"
            />
        </div>
    );
}
