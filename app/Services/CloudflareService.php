<?php

namespace App\Services;

use App\Models\PlatformSetting;
use App\Models\WorkspaceDomain;
use Illuminate\Support\Facades\Http;
use Throwable;

class CloudflareService
{
    private const API_BASE = 'https://api.cloudflare.com/client/v4';

    /**
     * @return array{
     *     enabled: bool,
     *     mode: string,
     *     api_token: string,
     *     zone_id: string,
     *     account_id: string,
     *     base_domain: string,
     *     cname_target: string,
     *     fallback_origin: string,
     *     subdomain_ip: string,
     *     proxied: bool,
     *     ssl_mode: string
     * }
     */
    public function config(): array
    {
        $cf = PlatformSetting::getGroup(PlatformSetting::GROUP_CLOUDFLARE);
        $generalBaseDomain = (string) PlatformSetting::getValue('general.base_domain', 'modrixcrm.io');
        $baseDomain = trim((string) ($cf['base_domain'] ?? '')) ?: ($generalBaseDomain ?: 'modrixcrm.io');

        return [
            'enabled' => (bool) ($cf['enabled'] ?? false),
            'mode' => ($cf['mode'] ?? 'sandbox') === 'live' ? 'live' : 'sandbox',
            'api_token' => (string) ($cf['api_token'] ?? ''),
            'zone_id' => trim((string) ($cf['zone_id'] ?? '')),
            'account_id' => trim((string) ($cf['account_id'] ?? '')),
            'base_domain' => strtolower($baseDomain),
            'cname_target' => strtolower(trim((string) ($cf['cname_target'] ?? '')) ?: "cname.{$baseDomain}"),
            'fallback_origin' => strtolower(trim((string) ($cf['fallback_origin'] ?? '')) ?: "origin.{$baseDomain}"),
            'subdomain_ip' => trim((string) ($cf['subdomain_ip'] ?? '')),
            'proxied' => (bool) ($cf['proxied'] ?? true),
            'ssl_mode' => (string) ($cf['ssl_mode'] ?? 'strict'),
        ];
    }

    public function isLive(): bool
    {
        return $this->config()['mode'] === 'live';
    }

    /**
     * @return array{
     *     enabled: bool,
     *     mode: string,
     *     has_api_token: bool,
     *     api_token_preview: string,
     *     zone_id: string,
     *     account_id: string,
     *     base_domain: string,
     *     cname_target: string,
     *     fallback_origin: string,
     *     subdomain_ip: string,
     *     proxied: bool,
     *     ssl_mode: string
     * }
     */
    public function getMaskedSettings(): array
    {
        $config = $this->config();
        $token = $config['api_token'];

        return [
            'enabled' => $config['enabled'],
            'mode' => $config['mode'],
            'has_api_token' => $token !== '',
            'api_token_preview' => PlatformSetting::maskSecret($token) ?? '',
            'zone_id' => $config['zone_id'],
            'account_id' => $config['account_id'],
            'base_domain' => $config['base_domain'],
            'cname_target' => $config['cname_target'],
            'fallback_origin' => $config['fallback_origin'],
            'subdomain_ip' => $config['subdomain_ip'],
            'proxied' => $config['proxied'],
            'ssl_mode' => $config['ssl_mode'],
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function updateSettings(array $data): void
    {
        $existingToken = (string) PlatformSetting::getValue('cloudflare.api_token', '');
        $incomingToken = $data['api_token'] ?? null;

        $tokenToStore = $existingToken;
        if (is_string($incomingToken)) {
            $trimmed = trim($incomingToken);
            if ($trimmed !== '' && ! str_starts_with($trimmed, '••••')) {
                $tokenToStore = $trimmed;
            }
        }

        PlatformSetting::setGroup(PlatformSetting::GROUP_CLOUDFLARE, [
            'enabled' => (bool) ($data['enabled'] ?? false),
            'mode' => ($data['mode'] ?? 'sandbox') === 'live' ? 'live' : 'sandbox',
            'api_token' => $tokenToStore,
            'zone_id' => trim((string) ($data['zone_id'] ?? '')),
            'account_id' => trim((string) ($data['account_id'] ?? '')),
            'base_domain' => strtolower(trim((string) ($data['base_domain'] ?? 'modrixcrm.io'))),
            'cname_target' => strtolower(trim((string) ($data['cname_target'] ?? 'cname.modrixcrm.io'))),
            'fallback_origin' => strtolower(trim((string) ($data['fallback_origin'] ?? 'origin.modrixcrm.io'))),
            'subdomain_ip' => trim((string) ($data['subdomain_ip'] ?? '')),
            'proxied' => (bool) ($data['proxied'] ?? true),
            'ssl_mode' => (string) ($data['ssl_mode'] ?? 'strict'),
        ]);
    }

    /**
     * @return array{
     *     success: bool,
     *     mode: string,
     *     zone_name?: string,
     *     zone_status?: string,
     *     message: string
     * }
     */
    public function testConnection(): array
    {
        $config = $this->config();

        if ($config['mode'] !== 'live') {
            if ($config['base_domain'] === '') {
                return [
                    'success' => false,
                    'mode' => 'sandbox',
                    'message' => 'Base domain is required for sandbox mode.',
                ];
            }

            return [
                'success' => true,
                'mode' => 'sandbox',
                'zone_name' => $config['base_domain'],
                'zone_status' => 'active',
                'message' => "Domain routing verified for *.{$config['base_domain']} (CNAME: {$config['cname_target']}).",
            ];
        }

        if ($config['api_token'] === '' || $config['zone_id'] === '') {
            return [
                'success' => false,
                'mode' => 'live',
                'message' => 'DNS provider API Token and Zone ID are required in live mode.',
            ];
        }

        try {
            $response = Http::withToken($config['api_token'])
                ->acceptJson()
                ->timeout(10)
                ->get(self::API_BASE."/zones/{$config['zone_id']}");

            $json = $response->json();

            if (! $response->successful() || ! ($json['success'] ?? false)) {
                $errorMessage = $this->extractCloudflareError($json, $response->status());

                return [
                    'success' => false,
                    'mode' => 'live',
                    'message' => "DNS provider connection failed: {$errorMessage}",
                ];
            }

            $zoneName = (string) ($json['result']['name'] ?? $config['base_domain']);
            $zoneStatus = (string) ($json['result']['status'] ?? 'active');

            return [
                'success' => true,
                'mode' => 'live',
                'zone_name' => $zoneName,
                'zone_status' => $zoneStatus,
                'message' => "Connected to DNS zone {$zoneName} (status: {$zoneStatus}).",
            ];
        } catch (Throwable $e) {
            return [
                'success' => false,
                'mode' => 'live',
                'message' => 'DNS provider request failed: '.$e->getMessage(),
            ];
        }
    }

    /**
     * @return array{
     *     success: bool,
     *     domain: string,
     *     record_id?: string|null,
     *     cname_target: string,
     *     status: string,
     *     ssl_status: string,
     *     message: string
     * }
     */
    public function registerSubdomain(string $label): array
    {
        $config = $this->config();
        $normalizedLabel = strtolower(trim($label));
        $fullDomain = "{$normalizedLabel}.{$config['base_domain']}";

        if ($config['mode'] !== 'live') {
            return [
                'success' => true,
                'domain' => $fullDomain,
                'record_id' => 'cf_sb_dns_'.substr(md5($fullDomain), 0, 16),
                'cname_target' => $config['cname_target'],
                'status' => WorkspaceDomain::STATUS_ACTIVE,
                'ssl_status' => WorkspaceDomain::SSL_ACTIVE,
                'message' => "Subdomain {$fullDomain} registered in sandbox mode.",
            ];
        }

        if ($config['api_token'] === '' || $config['zone_id'] === '') {
            return [
                'success' => false,
                'domain' => $fullDomain,
                'cname_target' => $config['cname_target'],
                'status' => WorkspaceDomain::STATUS_FAILED,
                'ssl_status' => WorkspaceDomain::SSL_FAILED,
                'message' => 'Cloudflare API Token and Zone ID are not configured.',
            ];
        }

        $isIp = filter_var($config['subdomain_ip'], FILTER_VALIDATE_IP) !== false;
        $payload = [
            'type' => $isIp ? 'A' : 'CNAME',
            'name' => $fullDomain,
            'content' => $isIp ? $config['subdomain_ip'] : $config['cname_target'],
            'ttl' => 1,
            'proxied' => $config['proxied'],
        ];

        try {
            $client = Http::withToken($config['api_token'])->acceptJson()->timeout(10);
            $existingResponse = $client->get(self::API_BASE."/zones/{$config['zone_id']}/dns_records", [
                'name' => $fullDomain,
            ]);

            $existingId = null;
            if ($existingResponse->successful()) {
                $existingJson = $existingResponse->json();
                $existingId = $existingJson['result'][0]['id'] ?? null;
            }

            $response = $existingId
                ? $client->put(self::API_BASE."/zones/{$config['zone_id']}/dns_records/{$existingId}", $payload)
                : $client->post(self::API_BASE."/zones/{$config['zone_id']}/dns_records", $payload);

            $json = $response->json();

            if (! $response->successful() || ! ($json['success'] ?? false)) {
                return [
                    'success' => false,
                    'domain' => $fullDomain,
                    'cname_target' => $config['cname_target'],
                    'status' => WorkspaceDomain::STATUS_FAILED,
                    'ssl_status' => WorkspaceDomain::SSL_FAILED,
                    'message' => $this->extractCloudflareError($json, $response->status()),
                ];
            }

            return [
                'success' => true,
                'domain' => $fullDomain,
                'record_id' => (string) ($json['result']['id'] ?? $existingId ?? ''),
                'cname_target' => $config['cname_target'],
                'status' => WorkspaceDomain::STATUS_ACTIVE,
                'ssl_status' => WorkspaceDomain::SSL_ACTIVE,
                'message' => "Subdomain {$fullDomain} registered.",
            ];
        } catch (Throwable $e) {
            return [
                'success' => false,
                'domain' => $fullDomain,
                'cname_target' => $config['cname_target'],
                'status' => WorkspaceDomain::STATUS_FAILED,
                'ssl_status' => WorkspaceDomain::SSL_FAILED,
                'message' => 'DNS request failed: '.$e->getMessage(),
            ];
        }
    }

    /**
     * @return array{success: bool, message: string}
     */
    public function deleteSubdomain(?string $recordId, string $domain): array
    {
        $config = $this->config();

        if ($config['mode'] !== 'live' || ! $recordId || str_starts_with($recordId, 'cf_sb_')) {
            return [
                'success' => true,
                'message' => "Subdomain {$domain} released.",
            ];
        }

        if ($config['api_token'] === '' || $config['zone_id'] === '') {
            return [
                'success' => true,
                'message' => "Subdomain {$domain} released locally.",
            ];
        }

        try {
            $response = Http::withToken($config['api_token'])
                ->acceptJson()
                ->timeout(10)
                ->delete(self::API_BASE."/zones/{$config['zone_id']}/dns_records/{$recordId}");

            if ($response->status() === 404 || $response->successful()) {
                return [
                    'success' => true,
                    'message' => "Subdomain {$domain} deleted.",
                ];
            }

            return [
                'success' => false,
                'message' => $this->extractCloudflareError($response->json(), $response->status()),
            ];
        } catch (Throwable $e) {
            return [
                'success' => false,
                'message' => 'Failed to delete DNS record: '.$e->getMessage(),
            ];
        }
    }

    /**
     * @return array{
     *     success: bool,
     *     cloudflare_hostname_id?: string|null,
     *     txt_name?: string|null,
     *     txt_value?: string|null,
     *     cname_target: string,
     *     status: string,
     *     ssl_status: string,
     *     message: string
     * }
     */
    public function createCustomHostname(string $hostname): array
    {
        $config = $this->config();
        $normalized = strtolower(trim($hostname));

        if ($config['mode'] !== 'live') {
            return [
                'success' => true,
                'cloudflare_hostname_id' => 'cf_sb_ch_'.substr(md5($normalized), 0, 16),
                'txt_name' => "_modrix-verify.{$normalized}",
                'txt_value' => 'modrix-verify='.substr(hash('sha256', $normalized.'|modrix'), 0, 24),
                'cname_target' => $config['cname_target'],
                'status' => WorkspaceDomain::STATUS_PENDING_DNS,
                'ssl_status' => WorkspaceDomain::SSL_PENDING,
                'message' => "Custom domain {$normalized} added. Configure the DNS records below to verify.",
            ];
        }

        if ($config['api_token'] === '' || $config['zone_id'] === '') {
            return [
                'success' => false,
                'cname_target' => $config['cname_target'],
                'status' => WorkspaceDomain::STATUS_FAILED,
                'ssl_status' => WorkspaceDomain::SSL_FAILED,
                'message' => 'DNS provider API Token and Zone ID are required in live mode.',
            ];
        }

        $payload = [
            'hostname' => $normalized,
            'ssl' => [
                'method' => 'txt',
                'type' => 'dv',
                'settings' => [
                    'min_tls_version' => '1.2',
                ],
            ],
            'custom_origin_server' => $config['fallback_origin'] ?: $config['cname_target'],
        ];

        try {
            $response = Http::withToken($config['api_token'])
                ->acceptJson()
                ->timeout(10)
                ->post(self::API_BASE."/zones/{$config['zone_id']}/custom_hostnames", $payload);

            $json = $response->json();

            if (! $response->successful() || ! ($json['success'] ?? false)) {
                return [
                    'success' => false,
                    'cname_target' => $config['cname_target'],
                    'status' => WorkspaceDomain::STATUS_FAILED,
                    'ssl_status' => WorkspaceDomain::SSL_FAILED,
                    'message' => $this->extractCloudflareError($json, $response->status()),
                ];
            }

            $result = $json['result'] ?? [];
            $ownership = $result['ownership_verification'] ?? [];
            $cfStatus = (string) ($result['status'] ?? 'pending');
            $cfSslStatus = (string) ($result['ssl']['status'] ?? 'pending_validation');

            return [
                'success' => true,
                'cloudflare_hostname_id' => (string) ($result['id'] ?? ''),
                'txt_name' => (string) ($ownership['name'] ?? "_modrix-verify.{$normalized}"),
                'txt_value' => (string) ($ownership['value'] ?? ''),
                'cname_target' => $config['cname_target'],
                'status' => $cfStatus === 'active' ? WorkspaceDomain::STATUS_ACTIVE : WorkspaceDomain::STATUS_PENDING_DNS,
                'ssl_status' => $cfSslStatus === 'active' ? WorkspaceDomain::SSL_ACTIVE : WorkspaceDomain::SSL_PENDING,
                'message' => "Custom domain {$normalized} registered. Add DNS records to verify.",
            ];
        } catch (Throwable $e) {
            return [
                'success' => false,
                'cname_target' => $config['cname_target'],
                'status' => WorkspaceDomain::STATUS_FAILED,
                'ssl_status' => WorkspaceDomain::SSL_FAILED,
                'message' => 'Custom domain creation failed: '.$e->getMessage(),
            ];
        }
    }

    /**
     * @return array{
     *     success: bool,
     *     verified: bool,
     *     status: string,
     *     ssl_status: string,
     *     txt_name?: string|null,
     *     txt_value?: string|null,
     *     error_message: string|null,
     *     message: string
     * }
     */
    public function verifyCustomHostname(WorkspaceDomain $domain, bool $confirmSandboxDns = false): array
    {
        $config = $this->config();

        if ($config['mode'] !== 'live') {
            $dnsCheck = $this->inspectLocalDnsRecords($domain);

            if ($confirmSandboxDns || $dnsCheck['verified']) {
                return [
                    'success' => true,
                    'verified' => true,
                    'status' => WorkspaceDomain::STATUS_ACTIVE,
                    'ssl_status' => WorkspaceDomain::SSL_ACTIVE,
                    'error_message' => null,
                    'message' => "Custom domain {$domain->domain} verified and SSL active.",
                ];
            }

            return [
                'success' => true,
                'verified' => false,
                'status' => WorkspaceDomain::STATUS_VERIFYING,
                'ssl_status' => WorkspaceDomain::SSL_PENDING,
                'error_message' => $dnsCheck['reason'],
                'message' => $dnsCheck['reason'],
            ];
        }

        if ($config['api_token'] === '' || $config['zone_id'] === '' || ! $domain->cloudflare_hostname_id) {
            return [
                'success' => false,
                'verified' => false,
                'status' => WorkspaceDomain::STATUS_FAILED,
                'ssl_status' => WorkspaceDomain::SSL_FAILED,
                'error_message' => 'Missing DNS provider credentials or custom hostname ID.',
                'message' => 'Unable to verify custom domain.',
            ];
        }

        try {
            $response = Http::withToken($config['api_token'])
                ->acceptJson()
                ->timeout(10)
                ->get(self::API_BASE."/zones/{$config['zone_id']}/custom_hostnames/{$domain->cloudflare_hostname_id}");

            $json = $response->json();

            if (! $response->successful() || ! ($json['success'] ?? false)) {
                $err = $this->extractCloudflareError($json, $response->status());

                return [
                    'success' => false,
                    'verified' => false,
                    'status' => WorkspaceDomain::STATUS_FAILED,
                    'ssl_status' => WorkspaceDomain::SSL_FAILED,
                    'error_message' => $err,
                    'message' => "Verification check failed: {$err}",
                ];
            }

            $result = $json['result'] ?? [];
            $cfStatus = (string) ($result['status'] ?? 'pending');
            $cfSslStatus = (string) ($result['ssl']['status'] ?? 'pending_validation');
            $verified = $cfStatus === 'active' && $cfSslStatus === 'active';

            $status = match (true) {
                $verified => WorkspaceDomain::STATUS_ACTIVE,
                in_array($cfStatus, ['moved', 'deleted'], true) => WorkspaceDomain::STATUS_FAILED,
                default => WorkspaceDomain::STATUS_VERIFYING,
            };

            $sslStatus = match (true) {
                $cfSslStatus === 'active' => WorkspaceDomain::SSL_ACTIVE,
                in_array($cfSslStatus, ['validation_timed_out', 'deleted'], true) => WorkspaceDomain::SSL_FAILED,
                default => WorkspaceDomain::SSL_PENDING,
            };

            $verificationErrors = $result['verification_errors'] ?? ($result['ssl']['validation_errors'] ?? []);
            $errorMsg = null;
            if (! $verified && is_array($verificationErrors) && $verificationErrors !== []) {
                $first = $verificationErrors[0];
                $errorMsg = is_array($first) ? (string) ($first['message'] ?? json_encode($first)) : (string) $first;
            } elseif (! $verified) {
                $errorMsg = "Domain status: {$cfStatus}, SSL: {$cfSslStatus}.";
            }

            $ownership = $result['ownership_verification'] ?? [];

            return [
                'success' => true,
                'verified' => $verified,
                'status' => $status,
                'ssl_status' => $sslStatus,
                'txt_name' => $ownership['name'] ?? $domain->txt_name,
                'txt_value' => $ownership['value'] ?? $domain->txt_value,
                'error_message' => $errorMsg,
                'message' => $verified
                    ? "Custom domain {$domain->domain} is active with SSL."
                    : "Verification pending (status: {$cfStatus}, SSL: {$cfSslStatus}).",
            ];
        } catch (Throwable $e) {
            return [
                'success' => false,
                'verified' => false,
                'status' => WorkspaceDomain::STATUS_FAILED,
                'ssl_status' => WorkspaceDomain::SSL_FAILED,
                'error_message' => $e->getMessage(),
                'message' => 'Domain verification request failed: '.$e->getMessage(),
            ];
        }
    }

    /**
     * @return array{success: bool, message: string}
     */
    public function deleteCustomHostname(?string $hostnameId): array
    {
        $config = $this->config();

        if ($config['mode'] !== 'live' || ! $hostnameId || str_starts_with($hostnameId, 'cf_sb_')) {
            return [
                'success' => true,
                'message' => 'Custom hostname removed.',
            ];
        }

        if ($config['api_token'] === '' || $config['zone_id'] === '') {
            return [
                'success' => true,
                'message' => 'Custom hostname removed locally.',
            ];
        }

        try {
            $response = Http::withToken($config['api_token'])
                ->acceptJson()
                ->timeout(10)
                ->delete(self::API_BASE."/zones/{$config['zone_id']}/custom_hostnames/{$hostnameId}");

            if ($response->status() === 404 || $response->successful()) {
                return [
                    'success' => true,
                    'message' => 'Custom domain removed.',
                ];
            }

            return [
                'success' => false,
                'message' => $this->extractCloudflareError($response->json(), $response->status()),
            ];
        } catch (Throwable $e) {
            return [
                'success' => false,
                'message' => 'Failed to delete custom domain: '.$e->getMessage(),
            ];
        }
    }

    /**
     * @return array{verified: bool, txt_matched: bool, cname_matched: bool, reason: string}
     */
    private function inspectLocalDnsRecords(WorkspaceDomain $domain): array
    {
        $txtMatched = false;
        $cnameMatched = false;

        try {
            if ($domain->txt_name && $domain->txt_value) {
                $txtRecords = @dns_get_record($domain->txt_name, DNS_TXT);
                if (is_array($txtRecords)) {
                    foreach ($txtRecords as $record) {
                        if (($record['txt'] ?? '') === $domain->txt_value) {
                            $txtMatched = true;
                            break;
                        }
                    }
                }
            }

            if ($domain->cname_target) {
                $cnameRecords = @dns_get_record($domain->domain, DNS_CNAME);
                $expectedTarget = rtrim(strtolower($domain->cname_target), '.');
                if (is_array($cnameRecords)) {
                    foreach ($cnameRecords as $record) {
                        $actualTarget = rtrim(strtolower((string) ($record['target'] ?? '')), '.');
                        if ($actualTarget !== '' && $actualTarget === $expectedTarget) {
                            $cnameMatched = true;
                            break;
                        }
                    }
                }
            }
        } catch (Throwable) {
            // DNS lookup failed; fall through to pending message
        }

        if ($txtMatched || $cnameMatched) {
            return [
                'verified' => true,
                'txt_matched' => $txtMatched,
                'cname_matched' => $cnameMatched,
                'reason' => '',
            ];
        }

        $expectedCname = $domain->cname_target ?: 'your routing target';
        $reason = "DNS records not detected yet for {$domain->domain}. Point CNAME to {$expectedCname} or add the TXT verification record, then retry.";

        return [
            'verified' => false,
            'txt_matched' => false,
            'cname_matched' => false,
            'reason' => $reason,
        ];
    }

    private function extractCloudflareError(mixed $json, int $httpStatus): string
    {
        if (is_array($json) && ! empty($json['errors'][0]['message'])) {
            return (string) $json['errors'][0]['message'];
        }

        return "HTTP {$httpStatus}";
    }
}
