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
            'sidebarBg' => '#1A1A1A',
            'sidebarText' => '#E3E3E3',
            'canvasBg' => '#F1F1F1',
            'cardBg' => '#FFFFFF',
            'primaryColor' => '#303030',
            'accentColor' => '#008060',
            'radius' => '12',
            'density' => 'compact',
        ];
    }

    /**
     * @return array<string, string>
     */
    public function resolvedTheme(): array
    {
        $saved = is_array($this->theme) ? array_filter($this->theme, fn ($v) => $v !== null && $v !== '') : [];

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
            'ai_auto_score_deals' => true,
            'ai_weekly_digest' => true,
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
            'ai_auto_score_deals' => (bool) $merged['ai_auto_score_deals'],
            'ai_weekly_digest' => (bool) $merged['ai_weekly_digest'],
        ];
    }

    /**
     * Default Perfex-style per-module setup & feature controls.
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
                'automations' => true,
                'lead_forms' => true,
                'custom_fields' => true,
                'reports' => true,
                'email_templates' => true,
                'email_marketing' => true,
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

        return [
            'invoice_template_style' => (string) ($sales['invoice_template_style'] ?? 'modern_a4'),
            'quote_template_style' => (string) ($sales['quote_template_style'] ?? 'modern_a4'),
            'accent_color' => (string) ($sales['document_accent_color'] ?? '#008060'),
            'show_logo' => (bool) ($sales['document_show_logo'] ?? true),
            'show_po_reference' => (bool) ($sales['document_show_po_reference'] ?? true),
            'footer_note' => (string) ($sales['document_footer_note'] ?? 'Thank you for your business.'),
            'org_name' => $this->name,
            'org_logo_url' => $this->resolvedLogoUrl(),
            'legal_address' => (string) ($settings['company_legal_address'] ?? ''),
            'billing_email' => (string) ($settings['billing_email'] ?? ''),
            'tax_id' => (string) ($settings['tax_id'] ?? ''),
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
     * @return array{seats: int, ai_credits: int}
     */
    public function planLimits(?string $plan = null): array
    {
        $plans = PlatformSetting::plansConfig();
        $key = $plan ?? $this->plan ?? 'free';
        $selected = $plans[$key] ?? $plans['free'];

        return [
            'seats' => (int) $selected['seats_limit'],
            'ai_credits' => (int) $selected['ai_credits_limit'],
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
