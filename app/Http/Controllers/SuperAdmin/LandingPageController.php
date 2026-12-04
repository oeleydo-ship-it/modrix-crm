<?php

namespace App\Http\Controllers\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\PlatformSetting;
use App\Models\WebsitePage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class LandingPageController extends Controller
{
    public function index(Request $request): Response
    {
        $platformName = (string) PlatformSetting::getValue('general.platform_name', config('app.name', 'ModrixCRM'));

        $page = WebsitePage::query()->where('is_platform_page', true)->first();
        if (! $page) {
            $page = WebsitePage::query()->create([
                'org_id' => null,
                'is_platform_page' => true,
                'page_type' => WebsitePage::TYPE_LANDING,
                'title' => "{$platformName} — Official Landing Page",
                'slug' => 'platform-home-'.substr(md5($platformName), 0, 6),
                'status' => WebsitePage::STATUS_PUBLISHED,
                'template_key' => 'saas_launch',
                'blocks' => WebsitePage::defaultSaaSBlocks($platformName),
                'theme' => WebsitePage::defaultTheme(),
                'seo' => [
                    'meta_title' => "{$platformName} — AI-Native CRM & Project Delivery Platform",
                    'meta_description' => 'Close deals faster, automate follow-ups, and deliver every project on time.',
                ],
                'published_at' => now(),
                'created_by' => $request->user()?->id,
            ]);
        }

        $hidden = PlatformSetting::hiddenModules();

        return Inertia::render('SuperAdmin/LandingPage', [
            'page' => $page,
            'platformLandingEnabled' => PlatformSetting::getBool('landing.enabled', false),
            'landingModuleEnabled' => ! in_array('landing_pages', $hidden, true),
            'pageBuilderModuleEnabled' => ! in_array('page_builder', $hidden, true),
            'plans' => array_values(PlatformSetting::plansConfig()),
        ]);
    }

    public function update(Request $request): RedirectResponse|JsonResponse
    {
        $validated = $request->validate([
            'platform_landing_enabled' => ['required', 'boolean'],
            'landing_module_enabled' => ['required', 'boolean'],
            'page_builder_module_enabled' => ['required', 'boolean'],
            'title' => ['sometimes', 'required', 'string', 'max:160'],
            'status' => ['sometimes', 'in:draft,published'],
            'blocks' => ['sometimes', 'required', 'array'],
            'theme' => ['nullable', 'array'],
            'seo' => ['nullable', 'array'],
        ]);

        PlatformSetting::setValue(
            'landing.enabled',
            (bool) $validated['platform_landing_enabled'],
            'landing'
        );

        $hidden = PlatformSetting::hiddenModules();
        $hidden = array_values(array_diff($hidden, ['landing_pages', 'page_builder']));
        if (! $validated['landing_module_enabled']) {
            $hidden[] = 'landing_pages';
        }
        if (! $validated['page_builder_module_enabled']) {
            $hidden[] = 'page_builder';
        }
        PlatformSetting::setHiddenModules($hidden);

        $page = WebsitePage::query()->where('is_platform_page', true)->first();
        if ($page && isset($validated['blocks'])) {
            $page->update([
                'title' => isset($validated['title']) ? trim($validated['title']) : $page->title,
                'status' => $validated['status'] ?? $page->status,
                'blocks' => array_values($validated['blocks']),
                'theme' => array_merge(WebsitePage::defaultTheme(), $page->theme ?? [], $validated['theme'] ?? []),
                'seo' => array_merge($page->seo ?? [], $validated['seo'] ?? []),
            ]);
        }

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'page' => $page?->fresh(),
                'platformLandingEnabled' => PlatformSetting::getBool('landing.enabled', false),
                'landingModuleEnabled' => ! in_array('landing_pages', PlatformSetting::hiddenModules(), true),
                'pageBuilderModuleEnabled' => ! in_array('page_builder', PlatformSetting::hiddenModules(), true),
                'message' => 'Website Landing Page & Page Builder settings saved.',
            ]);
        }

        return redirect()->back()->with('success', 'Website Landing Page & Page Builder settings saved.');
    }
}
