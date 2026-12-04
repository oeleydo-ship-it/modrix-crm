<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WebsitePage extends Model
{
    public const TYPE_LANDING = 'landing_page';

    public const TYPE_WEBSITE = 'website_page';

    public const STATUS_DRAFT = 'draft';

    public const STATUS_PUBLISHED = 'published';

    protected $fillable = [
        'org_id',
        'is_platform_page',
        'page_type',
        'title',
        'slug',
        'custom_domain',
        'domain_status',
        'domain_cname_target',
        'domain_txt_token',
        'domain_verified_at',
        'domain_last_checked_at',
        'status',
        'template_key',
        'blocks',
        'theme',
        'seo',
        'lead_form_id',
        'assign_to_id',
        'create_deal_on_submit',
        'views_count',
        'conversions_count',
        'published_at',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'is_platform_page' => 'boolean',
            'blocks' => 'array',
            'theme' => 'array',
            'seo' => 'array',
            'create_deal_on_submit' => 'boolean',
            'views_count' => 'integer',
            'conversions_count' => 'integer',
            'published_at' => 'datetime',
            'domain_verified_at' => 'datetime',
            'domain_last_checked_at' => 'datetime',
        ];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class, 'org_id');
    }

    public function leadForm(): BelongsTo
    {
        return $this->belongsTo(LeadForm::class, 'lead_form_id');
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assign_to_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * @return array<string, mixed>
     */
    public static function defaultTheme(): array
    {
        return [
            'primaryColor' => '#102D84',
            'accentColor' => '#2563EB',
            'backgroundColor' => '#FFFFFF',
            'textColor' => '#0F172A',
            'fontFamily' => 'inter',
            'buttonRadius' => 'rounded-xl',
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public static function defaultSaaSBlocks(string $brandName = 'ModrixCRM'): array
    {
        return [
            [
                'id' => 'blk_nav_1',
                'type' => 'navbar',
                'variant' => 'light',
                'visible' => true,
                'props' => [
                    'brand' => $brandName,
                    'links' => [
                        ['label' => 'Features', 'href' => '#features'],
                        ['label' => 'Pricing', 'href' => '#pricing'],
                        ['label' => 'FAQ', 'href' => '#faq'],
                    ],
                    'ctaText' => 'Get Started Free',
                    'ctaHref' => '#lead-capture',
                    'secondaryText' => 'Sign In',
                    'secondaryHref' => '/login',
                ],
            ],
            [
                'id' => 'blk_hero_1',
                'type' => 'hero_centered',
                'variant' => 'brand_gradient',
                'visible' => true,
                'props' => [
                    'badge' => 'New • AI-Powered Revenue & Delivery Platform',
                    'headline' => "Grow pipeline, automate follow-ups, and deliver projects faster with {$brandName}",
                    'subheadline' => 'Unify CRM contacts, sales deals, quotations, invoices, live chat, and project delivery in one connected workspace.',
                    'primaryCtaText' => 'Start Free Trial',
                    'primaryCtaHref' => '#lead-capture',
                    'secondaryCtaText' => 'Explore Features',
                    'secondaryCtaHref' => '#features',
                    'trustNote' => 'No credit card required • Instant workspace setup • SOC2-ready architecture',
                ],
            ],
            [
                'id' => 'blk_stats_1',
                'type' => 'stats_bar',
                'variant' => 'light',
                'visible' => true,
                'props' => [
                    'items' => [
                        ['value' => '3.4x', 'label' => 'Faster Deal Velocity'],
                        ['value' => '42%', 'label' => 'Higher Lead Conversion'],
                        ['value' => '99.98%', 'label' => 'Platform Uptime SLA'],
                        ['value' => '10,000+', 'label' => 'Active Revenue Teams'],
                    ],
                ],
            ],
            [
                'id' => 'blk_feat_1',
                'type' => 'features_grid',
                'variant' => 'light',
                'visible' => true,
                'props' => [
                    'anchor' => 'features',
                    'eyebrow' => 'Unified Capabilities',
                    'headline' => 'Everything your team needs to win and retain customers',
                    'subheadline' => 'Replace disconnected spreadsheets and point tools with a single source of truth.',
                    'columns' => 3,
                    'items' => [
                        [
                            'icon' => 'sparkles',
                            'title' => 'AI Sales Copilot & Scoring',
                            'description' => 'Prioritize high-intent leads automatically and generate tailored follow-up outreach in seconds.',
                        ],
                        [
                            'icon' => 'briefcase',
                            'title' => 'Visual Deal Pipelines',
                            'description' => 'Track every opportunity from inbound inquiry to signed contract and paid invoice.',
                        ],
                        [
                            'icon' => 'layers',
                            'title' => 'Connected Project Delivery',
                            'description' => 'Convert won deals into milestone-driven projects with tasks, timesheets, and client portals.',
                        ],
                    ],
                ],
            ],
            [
                'id' => 'blk_form_1',
                'type' => 'lead_form',
                'variant' => 'muted',
                'visible' => true,
                'props' => [
                    'anchor' => 'lead-capture',
                    'eyebrow' => 'Get in Touch',
                    'headline' => 'Request a personalized walkthrough',
                    'subheadline' => 'Fill out the form below and our team will reach out shortly.',
                    'submitText' => 'Send Request',
                    'successMessage' => 'Thank you! We received your details and will be in touch soon.',
                    'collectPhone' => true,
                    'collectCompany' => true,
                    'collectMessage' => true,
                ],
            ],
            [
                'id' => 'blk_footer_1',
                'type' => 'footer',
                'variant' => 'dark',
                'visible' => true,
                'props' => [
                    'brand' => $brandName,
                    'tagline' => 'Modern CRM, Billing & Project Delivery Platform.',
                    'copyright' => '© '.date('Y')." {$brandName}. All rights reserved.",
                    'links' => [
                        ['label' => 'Features', 'href' => '#features'],
                        ['label' => 'Contact', 'href' => '#lead-capture'],
                        ['label' => 'Sign In', 'href' => '/login'],
                    ],
                ],
            ],
        ];
    }
}
