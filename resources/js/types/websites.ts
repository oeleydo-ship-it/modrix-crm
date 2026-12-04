import type { User } from '@/types';

export type PageBlockType =
    | 'navbar'
    | 'hero_centered'
    | 'hero_split'
    | 'logo_cloud'
    | 'features_grid'
    | 'bento_showcase'
    | 'stats_bar'
    | 'pricing_table'
    | 'testimonials'
    | 'lead_form'
    | 'faq'
    | 'cta_banner'
    | 'content_media'
    | 'video_showcase'
    | 'team_grid'
    | 'gallery_grid'
    | 'timeline_steps'
    | 'comparison_table'
    | 'countdown_banner'
    | 'newsletter_signup'
    | 'contact_info_map'
    | 'richtext_article'
    | 'custom_html'
    | 'footer';

export type BlockVariant = 'light' | 'muted' | 'dark' | 'brand' | 'brand_gradient';

export type BlockSpacing = 'compact' | 'normal' | 'spacious';

export type BlockAnimationType =
    | 'none'
    | 'fade-in'
    | 'fade-up'
    | 'fade-down'
    | 'slide-left'
    | 'slide-right'
    | 'zoom-in'
    | 'zoom-out'
    | 'flip-up'
    | 'blur-in';

export interface BlockStyleConfig {
    // Colors
    textColor?: string;
    headingColor?: string;
    mutedColor?: string;
    accentColor?: string;
    buttonBgColor?: string;
    buttonTextColor?: string;
    cardBgColor?: string;
    cardBorderColor?: string;

    // Background & Image Background
    bgType?: 'preset' | 'solid' | 'gradient' | 'image';
    bgColor?: string;
    gradientType?: 'linear' | 'radial';
    gradientFrom?: string;
    gradientTo?: string;
    gradientAngle?: number;
    bgImageUrl?: string;
    bgSize?: 'cover' | 'contain' | 'auto';
    bgPosition?: 'center' | 'top' | 'bottom' | 'left' | 'right';
    bgAttachment?: 'scroll' | 'fixed';
    bgOverlayColor?: string;
    bgOverlayOpacity?: number; // 0..95
    bgBlur?: number; // 0..16 px

    // Font & Typography
    fontFamily?:
        | 'inherit'
        | 'inter'
        | 'poppins'
        | 'dm_sans'
        | 'space_grotesk'
        | 'serif'
        | 'mono';
    headingSizePx?: number; // e.g. 24..76
    bodySizePx?: number; // e.g. 13..22
    fontWeight?: '400' | '500' | '600' | '700' | '800' | '900';
    lineHeight?: number; // e.g. 1.05..2.0
    letterSpacing?: string; // e.g. '-0.03em' | '0em' | '0.05em'
    textTransform?: 'none' | 'uppercase' | 'capitalize' | 'lowercase';
    textAlign?: 'inherit' | 'left' | 'center' | 'right';

    // Spacing, Container & Gaps
    paddingTop?: number;
    paddingBottom?: number;
    paddingX?: number;
    marginTop?: number;
    marginBottom?: number;
    containerWidth?: 'default' | 'narrow' | 'standard' | 'wide' | 'full';
    gap?: number; // grid/flex gap in px
    contentGap?: number; // vertical stack gap in px

    // Borders, Corners, Shadows & Shape Dividers
    borderRadius?: number;
    borderWidth?: number;
    borderStyle?: 'solid' | 'dashed' | 'dotted';
    borderColor?: string;
    boxShadow?: 'none' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
    topDivider?: 'none' | 'wave' | 'tilt' | 'curve';
    topDividerColor?: string;
    bottomDivider?: 'none' | 'wave' | 'tilt' | 'curve';
    bottomDividerColor?: string;

    // Animations & Hover Effects
    animation?: BlockAnimationType;
    animationDuration?: number; // ms
    animationDelay?: number; // ms
    animationEasing?: 'ease-out' | 'ease-in-out' | 'spring';
    hoverEffect?: 'none' | 'lift' | 'scale' | 'glow';

    // Responsive & Advanced
    opacity?: number; // 10..100
    hideOnDesktop?: boolean;
    hideOnTablet?: boolean;
    hideOnMobile?: boolean;
    customClass?: string;
}

export interface PageBlock {
    id: string;
    type: PageBlockType;
    variant?: BlockVariant;
    spacing?: BlockSpacing;
    visible?: boolean;
    style?: BlockStyleConfig;
    props: Record<string, any>;
}

export interface PageTheme {
    primaryColor: string;
    accentColor: string;
    backgroundColor: string;
    textColor: string;
    fontFamily?:
        | 'inter'
        | 'poppins'
        | 'dm_sans'
        | 'space_grotesk'
        | 'serif'
        | 'mono';
    buttonRadius?: 'rounded-none' | 'rounded-lg' | 'rounded-xl' | 'rounded-full';
    smoothScroll?: boolean;
    announcementEnabled?: boolean;
    announcementText?: string;
    announcementCtaText?: string;
    announcementCtaHref?: string;
    floatingCtaEnabled?: boolean;
    floatingCtaType?: 'whatsapp' | 'phone' | 'link';
    floatingCtaLabel?: string;
    floatingCtaTarget?: string;
}

export interface PageSeo {
    meta_title?: string;
    meta_description?: string;
    og_image?: string;
    favicon_url?: string;
    canonical_url?: string;
    noindex?: boolean;
    ga_measurement_id?: string;
    meta_pixel_id?: string;
    custom_head_html?: string;
}

export interface BuilderLeadFormField {
    key: string;
    label: string;
    type:
        | 'text'
        | 'email'
        | 'phone'
        | 'textarea'
        | 'select'
        | 'number'
        | 'date'
        | 'checkbox';
    required?: boolean;
    placeholder?: string;
    options?: string[];
}

export interface BuilderLeadFormOption {
    id: number;
    name: string;
    slug: string;
    active: boolean;
    fields?: BuilderLeadFormField[] | null;
}

export interface WebsitePageRecord {
    id: number;
    org_id: number | null;
    is_platform_page: boolean;
    page_type: 'landing_page' | 'website_page';
    title: string;
    slug: string;
    custom_domain?: string | null;
    domain_status?: 'pending_dns' | 'active' | 'failed' | null;
    domain_cname_target?: string | null;
    domain_txt_token?: string | null;
    domain_verified_at?: string | null;
    domain_last_checked_at?: string | null;
    status: 'draft' | 'published';
    template_key?: string | null;
    blocks: PageBlock[];
    theme?: Partial<PageTheme> | null;
    seo?: PageSeo | null;
    lead_form_id?: number | null;
    assign_to_id?: number | null;
    create_deal_on_submit: boolean;
    views_count: number;
    conversions_count: number;
    published_at?: string | null;
    created_at?: string;
    updated_at?: string;
    lead_form?: { id: number; name: string; slug: string } | null;
    assignee?: Pick<User, 'id' | 'name' | 'email' | 'avatar_color'> | null;
}

export type BlockPresetCategory =
    | 'Heroes'
    | 'Features & Content'
    | 'Media & Interactive'
    | 'Social Proof'
    | 'Conversion & Pricing'
    | 'Navigation';

export interface ReadyBlockPreset {
    presetId: string;
    category: BlockPresetCategory;
    name: string;
    description: string;
    type: PageBlockType;
    variant: BlockVariant;
    defaultProps: Record<string, any>;
}

export interface StarterPageTemplate {
    key: string;
    name: string;
    category: string;
    description: string;
    accent: string;
    buildBlocks: (brandName?: string) => PageBlock[];
    /** Optional page theme applied together with the template. */
    theme?: Partial<PageTheme>;
}
