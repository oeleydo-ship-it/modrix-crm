import React, { useEffect } from 'react';
import { Head } from '@inertiajs/react';
import { MessageCircle, Phone, Sparkles } from 'lucide-react';
import BlockRenderer from '@/Components/PageBuilder/BlockRenderer';
import type {
    BuilderLeadFormOption,
    WebsitePageRecord,
} from '@/types/websites';

interface PublicShowProps {
    page: WebsitePageRecord;
    leadForms?: BuilderLeadFormOption[];
    isPlatformLanding?: boolean;
    isPreview?: boolean;
}

const GOOGLE_FONT_HREF_MAP: Record<string, string> = {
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

function resolveFloatingHref(
    type?: 'whatsapp' | 'phone' | 'link',
    target?: string,
): string {
    const raw = (target || '').trim();
    if (type === 'whatsapp') {
        const digits = raw.replace(/[^0-9]/g, '');
        return digits ? `https://wa.me/${digits}` : '#lead-capture';
    }
    if (type === 'phone') {
        return raw ? `tel:${raw}` : '#lead-capture';
    }
    return raw || '#lead-capture';
}

export default function PublicWebsitePageShow({
    page,
    leadForms = [],
    isPreview = false,
}: PublicShowProps) {
    const visibleBlocks = (page.blocks || []).filter(
        (b) => b.visible !== false,
    );
    const seo = page.seo || {};
    const theme = page.theme || {};
    const metaTitle = seo.meta_title || page.title;
    const fontKey = theme.fontFamily || 'inter';
    const googleFontHref = GOOGLE_FONT_HREF_MAP[fontKey];

    useEffect(() => {
        if (theme.smoothScroll !== false && typeof document !== 'undefined') {
            document.documentElement.style.scrollBehavior = 'smooth';
        }
        if (isPreview || typeof document === 'undefined') return;

        // Google Analytics 4 injection
        const gaId = (seo.ga_measurement_id || '').trim();
        if (gaId && /^G-[A-Z0-9]+$/i.test(gaId)) {
            const s1 = document.createElement('script');
            s1.async = true;
            s1.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
            document.head.appendChild(s1);

            const s2 = document.createElement('script');
            s2.text = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}');`;
            document.head.appendChild(s2);
        }

        // Meta Pixel injection
        const pixelId = (seo.meta_pixel_id || '').trim();
        if (pixelId && /^[0-9]{8,20}$/.test(pixelId)) {
            const mp = document.createElement('script');
            mp.text = `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixelId}');fbq('track','PageView');`;
            document.head.appendChild(mp);
        }
    }, [isPreview, seo.ga_measurement_id, seo.meta_pixel_id, theme.smoothScroll]);

    const floatingHref = resolveFloatingHref(
        theme.floatingCtaType,
        theme.floatingCtaTarget,
    );

    return (
        <div
            className="min-h-screen bg-white text-slate-900 antialiased"
            style={{
                backgroundColor: theme.backgroundColor || '#FFFFFF',
                color: theme.textColor || '#0F172A',
            }}
        >
            <Head title={metaTitle}>
                {googleFontHref && (
                    <link rel="stylesheet" href={googleFontHref} />
                )}
                {seo.meta_description && (
                    <meta name="description" content={seo.meta_description} />
                )}
                <meta property="og:title" content={metaTitle} />
                {seo.meta_description && (
                    <meta
                        property="og:description"
                        content={seo.meta_description}
                    />
                )}
                {seo.og_image && (
                    <meta property="og:image" content={seo.og_image} />
                )}
                <meta
                    name="twitter:card"
                    content={seo.og_image ? 'summary_large_image' : 'summary'}
                />
                {seo.canonical_url && (
                    <link rel="canonical" href={seo.canonical_url} />
                )}
                {seo.favicon_url && (
                    <link rel="icon" href={seo.favicon_url} />
                )}
                {seo.noindex && (
                    <meta name="robots" content="noindex,nofollow" />
                )}
            </Head>

            {isPreview && (
                <div className="bg-amber-500 px-4 py-2 text-center text-xs font-semibold text-white">
                    Draft Preview Mode — Only authenticated workspace members can view this page until published.
                </div>
            )}

            {theme.announcementEnabled && theme.announcementText && (
                <div
                    className="flex flex-wrap items-center justify-center gap-2 px-4 py-2.5 text-center text-xs font-semibold text-white"
                    style={{
                        backgroundColor: theme.primaryColor || '#102D84',
                    }}
                >
                    <span>{theme.announcementText}</span>
                    {theme.announcementCtaText && (
                        <a
                            href={theme.announcementCtaHref || '#lead-capture'}
                            className="underline opacity-95 hover:opacity-100"
                        >
                            {theme.announcementCtaText} &rarr;
                        </a>
                    )}
                </div>
            )}

            {visibleBlocks.map((block) => (
                <BlockRenderer
                    key={block.id}
                    block={block}
                    theme={page.theme}
                    pageSlug={page.slug}
                    leadForms={leadForms}
                    pageLeadFormId={page.lead_form_id}
                />
            ))}

            {theme.floatingCtaEnabled && (
                <a
                    href={floatingHref}
                    target={
                        floatingHref.startsWith('http') ? '_blank' : undefined
                    }
                    rel={
                        floatingHref.startsWith('http')
                            ? 'noreferrer'
                            : undefined
                    }
                    className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full px-5 py-3 text-xs font-bold text-white shadow-2xl transition hover:scale-105 sm:text-sm"
                    style={{
                        backgroundColor:
                            theme.floatingCtaType === 'whatsapp'
                                ? '#16A34A'
                                : theme.primaryColor || '#102D84',
                    }}
                >
                    {theme.floatingCtaType === 'whatsapp' ? (
                        <MessageCircle className="h-4 w-4" />
                    ) : theme.floatingCtaType === 'phone' ? (
                        <Phone className="h-4 w-4" />
                    ) : (
                        <Sparkles className="h-4 w-4" />
                    )}
                    <span>{theme.floatingCtaLabel || 'Chat with Us'}</span>
                </a>
            )}
        </div>
    );
}
