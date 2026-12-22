<?php

namespace App\Http\Controllers;

use App\Models\ApiKey;
use App\Models\AuditLog;
use App\Models\Automation;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\PlatformSetting;
use App\Models\Project;
use App\Models\Ticket;
use App\Models\User;
use App\Models\Webhook;
use App\Models\WorkspaceDomain;
use App\Models\WorkspacePaymentGateway;
use App\Rules\StrongPassword;
use App\Services\AiService;
use App\Services\AuditService;
use App\Services\CloudflareService;
use App\Services\WorkspacePaymentGatewayService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class SettingsController extends Controller
{
    public function index(Request $request, CloudflareService $cloudflare, AiService $ai): Response
    {
        $org = TenantContext::organization();

        $members = $org->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color', 'users.avatar_path', 'users.title']);

        $apiKeys = ApiKey::query()->latest('id')->get();
        $webhooks = Webhook::query()->latest('id')->get();
        $auditLogs = AuditLog::query()
            ->with('actor:id,name,email,avatar_color,avatar_path')
            ->latest('id')
            ->limit(100)
            ->get();

        $plans = array_values(array_map(
            static fn (array $plan): array => [
                'id' => $plan['id'],
                'key' => $plan['key'],
                'name' => $plan['name'],
                'tagline' => $plan['tagline'],
                'description' => $plan['tagline'],
                'price' => $plan['price_monthly'],
                'price_monthly' => $plan['price_monthly'],
                'price_yearly' => $plan['price_yearly'],
                'seats_limit' => $plan['seats_limit'],
                'ai_credits_limit' => $plan['ai_credits_limit'],
                'badge' => $plan['badge'],
                'highlighted' => $plan['highlighted'],
                'is_active' => $plan['is_active'],
                'features' => $plan['features'],
            ],
            PlatformSetting::plansConfig()
        ));

        $usage = [
            'membersCount' => $members->count(),
            'contactsCount' => Contact::query()->count(),
            'dealsCount' => Deal::query()->count(),
            'projectsCount' => Project::query()->count(),
            'ticketsCount' => Ticket::query()->count(),
            'automationsCount' => Automation::query()->count(),
        ];

        $cfConfig = $cloudflare->config();
        $workspaceDomains = WorkspaceDomain::forOrg($org->id)
            ->orderByDesc('is_primary')
            ->latest('id')
            ->get();

        $paymentGateways = WorkspacePaymentGateway::query()
            ->where('org_id', $org->id)
            ->orderByDesc('is_default')
            ->orderBy('id')
            ->get()
            ->map(fn (WorkspacePaymentGateway $gw) => $gw->toMaskedArray())
            ->values();

        return Inertia::render('Settings/Index', [
            'org' => $org,
            'orgSettings' => $org->resolvedSettings(),
            'notificationPrefs' => $request->user()->resolvedNotificationPrefs(),
            'usage' => $usage,
            'members' => $members,
            'apiKeys' => $apiKeys,
            'webhooks' => $webhooks,
            'auditLogs' => $auditLogs,
            'plans' => $plans,
            'billingCurrency' => strtoupper((string) (PlatformSetting::getValue('payment.currency', 'USD') ?: 'USD')),
            'workspaceDomains' => $workspaceDomains,
            'domainConfig' => [
                'base_domain' => $cfConfig['base_domain'],
                'cname_target' => $cfConfig['cname_target'],
                'cloudflare_enabled' => $cfConfig['enabled'],
                'cloudflare_mode' => $cfConfig['mode'],
            ],
            'paymentGateways' => $paymentGateways,
            'paymentProviderCatalog' => WorkspacePaymentGatewayService::providerCatalog(),
            'planSupportEmail' => (string) (PlatformSetting::getValue('general.support_email') ?: ''),
            'aiConnection' => $ai->workspaceConnectionView($org),
            'twoFactor' => [
                'enabled' => $request->user()?->two_factor_confirmed_at !== null,
                'confirmed_at' => $request->user()?->two_factor_confirmed_at?->toIso8601String(),
            ],
        ]);
    }

    public function updateOrganization(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'plan' => ['nullable', 'in:free,pro,enterprise'],
        ]);

        $org = TenantContext::organization();

        if (! empty($validated['plan']) && $validated['plan'] !== $org->plan) {
            // Plans are sold by the platform: only a Super Admin may change them, so
            // a workspace cannot upgrade itself without paying.
            if (! $request->user()?->is_superadmin) {
                abort(403, 'Contact the platform administrator to change your plan.');
            }

            $limits = $org->planLimits($validated['plan']);
            $org->plan = $validated['plan'];
            $org->seats_limit = $limits['seats'];
            $org->ai_credits_limit = $limits['ai_credits'];
        }

        $org->name = $validated['name'];
        $org->save();

        $audit->record('organization.updated', 'organization', $org->id, [
            'name' => $org->name,
            'plan' => $org->plan,
        ]);

        return redirect()->back()->with('success', 'Organization settings updated.');
    }

    public function inviteMember(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['nullable', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255'],
            'role' => ['required', 'in:viewer,member,admin,owner'],
            'title' => ['nullable', 'string', 'max:255'],
            'password' => ['nullable', 'string', new StrongPassword($request->input('email'))],
        ]);

        if ($validated['role'] === 'owner' && TenantContext::role() !== 'owner') {
            abort(403, 'Only organization owners can invite another owner.');
        }

        $org = TenantContext::organization();

        $existingUser = User::findByEmail($validated['email']);
        if ($existingUser && $org->users()->where('users.id', $existingUser->id)->exists()) {
            return redirect()->back()
                ->withErrors(['email' => 'This user is already a member of the organization.'])
                ->with('error', 'This user is already a member of the organization.');
        }

        if (! $org->hasAvailableSeat()) {
            return redirect()->back()
                ->withErrors(['email' => 'Seat limit reached for your current plan.'])
                ->with('error', 'Seat limit reached for your current plan. Upgrade to add more members.');
        }

        if (! $existingUser) {
            $palette = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9'];
            $hasCustomPassword = ! empty($validated['password']);
            $existingUser = User::create([
                'name' => ($validated['name'] ?? null) ?: Str::before($validated['email'], '@'),
                'email' => strtolower(trim($validated['email'])),
                'password' => $hasCustomPassword ? $validated['password'] : Str::random(24),
                'avatar_color' => $palette[array_rand($palette)],
                'title' => $validated['title'] ?? null,
                'status' => 'active',
                'email_verified_at' => $hasCustomPassword ? now() : null,
            ]);
        }

        $org->users()->attach($existingUser->id, ['role' => $validated['role']]);

        $audit->record('member.invited', 'user', $existingUser->id, [
            'email' => $existingUser->email,
            'role' => $validated['role'],
        ]);

        return redirect()->back()->with('success', "Added {$existingUser->name} ({$validated['role']}).");
    }

    public function updateMemberRole(Request $request, User $user, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'role' => ['required', 'in:viewer,member,admin,owner'],
        ]);

        $org = TenantContext::organization();
        $member = $org->users()->where('users.id', $user->id)->firstOrFail();
        $currentMemberRole = $member->pivot?->role;

        if (($currentMemberRole === 'owner' || $validated['role'] === 'owner') && TenantContext::role() !== 'owner') {
            abort(403, 'Only organization owners can assign or modify owner roles.');
        }

        if ($currentMemberRole === 'owner' && $validated['role'] !== 'owner') {
            $ownerCount = $org->users()->wherePivot('role', 'owner')->count();
            if ($ownerCount <= 1) {
                return redirect()->back()->with('error', 'Cannot demote the last owner of the organization.');
            }
        }

        $org->users()->updateExistingPivot($user->id, ['role' => $validated['role']]);

        $audit->record('member.role_updated', 'user', $user->id, [
            'email' => $user->email,
            'from' => $currentMemberRole,
            'to' => $validated['role'],
        ]);

        return redirect()->back()->with('success', "Updated {$user->name}'s role to {$validated['role']}.");
    }

    public function removeMember(Request $request, User $user, AuditService $audit): RedirectResponse
    {
        $org = TenantContext::organization();
        $member = $org->users()->where('users.id', $user->id)->firstOrFail();

        if ($member->pivot?->role === 'owner') {
            if (TenantContext::role() !== 'owner') {
                abort(403, 'Only organization owners can remove another owner.');
            }

            $ownerCount = $org->users()->wherePivot('role', 'owner')->count();
            if ($ownerCount <= 1) {
                return redirect()->back()->with('error', 'Cannot remove the last owner of the organization.');
            }
        }

        $org->users()->detach($user->id);

        $audit->record('member.removed', 'user', $user->id, [
            'email' => $user->email,
        ]);

        if ($user->id === $request->user()->id) {
            $request->session()->forget('current_org_id');

            return redirect('/')->with('success', "You left {$org->name}.");
        }

        return redirect()->back()->with('success', "Removed {$user->name} from {$org->name}.");
    }

    public function storeApiKey(Request $request, AuditService $audit): RedirectResponse
    {
        $org = TenantContext::organization();
        if ($org && ! $org->hasPlanFeature('api_keys')) {
            return redirect()->back()->with('error', 'API Keys are not enabled on your current plan. Upgrade your workspace plan in Settings.');
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'scopes' => ['required', 'array', 'min:1'],
            'scopes.*' => [
                'string',
                'in:companies:read,companies:write,contacts:read,contacts:write,deals:read,deals:write,invoices:read,projects:read,tasks:read,tickets:read,tickets:write,*',
            ],
        ]);

        $plainToken = 'mdx_live_'.bin2hex(random_bytes(20));
        $prefix = substr($plainToken, 0, 16);

        $apiKey = ApiKey::create([
            'name' => $validated['name'],
            'key_prefix' => $prefix,
            'key_hash' => hash('sha256', $plainToken),
            'scopes' => array_values(array_unique($validated['scopes'])),
        ]);

        $audit->record('api_key.created', 'api_key', $apiKey->id, [
            'name' => $apiKey->name,
            'scopes' => $apiKey->scopes,
        ]);

        return redirect()->back()
            ->with('success', 'API key created. Copy the secret token now—it will not be shown again.')
            ->with('newApiKey', $plainToken);
    }

    public function destroyApiKey(ApiKey $apiKey, AuditService $audit): RedirectResponse
    {
        $id = $apiKey->id;
        $name = $apiKey->name;

        $apiKey->delete();

        $audit->record('api_key.revoked', 'api_key', $id, [
            'name' => $name,
        ]);

        return redirect()->back()->with('success', "API key \"{$name}\" revoked.");
    }

    public function storeWebhook(Request $request, AuditService $audit): RedirectResponse
    {
        $org = TenantContext::organization();
        if ($org && ! $org->hasPlanFeature('webhooks')) {
            return redirect()->back()->with('error', 'Webhooks are not enabled on your current plan. Upgrade your workspace plan in Settings.');
        }

        $validated = $request->validate([
            'url' => ['required', 'url', 'max:255'],
            'events' => ['required', 'array', 'min:1'],
            'events.*' => ['string', 'max:100'],
            'active' => ['nullable', 'boolean'],
        ]);

        $webhook = Webhook::create([
            'url' => $validated['url'],
            'events' => array_values(array_unique($validated['events'])),
            'active' => $validated['active'] ?? true,
            'secret_prefix' => 'whsec_'.bin2hex(random_bytes(8)),
        ]);

        $audit->record('webhook.created', 'webhook', $webhook->id, [
            'url' => $webhook->url,
            'events' => $webhook->events,
        ]);

        return redirect()->back()->with('success', 'Webhook endpoint added.');
    }

    public function updateWebhook(Request $request, Webhook $webhook, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'url' => ['sometimes', 'required', 'url', 'max:255'],
            'events' => ['sometimes', 'required', 'array', 'min:1'],
            'events.*' => ['string', 'max:100'],
            'active' => ['sometimes', 'boolean'],
        ]);

        $webhook->update($validated);

        $audit->record('webhook.updated', 'webhook', $webhook->id, [
            'url' => $webhook->url,
            'active' => $webhook->active,
        ]);

        return redirect()->back()->with('success', 'Webhook updated.');
    }

    public function destroyWebhook(Webhook $webhook, AuditService $audit): RedirectResponse
    {
        $id = $webhook->id;
        $url = $webhook->url;

        $webhook->delete();

        $audit->record('webhook.deleted', 'webhook', $id, [
            'url' => $url,
        ]);

        return redirect()->back()->with('success', 'Webhook deleted.');
    }

    public function testWebhook(Webhook $webhook, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();
        $payload = [
            'event' => 'webhook.test',
            'org_id' => $orgId,
            'timestamp' => now()->toIso8601String(),
            'data' => [
                'webhook_id' => $webhook->id,
                'message' => 'Test delivery from ModrixCRM',
            ],
        ];

        $jsonBody = json_encode($payload, JSON_THROW_ON_ERROR);
        $signature = hash_hmac('sha256', $jsonBody, (string) $webhook->secret_prefix);

        try {
            $response = Http::timeout(3)
                ->withHeaders([
                    'Content-Type' => 'application/json',
                    'X-Modrix-Event' => 'webhook.test',
                    'X-Modrix-Signature' => 'sha256='.$signature,
                ])
                ->withBody($jsonBody, 'application/json')
                ->post($webhook->url);

            $status = $response->status();
            $audit->record('webhook.tested', 'webhook', $webhook->id, [
                'url' => $webhook->url,
                'status' => $status,
            ]);

            if ($response->successful()) {
                return redirect()->back()->with('success', "Test webhook delivered (HTTP {$status}).");
            }

            return redirect()->back()->with('error', "Test webhook returned HTTP {$status}.");
        } catch (Throwable $e) {
            $audit->record('webhook.tested', 'webhook', $webhook->id, [
                'url' => $webhook->url,
                'error' => $e->getMessage(),
            ]);

            return redirect()->back()->with('error', 'Test webhook could not reach endpoint: '.$e->getMessage());
        }
    }

    public function updateProfile(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'title' => ['nullable', 'string', 'max:255'],
            'avatar_color' => ['required', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'timezone' => ['nullable', 'string', 'timezone:all'],
        ]);

        $user = $request->user();
        $user->update([
            'name' => $validated['name'],
            'title' => $validated['title'] ?? null,
            'avatar_color' => strtoupper($validated['avatar_color']),
            'timezone' => $validated['timezone'] ?? null,
        ]);

        $audit->record('user.profile_updated', 'user', $user->id, [
            'name' => $user->name,
            'timezone' => $user->timezone,
        ]);

        return redirect()->back()->with('success', 'Profile updated.');
    }

    public function uploadAvatar(Request $request, AuditService $audit): RedirectResponse
    {
        $request->validate([
            'avatar' => ['required', 'image', 'mimes:png,jpg,jpeg,webp,gif', 'max:2048'],
        ]);

        $user = $request->user();
        $disk = Storage::disk('public');

        if (is_string($user->avatar_path) && $user->avatar_path !== '' && $disk->exists($user->avatar_path)) {
            $disk->delete($user->avatar_path);
        }

        $file = $request->file('avatar');
        $ext = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: 'png');
        $filename = "user-{$user->id}-".Str::random(8).".{$ext}";
        $storedPath = $disk->putFileAs('avatars', $file, $filename);

        $user->update(['avatar_path' => $storedPath ?: "avatars/{$filename}"]);

        $audit->record('user.avatar_updated', 'user', $user->id, [
            'avatar_path' => $user->avatar_path,
        ]);

        return redirect()->back()->with('success', 'Profile photo updated.');
    }

    public function destroyAvatar(Request $request, AuditService $audit): RedirectResponse
    {
        $user = $request->user();
        $disk = Storage::disk('public');

        if (is_string($user->avatar_path) && $user->avatar_path !== '' && $disk->exists($user->avatar_path)) {
            $disk->delete($user->avatar_path);
        }

        $user->update(['avatar_path' => null]);

        $audit->record('user.avatar_removed', 'user', $user->id);

        return redirect()->back()->with('success', 'Profile photo removed.');
    }

    public function updatePassword(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', 'string', 'confirmed', new StrongPassword($request->user()->email)],
        ]);

        $user = $request->user();
        $user->forceFill([
            'password' => $validated['password'],
            'remember_token' => Str::random(60),
        ])->save();

        $audit->record('user.password_updated', 'user', $user->id);
        $user->sendPasswordChangedNotification();

        return redirect()->back()->with('success', 'Password updated.');
    }

    public function prepareTwoFactor(Request $request, \App\Services\TotpService $totp): JsonResponse
    {
        $user = $request->user();

        // Replacing the secret would switch 2FA off without asking for the password.
        if ($user->hasTwoFactorEnabled()) {
            return response()->json(['message' => 'Disable two-factor authentication before setting it up again.'], 422);
        }

        $secret = $totp->generateSecret();

        $user->update([
            'two_factor_secret' => Crypt::encryptString($secret),
            'two_factor_confirmed_at' => null,
        ]);

        return response()->json([
            'secret' => $secret,
            'otpauth_uri' => $totp->otpauthUri(config('app.name', 'ModrixCRM'), $user->email, $secret),
        ]);
    }

    public function confirmTwoFactor(
        Request $request,
        \App\Services\TotpService $totp,
        AuditService $audit
    ): JsonResponse {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:12'],
        ]);

        $user = $request->user();
        if (empty($user->two_factor_secret)) {
            return response()->json(['message' => 'Generate a 2FA secret first.'], 422);
        }

        $secret = Crypt::decryptString((string) $user->two_factor_secret);
        if (! $totp->verifyCode($secret, $validated['code'])) {
            return response()->json(['message' => 'Invalid 6-digit authenticator code.'], 422);
        }

        $recoveryCodes = $totp->generateRecoveryCodes();
        $user->update([
            'two_factor_confirmed_at' => now(),
            'two_factor_recovery_codes' => Crypt::encryptString(json_encode($recoveryCodes)),
        ]);

        $audit->record('user.two_factor_enabled', 'user', $user->id);

        return response()->json([
            'enabled' => true,
            'confirmed_at' => $user->two_factor_confirmed_at?->toIso8601String(),
            'recovery_codes' => $recoveryCodes,
        ]);
    }

    public function disableTwoFactor(Request $request, AuditService $audit): RedirectResponse
    {
        $request->validate([
            'password' => ['required', 'current_password'],
        ]);

        $user = $request->user();
        $user->update([
            'two_factor_secret' => null,
            'two_factor_recovery_codes' => null,
            'two_factor_confirmed_at' => null,
        ]);

        $audit->record('user.two_factor_disabled', 'user', $user->id);

        return redirect()->back()->with('success', 'Two-factor authentication disabled.');
    }

    public function updateNotifications(Request $request): RedirectResponse
    {
        $keys = array_keys(User::defaultNotificationPrefs());
        $rules = [];
        foreach ($keys as $key) {
            $rules[$key] = ['sometimes', 'boolean'];
        }

        $validated = $request->validate($rules);

        $user = $request->user();
        $prefs = $user->resolvedNotificationPrefs();
        foreach ($keys as $key) {
            if (array_key_exists($key, $validated)) {
                $prefs[$key] = (bool) $validated[$key];
            }
        }

        $user->notification_prefs = $prefs;
        $user->save();

        return redirect()->back()->with('success', 'Notification preferences updated.');
    }

    public function updatePreferences(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'default_currency' => ['required', 'string', 'min:3', 'max:10'],
            'timezone' => ['required', 'string', 'timezone:all'],
            'date_format' => ['required', 'string', 'max:32'],
            'fiscal_year_start' => ['required', 'integer', 'between:1,12'],
            'default_tax_rate' => ['required', 'numeric', 'min:0', 'max:100'],
            'quote_prefix' => ['required', 'string', 'max:16'],
            'invoice_prefix' => ['required', 'string', 'max:16'],
            'invoice_payment_terms' => ['required', 'integer', 'min:0', 'max:365'],
            'company_address' => ['nullable', 'string', 'max:500'],
            'billing_email' => ['nullable', 'email', 'max:255'],
            'legal_name' => ['nullable', 'string', 'max:255'],
            'tagline' => ['nullable', 'string', 'max:255'],
            'industry' => ['nullable', 'string', 'max:120'],
            'business_type' => ['nullable', 'string', 'max:120'],
            'city' => ['nullable', 'string', 'max:120'],
            'state' => ['nullable', 'string', 'max:120'],
            'country' => ['nullable', 'string', 'max:120'],
            'postal_code' => ['nullable', 'string', 'max:40'],
            'business_email' => ['nullable', 'email', 'max:255'],
            'support_email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:60'],
            'mobile' => ['nullable', 'string', 'max:60'],
            'website' => ['nullable', 'string', 'max:255'],
            'tax_id' => ['nullable', 'string', 'max:80'],
            'cr_number' => ['nullable', 'string', 'max:80'],
            'license_number' => ['nullable', 'string', 'max:80'],
            'bank_name' => ['nullable', 'string', 'max:120'],
            'iban' => ['nullable', 'string', 'max:80'],
            'swift_code' => ['nullable', 'string', 'max:40'],
            'ai_auto_score_deals' => ['required', 'boolean'],
            'ai_weekly_digest' => ['required', 'boolean'],
        ]);

        $org = TenantContext::organization();
        $org->settings = array_merge($org->resolvedSettings(), [
            'default_currency' => strtoupper($validated['default_currency']),
            'timezone' => $validated['timezone'],
            'date_format' => $validated['date_format'],
            'fiscal_year_start' => (int) $validated['fiscal_year_start'],
            'default_tax_rate' => (float) $validated['default_tax_rate'],
            'quote_prefix' => $validated['quote_prefix'],
            'invoice_prefix' => $validated['invoice_prefix'],
            'invoice_payment_terms' => (int) $validated['invoice_payment_terms'],
            'company_address' => (string) ($validated['company_address'] ?? ''),
            'billing_email' => (string) ($validated['billing_email'] ?? ''),
            'legal_name' => (string) ($validated['legal_name'] ?? ''),
            'tagline' => (string) ($validated['tagline'] ?? ''),
            'industry' => (string) ($validated['industry'] ?? ''),
            'business_type' => (string) ($validated['business_type'] ?? ''),
            'city' => (string) ($validated['city'] ?? ''),
            'state' => (string) ($validated['state'] ?? ''),
            'country' => (string) ($validated['country'] ?? ''),
            'postal_code' => (string) ($validated['postal_code'] ?? ''),
            'business_email' => (string) ($validated['business_email'] ?? ''),
            'support_email' => (string) ($validated['support_email'] ?? ''),
            'phone' => (string) ($validated['phone'] ?? ''),
            'mobile' => (string) ($validated['mobile'] ?? ''),
            'website' => (string) ($validated['website'] ?? ''),
            'tax_id' => (string) ($validated['tax_id'] ?? ''),
            'cr_number' => (string) ($validated['cr_number'] ?? ''),
            'license_number' => (string) ($validated['license_number'] ?? ''),
            'bank_name' => (string) ($validated['bank_name'] ?? ''),
            'iban' => (string) ($validated['iban'] ?? ''),
            'swift_code' => (string) ($validated['swift_code'] ?? ''),
            'ai_auto_score_deals' => (bool) $validated['ai_auto_score_deals'],
            'ai_weekly_digest' => (bool) $validated['ai_weekly_digest'],
        ]);
        $org->save();

        $audit->record('organization.preferences_updated', 'organization', $org->id, [
            'default_currency' => $org->settings['default_currency'],
            'timezone' => $org->settings['timezone'],
        ]);

        return redirect()->back()->with('success', 'Workspace preferences updated.');
    }

    public function exportAuditCsv(): StreamedResponse
    {
        $org = TenantContext::organization();
        $filename = sprintf('audit-logs-%s-%s.csv', $org->slug, now()->format('Y-m-d'));

        return response()->streamDownload(function (): void {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, ['ID', 'Timestamp', 'Action', 'Resource Type', 'Resource ID', 'Actor Name', 'Actor Email', 'Metadata']);

            AuditLog::query()
                ->with('actor:id,name,email')
                ->latest('id')
                ->chunk(200, function ($logs) use ($handle): void {
                    foreach ($logs as $log) {
                        fputcsv($handle, [
                            $log->id,
                            $log->created_at?->toIso8601String() ?? '',
                            $log->action,
                            $log->resource_type,
                            $log->resource_id ?? '',
                            $log->actor?->name ?? 'System',
                            $log->actor?->email ?? '',
                            $log->metadata ? json_encode($log->metadata) : '',
                        ]);
                    }
                });

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    public function destroyOrganization(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'confirm_name' => ['required', 'string'],
        ]);

        $org = TenantContext::organization();

        if ($validated['confirm_name'] !== $org->name) {
            throw ValidationException::withMessages([
                'confirm_name' => 'Confirmation name must match the organization name exactly.',
            ]);
        }

        if ($request->user()->organizations()->count() <= 1) {
            throw ValidationException::withMessages([
                'confirm_name' => 'You cannot delete your only organization.',
            ]);
        }

        $orgName = $org->name;
        $org->delete();

        TenantContext::clear();
        if ($request->hasSession()) {
            $request->session()->forget('current_org_id');
        }

        return redirect('/')->with('success', "Organization \"{$orgName}\" deleted.");
    }

    public function updateAiConnection(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'mode' => ['required', 'in:superadmin,custom,disabled'],
            'provider' => ['nullable', 'in:claude,openai,deepseek,kimi,gemini'],
            'model' => ['nullable', 'string', 'max:255'],
            'custom_api_key' => ['nullable', 'string', 'max:500'],
            'clear_custom_key' => ['sometimes', 'boolean'],
        ]);

        $mode = $validated['mode'];
        $allowOverride = PlatformSetting::getBool('ai.allow_workspace_override', true);

        if ($mode === 'custom' && ! $allowOverride) {
            throw ValidationException::withMessages([
                'mode' => 'Custom workspace API keys (BYOK) are disabled by the platform SuperAdmin.',
            ]);
        }

        $org = TenantContext::organization();
        $rawSettings = is_array($org->settings) ? $org->settings : [];
        $existingConn = is_array($rawSettings['ai_connection'] ?? null) ? $rawSettings['ai_connection'] : [];

        $encryptedKey = $existingConn['custom_api_key_encrypted'] ?? null;
        if ($request->boolean('clear_custom_key')) {
            $encryptedKey = null;
        } elseif (is_string($validated['custom_api_key'] ?? null)) {
            $trimmed = trim($validated['custom_api_key']);
            if ($trimmed !== '' && ! str_starts_with($trimmed, '••••')) {
                $encryptedKey = Crypt::encryptString($trimmed);
            }
        }

        if ($mode === 'custom' && empty($encryptedKey)) {
            throw ValidationException::withMessages([
                'custom_api_key' => 'An API key is required for Workspace Custom API Key mode.',
            ]);
        }

        $defaultProvider = (string) PlatformSetting::getValue('ai.default_provider', 'openai');
        $provider = $validated['provider'] ?? ($existingConn['provider'] ?? $defaultProvider);
        if (! in_array($provider, PlatformSetting::AI_PROVIDERS, true)) {
            $provider = 'openai';
        }

        $catalog = PlatformSetting::aiProviderCatalog();
        $model = trim((string) ($validated['model'] ?? ''))
            ?: (string) PlatformSetting::getValue("ai.{$provider}_model", $catalog[$provider]['default_model']);

        $org->settings = array_merge($rawSettings, [
            'ai_connection' => [
                'mode' => $mode,
                'provider' => $provider,
                'model' => $model,
                'custom_api_key_encrypted' => $encryptedKey,
                'connected_at' => $mode === 'disabled' ? null : now()->toIso8601String(),
            ],
        ]);
        $org->save();

        $audit->record('organization.ai_connection_updated', 'organization', $org->id, [
            'mode' => $mode,
            'provider' => $provider,
            'model' => $model,
        ]);

        $message = match ($mode) {
            'disabled' => 'Workspace AI connection disconnected.',
            'custom' => "Workspace connected to {$catalog[$provider]['name']} using your custom API key.",
            default => "Workspace connected to SuperAdmin AI API ({$catalog[$provider]['name']}).",
        };

        return redirect()->back()->with('success', $message);
    }

    public function testWorkspaceAiConnection(Request $request, AiService $ai): JsonResponse
    {
        $validated = $request->validate([
            'mode' => ['required', 'in:superadmin,custom,disabled'],
            'provider' => ['nullable', 'in:claude,openai,deepseek,kimi,gemini'],
            'model' => ['nullable', 'string', 'max:255'],
            'custom_api_key' => ['nullable', 'string', 'max:500'],
        ]);

        $mode = $validated['mode'];
        $org = TenantContext::organization();
        $aiConfig = PlatformSetting::aiConfig(false);
        $catalog = PlatformSetting::aiProviderCatalog();

        $provider = $validated['provider'] ?? $aiConfig['default_provider'];
        if (! in_array($provider, PlatformSetting::AI_PROVIDERS, true)) {
            $provider = $aiConfig['default_provider'];
        }

        if ($mode === 'disabled') {
            return response()->json([
                'ok' => false,
                'source' => 'disabled',
                'provider' => 'disabled',
                'model' => '',
                'reply' => null,
                'latency_ms' => 0,
                'error' => 'AI is disconnected for this workspace.',
            ]);
        }

        if ($mode === 'custom') {
            if (! $aiConfig['allow_workspace_override']) {
                return response()->json([
                    'ok' => false,
                    'source' => 'custom',
                    'provider' => $provider,
                    'model' => trim((string) ($validated['model'] ?? '')),
                    'reply' => null,
                    'latency_ms' => 0,
                    'error' => 'Custom workspace API keys are disabled by the platform SuperAdmin.',
                ]);
            }

            $rawSettings = is_array($org->settings) ? $org->settings : [];
            $existingConn = is_array($rawSettings['ai_connection'] ?? null) ? $rawSettings['ai_connection'] : [];

            $apiKey = '';
            $incoming = $validated['custom_api_key'] ?? null;
            if (is_string($incoming) && trim($incoming) !== '' && ! str_starts_with(trim($incoming), '••••')) {
                $apiKey = trim($incoming);
            } elseif (! empty($existingConn['custom_api_key_encrypted'])) {
                try {
                    $apiKey = trim(Crypt::decryptString((string) $existingConn['custom_api_key_encrypted']));
                } catch (Throwable) {
                    $apiKey = '';
                }
            }

            $storedProvider = collect($aiConfig['providers'])->firstWhere('id', $provider);
            $model = trim((string) ($validated['model'] ?? '')) ?: ($storedProvider['model'] ?? $catalog[$provider]['default_model']);
            $baseUrl = (string) ($storedProvider['base_url'] ?? $catalog[$provider]['default_base_url']);

            $result = $ai->testConnection($provider, $apiKey, $model, $baseUrl);
            $result['source'] = 'custom';

            return response()->json($result);
        }

        // mode === 'superadmin'
        if (! $aiConfig['enabled']) {
            return response()->json([
                'ok' => false,
                'source' => 'superadmin',
                'provider' => $provider,
                'model' => trim((string) ($validated['model'] ?? '')),
                'reply' => null,
                'latency_ms' => 0,
                'error' => 'Platform AI is currently disabled in SuperAdmin settings.',
            ]);
        }

        $saProvider = collect($aiConfig['providers'])->firstWhere('id', $provider);
        if (! $saProvider || ! $saProvider['enabled'] || empty($saProvider['api_key'])) {
            return response()->json([
                'ok' => false,
                'source' => 'superadmin',
                'provider' => $provider,
                'model' => trim((string) ($validated['model'] ?? ($saProvider['model'] ?? ''))),
                'reply' => null,
                'latency_ms' => 0,
                'error' => "{$catalog[$provider]['name']} is not enabled or configured in SuperAdmin AI settings.",
            ]);
        }

        $model = trim((string) ($validated['model'] ?? '')) ?: (string) $saProvider['model'];
        $result = $ai->testConnection($provider, (string) $saProvider['api_key'], $model, (string) $saProvider['base_url']);
        $result['source'] = 'superadmin';

        return response()->json($result);
    }
}
