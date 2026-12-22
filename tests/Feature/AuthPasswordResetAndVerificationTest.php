<?php

namespace Tests\Feature;

use App\Models\PlatformSetting;
use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

class AuthPasswordResetAndVerificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_forgot_password_applies_superadmin_smtp_and_sends_reset_link(): void
    {
        Notification::fake();

        PlatformSetting::setGroup(PlatformSetting::GROUP_SMTP, [
            'mailer' => 'smtp',
            'host' => 'smtp.superadmin-test.io',
            'port' => '465',
            'encryption' => 'ssl',
            'username' => 'mailer@superadmin-test.io',
            'password' => 'super-secret-smtp',
            'from_address' => 'noreply@superadmin-test.io',
            'from_name' => 'Modrix Mailer',
        ]);

        $user = User::factory()->create([
            'email' => 'member@example.com',
        ]);

        $response = $this->post('/forgot-password', [
            'email' => 'member@example.com',
        ]);

        $response->assertSessionHas('status');
        $this->assertSame('smtp.superadmin-test.io', config('mail.mailers.smtp.host'));
        $this->assertSame(465, config('mail.mailers.smtp.port'));
        $this->assertSame('smtps', config('mail.mailers.smtp.scheme'));
        $this->assertSame('mailer@superadmin-test.io', config('mail.mailers.smtp.username'));
        $this->assertSame('noreply@superadmin-test.io', config('mail.from.address'));
        $this->assertSame('Modrix Mailer', config('mail.from.name'));

        Notification::assertSentTo($user, ResetPassword::class);
    }

    public function test_user_can_reset_password_with_valid_token(): void
    {
        $user = User::factory()->create([
            'email' => 'reset@example.com',
            'password' => Hash::make('old-password'),
        ]);

        $token = Password::broker()->createToken($user);

        $response = $this->post('/reset-password', [
            'token' => $token,
            'email' => 'reset@example.com',
            'password' => 'new-secure-password-1',
            'password_confirmation' => 'new-secure-password-1',
        ]);

        $response->assertRedirect('/login');
        $this->assertTrue(Hash::check('new-secure-password-1', $user->fresh()->password));
    }

    public function test_registration_sends_verification_email_and_redirects_to_verify_notice(): void
    {
        Notification::fake();

        $response = $this->post('/register', [
            'name' => 'Taylor Reed',
            'email' => 'taylor@example.com',
            'organization_name' => 'Reed Studio',
            'password' => 'river-stone-42',
            'password_confirmation' => 'river-stone-42',
        ]);

        $response->assertRedirect('/verify-email');

        $user = User::where('email', 'taylor@example.com')->firstOrFail();
        $this->assertNull($user->email_verified_at);
        Notification::assertSentTo($user, VerifyEmail::class);

        // Unverified user is redirected to verification notice when accessing dashboard
        $this->actingAs($user)->get('/')->assertRedirect('/verify-email');

        // Signed verification link marks user as verified
        $verificationUrl = URL::temporarySignedRoute(
            'verification.verify',
            now()->addMinutes(30),
            [
                'id' => $user->id,
                'hash' => sha1($user->getEmailForVerification()),
            ]
        );

        $verifyResponse = $this->actingAs($user)->get($verificationUrl);
        $verifyResponse->assertRedirect('/onboarding');
        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_disabling_email_verification_in_superadmin_skips_verification_gate(): void
    {
        Notification::fake();

        PlatformSetting::setGroup(PlatformSetting::GROUP_GENERAL, [
            'require_email_verification' => false,
        ]);

        $response = $this->post('/register', [
            'name' => 'Sam Carter',
            'email' => 'sam@example.com',
            'organization_name' => 'Carter Labs',
            'password' => 'river-stone-42',
            'password_confirmation' => 'river-stone-42',
        ]);

        $response->assertRedirect('/onboarding');

        $user = User::where('email', 'sam@example.com')->firstOrFail();
        $this->assertNotNull($user->email_verified_at);
        Notification::assertNothingSent();

        // Unverified user created directly can also access dashboard when verification is disabled
        $unverified = User::factory()->unverified()->create();
        $user->organizations()->firstOrFail()->users()->attach($unverified->id, ['role' => 'member']);
        $this->flushSession();
        $this->actingAs($unverified)->get('/')->assertStatus(200);
    }
}
