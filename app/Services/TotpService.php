<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;

class TotpService
{
    private const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    public function generateSecret(int $length = 20): string
    {
        $bytes = random_bytes($length);

        return $this->base32Encode($bytes);
    }

    public function otpauthUri(string $issuer, string $email, string $secret): string
    {
        $cleanIssuer = rawurlencode($issuer);
        $cleanLabel = rawurlencode("{$issuer}:{$email}");

        return "otpauth://totp/{$cleanLabel}?secret={$secret}&issuer={$cleanIssuer}&algorithm=SHA1&digits=6&period=30";
    }

    public function verifyCode(string $secret, string $code, int $window = 1): bool
    {
        return $this->matchingTimeSlice($secret, $code, $window) !== null;
    }

    /**
     * Like verifyCode(), but each code works only once per owner, so a code
     * that was seen or intercepted cannot be replayed.
     */
    public function verifyOnce(string $owner, string $secret, string $code, int $window = 1): bool
    {
        $slice = $this->matchingTimeSlice($secret, $code, $window);

        return $slice !== null
            && Cache::add("totp-used:{$owner}:{$slice}", true, 30 * (2 * $window + 2));
    }

    private function matchingTimeSlice(string $secret, string $code, int $window): ?int
    {
        $normalizedCode = preg_replace('/\s+/', '', trim($code));
        if (! preg_match('/^\d{6}$/', (string) $normalizedCode)) {
            return null;
        }

        $key = $this->base32Decode($secret);
        if ($key === '') {
            return null;
        }

        $timeSlice = (int) floor(time() / 30);

        for ($offset = -$window; $offset <= $window; $offset++) {
            $calculated = $this->hotp($key, $timeSlice + $offset);
            if (hash_equals($calculated, (string) $normalizedCode)) {
                return $timeSlice + $offset;
            }
        }

        return null;
    }

    /**
     * @return list<string>
     */
    public function generateRecoveryCodes(int $count = 8): array
    {
        $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $max = strlen($chars) - 1;
        $codes = [];

        for ($i = 0; $i < $count; $i++) {
            $part1 = '';
            $part2 = '';
            for ($j = 0; $j < 4; $j++) {
                $part1 .= $chars[random_int(0, $max)];
                $part2 .= $chars[random_int(0, $max)];
            }
            $codes[] = "{$part1}-{$part2}";
        }

        return $codes;
    }

    private function hotp(string $key, int $counter): string
    {
        $binaryCounter = pack('N*', 0, $counter);
        $hash = hash_hmac('sha1', $binaryCounter, $key, true);
        $offset = ord($hash[19]) & 0x0F;
        $binary = ((ord($hash[$offset]) & 0x7F) << 24)
            | ((ord($hash[$offset + 1]) & 0xFF) << 16)
            | ((ord($hash[$offset + 2]) & 0xFF) << 8)
            | (ord($hash[$offset + 3]) & 0xFF);

        $otp = $binary % 1000000;

        return str_pad((string) $otp, 6, '0', STR_PAD_LEFT);
    }

    private function base32Encode(string $data): string
    {
        $binary = '';
        $len = strlen($data);
        for ($i = 0; $i < $len; $i++) {
            $binary .= str_pad(decbin(ord($data[$i])), 8, '0', STR_PAD_LEFT);
        }

        $encoded = '';
        $chunks = str_split($binary, 5);
        foreach ($chunks as $chunk) {
            if (strlen($chunk) < 5) {
                $chunk = str_pad($chunk, 5, '0', STR_PAD_RIGHT);
            }
            $encoded .= self::BASE32_ALPHABET[bindec($chunk)];
        }

        return $encoded;
    }

    private function base32Decode(string $secret): string
    {
        $clean = strtoupper(preg_replace('/[^A-Z2-7]/', '', $secret) ?? '');
        if ($clean === '') {
            return '';
        }

        $binary = '';
        $len = strlen($clean);
        for ($i = 0; $i < $len; $i++) {
            $pos = strpos(self::BASE32_ALPHABET, $clean[$i]);
            if ($pos === false) {
                continue;
            }
            $binary .= str_pad(decbin($pos), 5, '0', STR_PAD_LEFT);
        }

        $bytes = '';
        foreach (str_split($binary, 8) as $byte) {
            if (strlen($byte) === 8) {
                $bytes .= chr(bindec($byte));
            }
        }

        return $bytes;
    }
}
