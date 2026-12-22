<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * The one password policy, used everywhere a password is chosen.
 * Keep resources/js/Components/Auth/PasswordChecklist.tsx in step with it.
 */
class StrongPassword implements ValidationRule
{
    public const MIN_LENGTH = 10;

    /** bcrypt ignores everything after 72 bytes. */
    private const MAX_BYTES = 72;

    private const COMMON = [
        'password', 'passwort', 'passw', 'pass', 'qwerty', 'qwertyuiop', 'qwertz', 'azerty', 'asdfghjkl',
        'letmein', 'welcome', 'admin', 'administrator', 'superadmin', 'iloveyou', 'changeme', 'abc', 'abcd',
        'abcde', 'abcdef', 'abcdefg', 'monkey', 'dragon', 'football', 'baseball', 'sunshine', 'princess',
        'superman', 'batman', 'login', 'master', 'secret', 'test', 'testing', 'user', 'guest', 'default',
        'trustno', 'trustnoi', 'modrix', 'modrixcrm', 'mypassword', 'passwordpassword',
    ];

    public function __construct(private readonly mixed $email = null) {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value)) {
            $fail('Enter a valid password.');

            return;
        }

        if (mb_strlen($value) < self::MIN_LENGTH) {
            $fail('Use at least '.self::MIN_LENGTH.' characters.');

            return;
        }

        if (strlen($value) > self::MAX_BYTES) {
            $fail('Use at most '.self::MAX_BYTES.' characters.');

            return;
        }

        if (! preg_match('/\pL/u', $value) || ! preg_match('/\pN/u', $value)) {
            $fail('Use at least one letter and one number.');

            return;
        }

        if ($this->isEasyToGuess($value)) {
            $fail('This password is too easy to guess. Choose a different one.');

            return;
        }

        if ($this->containsEmailName($value)) {
            $fail('Do not use your email address in your password.');
        }
    }

    private function isEasyToGuess(string $value): bool
    {
        $lower = mb_strtolower($value);

        if (count(array_unique(mb_str_split($lower))) < 5) {
            return true;
        }

        // "P@ssw0rd2024!" and "password123" are both just "password".
        $base = (string) preg_replace('/^[^a-z@$]+|[^a-z]+$/', '', $lower);
        $base = strtr($base, ['@' => 'a', '4' => 'a', '0' => 'o', '1' => 'i', '3' => 'e', '$' => 's', '5' => 's']);
        $base = (string) preg_replace('/[^a-z]/', '', $base);

        return in_array($base, self::COMMON, true);
    }

    private function containsEmailName(string $value): bool
    {
        if (! is_string($this->email)) {
            return false;
        }

        $name = mb_strtolower(trim(explode('@', $this->email)[0]));

        return mb_strlen($name) >= 4 && str_contains(mb_strtolower($value), $name);
    }
}
