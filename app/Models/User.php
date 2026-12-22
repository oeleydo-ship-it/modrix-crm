<?php

namespace App\Models;

use App\Notifications\PasswordChangedNotification;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

#[Fillable([
    'name',
    'email',
    'password',
    'two_factor_secret',
    'two_factor_recovery_codes',
    'two_factor_confirmed_at',
    'avatar_color',
    'avatar_path',
    'title',
    'timezone',
    'notification_prefs',
    'is_superadmin',
    'status',
    'suspended_at',
    'last_login_at',
])]
#[Hidden(['password', 'remember_token', 'two_factor_secret', 'two_factor_recovery_codes'])]
class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /** @var list<string> */
    protected $appends = ['avatar_url'];

    public function getAvatarUrlAttribute(): ?string
    {
        return $this->resolvedAvatarUrl();
    }

    public function resolvedAvatarUrl(): ?string
    {
        $path = $this->avatar_path;
        if (! is_string($path) || trim($path) === '') {
            return null;
        }

        $trimmed = trim($path);
        if (str_starts_with($trimmed, 'http://') || str_starts_with($trimmed, 'https://') || str_starts_with($trimmed, '/')) {
            return $trimmed;
        }

        return '/storage/'.ltrim($trimmed, '/');
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'two_factor_confirmed_at' => 'datetime',
            'notification_prefs' => 'array',
            'is_superadmin' => 'boolean',
            'suspended_at' => 'datetime',
            'last_login_at' => 'datetime',
        ];
    }

    public function isSuperAdmin(): bool
    {
        return (bool) $this->is_superadmin;
    }

    /**
     * Find an account by email, ignoring letter case.
     */
    public static function findByEmail(string $email): ?self
    {
        $email = trim($email);

        return self::query()->where('email', $email)->first()
            ?? self::query()->whereRaw('LOWER(email) = ?', [mb_strtolower($email)])->orderBy('id')->first();
    }

    /**
     * "Unique" that also catches the same address in another letter case.
     */
    public static function uniqueEmailRule(?int $ignoreId = null): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId): void {
            $taken = is_string($value) && self::query()
                ->whereRaw('LOWER(email) = ?', [mb_strtolower(trim($value))])
                ->when($ignoreId, fn ($query) => $query->whereKeyNot($ignoreId))
                ->exists();

            if ($taken) {
                $fail('validation.unique')->translate();
            }
        };
    }

    public function hasTwoFactorEnabled(): bool
    {
        return $this->two_factor_confirmed_at !== null && ! empty($this->two_factor_secret);
    }

    /**
     * Spend a recovery code. The row lock stops one code being used twice at once.
     */
    public function useRecoveryCode(string $input): bool
    {
        $normalize = fn (string $code): string => (string) preg_replace('/[^A-Z0-9]/', '', strtoupper($code));
        $input = $normalize($input);

        if ($input === '') {
            return false;
        }

        return DB::transaction(function () use ($input, $normalize): bool {
            $user = self::query()->lockForUpdate()->find($this->id);
            if (! $user || empty($user->two_factor_recovery_codes)) {
                return false;
            }

            $codes = json_decode(Crypt::decryptString((string) $user->two_factor_recovery_codes), true);
            $remaining = array_values(array_filter(
                is_array($codes) ? $codes : [],
                fn ($code): bool => ! hash_equals($normalize((string) $code), $input),
            ));

            if (! is_array($codes) || count($remaining) === count($codes)) {
                return false;
            }

            $user->update(['two_factor_recovery_codes' => Crypt::encryptString((string) json_encode($remaining))]);

            return true;
        });
    }

    /**
     * Tell the owner after the response is sent; a mail failure must not
     * undo the password change.
     */
    public function sendPasswordChangedNotification(): void
    {
        defer(function (): void {
            try {
                PlatformSetting::applyRuntimeConfig();
                Mail::purge('smtp');
                $this->notify(new PasswordChangedNotification);
            } catch (\Throwable $e) {
                report($e);
            }
        });
    }

    public function isSuspended(): bool
    {
        return ($this->status ?? 'active') === 'suspended';
    }

    /**
     * @return array<string, bool>
     */
    public static function defaultNotificationPrefs(): array
    {
        return [
            'task_assigned' => true,
            'task_mentioned' => true,
            'deal_won' => true,
            'ticket_assigned' => true,
            'event_reminder' => true,
            'weekly_summary' => false,
        ];
    }

    /**
     * @return array<string, bool>
     */
    public function resolvedNotificationPrefs(): array
    {
        $defaults = self::defaultNotificationPrefs();
        $saved = is_array($this->notification_prefs) ? $this->notification_prefs : [];
        $resolved = [];

        foreach ($defaults as $key => $default) {
            $resolved[$key] = array_key_exists($key, $saved) ? (bool) $saved[$key] : $default;
        }

        return $resolved;
    }

    public function sendPasswordResetNotification($token): void
    {
        PlatformSetting::applyRuntimeConfig();
        Mail::purge('smtp');

        parent::sendPasswordResetNotification($token);
    }

    public function sendEmailVerificationNotification(): void
    {
        PlatformSetting::applyRuntimeConfig();
        Mail::purge('smtp');

        parent::sendEmailVerificationNotification();
    }

    public function organizations(): BelongsToMany
    {
        return $this->belongsToMany(Organization::class, 'organization_user', 'user_id', 'org_id')
            ->withPivot(['role', 'custom_role_id', 'custom_permissions'])
            ->withTimestamps();
    }

    public function contacts(): HasMany
    {
        return $this->hasMany(Contact::class, 'owner_id');
    }

    public function deals(): HasMany
    {
        return $this->hasMany(Deal::class, 'owner_id');
    }

    public function projects(): HasMany
    {
        return $this->hasMany(Project::class, 'owner_id');
    }

    public function assignedTasks(): HasMany
    {
        return $this->hasMany(Task::class, 'assignee_id');
    }

    public function taskComments(): HasMany
    {
        return $this->hasMany(TaskComment::class, 'author_id');
    }

    public function timeEntries(): HasMany
    {
        return $this->hasMany(TimeEntry::class, 'user_id');
    }

    public function activities(): HasMany
    {
        return $this->hasMany(Activity::class, 'actor_id');
    }

    public function aiConversations(): HasMany
    {
        return $this->hasMany(AiConversation::class, 'user_id');
    }
}
