<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Organization extends Model
{
    protected $fillable = [
        'name',
        'slug',
        'plan',
        'seats_limit',
        'ai_credits_used',
        'ai_credits_limit',
        'theme',
        'settings',
        'module_setup',
        'status',
        'subdomain',
        'custom_domain',
        'logo_path',
        'suspended_at',
    ];

    protected $appends = [
        'logo_url',
    ];

    protected function casts(): array
    {
        return [
            'seats_limit' => 'integer',
            'ai_credits_used' => 'integer',
            'ai_credits_limit' => 'integer',
            'theme' => 'array',
            'settings' => 'array',
            'module_setup' => 'array',
            'suspended_at' => 'datetime',
        ];
    }

    public function getLogoUrlAttribute(): ?string
    {
        return $this->resolvedLogoUrl();
    }

    public function resolvedLogoUrl(): ?string
    {
        $path = $this->logo_path;
        if (! is_string($path) || trim($path) === '') {
            return null;
        }

        $trimmed = trim($path);
        if (str_starts_with($trimmed, 'http://') || str_starts_with($trimmed, 'https://') || str_starts_with($trimmed, '/')) {
            return $trimmed;
        }

        if (str_starts_with($trimmed, 'branding/') || ! str_contains($trimmed, '/')) {
            return '/branding/'.basename($trimmed);
        }

        return '/storage/'.ltrim($trimmed, '/');
    }

    public function isSuspended(): bool
    {
        return ($this->status ?? 'active') === 'suspended';
    }

    /**
     * @return array<string, string>
     */
    public static function defaultTheme(): array
    {
        return [
            'preset' => 'polaris-classic',
            'mode' => 'light',
            'sidebarBg' => '#002775',
            'sidebarText' => '#FFFFFF',
            'canvasBg' => '#F3F3F3',
            'cardBg' => '#FFFFFF',
            'primaryColor' => '#102D84',
            'accentColor' => '#102D84',
            'radius' => '8',
            'density' => 'compact',
        ];
    }

    /**
     * @return array<string, string>
     */
    public function resolvedTheme(): array
    {
        $saved = is_array($this->theme) ? array_filter($this->theme, fn ($v) => $v !== null && $v !== '') : [];

        // Upgrade legacy unmodified default themes to the current navy default
        if (
            (($saved['preset'] ?? 'polaris-classic') === 'polaris-classic')
            && (
                (($saved['sidebarBg'] ?? '#1A1A1A') === '#1A1A1A' && ($saved['primaryColor'] ?? '#303030') === '#303030')
                || (($saved['sidebarBg'] ?? '') === '#032D60' && ($saved['primaryColor'] ?? '') === '#0176D3')
                || (($saved['sidebarBg'] ?? '') === '#102D84' && ($saved['primaryColor'] ?? '') === '#102D84')
            )
        ) {
            return self::defaultTheme();
        }

        return array_merge(self::defaultTheme(), array_map('strval', $saved));
    }

    /**
     * @return array<string, mixed>
     */
    public static function defaultSettings(): array
    {
        return [
            'default_currency' => 'USD',
            'timezone' => 'UTC',
            'date_format' => 'M j, Y',
            'fiscal_year_start' => 1,
            'default_tax_rate' => 0,
            'quote_prefix' => 'Q-',
            'invoice_prefix' => 'INV-',
            'invoice_payment_terms' => 30,
            'company_address' => '',
            'billing_email' => '',
            'legal_name' => '',
            'tagline' => '',
            'industry' => '',
            'business_type' => '',
            'city' => '',
            'state' => '',
            'country' => '',
            'postal_code' => '',
            'business_email' => '',
            'support_email' => '',
            'phone' => '',
            'mobile' => '',
            'website' => '',
            'tax_id' => '',
            'cr_number' => '',
            'license_number' => '',
            'bank_name' => '',
            'iban' => '',
            'swift_code' => '',
            'ai_auto_score_deals' => true,
            'ai_weekly_digest' => true,
            'onboarding_completed' => true,
            'onboarding_completed_at' => '',
            'onboarding_focus_areas' => [],
            'onboarding_display_mode' => 'all',
            'onboarding_guide_dismissed' => false,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function resolvedSettings(): array
    {
        $defaults = self::defaultSettings();
        $saved = is_array($this->settings) ? array_filter($this->settings, fn ($v) => $v !== null) : [];
        $merged = array_merge($defaults, $saved);

        return [
            'default_currency' => (string) $merged['default_currency'],
            'timezone' => (string) $merged['timezone'],
            'date_format' => (string) $merged['date_format'],
            'fiscal_year_start' => (int) $merged['fiscal_year_start'],
            'default_tax_rate' => (float) $merged['default_tax_rate'],
            'quote_prefix' => (string) $merged['quote_prefix'],
            'invoice_prefix' => (string) $merged['invoice_prefix'],
            'invoice_payment_terms' => (int) $merged['invoice_payment_terms'],
            'company_address' => (string) $merged['company_address'],
            'billing_email' => (string) $merged['billing_email'],
            'legal_name' => (string) $merged['legal_name'],
            'tagline' => (string) $merged['tagline'],
            'industry' => (string) $merged['industry'],
            'business_type' => (string) $merged['business_type'],
            'city' => (string) $merged['city'],
            'state' => (string) $merged['state'],
            'country' => (string) $merged['country'],
            'postal_code' => (string) $merged['postal_code'],
            'business_email' => (string) $merged['business_email'],
            'support_email' => (string) $merged['support_email'],
            'phone' => (string) $merged['phone'],
            'mobile' => (string) $merged['mobile'],
            'website' => (string) $merged['website'],
            'tax_id' => (string) $merged['tax_id'],
            'cr_number' => (string) $merged['cr_number'],
            'license_number' => (string) $merged['license_number'],
            'bank_name' => (string) $merged['bank_name'],
            'iban' => (string) $merged['iban'],
            'swift_code' => (string) $merged['swift_code'],
            'ai_auto_score_deals' => (bool) $merged['ai_auto_score_deals'],
            'ai_weekly_digest' => (bool) $merged['ai_weekly_digest'],
            'onboarding_completed' => (bool) $merged['onboarding_completed'],
            'onboarding_completed_at' => (string) $merged['onboarding_completed_at'],
            'onboarding_focus_areas' => is_array($merged['onboarding_focus_areas'])
                ? array_values(array_filter(array_map(fn ($v) => is_scalar($v) ? trim((string) $v) : '', $merged['onboarding_focus_areas'])))
                : [],
            'onboarding_display_mode' => in_array($merged['onboarding_display_mode'], ['tailored', 'all'], true)
                ? (string) $merged['onboarding_display_mode']
                : 'all',
            'onboarding_guide_dismissed' => (bool) $merged['onboarding_guide_dismissed'],
        ];
    }

    /**
     * Default per-module setup & feature controls.
     *
     * @return array<string, array<string, mixed>>
     */
    public static function defaultModuleSetup(): array
    {
        return [
            'modules' => [
                'contacts' => true,
                'companies' => true,
                'deals' => true,
                'properties' => true,
                'products' => true,
                'quotes' => true,
                'invoices' => true,
                'credit_notes' => true,
                'expenses' => true,
                'subscriptions' => true,
                'contracts' => true,
                'goals' => true,
                'projects' => true,
                'tasks' => true,
                'media' => true,
                'calendar' => true,
                'tickets' => true,
                'client_portals' => true,
                'collaboration' => true,
                'automations' => true,
                'lead_forms' => true,
                'landing_pages' => true,
                'page_builder' => true,
                'custom_fields' => true,
                'reports' => true,
                'email_templates' => true,
                'email_marketing' => true,
                'sms_marketing' => true,
                'ads' => true,
                'sequences' => true,
                'segments' => true,
                'import' => true,
                'playbooks' => true,
                'ai_insights' => true,
            ],
            'companies' => [
                'customer_groups' => ['VIP', 'Enterprise', 'Mid-Market', 'SMB', 'Partner', 'Wholesaler'],
                'industries' => [
                    'Cloud Infrastructure',
                    'Financial Technology',
                    'Biotech & Healthcare',
                    'Supply Chain & Logistics',
                    'E-Commerce SaaS',
                    'Professional Services',
                ],
                'company_sizes' => ['1-10', '10-50', '50-200', '200-500', '500-1000', '1000+'],
                'require_domain' => false,
                'default_country' => 'United States',
            ],
            'contacts' => [
                'default_lead_status' => 'new',
                'default_lead_score' => 50,
                'lead_sources' => ['Website', 'Inbound Form', 'Referral', 'Outbound Sequence', 'Partner', 'Conference'],
                'require_company' => false,
                'prevent_duplicate_email' => true,
                'auto_create_deal_on_qualified' => false,
            ],
            'deals' => [
                'default_deal_value' => 25000,
                'default_stage' => 'lead',
                'stage_probabilities' => [
                    'lead' => 20,
                    'qualified' => 40,
                    'proposal' => 60,
                    'negotiation' => 80,
                    'won' => 100,
                    'lost' => 0,
                ],
                'stale_deal_days' => 14,
                'require_expected_close_date' => false,
                'ai_auto_score_deals' => true,
            ],
            'properties' => [
                'property_prefix' => 'PROP-',
                'default_currency' => 'USD',
                'default_commission_rate' => 2.0,
                'default_listing_mode' => 'both',
                'default_view' => 'list',
                'enable_sales' => true,
                'enable_rentals' => true,
                'enable_leasing' => true,
                'enable_renewals' => true,
                'enable_maintenance' => true,
                'enable_for_sale' => true,
                'enable_for_rent' => true,
                'enable_photo_gallery' => true,
                'enable_viewings_maintenance' => true,
                'enable_one_click_deal' => true,
                'require_permit_number' => false,
                'renewal_reminder_days' => [90, 60, 30, 7],
                'default_amenities' => [
                    'Pool',
                    'Gym',
                    'Balcony',
                    '24/7 Security',
                    'Concierge',
                    'Central AC',
                    'Covered Parking',
                ],
            ],
            'sales' => [
                'invoice_prefix' => 'INV-',
                'quote_prefix' => 'Q-',
                'credit_note_prefix' => 'CN-',
                'contract_prefix' => 'CTR-',
                'default_currency' => 'USD',
                'default_tax_rate' => 0.0,
                'tax_presets' => [
                    ['name' => 'Tax Exempt (0%)', 'rate' => 0],
                    ['name' => 'US Sales Tax (8.25%)', 'rate' => 8.25],
                    ['name' => 'Standard VAT (20%)', 'rate' => 20],
                ],
                'invoice_payment_terms' => 30,
                'quote_validity_days' => 30,
                'default_invoice_notes' => 'Thank you for your business. Please remit payment by the due date.',
                'default_quote_notes' => 'This quote is valid for the period stated above.',
                'allow_partial_payments' => true,
                'auto_convert_accepted_quote' => true,
                'lock_paid_invoices' => false,
                'expense_categories' => [
                    'Software & SaaS',
                    'Cloud Infrastructure',
                    'Travel & Lodging',
                    'Marketing & Ads',
                    'Office & Equipment',
                    'Legal & Accounting',
                    'Contractors',
                ],
                'default_contract_term_months' => 12,
                'contract_auto_renew_default' => false,
                'contract_types' => [
                    'Master Services Agreement',
                    'Statement of Work',
                    'Mutual NDA',
                    'Annual Retainer',
                    'Order Form',
                ],
                'default_product_unit' => 'unit',
                'invoice_template_style' => 'modern_a4',
                'quote_template_style' => 'modern_a4',
                'document_accent_color' => '#008060',
                'document_show_logo' => true,
                'document_show_po_reference' => true,
                'document_footer_note' => 'Thank you for your business.',
                'document_show_company_address' => true,
                'document_show_company_phone' => true,
                'document_show_company_email' => true,
                'document_show_company_website' => true,
                'document_show_company_vat' => true,
                'document_show_company_license' => true,
                'document_show_bank_details' => true,
                'document_show_qr_code' => true,
                'document_show_stamp' => false,
                'document_show_customer_address' => true,
                'document_show_customer_contact' => true,
                'document_show_customer_email' => true,
                'document_show_customer_phone' => true,
                'document_show_customer_vat' => true,
                'document_show_related_deal' => true,
                'document_show_erp_columns' => true,
                'document_show_signatures' => true,
            ],
            'projects' => [
                'default_billing_type' => 'project_hours',
                'default_hourly_rate' => 150,
                'default_status' => 'planning',
                'default_priority' => 'medium',
                'auto_create_default_milestones' => false,
                'default_milestones' => [
                    'Phase 1: Discovery & Kickoff',
                    'Phase 2: Implementation',
                    'Phase 3: QA & Go-Live',
                ],
                'portal_show_tasks' => true,
                'portal_show_milestones' => true,
                'portal_show_files' => true,
                'portal_allow_ticket_creation' => true,
                'portal_allow_quote_acceptance' => true,
            ],
            'tasks' => [
                'default_status' => 'todo',
                'default_priority' => 'medium',
                'allow_subtasks' => true,
                'require_estimated_hours' => false,
                'require_time_entry_note' => false,
                'auto_complete_milestone' => false,
            ],
            'support' => [
                'ticket_prefix' => 'TKT-',
                'departments' => [
                    'General Support',
                    'Technical & API',
                    'Billing & Accounts',
                    'Onboarding & Success',
                    'Feature Requests',
                ],
                'default_priority' => 'medium',
                'default_category' => 'support',
                'require_resolution_on_resolved' => true,
                'auto_assign_sla' => false,
                'sla_hours' => [
                    'low' => 48,
                    'medium' => 24,
                    'high' => 8,
                    'urgent' => 4,
                ],
                'auto_close_resolved_days' => 7,
                'predefined_replies' => [
                    [
                        'title' => 'Acknowledge & Investigating',
                        'body' => "Hi there,\n\nThank you for reaching out. We have received your ticket and our team is actively investigating. We will update you shortly.",
                    ],
                    [
                        'title' => 'Request Additional Details / Logs',
                        'body' => "Hi there,\n\nTo help us reproduce and resolve this quickly, could you please share the exact timestamp, request payload, or a screenshot of the error?",
                    ],
                    [
                        'title' => 'Issue Resolved — Please Verify',
                        'body' => "Hi there,\n\nWe have deployed a fix for this issue. Could you please test on your end and confirm everything is working as expected?",
                    ],
                ],
            ],
            'collaboration' => [
                'allow_direct_messages' => true,
                'allow_private_channels' => true,
                'allow_file_attachments' => true,
                'allow_message_edit' => true,
                'allow_message_delete' => true,
                'allow_reactions' => true,
                'allow_pinned_messages' => true,
                'max_attachment_mb' => 10,
                'retention_days' => 365,
            ],
            'lead_forms' => [
                'default_design_template' => 'classic',
                'default_theme_color' => '#102D84',
                'default_hero_badge' => '',
                'default_submit_button_text' => 'Submit Request',
                'default_success_message' => 'Thank you! Your submission has been received. Our team will follow up shortly.',
                'default_lead_status' => 'new',
                'default_create_deal' => false,
                'default_deal_stage' => 'lead',
                'default_notify_assignee' => true,
                'show_powered_by' => true,
            ],
            'integrations' => [
                'calendar_sync_enabled' => true,
                'calendar_sync_interval_minutes' => 15,
                'calendar_default_event_type' => 'meeting',
                'email_sync_enabled' => true,
                'email_sync_interval_minutes' => 10,
                'email_auto_log_to_contacts' => true,
                'email_auto_create_leads' => false,
            ],
        ];
    }

    /**
     * Resolved A4 Invoice & Quotation template design configuration.
     *
     * @return array<string, mixed>
     */
    public function documentTemplateConfig(): array
    {
        $sales = $this->resolvedModuleSetup()['sales'] ?? [];
        $settings = $this->resolvedSettings();

        $fullAddress = collect([
            $settings['company_legal_address'] ?? $settings['company_address'] ?? '',
            collect([$settings['city'] ?? '', $settings['state'] ?? '', $settings['postal_code'] ?? ''])
                ->filter()
                ->implode(', '),
            $settings['country'] ?? '',
        ])->filter()->implode("\n");

        return [
            'invoice_template_style' => (string) ($sales['invoice_template_style'] ?? 'modern_a4'),
            'quote_template_style' => (string) ($sales['quote_template_style'] ?? 'modern_a4'),
            'accent_color' => (string) ($sales['document_accent_color'] ?? '#008060'),
            'show_logo' => (bool) ($sales['document_show_logo'] ?? true),
            'show_po_reference' => (bool) ($sales['document_show_po_reference'] ?? true),
            'footer_note' => (string) ($sales['document_footer_note'] ?? 'Thank you for your business.'),
            'org_name' => ! empty($settings['legal_name']) ? (string) $settings['legal_name'] : $this->name,
            'org_logo_url' => $this->resolvedLogoUrl(),
            'legal_address' => $fullAddress,
            'billing_email' => (string) ($settings['billing_email'] ?: ($settings['business_email'] ?? '')),
            'phone' => (string) ($settings['phone'] ?? ''),
            'website' => (string) ($settings['website'] ?? ''),
            'tax_id' => (string) ($settings['tax_id'] ?? ''),
            'cr_number' => (string) ($settings['cr_number'] ?? ''),
            'license_number' => (string) ($settings['license_number'] ?? ''),
            'bank_name' => (string) ($settings['bank_name'] ?? ''),
            'iban' => (string) ($settings['iban'] ?? ''),
            'swift_code' => (string) ($settings['swift_code'] ?? ''),
            'show_company_address' => (bool) ($sales['document_show_company_address'] ?? true),
            'show_company_phone' => (bool) ($sales['document_show_company_phone'] ?? true),
            'show_company_email' => (bool) ($sales['document_show_company_email'] ?? true),
            'show_company_website' => (bool) ($sales['document_show_company_website'] ?? true),
            'show_company_vat' => (bool) ($sales['document_show_company_vat'] ?? true),
            'show_company_license' => (bool) ($sales['document_show_company_license'] ?? true),
            'show_bank_details' => (bool) ($sales['document_show_bank_details'] ?? true),
            'show_qr_code' => (bool) ($sales['document_show_qr_code'] ?? true),
            'show_stamp' => (bool) ($sales['document_show_stamp'] ?? false),
            'show_customer_address' => (bool) ($sales['document_show_customer_address'] ?? true),
            'show_customer_contact' => (bool) ($sales['document_show_customer_contact'] ?? true),
            'show_customer_email' => (bool) ($sales['document_show_customer_email'] ?? true),
            'show_customer_phone' => (bool) ($sales['document_show_customer_phone'] ?? true),
            'show_customer_vat' => (bool) ($sales['document_show_customer_vat'] ?? true),
            'show_related_deal' => (bool) ($sales['document_show_related_deal'] ?? true),
            'show_erp_columns' => (bool) ($sales['document_show_erp_columns'] ?? true),
            'show_signatures' => (bool) ($sales['document_show_signatures'] ?? true),
        ];
    }

    /**
     * Deep-merge saved module_setup with defaults and orgSettings.
     *
     * @return array<string, array<string, mixed>>
     */
    public function resolvedModuleSetup(): array
    {
        $defaults = self::defaultModuleSetup();
        $saved = is_array($this->module_setup) ? $this->module_setup : [];
        $orgSettings = $this->resolvedSettings();

        $resolved = [];
        foreach ($defaults as $section => $sectionDefaults) {
            $savedSection = is_array($saved[$section] ?? null) ? $saved[$section] : [];
            $merged = array_merge($sectionDefaults, $savedSection);

            if ($section === 'modules' && is_array($savedSection)) {
                $merged = [];
                foreach ($sectionDefaults as $modKey => $modDefault) {
                    $merged[$modKey] = array_key_exists($modKey, $savedSection)
                        ? (bool) $savedSection[$modKey]
                        : $modDefault;
                }
            }

            if ($section === 'modules') {
                $moduleGateMap = [
                    'contacts' => 'contacts',
                    'companies' => 'companies',
                    'deals' => 'deals',
                    'properties' => 'properties',
                    'quotes' => 'quotes',
                    'invoices' => 'invoices',
                    'contracts' => 'contracts',
                    'subscriptions' => 'subscriptions',
                    'projects' => 'projects',
                    'tasks' => 'tasks',
                    'client_portals' => 'client_portal',
                    'automations' => 'automations',
                    'landing_pages' => 'landing_pages',
                    'page_builder' => 'page_builder',
                    'custom_fields' => 'custom_fields',
                    'sms_marketing' => 'sms_marketing',
                ];
                $planGates = $this->planConfig()['gates'] ?? [];
                foreach ($moduleGateMap as $modKey => $gateKey) {
                    if (array_key_exists($gateKey, $planGates) && ! $planGates[$gateKey]) {
                        $merged[$modKey] = false;
                    }
                }

                foreach (PlatformSetting::hiddenModules() as $hiddenKey) {
                    if (array_key_exists($hiddenKey, $merged)) {
                        $merged[$hiddenKey] = false;
                    }
                }
            }

            if ($section === 'deals') {
                $probs = is_array($savedSection['stage_probabilities'] ?? null)
                    ? $savedSection['stage_probabilities']
                    : [];
                $merged['stage_probabilities'] = array_merge($sectionDefaults['stage_probabilities'], $probs);
                if (! array_key_exists('ai_auto_score_deals', $savedSection)) {
                    $merged['ai_auto_score_deals'] = (bool) $orgSettings['ai_auto_score_deals'];
                }
            }

            if ($section === 'sales') {
                foreach (['invoice_prefix', 'quote_prefix', 'default_currency', 'default_tax_rate', 'invoice_payment_terms'] as $sharedKey) {
                    if (! array_key_exists($sharedKey, $savedSection)) {
                        $merged[$sharedKey] = $orgSettings[$sharedKey];
                    }
                }
            }

            if ($section === 'support') {
                $sla = is_array($savedSection['sla_hours'] ?? null) ? $savedSection['sla_hours'] : [];
                $merged['sla_hours'] = array_merge($sectionDefaults['sla_hours'], $sla);
            }

            $resolved[$section] = $merged;
        }

        return $resolved;
    }

    /**
     * @return array<string, mixed>
     */
    public function planConfig(?string $plan = null): array
    {
        $plans = PlatformSetting::plansConfig();
        $key = $plan ?? $this->plan ?? 'free';

        return $plans[$key] ?? $plans['free'];
    }

    public function hasPlanFeature(string $feature): bool
    {
        $gates = $this->planConfig()['gates'] ?? [];

        return (bool) ($gates[$feature] ?? true);
    }

    public function planQuotaLimit(string $quotaKey): int
    {
        return (int) ($this->planConfig()[$quotaKey] ?? 0);
    }

    public function withinQuota(string $quotaKey, int $currentCount): bool
    {
        $limit = $this->planQuotaLimit($quotaKey);

        return $limit <= 0 || $currentCount < $limit;
    }

    /**
     * @return array{seats: int, ai_credits: int, contacts_limit: int, companies_limit: int, deals_limit: int, quotes_limit: int, projects_limit: int, tasks_limit: int, properties_limit: int}
     */
    public function planLimits(?string $plan = null): array
    {
        $selected = $this->planConfig($plan);

        return [
            'seats' => (int) $selected['seats_limit'],
            'ai_credits' => (int) $selected['ai_credits_limit'],
            'contacts_limit' => (int) ($selected['contacts_limit'] ?? 0),
            'companies_limit' => (int) ($selected['companies_limit'] ?? 0),
            'deals_limit' => (int) ($selected['deals_limit'] ?? 0),
            'quotes_limit' => (int) ($selected['quotes_limit'] ?? 0),
            'projects_limit' => (int) ($selected['projects_limit'] ?? 0),
            'tasks_limit' => (int) ($selected['tasks_limit'] ?? 0),
            'properties_limit' => (int) ($selected['properties_limit'] ?? 0),
        ];
    }

    public function hasAvailableSeat(): bool
    {
        return $this->users()->count() < $this->seats_limit;
    }

    public function hasAiCredits(int $cost = 1): bool
    {
        return ($this->ai_credits_used + $cost) <= $this->ai_credits_limit;
    }

    public function consumeAiCredits(int $cost = 1): bool
    {
        if ($cost <= 0) {
            return true;
        }

        $updated = static::query()
            ->where('id', $this->id)
            ->whereRaw('ai_credits_used + ? <= ai_credits_limit', [$cost])
            ->increment('ai_credits_used', $cost);

        if ($updated > 0) {
            $this->refresh();

            return true;
        }

        return false;
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'organization_user', 'org_id', 'user_id')
            ->withPivot(['role', 'custom_role_id', 'custom_permissions'])
            ->withTimestamps();
    }

    public function roles(): HasMany
    {
        return $this->hasMany(Role::class, 'org_id');
    }

    public function domains(): HasMany
    {
        return $this->hasMany(WorkspaceDomain::class, 'org_id');
    }

    public function companies(): HasMany
    {
        return $this->hasMany(Company::class, 'org_id');
    }

    public function contacts(): HasMany
    {
        return $this->hasMany(Contact::class, 'org_id');
    }

    public function deals(): HasMany
    {
        return $this->hasMany(Deal::class, 'org_id');
    }

    public function projects(): HasMany
    {
        return $this->hasMany(Project::class, 'org_id');
    }

    public function milestones(): HasMany
    {
        return $this->hasMany(Milestone::class, 'org_id');
    }

    public function tasks(): HasMany
    {
        return $this->hasMany(Task::class, 'org_id');
    }

    public function tickets(): HasMany
    {
        return $this->hasMany(Ticket::class, 'org_id');
    }

    public function quotes(): HasMany
    {
        return $this->hasMany(Quote::class, 'org_id');
    }

    public function properties(): HasMany
    {
        return $this->hasMany(Property::class, 'org_id');
    }

    public function activities(): HasMany
    {
        return $this->hasMany(Activity::class, 'org_id');
    }

    public function aiConversations(): HasMany
    {
        return $this->hasMany(AiConversation::class, 'org_id');
    }

    public function aiInsights(): HasMany
    {
        return $this->hasMany(AiInsight::class, 'org_id');
    }

    public function apiKeys(): HasMany
    {
        return $this->hasMany(ApiKey::class, 'org_id');
    }

    public function webhooks(): HasMany
    {
        return $this->hasMany(Webhook::class, 'org_id');
    }

    public function auditLogs(): HasMany
    {
        return $this->hasMany(AuditLog::class, 'org_id');
    }
}
