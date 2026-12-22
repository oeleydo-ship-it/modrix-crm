<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;

/**
 * Attempt limits for the sign-in, sign-up and password reset forms. The error
 * is returned as a form error, so the page can say how long to wait.
 */
class AuthThrottle
{
    /**
     * Count one attempt and stop the request once the limit is passed.
     */
    public static function attempt(string $key, int $max, int $seconds, string $field = 'email'): void
    {
        if (RateLimiter::hit($key, $seconds) <= $max) {
            return;
        }

        Log::warning('Authentication attempt limit reached.', [
            'limit' => explode(':', $key)[0],
            'ip' => request()->ip(),
        ]);

        throw ValidationException::withMessages([
            $field => self::message(max(1, RateLimiter::availableIn($key))),
        ]);
    }

    public static function clear(string $key): void
    {
        RateLimiter::clear($key);
    }

    public static function emailKey(string $action, string $email): string
    {
        return $action.':email:'.hash('sha256', mb_strtolower(trim($email)));
    }

    public static function emailAndIpKey(string $action, string $email, Request $request): string
    {
        return self::emailKey($action, $email).':'.self::network($request);
    }

    public static function ipKey(string $action, Request $request): string
    {
        return $action.':ip:'.self::network($request);
    }

    /**
     * One IPv6 customer usually holds a whole /64, so count that as one visitor.
     */
    private static function network(Request $request): string
    {
        $ip = (string) $request->ip();

        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6)) {
            return bin2hex(substr((string) inet_pton($ip), 0, 8));
        }

        return $ip;
    }

    private static function message(int $seconds): string
    {
        if ($seconds < 60) {
            return "Too many attempts. Try again in {$seconds} ".($seconds === 1 ? 'second.' : 'seconds.');
        }

        $minutes = (int) ceil($seconds / 60);

        return "Too many attempts. Try again in {$minutes} ".($minutes === 1 ? 'minute.' : 'minutes.');
    }
}
