<?php

namespace App\Http\Middleware;

use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\WorkspaceDomain;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ResolveTenantHost
{
    private const IGNORED_HOSTS = [
        'localhost',
        '127.0.0.1',
        '::1',
        '[::1]',
    ];

    private const RESERVED_SUBDOMAINS = [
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

    public function handle(Request $request, Closure $next): Response
    {
        $host = strtolower(trim($request->getHost()));

        if ($host === '' || in_array($host, self::IGNORED_HOSTS, true) || filter_var($host, FILTER_VALIDATE_IP) !== false) {
            return $next($request);
        }

        try {
            $matchedOrg = $this->resolveOrganizationForHost($host);

            if ($matchedOrg && ! $matchedOrg->isSuspended()) {
                $request->attributes->set('hostWorkspace', $matchedOrg);

                $user = $request->user();
                if ($user && $request->hasSession()) {
                    $belongsToOrg = $user->organizations()
                        ->where('organizations.id', $matchedOrg->id)
                        ->exists();

                    if ($belongsToOrg) {
                        $request->session()->put('current_org_id', $matchedOrg->id);
                    }
                }
            }
        } catch (\Throwable) {
            // Safely ignore host resolution errors when migrations have not run yet.
        }

        return $next($request);
    }

    private function resolveOrganizationForHost(string $host): ?Organization
    {
        $baseDomain = strtolower(trim((string) (
            PlatformSetting::getValue('general.base_domain')
            ?: PlatformSetting::getValue('cloudflare.base_domain')
            ?: ''
        )));

        if ($baseDomain !== '' && ($host === $baseDomain || $host === 'www.'.$baseDomain)) {
            return null;
        }

        if ($baseDomain !== '' && str_ends_with($host, '.'.$baseDomain)) {
            $label = substr($host, 0, -strlen('.'.$baseDomain));

            if ($label !== '' && ! str_contains($label, '.') && ! in_array($label, self::RESERVED_SUBDOMAINS, true)) {
                $org = Organization::query()
                    ->where('subdomain', $label)
                    ->where('status', '!=', 'suspended')
                    ->first();

                if ($org) {
                    return $org;
                }

                $domainRecord = WorkspaceDomain::query()
                    ->where('type', WorkspaceDomain::TYPE_SUBDOMAIN)
                    ->where(function ($query) use ($label, $host): void {
                        $query->where('subdomain_label', $label)
                            ->orWhere('domain', $host);
                    })
                    ->where('status', WorkspaceDomain::STATUS_ACTIVE)
                    ->with('organization')
                    ->first();

                if ($domainRecord?->organization && ! $domainRecord->organization->isSuspended()) {
                    return $domainRecord->organization;
                }
            }

            return null;
        }

        $customDomainRecord = WorkspaceDomain::query()
            ->where('type', WorkspaceDomain::TYPE_CUSTOM_DOMAIN)
            ->where('domain', $host)
            ->first();

        if ($customDomainRecord) {
            if (! $customDomainRecord->isActive()) {
                return null;
            }

            $org = $customDomainRecord->organization;

            return ($org && ! $org->isSuspended()) ? $org : null;
        }

        return Organization::query()
            ->where('custom_domain', $host)
            ->where('status', '!=', 'suspended')
            ->first();
    }
}
