<?php

namespace App\Http\Middleware;

use App\Models\LeadForm;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\WebsitePage;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

class ServePlatformLandingPage
{
    private const LOCAL_HOSTS = [
        'localhost',
        '127.0.0.1',
        '::1',
        '[::1]',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->isMethod('GET')) {
            return $next($request);
        }

        // 1. Custom Domain Routing for Published Landing / Website Pages
        $host = strtolower(trim($request->getHost()));
        $appHost = strtolower((string) parse_url((string) config('app.url'), PHP_URL_HOST));

        if (
            $host !== ''
            && ! in_array($host, self::LOCAL_HOSTS, true)
            && $host !== $appHost
            && filter_var($host, FILTER_VALIDATE_IP) === false
            && $request->path() === '/'
            && ! in_array('landing_pages', PlatformSetting::hiddenModules(), true)
        ) {
            try {
                $domainPage = WebsitePage::query()
                    ->where('custom_domain', $host)
                    ->where('domain_status', 'active')
                    ->where('status', WebsitePage::STATUS_PUBLISHED)
                    ->first();

                if ($domainPage) {
                    $org = $domainPage->org_id ? Organization::query()->find($domainPage->org_id) : null;
                    $orgAllowed = ! $org || (($org->resolvedModuleSetup()['modules']['landing_pages'] ?? true) !== false);

                    if ($orgAllowed) {
                        $domainPage->increment('views_count');
                        $leadForms = $domainPage->org_id
                            ? LeadForm::withoutGlobalScopes()
                                ->where('org_id', $domainPage->org_id)
                                ->where('active', true)
                                ->get(['id', 'name', 'slug', 'active', 'fields'])
                            : [];

                        return Inertia::render('WebsitePages/PublicShow', [
                            'page' => $domainPage,
                            'leadForms' => $leadForms,
                            'isPlatformLanding' => false,
                            'isCustomDomain' => true,
                            'plans' => [],
                        ])->toResponse($request);
                    }
                }
            } catch (\Throwable) {
                // Ignore if column/table not migrated yet.
            }
        }

        // 2. Platform Root SaaS Landing Page (when enabled in SuperAdmin)
        if (
            $request->path() === '/'
            && ! $request->user()
            && ! in_array('landing_pages', PlatformSetting::hiddenModules(), true)
            && PlatformSetting::getBool('landing.enabled', false)
        ) {
            try {
                $page = WebsitePage::query()
                    ->where('is_platform_page', true)
                    ->where('status', WebsitePage::STATUS_PUBLISHED)
                    ->first();

                if ($page) {
                    $page->increment('views_count');

                    return Inertia::render('WebsitePages/PublicShow', [
                        'page' => $page,
                        'isPlatformLanding' => true,
                        'plans' => array_values(PlatformSetting::plansConfig()),
                    ])->toResponse($request);
                }
            } catch (\Throwable) {
                // Fall through to standard auth redirect if table is not migrated yet.
            }
        }

        return $next($request);
    }
}
