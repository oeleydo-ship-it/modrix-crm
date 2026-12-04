import type {
    PageBlock,
    ReadyBlockPreset,
    StarterPageTemplate,
} from '@/types/websites';

export function makeBlockId(prefix = 'blk'): string {
    return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export const READY_BLOCK_CATALOG: ReadyBlockPreset[] = [
    {
        presetId: 'navbar_light',
        category: 'Navigation',
        name: 'Sticky Top Navbar',
        description: 'Clean brand header with navigation links & CTA button.',
        type: 'navbar',
        variant: 'light',
        defaultProps: {
            brand: 'ModrixCRM',
            links: [
                { label: 'Features', href: '#features' },
                { label: 'Pricing', href: '#pricing' },
                { label: 'FAQ', href: '#faq' },
            ],
            secondaryText: 'Sign In',
            secondaryHref: '/login',
            ctaText: 'Get Started',
            ctaHref: '#lead-capture',
        },
    },
    {
        presetId: 'hero_gradient',
        category: 'Heroes',
        name: 'Centered Gradient Hero',
        description: 'High-converting SaaS hero with badge, dual CTAs & trust note.',
        type: 'hero_centered',
        variant: 'brand_gradient',
        defaultProps: {
            badge: 'New Release • AI-Powered Growth',
            headline: 'Close deals faster and deliver every client project on time',
            subheadline:
                'Unify your CRM, sales pipeline, proposals, billing, and customer support into one modern platform.',
            primaryCtaText: 'Start Free Trial',
            primaryCtaHref: '#lead-capture',
            secondaryCtaText: 'See How It Works',
            secondaryCtaHref: '#features',
            trustNote: 'Free 14-day trial • No credit card required • Cancel anytime',
        },
    },
    {
        presetId: 'hero_light_minimal',
        category: 'Heroes',
        name: 'Clean Light Hero',
        description: 'Crisp editorial hero on a bright surface.',
        type: 'hero_centered',
        variant: 'light',
        defaultProps: {
            badge: 'Trusted by 10,000+ Teams',
            headline: 'Modern revenue operations built for speed and clarity',
            subheadline:
                'Stop juggling spreadsheets. Automate lead capture, follow-ups, quotes, and invoices in minutes.',
            primaryCtaText: 'Book a Demo',
            primaryCtaHref: '#lead-capture',
            secondaryCtaText: 'View Pricing',
            secondaryCtaHref: '#pricing',
            trustNote: 'Setup takes less than 2 minutes',
        },
    },
    {
        presetId: 'hero_split_showcase',
        category: 'Heroes',
        name: 'Split Showcase Hero',
        description: 'Two-column hero with bullet checklist & visual preview card.',
        type: 'hero_split',
        variant: 'light',
        defaultProps: {
            badge: 'All-in-One Workspace',
            headline: 'Turn website visitors into long-term customers',
            subheadline:
                'Capture leads automatically, route them to your sales team, and close deals with AI-assisted insights.',
            bullets: [
                'Instant CRM lead & deal creation',
                'Automated follow-up sequences & live chat',
                'Quotes, e-sign contracts & online payments',
            ],
            primaryCtaText: 'Request Walkthrough',
            primaryCtaHref: '#lead-capture',
            secondaryCtaText: 'Explore Features',
            secondaryCtaHref: '#features',
            imageUrl: '',
            cardMetricLabel: 'Monthly Pipeline Generated',
            cardMetricValue: '$284,500',
            cardMetricTrend: '+38% vs last quarter',
        },
    },
    {
        presetId: 'logo_cloud_strip',
        category: 'Social Proof',
        name: 'Trusted By Logo Strip',
        description: 'Customer & partner brand logos bar.',
        type: 'logo_cloud',
        variant: 'muted',
        defaultProps: {
            headline: 'TRUSTED BY FAST-GROWING TEAMS WORLDWIDE',
            logos: [
                'Vanguard Cloud',
                'Meridian FinTech',
                'Helios Bio',
                'Northstar Ops',
                'Kestrel Labs',
            ],
        },
    },
    {
        presetId: 'stats_kpi_bar',
        category: 'Social Proof',
        name: '4-Column KPI Metrics',
        description: 'Bold impact numbers to build instant credibility.',
        type: 'stats_bar',
        variant: 'light',
        defaultProps: {
            items: [
                { value: '3.4x', label: 'Pipeline Velocity' },
                { value: '42%', label: 'Higher Win Rate' },
                { value: '99.98%', label: 'Uptime SLA' },
                { value: '24/7', label: 'Global Support' },
            ],
        },
    },
    {
        presetId: 'features_3col',
        category: 'Features & Content',
        name: '3-Column Feature Cards',
        description: 'Clean icon cards highlighting core product benefits.',
        type: 'features_grid',
        variant: 'light',
        defaultProps: {
            anchor: 'features',
            eyebrow: 'Why Choose Us',
            headline: 'Built for every stage of your customer journey',
            subheadline:
                'Everything sales, marketing, and delivery teams need to collaborate seamlessly.',
            columns: 3,
            items: [
                {
                    icon: 'sparkles',
                    title: 'AI Lead Scoring',
                    description:
                        'Surface hottest opportunities automatically based on engagement and fit.',
                },
                {
                    icon: 'briefcase',
                    title: 'Kanban Deal Tracking',
                    description:
                        'Forecast revenue accurately with customizable pipeline stages and probabilities.',
                },
                {
                    icon: 'shield',
                    title: 'Enterprise Governance',
                    description:
                        'Granular role permissions, audit trails, and multi-tenant workspace isolation.',
                },
            ],
        },
    },
    {
        presetId: 'bento_dark',
        category: 'Features & Content',
        name: 'Bento Feature Showcase',
        description: 'Modern asymmetric Bento grid for flagship capabilities.',
        type: 'bento_showcase',
        variant: 'dark',
        defaultProps: {
            eyebrow: 'Platform Architecture',
            headline: 'Designed for high-output teams',
            subheadline: 'Fast, intuitive, and deeply automated out of the box.',
            items: [
                {
                    badge: 'Automation',
                    title: 'Zero-Touch Workflows',
                    description:
                        'Trigger tasks, emails, webhooks, and deal stage updates automatically when events occur.',
                    span: 'wide',
                },
                {
                    badge: 'Billing',
                    title: 'Quotes to Cash in 1 Click',
                    description:
                        'Convert approved estimates into branded invoices with online Stripe & PayPal checkout.',
                    span: 'normal',
                },
                {
                    badge: 'Portals',
                    title: 'Branded Client Portals',
                    description:
                        'Give customers a self-service hub for project milestones, tickets, contracts, and invoices.',
                    span: 'normal',
                },
                {
                    badge: 'Analytics',
                    title: 'Real-Time Executive Reports',
                    description:
                        'Monitor MRR, conversion funnels, ad attribution, and team utilization in real time.',
                    span: 'wide',
                },
            ],
        },
    },
    {
        presetId: 'content_media_split',
        category: 'Features & Content',
        name: 'Story & Media Split',
        description: 'Image or video showcase alongside narrative copy & checklist.',
        type: 'content_media',
        variant: 'light',
        defaultProps: {
            eyebrow: 'Seamless Workflow',
            headline: 'From first touchpoint to final invoice without switching tabs',
            body: 'Eliminate data silos between sales reps and delivery managers. Every email, call, quote, contract, and project milestone lives on one unified timeline.',
            bullets: [
                'Automatic 2-way calendar & email sync',
                'Real-time live chat widget with AI handover',
                'Custom fields across 10+ CRM modules',
            ],
            mediaPosition: 'right',
            imageUrl: '',
            ctaText: 'Learn More',
            ctaHref: '#lead-capture',
        },
    },
    {
        presetId: 'video_product_tour',
        category: 'Features & Content',
        name: 'Video Product Tour',
        description: 'Embedded YouTube/Vimeo demo player or interactive tour frame.',
        type: 'video_showcase',
        variant: 'dark',
        defaultProps: {
            eyebrow: '2-Minute Product Tour',
            headline: 'See how teams close 2x more pipeline in half the time',
            subheadline: 'Watch a quick walkthrough of automated lead capture, deal pipelines, and instant invoicing.',
            videoUrl: '',
            caption: 'Interactive HD Walkthrough • No signup required',
        },
    },
    {
        presetId: 'team_leadership',
        category: 'Social Proof',
        name: 'Leadership & Team Grid',
        description: 'Showcase founders, advisors, or dedicated account specialists.',
        type: 'team_grid',
        variant: 'light',
        defaultProps: {
            eyebrow: 'Our Team',
            headline: 'Meet the specialists behind your success',
            subheadline: 'Dedicated strategists, engineers, and customer success managers.',
            items: [
                { name: 'Alex Rivera', role: 'Chief Executive Officer', bio: '12+ years scaling enterprise SaaS & revenue operations.' },
                { name: 'Maya Chen', role: 'VP of Customer Delivery', bio: 'Led 400+ global CRM & digital transformation rollouts.' },
                { name: 'Liam O’Connor', role: 'Head of Solutions', bio: 'Specializes in high-converting funnels & automation architecture.' },
            ],
        },
    },
    {
        presetId: 'pricing_3tier',
        category: 'Conversion & Pricing',
        name: '3-Tier Pricing Table',
        description: 'Transparent Free, Pro, and Enterprise comparison cards.',
        type: 'pricing_table',
        variant: 'muted',
        defaultProps: {
            anchor: 'pricing',
            eyebrow: 'Simple, Transparent Pricing',
            headline: 'Plans that scale with your business',
            subheadline: 'Start free and upgrade as your team grows.',
            tiers: [
                {
                    name: 'Starter',
                    price: '$0',
                    period: '/month',
                    description: 'Essential CRM for small teams getting started.',
                    highlighted: false,
                    badge: '',
                    ctaText: 'Get Started Free',
                    ctaHref: '#lead-capture',
                    features: [
                        'Up to 5 team members',
                        'Contacts, companies & deal pipeline',
                        'Quotes, invoices & client portal',
                    ],
                },
                {
                    name: 'Pro',
                    price: '$49',
                    period: '/month',
                    description: 'Full CRM, AI insights & workflow automations.',
                    highlighted: true,
                    badge: 'Most Popular',
                    ctaText: 'Start Pro Trial',
                    ctaHref: '#lead-capture',
                    features: [
                        'Up to 25 team members',
                        'AI Sales Copilot & lead scoring',
                        'Email marketing, sequences & landing pages',
                        'Contracts, subscriptions & custom fields',
                    ],
                },
                {
                    name: 'Enterprise',
                    price: '$199',
                    period: '/month',
                    description: 'Unlimited scale, custom domains & dedicated support.',
                    highlighted: false,
                    badge: 'Best Value',
                    ctaText: 'Contact Sales',
                    ctaHref: '#lead-capture',
                    features: [
                        '100+ seats & unlimited records',
                        'Custom domains & white-label branding',
                        'Advanced RBAC, audit logs & priority SLA',
                    ],
                },
            ],
        },
    },
    {
        presetId: 'testimonials_wall',
        category: 'Social Proof',
        name: 'Customer Testimonials',
        description: '3-column verified customer review cards with star ratings.',
        type: 'testimonials',
        variant: 'light',
        defaultProps: {
            eyebrow: 'Customer Stories',
            headline: 'Loved by revenue and operations leaders',
            items: [
                {
                    quote: 'Switching consolidated four separate SaaS subscriptions and doubled our speed from quote to signed contract.',
                    author: 'Elena Rostova',
                    role: 'VP of Operations, Vanguard Cloud',
                },
                {
                    quote: 'The built-in landing pages, live chat, and deal pipeline give our sales reps complete context on every lead.',
                    author: 'Marcus Vance',
                    role: 'Head of Growth, Meridian Group',
                },
                {
                    quote: 'Client portals and automated invoicing saved our delivery team over 12 hours of manual status updates every week.',
                    author: 'Dr. Priya Nair',
                    role: 'Managing Partner, Helios Advisory',
                },
            ],
        },
    },
    {
        presetId: 'lead_capture_section',
        category: 'Conversion & Pricing',
        name: 'CRM Lead Capture Form',
        description: 'Captures leads directly into CRM Contacts & Deals.',
        type: 'lead_form',
        variant: 'muted',
        defaultProps: {
            anchor: 'lead-capture',
            eyebrow: 'Get Started Today',
            headline: 'Talk to our team or request a custom demo',
            subheadline:
                'Submit your details and we will follow up right away.',
            submitText: 'Submit Inquiry',
            successMessage:
                'Thank you! Your request has been received and our team will reach out shortly.',
            collectPhone: true,
            collectCompany: true,
            collectMessage: true,
        },
    },
    {
        presetId: 'faq_accordion',
        category: 'Conversion & Pricing',
        name: 'Interactive FAQ Accordion',
        description: 'Collapsible frequently asked questions to overcome objections.',
        type: 'faq',
        variant: 'light',
        defaultProps: {
            anchor: 'faq',
            eyebrow: 'FAQ',
            headline: 'Frequently Asked Questions',
            items: [
                {
                    question: 'How fast can we get our workspace up and running?',
                    answer: 'You can launch your workspace, invite your team, and import existing CSV contacts in under 5 minutes.',
                },
                {
                    question: 'Do form submissions go directly into the CRM?',
                    answer: 'Yes! Every landing page submission automatically creates or updates a CRM Contact, assigns an owner, and can optionally open a Deal in your pipeline.',
                },
                {
                    question: 'Can we customize colors, domains, and modules?',
                    answer: 'Absolutely. Each workspace can tailor brand colors, enable or disable modules, and connect custom domains.',
                },
            ],
        },
    },
    {
        presetId: 'cta_banner_brand',
        category: 'Conversion & Pricing',
        name: 'Bold Call-to-Action Banner',
        description: 'High-contrast closing banner to drive conversions.',
        type: 'cta_banner',
        variant: 'brand_gradient',
        defaultProps: {
            headline: 'Ready to transform your customer lifecycle?',
            subheadline:
                'Join thousands of modern businesses closing more deals and delivering standout client experiences.',
            primaryCtaText: 'Get Started Now',
            primaryCtaHref: '#lead-capture',
            secondaryCtaText: 'Sign In',
            secondaryCtaHref: '/login',
        },
    },
    {
        presetId: 'timeline_how_it_works',
        category: 'Features & Content',
        name: 'How It Works Process Timeline',
        description: 'Numbered 3-step or 4-step journey showing how customers succeed.',
        type: 'timeline_steps',
        variant: 'muted',
        defaultProps: {
            anchor: 'how-it-works',
            eyebrow: 'How It Works',
            headline: 'Go from setup to measurable ROI in 3 simple steps',
            subheadline: 'Guided onboarding with zero disruption to your daily operations.',
            items: [
                {
                    step: '01',
                    title: 'Connect Your Workspace',
                    description: 'Import contacts, invite your team, and customize your pipeline stages in minutes.',
                },
                {
                    step: '02',
                    title: 'Automate Lead & Deal Flows',
                    description: 'Launch branded landing pages, live chat, and automated follow-up sequences.',
                },
                {
                    step: '03',
                    title: 'Close, Invoice & Deliver',
                    description: 'Convert won deals into quotes, e-signed contracts, invoices, and client projects.',
                },
            ],
        },
    },
    {
        presetId: 'comparison_us_vs_them',
        category: 'Conversion & Pricing',
        name: 'Feature Comparison Matrix',
        description: 'Side-by-side comparison table contrasting your platform with legacy tools.',
        type: 'comparison_table',
        variant: 'light',
        defaultProps: {
            anchor: 'compare',
            eyebrow: 'Why Teams Switch',
            headline: 'One unified platform vs. stitched-together point tools',
            subheadline: 'Stop paying for 6 disconnected subscriptions that never sync cleanly.',
            ourLabel: 'ModrixCRM',
            competitorLabel: 'Point Tools & Spreadsheets',
            items: [
                { feature: 'CRM, Deals, Quotes, Invoices & Projects in one hub', us: 'Included built-in', them: 'Requires 4+ paid tools' },
                { feature: 'AI Sales Copilot & Automated Lead Scoring', us: 'Native & real-time', them: 'Expensive add-on' },
                { feature: 'Drag-and-Drop Landing Pages with Custom Domains', us: 'Unlimited pages', them: 'Separate CMS needed' },
                { feature: 'Branded Self-Service Client Portals', us: '1-click activation', them: 'Manual email threads' },
                { feature: 'Setup & Team Onboarding Time', us: 'Under 10 minutes', them: 'Weeks of integration' },
            ],
        },
    },
    {
        presetId: 'gallery_portfolio_grid',
        category: 'Media & Interactive',
        name: 'Photo Gallery & Lightbox',
        description: 'Responsive visual showcase grid with click-to-zoom lightbox preview.',
        type: 'gallery_grid',
        variant: 'light',
        defaultProps: {
            anchor: 'gallery',
            eyebrow: 'Visual Showcase',
            headline: 'Explore highlights from our work & spaces',
            subheadline: 'Click any photo to inspect in full-resolution lightbox view.',
            columns: 3,
            items: [
                {
                    imageUrl: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1000&q=80',
                    title: 'Executive Collaboration Suite',
                    caption: 'Designed for modern hybrid operations',
                },
                {
                    imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=80',
                    title: 'Signature Architectural Residence',
                    caption: 'Panoramic views & bespoke finishes',
                },
                {
                    imageUrl: 'https://images.unsplash.com/photo-1551434678-e076c223a692?auto=format&fit=crop&w=1000&q=80',
                    title: 'Product Engineering Studio',
                    caption: 'Cross-functional delivery squads in action',
                },
            ],
        },
    },
    {
        presetId: 'countdown_offer_banner',
        category: 'Conversion & Pricing',
        name: 'Live Countdown Timer Banner',
        description: 'Real-time ticking countdown for launches, webinars, and seasonal offers.',
        type: 'countdown_banner',
        variant: 'dark',
        defaultProps: {
            badge: 'Limited-Time Launch Offer',
            headline: 'Lock in 30% Early-Adopter Savings Before Enrollment Closes',
            subheadline: 'Upgrade your workspace before the timer hits zero to keep founder pricing for life.',
            targetDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 16),
            ctaText: 'Claim 30% Off Now',
            ctaHref: '#lead-capture',
        },
    },
    {
        presetId: 'newsletter_lead_bar',
        category: 'Conversion & Pricing',
        name: 'Newsletter & Lead Magnet Bar',
        description: 'High-converting inline email capture connected straight to CRM Contacts.',
        type: 'newsletter_signup',
        variant: 'brand',
        defaultProps: {
            eyebrow: 'Weekly Insights',
            headline: 'Get actionable growth playbooks delivered to your inbox',
            subheadline: 'Join 12,000+ founders and revenue leaders. Zero spam, unsubscribe anytime.',
            placeholder: 'Enter your work email...',
            buttonText: 'Subscribe Free',
            privacyNote: 'Instant access • Syncs directly to your CRM subscriber list.',
            successMessage: 'Welcome aboard! Check your inbox shortly.',
            leadTag: 'newsletter',
        },
    },
    {
        presetId: 'contact_hub_map',
        category: 'Media & Interactive',
        name: 'Contact Info & Interactive Map',
        description: 'Direct phone, email, office hours & live embedded location map.',
        type: 'contact_info_map',
        variant: 'light',
        defaultProps: {
            anchor: 'location',
            eyebrow: 'Visit or Reach Us',
            headline: 'Global headquarters & regional client hubs',
            subheadline: 'Reach out directly or visit our team for an in-person strategy session.',
            address: 'One Financial Plaza, Suite 2400, New York, NY 10005',
            phone: '+1 (800) 555-0199',
            email: 'hello@modrixcrm.io',
            hours: 'Mon – Fri • 9:00 AM – 6:00 PM EST',
            mapQuery: 'One World Trade Center New York',
            ctaText: 'Get Directions',
        },
    },
    {
        presetId: 'richtext_editorial',
        category: 'Features & Content',
        name: 'Editorial Article / Policy Block',
        description: 'Clean typographic section for stories, founder letters, terms, or case studies.',
        type: 'richtext_article',
        variant: 'light',
        defaultProps: {
            eyebrow: 'From the Founders',
            headline: 'Why we built a unified operating system for modern businesses',
            content:
                'Growing companies should not have to stitch together a dozen fragile spreadsheets and point tools just to move from first customer conversation to delivered project and paid invoice.\n\nWe engineered our platform around a single principle: every team member—from marketing and sales to operations and finance—deserves one shared, real-time source of truth.\n\nWhether you are launching your first campaign landing page or scaling across global regions, every workflow is crafted for clarity, speed, and lasting client trust.',
            authorName: 'Executive Leadership Team',
            authorRole: 'Product & Customer Strategy',
        },
    },
    {
        presetId: 'custom_embed_widget',
        category: 'Media & Interactive',
        name: 'Custom HTML / Calendly / Widget',
        description: 'Embed booking calendars (Calendly/Cal.com), interactive calculators, or custom HTML.',
        type: 'custom_html',
        variant: 'light',
        defaultProps: {
            eyebrow: 'Interactive Embed',
            headline: 'Book a time directly on our calendar',
            subheadline: 'Paste any Calendly iframe, calculator, badge, or custom HTML snippet.',
            html: '<div style="padding:32px;border-radius:16px;border:1px dashed #94a3b8;background:#f8fafc;text-align:center;font-family:sans-serif;"><strong style="font-size:15px;color:#0f172a;">Custom HTML / Booking Embed Slot</strong><p style="margin:8px 0 0;font-size:13px;color:#64748b;">Paste your Calendly, Cal.com, Typeform, or custom HTML snippet in the Block Content inspector.</p></div>',
        },
    },
    {
        presetId: 'navbar_dark_glass',
        category: 'Navigation',
        name: 'Dark Midnight Navbar',
        description: 'Sleek dark navigation header ideal for AI, developer, and luxury brands.',
        type: 'navbar',
        variant: 'dark',
        defaultProps: {
            brand: 'ModrixCRM',
            sticky: true,
            links: [
                { label: 'Product', href: '#features' },
                { label: 'How It Works', href: '#how-it-works' },
                { label: 'Pricing', href: '#pricing' },
                { label: 'FAQ', href: '#faq' },
            ],
            secondaryText: 'Sign In',
            secondaryHref: '/login',
            ctaText: 'Start Free',
            ctaHref: '#lead-capture',
        },
    },
    {
        presetId: 'footer_dark',
        category: 'Navigation',
        name: 'Website Footer',
        description: 'Clean dark footer with brand summary, navigation & copyright.',
        type: 'footer',
        variant: 'dark',
        defaultProps: {
            brand: 'ModrixCRM',
            tagline: 'AI-Native CRM, Billing & Project Delivery Platform.',
            copyright: `© ${new Date().getFullYear()} All rights reserved.`,
            links: [
                { label: 'Features', href: '#features' },
                { label: 'Pricing', href: '#pricing' },
                { label: 'FAQ', href: '#faq' },
                { label: 'Contact', href: '#lead-capture' },
            ],
        },
    },
];

export function instantiatePreset(preset: ReadyBlockPreset): PageBlock {
    return {
        id: makeBlockId(preset.type),
        type: preset.type,
        variant: preset.variant,
        visible: true,
        props: JSON.parse(JSON.stringify(preset.defaultProps)),
    };
}

function findPreset(id: string): ReadyBlockPreset {
    return READY_BLOCK_CATALOG.find((p) => p.presetId === id) ?? READY_BLOCK_CATALOG[0];
}

/* ------------------------------------------------------------------ */
/* Warm editorial SaaS template                                        */
/* Paper-toned surfaces, ink-black pill buttons, light large headings, */
/* full-bleed people photography and one dark closing band.            */
/* ------------------------------------------------------------------ */
const ED_PAPER = '#F4F2EE';
const ED_SAND = '#EAE6DF';
const ED_INK = '#1B1A18';
const ED_MUTED = '#6F6A62';
const ED_PHOTO_TEAM =
    'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1600&q=80';
const ED_PHOTO_DESK =
    'https://images.unsplash.com/photo-1551434678-e076c223a692?auto=format&fit=crop&w=1600&q=80';
const ED_PHOTO_OFFICE =
    'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1600&q=80';

const edHeading = {
    fontFamily: 'inter',
    fontWeight: '400',
    letterSpacing: '-0.035em',
    lineHeight: 1.08,
} as const;

function edLight(extra: Partial<PageBlock['style']> = {}): PageBlock['style'] {
    return {
        bgType: 'solid',
        bgColor: ED_PAPER,
        headingColor: ED_INK,
        textColor: ED_INK,
        mutedColor: ED_MUTED,
        buttonBgColor: ED_INK,
        buttonTextColor: '#FFFFFF',
        cardBgColor: '#FFFFFF',
        cardBorderColor: '#E4DFD6',
        ...edHeading,
        ...extra,
    };
}

function edDark(extra: Partial<PageBlock['style']> = {}): PageBlock['style'] {
    return {
        bgType: 'solid',
        bgColor: ED_INK,
        headingColor: '#F4F2EE',
        textColor: '#E7E3DC',
        mutedColor: '#A39D93',
        buttonBgColor: '#F4F2EE',
        buttonTextColor: ED_INK,
        ...edHeading,
        ...extra,
    };
}

function edPhoto(url: string, extra: Partial<PageBlock['style']> = {}): PageBlock['style'] {
    return {
        bgType: 'image',
        bgImageUrl: url,
        bgSize: 'cover',
        bgPosition: 'center',
        bgOverlayColor: '#111010',
        bgOverlayOpacity: 55,
        headingColor: '#FFFFFF',
        textColor: '#F1EEE8',
        mutedColor: '#D9D4CB',
        buttonBgColor: '#FFFFFF',
        buttonTextColor: ED_INK,
        ...edHeading,
        ...extra,
    };
}

function buildEditorialSaasBlocks(brand = 'Northline'): PageBlock[] {
    const nav = instantiatePreset(findPreset('navbar_light'));
    nav.props.brand = brand;
    nav.props.links = [
        { label: 'Product', href: '#features' },
        { label: 'Pricing', href: '#pricing' },
        { label: 'Customers', href: '#customers' },
        { label: 'FAQ', href: '#faq' },
    ];
    nav.props.secondaryText = 'Sign in';
    nav.props.ctaText = 'Book a demo';
    nav.style = edLight({ paddingTop: 14, paddingBottom: 14 });

    const hero = instantiatePreset(findPreset('hero_split_showcase'));
    hero.props.badge = 'New • Live workload view';
    hero.props.headline = 'Busy work, resolved in real time.';
    hero.props.subheadline = `${brand} connects your requests, approvals and hand-offs in one calm workspace, so every team can see what is moving and what is stuck.`;
    hero.props.bullets = [
        'One shared view of every open request',
        'Approvals routed to the right owner automatically',
        'Live status your clients can follow',
    ];
    hero.props.primaryCtaText = 'Get started';
    hero.props.secondaryCtaText = 'Watch the tour';
    hero.props.imageUrl = ED_PHOTO_DESK;
    hero.props.cardMetricLabel = 'Tasks completed on time';
    hero.props.cardMetricValue = '94%';
    hero.props.cardMetricTrend = '+12% since last quarter';
    hero.style = edLight({ headingSizePx: 60, paddingTop: 72, paddingBottom: 56 });

    const logos = instantiatePreset(findPreset('logo_cloud_strip'));
    logos.props.headline = 'Trusted by 12,000+ teams that ship every week';
    logos.props.logos = ['Harbor & Co', 'Lumen Labs', 'Westfield', 'Orbit Health', 'Pinecrest', 'Atlas Freight'];
    logos.style = edLight({ paddingTop: 28, paddingBottom: 40, textTransform: 'none' });

    const features = instantiatePreset(findPreset('features_3col'));
    features.props.eyebrow = 'Built for the whole team';
    features.props.headline = 'Everything your team needs to work smarter';
    features.props.subheadline = 'Plan the work, share the context and close the loop without chasing updates across five different tools.';
    features.props.items = [
        { icon: 'sparkles', title: 'Bring your tools together', description: 'Requests, files and conversations land in one place instead of scattered inboxes.' },
        { icon: 'briefcase', title: 'See workload at a glance', description: 'Spot overloaded people and stalled work before deadlines slip.' },
        { icon: 'shield', title: 'Keep every hand-off clean', description: 'Clear owners, due dates and approvals on every step, with a full history.' },
    ];
    features.style = edLight({ bgColor: ED_SAND, headingSizePx: 44, paddingTop: 96, paddingBottom: 96 });

    const story = instantiatePreset(findPreset('content_media_split'));
    story.props.eyebrow = 'Customer story';
    story.props.headline = '“We stopped running the week from spreadsheets.”';
    story.props.body = 'Our operations team used to spend Monday mornings rebuilding status reports. Now the board updates itself and our clients see progress without asking.';
    story.props.bullets = ['Weekly reporting time cut from 6 hours to 20 minutes', 'Every client request has a single owner', 'Rolled out to 140 people in two weeks'];
    story.props.mediaPosition = 'right';
    story.props.imageUrl = ED_PHOTO_TEAM;
    story.props.ctaText = 'Read the full story';
    story.style = edDark({ headingSizePx: 40, paddingTop: 104, paddingBottom: 104 });

    const bento = instantiatePreset(findPreset('bento_dark'));
    bento.variant = 'light';
    bento.props.eyebrow = 'Clarity over chaos';
    bento.props.headline = 'Give your team the focus to do meaningful work';
    bento.props.subheadline = 'Instead of managing disconnected systems, they manage outcomes.';
    bento.props.items = [
        { badge: 'Automation', title: 'Rules that run in the background', description: 'Route requests, nudge owners and update status the moment something changes.', span: 'wide' },
        { badge: 'Approvals', title: 'Sign-off in one click', description: 'Reviewers approve from email or mobile with the full context attached.', span: 'normal' },
        { badge: 'Portals', title: 'A window for clients', description: 'Share live progress without exposing internal notes.', span: 'normal' },
        { badge: 'Insights', title: 'Know where time really goes', description: 'Cycle time, workload and bottlenecks, updated as work moves.', span: 'wide' },
    ];
    bento.style = edLight({ headingSizePx: 44, paddingTop: 96, paddingBottom: 96 });

    const pricing = instantiatePreset(findPreset('pricing_3tier'));
    pricing.props.eyebrow = 'Pricing';
    pricing.props.headline = 'Choose a plan that fits your team';
    pricing.props.subheadline = 'Start small, upgrade when the work grows. Every plan includes unlimited guests.';
    pricing.props.tiers = [
        { name: 'Starter', price: '$19', period: '/month', description: 'For small teams getting organised.', highlighted: false, badge: '', ctaText: 'Get started', ctaHref: '#lead-capture', features: ['Up to 10 members', 'Shared boards and requests', 'Basic automations'] },
        { name: 'Team', price: '$49', period: '/month', description: 'For growing teams with real workflows.', highlighted: true, badge: 'Most popular', ctaText: 'Start free trial', ctaHref: '#lead-capture', features: ['Up to 50 members', 'Approvals and client portal', 'Advanced automations', 'Workload and time insights'] },
        { name: 'Business', price: '$199', period: '/month', description: 'For organisations that need control.', highlighted: false, badge: '', ctaText: 'Talk to sales', ctaHref: '#lead-capture', features: ['Unlimited members', 'SSO and audit history', 'Priority support'] },
    ];
    pricing.style = edLight({ headingSizePx: 44, paddingTop: 96, paddingBottom: 96 });

    const stats = instantiatePreset(findPreset('stats_kpi_bar'));
    stats.props.items = [
        { value: '−17%', label: 'Time spent on admin' },
        { value: '40%', label: 'Faster approvals' },
        { value: '3.2x', label: 'More work delivered on time' },
        { value: '2 wks', label: 'Average rollout' },
    ];
    stats.style = edPhoto(ED_PHOTO_OFFICE, { paddingTop: 140, paddingBottom: 140, headingSizePx: 52 });

    const steps = instantiatePreset(findPreset('timeline_how_it_works'));
    steps.props.eyebrow = 'How it works';
    steps.props.headline = 'Prepare your workspace, set up your process, see results';
    steps.props.subheadline = 'Most teams are fully running in their first week.';
    steps.props.items = [
        { step: '01', title: 'Bring in your work', description: 'Import projects and requests, or connect the tools you already use.' },
        { step: '02', title: 'Shape your process', description: 'Set owners, approval steps and automations that match how you work today.' },
        { step: '03', title: 'Watch it run', description: 'Track progress live and let the reports write themselves.' },
    ];
    steps.style = edLight({ bgColor: ED_SAND, headingSizePx: 40, paddingTop: 96, paddingBottom: 96 });

    const quotes = instantiatePreset(findPreset('testimonials_wall'));
    quotes.props.anchor = 'customers';
    quotes.props.eyebrow = 'Customers';
    quotes.props.headline = 'Teams that switched never looked back';
    quotes.props.items = [
        { quote: 'For the first time, sales and delivery look at the same picture. Hand-offs went from messy to boring, in a good way.', author: 'Hannah Okafor', role: 'COO, Harbor & Co' },
        { quote: 'Approvals that took three days now close the same afternoon. Our clients noticed before we told them.', author: 'Daniel Brooks', role: 'Head of Operations, Lumen Labs' },
        { quote: 'We replaced four tools and a weekly status meeting. The team got their Mondays back.', author: 'Sofia Martins', role: 'Director, Westfield Studio' },
    ];
    quotes.style = edLight({ headingSizePx: 40, paddingTop: 96, paddingBottom: 96 });

    const faq = instantiatePreset(findPreset('faq_accordion'));
    faq.props.eyebrow = 'FAQ';
    faq.props.headline = 'Everything you need to know';
    faq.props.items = [
        { question: 'How long does it take to get started?', answer: 'Most teams import their work and invite everyone in under an hour. Guided onboarding is included on every plan.' },
        { question: 'Can we connect the tools we already use?', answer: 'Yes. Email, calendar, file storage and chat connect in a few clicks, and webhooks cover the rest.' },
        { question: 'Is our data secure?', answer: 'Data is encrypted in transit and at rest, with role-based access and a full audit history.' },
        { question: 'Can we change plans later?', answer: 'Upgrade or downgrade anytime. Changes are prorated automatically.' },
    ];
    faq.style = edLight({ headingSizePx: 40, paddingTop: 96, paddingBottom: 96 });

    const form = instantiatePreset(findPreset('lead_capture_section'));
    form.props.eyebrow = 'Get a walkthrough';
    form.props.headline = 'See it with your own workflow';
    form.props.subheadline = 'Tell us a little about your team and we will set up a tailored demo.';
    form.props.submitText = 'Book my demo';
    form.style = edLight({ bgColor: ED_SAND, headingSizePx: 40, paddingTop: 88, paddingBottom: 88 });

    const cta = instantiatePreset(findPreset('cta_banner_brand'));
    cta.props.headline = 'Make complex work feel simple.';
    cta.props.subheadline = 'Join the teams who run their week from one calm workspace.';
    cta.props.primaryCtaText = 'Get started free';
    cta.props.secondaryCtaText = 'Book a demo';
    cta.props.secondaryCtaHref = '#lead-capture';
    cta.style = edPhoto(ED_PHOTO_DESK, { bgOverlayOpacity: 70, headingSizePx: 56, paddingTop: 150, paddingBottom: 150 });

    const footer = instantiatePreset(findPreset('footer_dark'));
    footer.props.brand = brand;
    footer.props.tagline = 'One calm workspace for requests, approvals and delivery.';
    footer.style = edDark({ paddingTop: 72, paddingBottom: 48 });

    return [nav, hero, logos, features, story, bento, pricing, stats, steps, quotes, faq, form, cta, footer];
}

export const STARTER_PAGE_TEMPLATES: StarterPageTemplate[] = [
    {
        key: 'editorial_saas',
        name: 'Editorial SaaS (Warm & Minimal)',
        category: 'Software & SaaS',
        description:
            'Paper-toned, photo-led product site: split hero with live metric card, logo strip, feature cards, dark customer story, bento, pricing, stats over photo, process steps, FAQ and closing CTA.',
        accent: '#1B1A18',
        theme: {
            primaryColor: '#1B1A18',
            accentColor: '#1B1A18',
            backgroundColor: '#F4F2EE',
            textColor: '#1B1A18',
            fontFamily: 'inter',
            buttonRadius: 'rounded-full',
        },
        buildBlocks: (brand = 'Northline') => buildEditorialSaasBlocks(brand),
    },
    {
        key: 'saas_launch',
        name: 'SaaS Product Launch',
        category: 'Software & SaaS',
        description:
            'Complete SaaS landing page with gradient hero, social proof, features, Bento grid, pricing, FAQ & lead capture.',
        accent: '#102D84',
        buildBlocks: (brand = 'ModrixCRM') => {
            const blocks = [
                instantiatePreset(findPreset('navbar_light')),
                instantiatePreset(findPreset('hero_gradient')),
                instantiatePreset(findPreset('logo_cloud_strip')),
                instantiatePreset(findPreset('features_3col')),
                instantiatePreset(findPreset('bento_dark')),
                instantiatePreset(findPreset('pricing_3tier')),
                instantiatePreset(findPreset('testimonials_wall')),
                instantiatePreset(findPreset('lead_capture_section')),
                instantiatePreset(findPreset('faq_accordion')),
                instantiatePreset(findPreset('footer_dark')),
            ];
            blocks[0].props.brand = brand;
            blocks[blocks.length - 1].props.brand = brand;
            return blocks;
        },
    },
    {
        key: 'agency_services',
        name: 'B2B Agency & Consulting',
        category: 'Services & Agency',
        description:
            'Split showcase hero, KPI metrics, service pillars, case-study story, testimonials, and consultation booking form.',
        accent: '#0F766E',
        buildBlocks: (brand = 'Apex Advisory') => {
            const nav = instantiatePreset(findPreset('navbar_light'));
            nav.props.brand = brand;
            nav.props.ctaText = 'Book Consultation';

            const hero = instantiatePreset(findPreset('hero_split_showcase'));
            hero.props.badge = 'Strategic Growth Partner';
            hero.props.headline = `Scale your revenue with ${brand}`;
            hero.props.subheadline =
                'We design high-converting digital funnels, CRM automations, and tailored growth strategies for B2B leaders.';

            const footer = instantiatePreset(findPreset('footer_dark'));
            footer.props.brand = brand;

            return [
                nav,
                hero,
                instantiatePreset(findPreset('stats_kpi_bar')),
                instantiatePreset(findPreset('features_3col')),
                instantiatePreset(findPreset('content_media_split')),
                instantiatePreset(findPreset('testimonials_wall')),
                instantiatePreset(findPreset('lead_capture_section')),
                footer,
            ];
        },
    },
    {
        key: 'real_estate_showcase',
        name: 'Real Estate & Property Showcase',
        category: 'Real Estate',
        description:
            'Tailored for property developments, luxury listings, brokerage portfolios, and private viewing inquiries.',
        accent: '#92400E',
        buildBlocks: (brand = 'Prime Estates') => {
            const nav = instantiatePreset(findPreset('navbar_light'));
            nav.props.brand = brand;
            nav.props.ctaText = 'Schedule Viewing';

            const hero = instantiatePreset(findPreset('hero_split_showcase'));
            hero.props.badge = 'Exclusive Residences • Now Selling & Leasing';
            hero.props.headline = 'Waterfront luxury living in the heart of the city';
            hero.props.subheadline =
                'Discover residences with panoramic skyline views, private concierge services, and flexible payment plans.';
            hero.props.bullets = [
                '1, 2 & 3 Bedroom Waterfront Residences',
                'Flexible 60/40 developer payment plan',
                'High rental yield & full property management',
            ];
            hero.props.cardMetricLabel = 'Starting From';
            hero.props.cardMetricValue = '$495,000';
            hero.props.cardMetricTrend = 'Handover Q4 • Limited Units';

            const stats = instantiatePreset(findPreset('stats_kpi_bar'));
            stats.props.items = [
                { value: '8.4%', label: 'Projected Gross ROI' },
                { value: '140+', label: 'Luxury Units' },
                { value: '5-Star', label: 'Resort Amenities' },
                { value: '0%', label: 'Commission Direct' },
            ];

            const form = instantiatePreset(findPreset('lead_capture_section'));
            form.props.headline = 'Book a Private Viewing or Download Brochure';
            form.props.submitText = 'Request Brochure & Pricing';

            const footer = instantiatePreset(findPreset('footer_dark'));
            footer.props.brand = brand;

            return [nav, hero, stats, instantiatePreset(findPreset('features_3col')), form, instantiatePreset(findPreset('faq_accordion')), footer];
        },
    },
    {
        key: 'webinar_funnel',
        name: 'Webinar & Lead Magnet Funnel',
        category: 'Lead Generation',
        description:
            'Focused, distraction-free conversion funnel for events, workshops, ebooks, and gated demos.',
        accent: '#6D28D9',
        buildBlocks: () => {
            const hero = instantiatePreset(findPreset('hero_gradient'));
            hero.props.badge = 'Live Executive Masterclass • Free Registration';
            hero.props.headline = 'How top revenue teams automate 70% of pipeline follow-up';
            hero.props.subheadline =
                'Join our 45-minute live session with actionable playbooks, templates, and live Q&A.';
            hero.props.primaryCtaText = 'Reserve My Seat';
            hero.props.secondaryCtaText = 'See Agenda';

            const form = instantiatePreset(findPreset('lead_capture_section'));
            form.props.headline = 'Save Your Spot for Free';
            form.props.submitText = 'Complete Registration';

            return [
                hero,
                instantiatePreset(findPreset('features_3col')),
                form,
                instantiatePreset(findPreset('faq_accordion')),
            ];
        },
    },
    {
        key: 'ai_dark_product',
        name: 'AI & Developer Dark Mode',
        category: 'AI & Developer Tools',
        description:
            'Sleek dark-first product showcase with Bento grid, comparison matrix, process timeline, pricing & newsletter.',
        accent: '#6366F1',
        buildBlocks: (brand = 'NexusAI') => {
            const nav = instantiatePreset(findPreset('navbar_dark_glass'));
            nav.props.brand = brand;

            const hero = instantiatePreset(findPreset('hero_gradient'));
            hero.variant = 'dark';
            hero.props.badge = 'v3.0 Autonomous Engine • Now Generally Available';
            hero.props.headline = `Ship intelligent workflows 10x faster with ${brand}`;
            hero.props.subheadline =
                'Connect your data sources, orchestrate AI agents, and automate complex revenue & support operations with enterprise guardrails.';

            const comp = instantiatePreset(findPreset('comparison_us_vs_them'));
            comp.props.ourLabel = brand;

            const footer = instantiatePreset(findPreset('footer_dark'));
            footer.props.brand = brand;

            return [
                nav,
                hero,
                instantiatePreset(findPreset('logo_cloud_strip')),
                instantiatePreset(findPreset('bento_dark')),
                instantiatePreset(findPreset('timeline_how_it_works')),
                comp,
                instantiatePreset(findPreset('pricing_3tier')),
                instantiatePreset(findPreset('newsletter_lead_bar')),
                footer,
            ];
        },
    },
    {
        key: 'product_launch_promo',
        name: 'Seasonal Offer & Countdown',
        category: 'E-Commerce & Promo',
        description:
            'High-urgency promotional campaign with live countdown banner, visual gallery, comparison table & instant claim form.',
        accent: '#BE123C',
        buildBlocks: (brand = 'Elevate Studio') => {
            const nav = instantiatePreset(findPreset('navbar_light'));
            nav.props.brand = brand;
            nav.props.ctaText = 'Claim Offer';

            const footer = instantiatePreset(findPreset('footer_dark'));
            footer.props.brand = brand;

            return [
                instantiatePreset(findPreset('countdown_offer_banner')),
                nav,
                instantiatePreset(findPreset('hero_split_showcase')),
                instantiatePreset(findPreset('gallery_portfolio_grid')),
                instantiatePreset(findPreset('testimonials_wall')),
                instantiatePreset(findPreset('lead_capture_section')),
                instantiatePreset(findPreset('faq_accordion')),
                footer,
            ];
        },
    },
    {
        key: 'local_clinic_booking',
        name: 'Clinic, Studio & Local Business',
        category: 'Healthcare & Local',
        description:
            'Warm local service website with team specialists, photo gallery, interactive Google Map, hours & appointment form.',
        accent: '#0284C7',
        buildBlocks: (brand = 'Meridian Wellness') => {
            const nav = instantiatePreset(findPreset('navbar_light'));
            nav.props.brand = brand;
            nav.props.ctaText = 'Book Appointment';

            const hero = instantiatePreset(findPreset('hero_light_minimal'));
            hero.props.badge = 'Accepting New Clients • Same-Week Appointments';
            hero.props.headline = `Personalized care & modern specialists at ${brand}`;
            hero.props.subheadline =
                'Experience attentive, evidence-based consultations with transparent pricing and convenient online scheduling.';
            hero.props.primaryCtaText = 'Request Appointment';

            const footer = instantiatePreset(findPreset('footer_dark'));
            footer.props.brand = brand;

            return [
                nav,
                hero,
                instantiatePreset(findPreset('features_3col')),
                instantiatePreset(findPreset('team_leadership')),
                instantiatePreset(findPreset('gallery_portfolio_grid')),
                instantiatePreset(findPreset('contact_hub_map')),
                instantiatePreset(findPreset('lead_capture_section')),
                footer,
            ];
        },
    },
    {
        key: 'blank_canvas',
        name: 'Blank Canvas',
        category: 'Custom',
        description:
            'Start with a clean slate and drag ready-made design blocks from the sidebar.',
        accent: '#475569',
        buildBlocks: (brand = 'ModrixCRM') => [
            instantiatePreset({
                ...findPreset('navbar_light'),
                defaultProps: { ...findPreset('navbar_light').defaultProps, brand },
            }),
            instantiatePreset(findPreset('hero_light_minimal')),
            instantiatePreset({
                ...findPreset('footer_dark'),
                defaultProps: { ...findPreset('footer_dark').defaultProps, brand },
            }),
        ],
    },
];
