<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Organization;
use App\Models\PlatformSetting;
use App\Models\User;
use App\Notifications\PasswordChangedNotification;
use App\Rules\StrongPassword;
use App\Services\TotpService;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Validator;
use Tests\TestCase;

class AuthHardeningTest extends TestCase
{
    use RefreshDatabase;

    private const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        // Without a super admin every visitor is sent to first-time registration.
        User::factory()->create(['is_superadmin' => true]);
    }

    private function twoFactorUser(array $attributes = []): User
    {
        return User::factory()->create($attributes + [
            'email' => 'two@example.com',
            'two_factor_secret' => Crypt::encryptString(self::SECRET),
            'two_factor_confirmed_at' => now(),
            'two_factor_recovery_codes' => Crypt::encryptString(json_encode(['ABCD-EFGH', 'JKLM-NPQR'])),
        ]);
    }

    private function currentCode(): string
    {
        $totp = new TotpService;
        $decode = new \ReflectionMethod($totp, 'base32Decode');
        $hotp = new \ReflectionMethod($totp, 'hotp');

        return $hotp->invoke($totp, $decode->invoke($totp, self::SECRET), intdiv(time(), 30));
    }

    private function signIn(string $email, string $password = 'password')
    {
        return $this->post('/login', ['email' => $email, 'password' => $password]);
    }

    private function errorFor(string $field): string
    {
        // The session is stored as JSON, so the error bag reads back as an array.
        $errors = session('errors');

        return is_array($errors)
            ? (string) data_get($errors, "default.messages.{$field}.0", '')
            : (string) $errors?->first($field);
    }

    private function registration(array $overrides = []): array
    {
        return $overrides + [
            'name' => 'New Person',
            'email' => 'new@example.com',
            'organization_name' => 'New Co',
            'password' => 'river-stone-42',
            'password_confirmation' => 'river-stone-42',
        ];
    }

    public function test_login_locks_after_five_wrong_passwords_even_for_the_right_one(): void
    {
        User::factory()->create(['email' => 'lock@example.com']);

        for ($i = 0; $i < 5; $i++) {
            $this->signIn('lock@example.com', 'wrong')->assertSessionHasErrors(['email' => __('auth.failed')]);
        }

        $this->signIn('LOCK@example.com');
        $this->assertStringContainsString('Too many attempts', $this->errorFor('email'));
        $this->assertGuest();

        $this->travel(61)->seconds();
        $this->signIn('lock@example.com')->assertRedirect('/');
        $this->assertAuthenticated();
    }

    public function test_login_ignores_email_case_and_records_the_sign_in(): void
    {
        $user = User::factory()->create(['email' => 'Mixed@Example.com']);
        $org = Organization::create(['name' => 'Org', 'slug' => 'org', 'settings' => ['onboarding_completed' => true]]);
        $org->users()->attach($user->id, ['role' => 'owner']);

        $this->signIn('mixed@example.com')->assertRedirect('/');

        $this->assertAuthenticatedAs($user);
        $this->assertNotNull($user->fresh()->last_login_at);
        $this->assertTrue(AuditLog::withoutGlobalScopes()
            ->where('action', 'user.signed_in')->where('org_id', $org->id)->where('actor_id', $user->id)->exists());
    }

    public function test_suspended_user_cannot_sign_in(): void
    {
        User::factory()->create(['email' => 'gone@example.com', 'status' => 'suspended']);

        // The reason is only shown to someone who knows the password.
        $this->signIn('gone@example.com', 'wrong')->assertSessionHasErrors(['email' => __('auth.failed')]);
        $this->signIn('gone@example.com');
        $this->assertStringContainsString('suspended', $this->errorFor('email'));
        $this->assertGuest();
    }

    public function test_two_factor_code_signs_in_once_and_cannot_be_replayed(): void
    {
        $user = $this->twoFactorUser();
        $code = $this->currentCode();

        $this->signIn('two@example.com')->assertRedirect('/two-factor-challenge');
        $this->assertGuest();
        $this->post('/two-factor-challenge', ['code' => $code])->assertRedirect('/');
        $this->assertAuthenticatedAs($user);

        $this->post('/logout');
        $this->signIn('two@example.com');
        $this->post('/two-factor-challenge', ['code' => $code])->assertSessionHasErrors('code');
        $this->assertGuest();
    }

    public function test_recovery_code_works_once(): void
    {
        $user = $this->twoFactorUser();

        $this->signIn('two@example.com');
        $this->post('/two-factor-challenge', ['recovery_code' => 'abcd efgh'])->assertRedirect('/');
        $this->assertAuthenticatedAs($user);

        $this->post('/logout');
        $this->signIn('two@example.com');
        $this->post('/two-factor-challenge', ['recovery_code' => 'ABCD-EFGH'])->assertSessionHasErrors('recovery_code');
        $this->assertGuest();
    }

    public function test_two_factor_guesses_are_limited_per_account_across_ip_addresses(): void
    {
        $this->twoFactorUser();
        $this->signIn('two@example.com');

        for ($i = 1; $i <= 8; $i++) {
            $this->withServerVariables(['REMOTE_ADDR' => "10.0.0.{$i}"])
                ->post('/two-factor-challenge', ['code' => 'abcdef'])->assertSessionHasErrors('code');
        }

        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.99'])
            ->post('/two-factor-challenge', ['code' => $this->currentCode()]);
        $this->assertStringContainsString('Too many attempts', $this->errorFor('code'));
        $this->assertGuest();
    }

    public function test_two_factor_step_expires(): void
    {
        $this->twoFactorUser();
        $this->signIn('two@example.com');

        $this->travel(11)->minutes();
        $this->post('/two-factor-challenge', ['recovery_code' => 'ABCD-EFGH'])->assertRedirect('/login');
        $this->assertGuest();
    }

    public function test_enabled_two_factor_cannot_be_replaced_without_the_password(): void
    {
        $user = $this->twoFactorUser();
        $org = Organization::create(['name' => 'Org', 'slug' => 'org', 'settings' => ['onboarding_completed' => true]]);
        $org->users()->attach($user->id, ['role' => 'owner']);

        $this->actingAs($user)->postJson('/settings/security/2fa/prepare')->assertStatus(422);
        $this->assertTrue($user->fresh()->hasTwoFactorEnabled());
    }

    public function test_registration_switch_is_enforced(): void
    {
        PlatformSetting::setGroup(PlatformSetting::GROUP_GENERAL, ['allow_registration' => false]);

        $this->get('/register')->assertRedirect('/login')->assertSessionHas('error');
        $this->post('/register', $this->registration())->assertRedirect('/login');
        $this->assertDatabaseMissing('users', ['email' => 'new@example.com']);
        $this->get('/login')->assertInertia(fn ($page) => $page->where('registrationEnabled', false));
    }

    public function test_first_account_can_register_even_when_registration_is_off(): void
    {
        User::query()->delete();
        PlatformSetting::setGroup(PlatformSetting::GROUP_GENERAL, ['allow_registration' => false]);

        $this->post('/register', $this->registration());
        $this->assertTrue(User::where('email', 'new@example.com')->firstOrFail()->isSuperAdmin());
    }

    public function test_registration_normalises_email_and_refuses_case_variants(): void
    {
        $this->post('/register', $this->registration(['email' => 'New@Example.com']));
        $this->assertDatabaseHas('users', ['email' => 'new@example.com']);
        $this->post('/logout');

        $this->post('/register', $this->registration(['email' => 'NEW@example.com']))->assertSessionHasErrors('email');
    }

    public function test_password_policy(): void
    {
        $passes = fn (string $password): bool => Validator::make(
            ['password' => $password],
            ['password' => [new StrongPassword('jordan@example.com')]],
        )->passes();

        foreach (['short1', 'onlyletterslong', '12345678901', 'password123', 'P@ssw0rd2024!', 'aaaa1111aaaa',
            'jordan-likes-7', str_repeat('abcdefg1', 10)] as $weak) {
            $this->assertFalse($passes($weak), "Expected [{$weak}] to be refused.");
        }

        foreach (['river-stone-42', 'SecurePass123!', 'горный-ручей-7'] as $strong) {
            $this->assertTrue($passes($strong), "Expected [{$strong}] to be accepted.");
        }
    }

    public function test_forgot_password_gives_the_same_answer_for_unknown_addresses(): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'known@example.com']);

        $this->post('/forgot-password', ['email' => 'known@example.com'])->assertSessionHasNoErrors();
        $known = session('status');
        $this->post('/forgot-password', ['email' => 'nobody@example.com'])->assertSessionHasNoErrors();

        $this->assertNotEmpty($known);
        $this->assertSame($known, session('status'));
        Notification::assertSentTo($user, ResetPassword::class);
        Notification::assertCount(1);
    }

    public function test_reset_link_ignores_a_forged_host(): void
    {
        config(['app.url' => 'https://crm.example.com']);
        Notification::fake();
        $user = User::factory()->create(['email' => 'known@example.com']);

        $this->post('http://evil.test/forgot-password', ['email' => 'known@example.com']);

        Notification::assertSentTo($user, ResetPassword::class, function (ResetPassword $mail) use ($user): bool {
            return str_starts_with($mail->toMail($user)->actionUrl, 'https://crm.example.com/reset-password/');
        });
    }

    public function test_reset_does_not_reveal_whether_the_account_exists(): void
    {
        User::factory()->create(['email' => 'known@example.com']);
        $messages = [];

        foreach (['known@example.com', 'nobody@example.com'] as $email) {
            $this->post('/reset-password', [
                'token' => 'bogus',
                'email' => $email,
                'password' => 'river-stone-42',
                'password_confirmation' => 'river-stone-42',
            ]);
            $messages[] = $this->errorFor('email');
        }

        $this->assertNotEmpty($messages[0]);
        $this->assertSame($messages[0], $messages[1]);
    }

    public function test_password_reset_signs_out_other_sessions_and_notifies_the_owner(): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'known@example.com']);
        $token = Password::broker()->createToken($user);

        $this->signIn('known@example.com');
        $this->get('/verify-email');
        $this->assertAuthenticated();
        $otherDevice = session()->all();

        $this->post('/logout');
        $this->post('/reset-password', [
            'token' => $token,
            'email' => 'known@example.com',
            'password' => 'river-stone-42',
            'password_confirmation' => 'river-stone-42',
        ])->assertRedirect('/login');

        $this->assertTrue(Hash::check('river-stone-42', $user->fresh()->password));
        Notification::assertSentTo($user, PasswordChangedNotification::class);

        // Bring back the session that was open before the reset.
        $this->app['auth']->forgetGuards();
        $this->withSession($otherDevice)->get('/verify-email')->assertRedirect('/login');
        $this->assertGuest();
    }

    public function test_auth_pages_cannot_be_framed_or_cached(): void
    {
        foreach (['/login', '/register', '/forgot-password', '/reset-password/abc'] as $url) {
            $response = $this->get($url)->assertOk()
                ->assertHeader('X-Frame-Options', 'DENY')
                ->assertHeader('Referrer-Policy', 'same-origin');
            $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        }
    }

    public function test_session_cookie_is_secure_over_https_only(): void
    {
        $isSecure = fn (string $url): bool => collect($this->get($url)->headers->getCookies())
            ->first(fn ($cookie) => $cookie->getName() === config('session.cookie'))->isSecure();

        $this->assertFalse($isSecure('http://localhost/login'));
        $this->assertTrue($isSecure('https://localhost/login'));
    }

    public function test_client_portal_login_is_limited(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->post('/portal/login', ['email' => 'client@example.com', 'password' => 'wrong']);
        }

        $this->post('/portal/login', ['email' => 'client@example.com', 'password' => 'wrong']);
        $this->assertStringContainsString('Too many attempts', $this->errorFor('email'));
    }

    private function socialSignIn(string $provider, array $profile, string $tenant = 'common')
    {
        PlatformSetting::setGroup(PlatformSetting::GROUP_OAUTH, [
            "{$provider}_enabled" => true,
            "{$provider}_login_enabled" => true,
            "{$provider}_client_id" => 'id',
            "{$provider}_client_secret" => 'secret',
        ] + ($provider === 'outlook' ? ['outlook_tenant_id' => $tenant] : []));

        Http::fake([
            '*token' => Http::response(['access_token' => 'token']),
            '*' => Http::response($profile),
        ]);

        return $this->withSession(['social_oauth_state' => ['state' => 'abc', 'provider' => $provider]])
            ->get("/auth/oauth/{$provider}/callback?code=x&state=abc");
    }

    public function test_social_sign_in_still_asks_for_two_factor(): void
    {
        $this->twoFactorUser();

        $this->socialSignIn('google', ['email' => 'two@example.com', 'verified_email' => true])
            ->assertRedirect('/two-factor-challenge');
        $this->assertGuest();
    }

    public function test_google_sign_in_needs_a_verified_email(): void
    {
        User::factory()->create(['email' => 'known@example.com']);

        $this->socialSignIn('google', ['email' => 'known@example.com', 'verified_email' => false])->assertRedirect('/login');
        $this->assertGuest();
    }

    public function test_microsoft_sign_in_ignores_a_mail_address_from_another_domain(): void
    {
        User::factory()->create(['email' => 'victim@example.com']);

        $this->socialSignIn('outlook', [
            'mail' => 'victim@example.com',
            'userPrincipalName' => 'attacker@evil.onmicrosoft.com',
        ])->assertRedirect('/login');
        $this->assertGuest();
    }

    public function test_microsoft_sign_in_trusts_mail_from_the_configured_tenant(): void
    {
        $user = User::factory()->create(['email' => 'staff@example.com']);

        $this->socialSignIn('outlook', [
            'mail' => 'staff@example.com',
            'userPrincipalName' => 'staff@example.onmicrosoft.com',
        ], '11111111-2222-3333-4444-555555555555');
        $this->assertAuthenticatedAs($user);
    }
}
