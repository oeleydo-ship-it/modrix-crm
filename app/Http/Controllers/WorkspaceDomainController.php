<?php

namespace App\Http\Controllers;

use App\Models\Organization;
use App\Models\WorkspaceDomain;
use App\Services\AuditService;
use App\Services\CloudflareService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class WorkspaceDomainController extends Controller
{
    public const RESERVED_SUBDOMAINS = [
        'www',
        'api',
        'app',
        'admin',
        'superadmin',
        'mail',
        'smtp',
        'cdn',
        'billing',
        'docs',
        'status',
    ];

    public function checkSubdomain(Request $request, CloudflareService $cloudflare): JsonResponse
    {
        $org = TenantContext::organization();
        $baseDomain = $cloudflare->config()['base_domain'];
        $label = strtolower(trim((string) $request->query('subdomain', '')));
        $fullDomain = $label !== '' ? "{$label}.{$baseDomain}" : $baseDomain;

        if ($label === '' || ! preg_match('/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$/', $label)) {
            return response()->json([
                'available' => false,
                'subdomain' => $label,
                'full_domain' => $fullDomain,
                'message' => 'Subdomain must be 3–63 characters using lowercase letters, numbers, and hyphens.',
            ]);
        }

        if (in_array($label, self::RESERVED_SUBDOMAINS, true)) {
            return response()->json([
                'available' => false,
                'subdomain' => $label,
                'full_domain' => $fullDomain,
                'message' => "The subdomain \"{$label}\" is reserved by the platform.",
            ]);
        }

        $takenInOrg = Organization::query()
            ->where('subdomain', $label)
            ->where('id', '!=', $org->id)
            ->exists();

        $takenInDomains = WorkspaceDomain::query()
            ->where('domain', $fullDomain)
            ->where('org_id', '!=', $org->id)
            ->exists();

        if ($takenInOrg || $takenInDomains) {
            return response()->json([
                'available' => false,
                'subdomain' => $label,
                'full_domain' => $fullDomain,
                'message' => "{$fullDomain} is already claimed by another workspace.",
            ]);
        }

        return response()->json([
            'available' => true,
            'subdomain' => $label,
            'full_domain' => $fullDomain,
            'message' => "{$fullDomain} is available!",
        ]);
    }

    public function storeSubdomain(
        Request $request,
        CloudflareService $cloudflare,
        AuditService $audit,
    ): RedirectResponse {
        $request->merge([
            'subdomain' => strtolower(trim((string) $request->input('subdomain', ''))),
        ]);

        $validated = $request->validate([
            'subdomain' => ['required', 'string', 'min:3', 'max:63', 'regex:/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$/'],
        ], [
            'subdomain.regex' => 'Subdomain must start and end with a letter or number and contain only lowercase letters, numbers, and hyphens.',
        ]);

        $org = TenantContext::organization();
        $label = $validated['subdomain'];
        $baseDomain = $cloudflare->config()['base_domain'];
        $fullDomain = "{$label}.{$baseDomain}";

        if (in_array($label, self::RESERVED_SUBDOMAINS, true)) {
            throw ValidationException::withMessages([
                'subdomain' => "The subdomain \"{$label}\" is reserved.",
            ]);
        }

        $takenInOrg = Organization::query()
            ->where('subdomain', $label)
            ->where('id', '!=', $org->id)
            ->exists();

        $takenInDomains = WorkspaceDomain::query()
            ->where('domain', $fullDomain)
            ->where('org_id', '!=', $org->id)
            ->exists();

        if ($takenInOrg || $takenInDomains) {
            throw ValidationException::withMessages([
                'subdomain' => "The subdomain \"{$label}\" is already taken.",
            ]);
        }

        $existing = $org->domains()->subdomains()->first();
        if ($existing && $existing->subdomain_label !== $label) {
            $cloudflare->deleteSubdomain($existing->cloudflare_record_id, $existing->domain);
            $existing->delete();
            $existing = null;
        }

        $result = $cloudflare->registerSubdomain($label);
        if (! $result['success']) {
            return redirect()->back()->with('error', $result['message']);
        }

        if ($existing) {
            $existing->update([
                'domain' => $result['domain'],
                'subdomain_label' => $label,
                'status' => $result['status'],
                'ssl_status' => $result['ssl_status'],
                'cloudflare_record_id' => $result['record_id'] ?? $existing->cloudflare_record_id,
                'cname_target' => $result['cname_target'],
                'error_message' => null,
                'last_checked_at' => now(),
                'verified_at' => $existing->verified_at ?? now(),
            ]);
        } else {
            WorkspaceDomain::create([
                'org_id' => $org->id,
                'type' => WorkspaceDomain::TYPE_SUBDOMAIN,
                'domain' => $result['domain'],
                'subdomain_label' => $label,
                'status' => $result['status'],
                'ssl_status' => $result['ssl_status'],
                'cloudflare_record_id' => $result['record_id'] ?? null,
                'cname_target' => $result['cname_target'],
                'last_checked_at' => now(),
                'verified_at' => now(),
                'is_primary' => $org->custom_domain === null,
            ]);
        }

        $org->update(['subdomain' => $label]);

        $audit->record('domain.subdomain_registered', 'organization', $org->id, [
            'subdomain' => $label,
            'domain' => $result['domain'],
        ]);

        return redirect()->back()->with('success', "Workspace subdomain {$result['domain']} is now active.");
    }

    public function destroySubdomain(CloudflareService $cloudflare, AuditService $audit): RedirectResponse
    {
        $org = TenantContext::organization();
        $existing = $org->domains()->subdomains()->first();

        if ($existing) {
            $cloudflare->deleteSubdomain($existing->cloudflare_record_id, $existing->domain);
            $domainName = $existing->domain;
            $existing->delete();

            $audit->record('domain.subdomain_released', 'organization', $org->id, [
                'domain' => $domainName,
            ]);
        }

        $org->update(['subdomain' => null]);

        return redirect()->back()->with('success', 'Workspace subdomain released.');
    }

    public function storeCustomDomain(
        Request $request,
        CloudflareService $cloudflare,
        AuditService $audit,
    ): RedirectResponse {
        $org = TenantContext::organization();

        if (! $org->hasPlanFeature('custom_domains')) {
            return redirect()->back()->with('error', 'Custom domains are not enabled on your current plan. Upgrade your workspace plan in Settings.');
        }
        $rawDomain = strtolower(trim((string) $request->input('domain', '')));
        $rawDomain = preg_replace('#^https?://#', '', $rawDomain) ?? $rawDomain;
        $rawDomain = rtrim(explode('/', $rawDomain)[0], '.');
        $request->merge(['domain' => $rawDomain]);

        $validated = $request->validate([
            'domain' => ['required', 'string', 'max:253', 'regex:/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/'],
        ], [
            'domain.regex' => 'Enter a valid fully qualified domain name (e.g. crm.yourcompany.com).',
        ]);

        $org = TenantContext::organization();
        $hostname = $validated['domain'];
        $baseDomain = $cloudflare->config()['base_domain'];

        if ($hostname === $baseDomain || str_ends_with($hostname, ".{$baseDomain}")) {
            throw ValidationException::withMessages([
                'domain' => "Platform subdomains under {$baseDomain} must be registered in the Subdomain section.",
            ]);
        }

        if (
            WorkspaceDomain::query()->where('domain', $hostname)->exists()
            || Organization::query()->where('custom_domain', $hostname)->exists()
        ) {
            throw ValidationException::withMessages([
                'domain' => "The domain \"{$hostname}\" is already registered.",
            ]);
        }

        $result = $cloudflare->createCustomHostname($hostname);
        if (! $result['success']) {
            return redirect()->back()->with('error', $result['message']);
        }

        $domain = WorkspaceDomain::create([
            'org_id' => $org->id,
            'type' => WorkspaceDomain::TYPE_CUSTOM_DOMAIN,
            'domain' => $hostname,
            'status' => $result['status'],
            'ssl_status' => $result['ssl_status'],
            'cloudflare_hostname_id' => $result['cloudflare_hostname_id'] ?? null,
            'cname_target' => $result['cname_target'],
            'txt_name' => $result['txt_name'] ?? null,
            'txt_value' => $result['txt_value'] ?? null,
            'last_checked_at' => now(),
            'verified_at' => $result['status'] === WorkspaceDomain::STATUS_ACTIVE ? now() : null,
            'is_primary' => false,
        ]);

        if ($domain->isActive() && $org->custom_domain === null) {
            $org->update(['custom_domain' => $domain->domain]);
            $domain->update(['is_primary' => true]);
        }

        $audit->record('domain.custom_added', 'workspace_domain', $domain->id, [
            'domain' => $hostname,
        ]);

        return redirect()->back()->with('success', "Custom domain {$hostname} added. Configure the DNS records below to verify.");
    }

    public function verifyCustomDomain(
        Request $request,
        WorkspaceDomain $workspaceDomain,
        CloudflareService $cloudflare,
        AuditService $audit,
    ): RedirectResponse {
        $org = TenantContext::organization();

        if ((int) $workspaceDomain->org_id !== (int) $org->id || ! $workspaceDomain->isCustomDomain()) {
            abort(404);
        }

        $result = $cloudflare->verifyCustomHostname(
            $workspaceDomain,
            $request->boolean('confirm_dns')
        );

        $workspaceDomain->update([
            'status' => $result['status'],
            'ssl_status' => $result['ssl_status'],
            'txt_name' => $result['txt_name'] ?? $workspaceDomain->txt_name,
            'txt_value' => $result['txt_value'] ?? $workspaceDomain->txt_value,
            'error_message' => $result['error_message'],
            'last_checked_at' => now(),
            'verified_at' => $result['verified'] ? ($workspaceDomain->verified_at ?? now()) : $workspaceDomain->verified_at,
        ]);

        if ($result['verified']) {
            if ($org->custom_domain === null) {
                $org->update(['custom_domain' => $workspaceDomain->domain]);
                $workspaceDomain->update(['is_primary' => true]);
            }

            $audit->record('domain.custom_verified', 'workspace_domain', $workspaceDomain->id, [
                'domain' => $workspaceDomain->domain,
            ]);

            return redirect()->back()->with('success', $result['message']);
        }

        return redirect()->back()->with('error', $result['message']);
    }

    public function setPrimaryDomain(
        WorkspaceDomain $workspaceDomain,
        AuditService $audit,
    ): RedirectResponse {
        $org = TenantContext::organization();

        if ((int) $workspaceDomain->org_id !== (int) $org->id || ! $workspaceDomain->isCustomDomain()) {
            abort(404);
        }

        if (! $workspaceDomain->isActive()) {
            return redirect()->back()->with('error', 'Only verified active custom domains can be set as primary.');
        }

        $org->domains()->customDomains()->update(['is_primary' => false]);
        $workspaceDomain->update(['is_primary' => true]);
        $org->update(['custom_domain' => $workspaceDomain->domain]);

        $audit->record('domain.custom_primary_set', 'workspace_domain', $workspaceDomain->id, [
            'domain' => $workspaceDomain->domain,
        ]);

        return redirect()->back()->with('success', "{$workspaceDomain->domain} is now your primary custom domain.");
    }

    public function destroyCustomDomain(
        WorkspaceDomain $workspaceDomain,
        CloudflareService $cloudflare,
        AuditService $audit,
    ): RedirectResponse {
        $org = TenantContext::organization();

        if ((int) $workspaceDomain->org_id !== (int) $org->id || ! $workspaceDomain->isCustomDomain()) {
            abort(404);
        }

        $cloudflare->deleteCustomHostname($workspaceDomain->cloudflare_hostname_id);

        $domainName = $workspaceDomain->domain;
        $domainId = $workspaceDomain->id;
        $workspaceDomain->delete();

        if ($org->custom_domain === $domainName) {
            $replacement = $org->domains()->customDomains()->active()->first();
            $org->update(['custom_domain' => $replacement?->domain]);
            if ($replacement) {
                $replacement->update(['is_primary' => true]);
            }
        }

        $audit->record('domain.custom_deleted', 'workspace_domain', $domainId, [
            'domain' => $domainName,
        ]);

        return redirect()->back()->with('success', "Custom domain {$domainName} removed.");
    }

    public function uploadOrgLogo(Request $request, AuditService $audit): RedirectResponse
    {
        $request->validate([
            'logo' => ['required', 'file', 'mimes:png,jpg,jpeg,webp,svg,ico', 'max:2048'],
        ]);

        $org = TenantContext::organization();
        $disk = Storage::disk('public');

        if (is_string($org->logo_path) && $org->logo_path !== '' && $disk->exists($org->logo_path)) {
            $disk->delete($org->logo_path);
        }

        $file = $request->file('logo');
        $ext = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: 'png');
        $filename = "org-{$org->id}-".Str::random(8).".{$ext}";
        $storedPath = $disk->putFileAs('branding', $file, $filename);

        $org->update(['logo_path' => $storedPath ?: "branding/{$filename}"]);

        $audit->record('organization.logo_updated', 'organization', $org->id, [
            'logo_path' => $org->logo_path,
        ]);

        return redirect()->back()->with('success', 'Workspace logo updated.');
    }

    public function destroyOrgLogo(AuditService $audit): RedirectResponse
    {
        $org = TenantContext::organization();
        $disk = Storage::disk('public');

        if (is_string($org->logo_path) && $org->logo_path !== '' && $disk->exists($org->logo_path)) {
            $disk->delete($org->logo_path);
        }

        $org->update(['logo_path' => null]);

        $audit->record('organization.logo_removed', 'organization', $org->id);

        return redirect()->back()->with('success', 'Workspace logo removed.');
    }
}
