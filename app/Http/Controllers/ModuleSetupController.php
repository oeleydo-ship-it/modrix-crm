<?php

namespace App\Http\Controllers;

use App\Models\CalendarConnection;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Contract;
use App\Models\Deal;
use App\Models\EmailConnection;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\Product;
use App\Models\Project;
use App\Models\Quote;
use App\Models\SyncedEmail;
use App\Models\Task;
use App\Models\Ticket;
use App\Services\AuditService;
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
        'sales',
        'projects',
        'tasks',
        'support',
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

        $oauth = PlatformSetting::oauthConfig(true);
        $platformOauth = [
            'google_configured' => (bool) (($oauth['google_configured'] ?? false) && ($oauth['google_sync_enabled'] ?? true)),
            'outlook_configured' => (bool) (($oauth['outlook_configured'] ?? false) && ($oauth['outlook_sync_enabled'] ?? true)),
        ];

        return Inertia::render('Setup/Index', [
            'setup' => $org->resolvedModuleSetup(),
            'defaults' => Organization::defaultModuleSetup(),
            'counts' => $counts,
            'initialSection' => (string) $request->query('section', 'modules'),
            'calendarConnections' => $calendarConnections,
            'emailConnections' => $emailConnections,
            'oauthCallbacks' => [
                'google' => url('/integrations/oauth/google/callback'),
                'outlook' => url('/integrations/oauth/outlook/callback'),
            ],
            'platformOauth' => $platformOauth,
            'platformOauthStatus' => $platformOauth,
        ]);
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

        return $out;
    }
}
