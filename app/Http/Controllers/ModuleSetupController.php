<?php

namespace App\Http\Controllers;

use App\Models\CalendarConnection;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Contract;
use App\Models\Deal;
use App\Models\EmailConnection;
use App\Models\Invoice;
use App\Models\MeetingIntegration;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\Product;
use App\Models\Project;
use App\Models\Property;
use App\Models\Quote;
use App\Models\SyncedEmail;
use App\Models\Task;
use App\Models\Ticket;
use App\Services\AuditService;
use App\Services\OnlineMeetingService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class ModuleSetupController extends Controller
{
    public const SECTIONS = [
        'modules',
        'companies',
        'contacts',
        'deals',
        'properties',
        'sales',
        'projects',
        'tasks',
        'support',
        'collaboration',
        'lead_forms',
        'integrations',
    ];

    public function index(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $counts = [
            'companies' => Company::query()->count(),
            'contacts' => Contact::query()->count(),
            'deals' => Deal::query()->count(),
            'properties' => Property::query()->count(),
            'products' => Product::query()->count(),
            'quotes' => Quote::query()->count(),
            'invoices' => Invoice::query()->count(),
            'contracts' => Contract::query()->count(),
            'projects' => Project::query()->count(),
            'tasks' => Task::query()->count(),
            'tickets' => Ticket::query()->count(),
            'calendar_connections' => CalendarConnection::query()->count(),
            'email_connections' => EmailConnection::query()->count(),
            'synced_emails' => SyncedEmail::query()->count(),
        ];

        $calendarConnections = CalendarConnection::query()
            ->latest('id')
            ->get()
            ->map->toSafeArray()
            ->values();

        $emailConnections = EmailConnection::query()
            ->withCount('syncedEmails')
            ->latest('id')
            ->get()
            ->map->toSafeArray()
            ->values();

        $meetingIntegrations = app(OnlineMeetingService::class)
            ->ensureWorkspaceIntegrations($org->id, $request->user()?->id)
            ->map->toSafeArray()
            ->values();

        $oauth = PlatformSetting::oauthConfig(true);
        $platformOauth = [
            'google_configured' => (bool) (($oauth['google_configured'] ?? false) && ($oauth['google_sync_enabled'] ?? true)),
            'outlook_configured' => (bool) (($oauth['outlook_configured'] ?? false) && ($oauth['outlook_sync_enabled'] ?? true)),
            'zoom_configured' => (bool) ($oauth['zoom_configured'] ?? false),
        ];

        return Inertia::render('Setup/Index', [
            'setup' => $org->resolvedModuleSetup(),
            'defaults' => Organization::defaultModuleSetup(),
            'counts' => $counts,
            'initialSection' => (string) $request->query('section', 'modules'),
            'calendarConnections' => $calendarConnections,
            'emailConnections' => $emailConnections,
            'meetingIntegrations' => $meetingIntegrations,
            'oauthCallbacks' => [
                'google' => url('/integrations/oauth/google/callback'),
                'outlook' => url('/integrations/oauth/outlook/callback'),
                'zoom' => url('/integrations/oauth/zoom/callback'),
            ],
            'platformOauth' => $platformOauth,
            'platformOauthStatus' => $platformOauth,
        ]);
    }

    public function onboarding(Request $request): Response
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        return Inertia::render('Onboarding/Index', [
            'setup' => $org->resolvedModuleSetup(),
            'defaults' => Organization::defaultModuleSetup(),
            'orgSettings' => $org->resolvedSettings(),
            'planConfig' => $org->planConfig(),
            'hiddenModules' => PlatformSetting::hiddenModules(),
            'initialStep' => max(1, min(4, (int) $request->query('step', 1))),
            'initialModuleGuide' => (string) $request->query('guide', ''),
        ]);
    }

    public function saveOnboarding(
        Request $request,
        AuditService $audit
    ): RedirectResponse|JsonResponse {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $allDefaults = Organization::defaultModuleSetup();
        $currentSetup = $org->resolvedModuleSetup();

        $incomingModules = $request->input('modules');
        if (is_array($incomingModules)) {
            $currentSetup['modules'] = $this->sanitizeSection(
                'modules',
                $incomingModules,
                $allDefaults['modules']
            );
        }

        $incomingSections = $request->input('sections');
        if (is_array($incomingSections)) {
            foreach (self::SECTIONS as $sectionKey) {
                if ($sectionKey === 'modules' || ! isset($incomingSections[$sectionKey]) || ! is_array($incomingSections[$sectionKey])) {
                    continue;
                }
                $mergedSectionInput = array_merge(
                    $currentSetup[$sectionKey] ?? $allDefaults[$sectionKey],
                    $incomingSections[$sectionKey]
                );
                $currentSetup[$sectionKey] = $this->sanitizeSection(
                    $sectionKey,
                    $mergedSectionInput,
                    $allDefaults[$sectionKey]
                );
            }
        }

        $settings = $org->resolvedSettings();
        $workspace = $request->input('workspace');
        if (is_array($workspace)) {
            if (isset($workspace['default_currency']) && is_string($workspace['default_currency']) && trim($workspace['default_currency']) !== '') {
                $currency = strtoupper(substr(trim($workspace['default_currency']), 0, 10));
                $settings['default_currency'] = $currency;
                $currentSetup['sales']['default_currency'] = $currency;
                $currentSetup['properties']['default_currency'] = $currency;
            }
            if (isset($workspace['default_tax_rate']) && is_numeric($workspace['default_tax_rate'])) {
                $taxRate = max(0.0, min(100.0, (float) $workspace['default_tax_rate']));
                $settings['default_tax_rate'] = $taxRate;
                $currentSetup['sales']['default_tax_rate'] = $taxRate;
            }
            if (isset($workspace['industry']) && is_string($workspace['industry'])) {
                $settings['industry'] = substr(trim($workspace['industry']), 0, 120);
            }
            if (isset($workspace['business_type']) && is_string($workspace['business_type'])) {
                $settings['business_type'] = substr(trim($workspace['business_type']), 0, 120);
            }
            if (isset($workspace['timezone']) && is_string($workspace['timezone']) && in_array($workspace['timezone'], timezone_identifiers_list(), true)) {
                $settings['timezone'] = $workspace['timezone'];
            }
            if (array_key_exists('ai_auto_score_deals', $workspace)) {
                $aiScore = (bool) $workspace['ai_auto_score_deals'];
                $settings['ai_auto_score_deals'] = $aiScore;
                $currentSetup['deals']['ai_auto_score_deals'] = $aiScore;
            }
            if (array_key_exists('ai_weekly_digest', $workspace)) {
                $settings['ai_weekly_digest'] = (bool) $workspace['ai_weekly_digest'];
            }
            if (isset($workspace['onboarding_focus_areas']) && is_array($workspace['onboarding_focus_areas'])) {
                $settings['onboarding_focus_areas'] = array_values(array_filter(array_map(
                    fn ($v) => is_scalar($v) ? substr(trim((string) $v), 0, 60) : '',
                    $workspace['onboarding_focus_areas']
                )));
            }
            if (isset($workspace['onboarding_display_mode']) && in_array($workspace['onboarding_display_mode'], ['tailored', 'all'], true)) {
                $settings['onboarding_display_mode'] = (string) $workspace['onboarding_display_mode'];
            }
        }

        // Sync overlapping sales/deals fields back to workspace settings
        if (isset($currentSetup['sales'])) {
            $settings['invoice_prefix'] = (string) ($currentSetup['sales']['invoice_prefix'] ?? $settings['invoice_prefix']);
            $settings['quote_prefix'] = (string) ($currentSetup['sales']['quote_prefix'] ?? $settings['quote_prefix']);
            $settings['invoice_payment_terms'] = (int) ($currentSetup['sales']['invoice_payment_terms'] ?? $settings['invoice_payment_terms']);
        }
        if (isset($currentSetup['deals']['ai_auto_score_deals'])) {
            $settings['ai_auto_score_deals'] = (bool) $currentSetup['deals']['ai_auto_score_deals'];
        }

        if ($request->boolean('complete', true)) {
            $settings['onboarding_completed'] = true;
            $settings['onboarding_completed_at'] = now()->toIso8601String();
            $settings['onboarding_guide_dismissed'] = false;
        }

        $org->module_setup = $currentSetup;
        $org->settings = $settings;
        $org->save();

        $enabledCount = count(array_filter($org->resolvedModuleSetup()['modules'] ?? []));

        $audit->record('onboarding.completed', 'organization', $org->id, [
            'enabled_modules_count' => $enabledCount,
            'display_mode' => $settings['onboarding_display_mode'] ?? 'tailored',
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'setup' => $org->resolvedModuleSetup(),
                'orgSettings' => $org->resolvedSettings(),
                'enabledCount' => $enabledCount,
                'message' => "Workspace configured with {$enabledCount} active modules.",
            ]);
        }

        $redirectTo = (string) $request->input('redirect_to', '/');
        if (! str_starts_with($redirectTo, '/') || str_starts_with($redirectTo, '//')) {
            $redirectTo = '/';
        }

        return redirect($redirectTo)->with(
            'success',
            "Workspace ready! {$enabledCount} modules and feature preferences are now active."
        );
    }

    public function dismissOnboardingGuide(Request $request): RedirectResponse|JsonResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $settings = $org->resolvedSettings();
        $settings['onboarding_guide_dismissed'] = $request->boolean('dismissed', true);
        $org->settings = $settings;
        $org->save();

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'orgSettings' => $org->resolvedSettings(),
            ]);
        }

        return redirect()->back();
    }

    public function updateSection(
        Request $request,
        string $section,
        AuditService $audit
    ): RedirectResponse|JsonResponse {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');
        abort_unless(in_array($section, self::SECTIONS, true), 404, 'Unknown setup section.');

        $defaults = Organization::defaultModuleSetup()[$section];
        $currentSetup = $org->resolvedModuleSetup();
        $incoming = $request->input('config', $request->except(['_token', '_method']));

        $sanitized = $this->sanitizeSection($section, is_array($incoming) ? $incoming : [], $defaults);
        $currentSetup[$section] = $sanitized;

        $org->module_setup = $currentSetup;

        // Keep overlapping workspace settings in sync when sales or deals setup changes
        $settings = $org->resolvedSettings();
        if ($section === 'sales') {
            $settings['invoice_prefix'] = (string) ($sanitized['invoice_prefix'] ?? $settings['invoice_prefix']);
            $settings['quote_prefix'] = (string) ($sanitized['quote_prefix'] ?? $settings['quote_prefix']);
            $settings['default_currency'] = strtoupper((string) ($sanitized['default_currency'] ?? $settings['default_currency']));
            $settings['default_tax_rate'] = (float) ($sanitized['default_tax_rate'] ?? $settings['default_tax_rate']);
            $settings['invoice_payment_terms'] = (int) ($sanitized['invoice_payment_terms'] ?? $settings['invoice_payment_terms']);
            $org->settings = $settings;
        } elseif ($section === 'deals') {
            $settings['ai_auto_score_deals'] = (bool) ($sanitized['ai_auto_score_deals'] ?? $settings['ai_auto_score_deals']);
            $org->settings = $settings;
        }

        $org->save();

        $audit->record('module_setup.updated', 'organization', $org->id, [
            'section' => $section,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'section' => $section,
                'setup' => $org->resolvedModuleSetup(),
                'message' => ucfirst($section).' module setup saved.',
            ]);
        }

        return redirect()->back()->with('success', ucfirst($section).' module setup saved.');
    }

    public function resetSection(
        Request $request,
        AuditService $audit
    ): RedirectResponse|JsonResponse {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active organization.');

        $section = (string) $request->input('section', 'all');
        $defaults = Organization::defaultModuleSetup();

        if ($section === 'all') {
            $org->module_setup = $defaults;
            $org->settings = Organization::defaultSettings();
        } else {
            abort_unless(in_array($section, self::SECTIONS, true), 422, 'Invalid section.');
            $current = $org->resolvedModuleSetup();
            $current[$section] = $defaults[$section];
            $org->module_setup = $current;

            if ($section === 'sales') {
                $settings = $org->resolvedSettings();
                foreach (['invoice_prefix', 'quote_prefix', 'default_currency', 'default_tax_rate', 'invoice_payment_terms'] as $k) {
                    $settings[$k] = Organization::defaultSettings()[$k];
                }
                $org->settings = $settings;
            }
        }

        $org->save();

        $audit->record('module_setup.reset', 'organization', $org->id, [
            'section' => $section,
        ]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'setup' => $org->resolvedModuleSetup(),
                'message' => 'Module setup reset to defaults.',
            ]);
        }

        return redirect()->back()->with('success', 'Module setup reset to defaults.');
    }

    /**
     * @param  array<string, mixed>  $incoming
     * @param  array<string, mixed>  $defaults
     * @return array<string, mixed>
     */
    private function sanitizeSection(string $section, array $incoming, array $defaults): array
    {
        if ($section === 'modules') {
            $out = [];
            foreach ($defaults as $modKey => $defaultBool) {
                $out[$modKey] = array_key_exists($modKey, $incoming)
                    ? (bool) $incoming[$modKey]
                    : $defaultBool;
            }

            return $out;
        }

        $out = $defaults;
        foreach ($defaults as $key => $defaultVal) {
            if (! array_key_exists($key, $incoming)) {
                continue;
            }
            $val = $incoming[$key];

            if (is_bool($defaultVal)) {
                $out[$key] = (bool) $val;
            } elseif (is_int($defaultVal)) {
                $out[$key] = max(0, (int) $val);
            } elseif (is_float($defaultVal)) {
                $out[$key] = max(0.0, (float) $val);
            } elseif (is_string($defaultVal)) {
                $out[$key] = trim((string) $val);
            } elseif (is_array($defaultVal)) {
                if (in_array($key, ['stage_probabilities', 'sla_hours'], true) && is_array($val)) {
                    $map = [];
                    foreach ($defaultVal as $subKey => $subDefault) {
                        $map[$subKey] = isset($val[$subKey]) ? max(0, (int) $val[$subKey]) : $subDefault;
                    }
                    $out[$key] = $map;
                } elseif ($key === 'tax_presets' && is_array($val)) {
                    $presets = [];
                    foreach ($val as $item) {
                        if (is_array($item) && trim((string) ($item['name'] ?? '')) !== '') {
                            $presets[] = [
                                'name' => trim((string) $item['name']),
                                'rate' => max(0.0, min(100.0, (float) ($item['rate'] ?? 0))),
                            ];
                        }
                    }
                    $out[$key] = $presets;
                } elseif ($key === 'predefined_replies' && is_array($val)) {
                    $replies = [];
                    foreach ($val as $item) {
                        if (
                            is_array($item)
                            && trim((string) ($item['title'] ?? '')) !== ''
                            && trim((string) ($item['body'] ?? '')) !== ''
                        ) {
                            $replies[] = [
                                'title' => trim((string) $item['title']),
                                'body' => trim((string) $item['body']),
                            ];
                        }
                    }
                    $out[$key] = $replies;
                } elseif (is_array($val)) {
                    $out[$key] = array_values(array_filter(array_map(
                        fn ($v) => is_scalar($v) ? trim((string) $v) : '',
                        $val
                    ), fn ($v) => $v !== ''));
                } elseif (is_string($val)) {
                    $out[$key] = array_values(array_filter(array_map(
                        fn ($v) => trim($v),
                        explode(',', $val)
                    ), fn ($v) => $v !== ''));
                }
            }
        }

        if ($section === 'properties') {
            $out['property_prefix'] = trim((string) ($out['property_prefix'] ?? '')) ?: 'PROP-';
            $out['default_currency'] = strtoupper(trim((string) ($out['default_currency'] ?? 'USD'))) ?: 'USD';
            $out['default_commission_rate'] = max(0.0, min(100.0, (float) ($out['default_commission_rate'] ?? 2.0)));
            if (! in_array($out['default_listing_mode'] ?? 'both', ['lease', 'sale', 'both'], true)) {
                $out['default_listing_mode'] = 'both';
            }
            if (! in_array($out['default_view'] ?? 'list', ['list', 'gallery'], true)) {
                $out['default_view'] = 'list';
            }

            if (array_key_exists('enable_sales', $incoming) && ! array_key_exists('enable_for_sale', $incoming)) {
                $out['enable_for_sale'] = (bool) $out['enable_sales'];
            } elseif (array_key_exists('enable_for_sale', $incoming) && ! array_key_exists('enable_sales', $incoming)) {
                $out['enable_sales'] = (bool) $out['enable_for_sale'];
            }

            if (array_key_exists('enable_rentals', $incoming) && ! array_key_exists('enable_for_rent', $incoming)) {
                $out['enable_for_rent'] = (bool) $out['enable_rentals'];
            } elseif (array_key_exists('enable_for_rent', $incoming) && ! array_key_exists('enable_rentals', $incoming)) {
                $out['enable_rentals'] = (bool) $out['enable_for_rent'];
            }

            if (array_key_exists('enable_maintenance', $incoming) && ! array_key_exists('enable_viewings_maintenance', $incoming)) {
                $out['enable_viewings_maintenance'] = (bool) $out['enable_maintenance'];
            } elseif (array_key_exists('enable_viewings_maintenance', $incoming) && ! array_key_exists('enable_maintenance', $incoming)) {
                $out['enable_maintenance'] = (bool) $out['enable_viewings_maintenance'];
            }

            $rawDays = $incoming['renewal_reminder_days'] ?? $out['renewal_reminder_days'] ?? [90, 60, 30, 7];
            if (is_string($rawDays)) {
                $rawDays = explode(',', $rawDays);
            }
            $parsedDays = is_array($rawDays)
                ? array_values(array_unique(array_filter(
                    array_map(fn ($v) => (int) trim((string) $v), $rawDays),
                    fn (int $d) => $d > 0 && $d <= 365
                )))
                : [90, 60, 30, 7];
            rsort($parsedDays);
            $out['renewal_reminder_days'] = $parsedDays !== [] ? $parsedDays : [90, 60, 30, 7];
        }

        if ($section === 'collaboration') {
            $out['max_attachment_mb'] = max(1, min(100, (int) ($out['max_attachment_mb'] ?? 10)));
            $out['retention_days'] = max(0, min(3650, (int) ($out['retention_days'] ?? 365)));
        }

        if ($section === 'lead_forms') {
            if (! in_array($out['default_design_template'] ?? 'classic', ['classic', 'split_hero', 'dark_modern', 'minimal_clean', 'gradient_glass'], true)) {
                $out['default_design_template'] = 'classic';
            }
            $out['default_theme_color'] = trim((string) ($out['default_theme_color'] ?? '')) ?: '#102D84';
            $out['default_submit_button_text'] = trim((string) ($out['default_submit_button_text'] ?? '')) ?: 'Submit Request';
            $out['default_success_message'] = trim((string) ($out['default_success_message'] ?? '')) ?: 'Thank you! Your submission has been received. Our team will follow up shortly.';
        }

        return $out;
    }
}
