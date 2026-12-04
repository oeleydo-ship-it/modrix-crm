<?php

namespace App\Http\Controllers;

use App\Services\AuditService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class ThemeController extends Controller
{
    public function update(Request $request, AuditService $audit): RedirectResponse
    {
        $hexRule = ['required', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'];

        $validated = $request->validate([
            'preset' => ['required', 'string', 'max:64'],
            'mode' => ['required', 'in:light,dark'],
            'sidebarBg' => $hexRule,
            'sidebarText' => $hexRule,
            'canvasBg' => $hexRule,
            'cardBg' => $hexRule,
            'primaryColor' => $hexRule,
            'accentColor' => $hexRule,
            'radius' => ['required', 'in:6,8,10,12,14'],
            'density' => ['required', 'in:compact,comfortable'],
            'fontFamily' => ['nullable', 'in:inter,plus_jakarta,dm_sans,system,ibm_plex,jetbrains_mono'],
            'fontSize' => ['nullable', 'in:13,14,15,16'],
        ]);

        $org = TenantContext::organization();

        $theme = [
            'preset' => $validated['preset'],
            'mode' => $validated['mode'],
            'sidebarBg' => strtoupper($validated['sidebarBg']),
            'sidebarText' => strtoupper($validated['sidebarText']),
            'canvasBg' => strtoupper($validated['canvasBg']),
            'cardBg' => strtoupper($validated['cardBg']),
            'primaryColor' => strtoupper($validated['primaryColor']),
            'accentColor' => strtoupper($validated['accentColor']),
            'radius' => (string) $validated['radius'],
            'density' => $validated['density'],
            'fontFamily' => $validated['fontFamily'] ?? 'inter',
            'fontSize' => (string) ($validated['fontSize'] ?? '14'),
        ];

        $org->theme = $theme;
        $org->save();

        $audit->record('organization.theme_updated', 'organization', $org->id, [
            'preset' => $theme['preset'],
            'mode' => $theme['mode'],
        ]);

        return redirect()->back()->with('success', 'Workspace theme updated.');
    }
}
