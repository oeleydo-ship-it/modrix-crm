<?php

namespace Database\Seeders;

use App\Models\PlatformSetting;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;

class SuperAdminSeeder extends Seeder
{
    public function run(): void
    {
        if (config('app.demo_mode')) {
            $this->seedDemoSuperAdmin();
        }

        $this->seedPlatformSettings();
    }

    private function seedDemoSuperAdmin(): void
    {
        User::updateOrCreate(
            ['email' => 'superadmin@modrixcrm.io'],
            [
                'name' => 'Platform Super Admin',
                'password' => Hash::make('password'),
                'avatar_color' => '#111827',
                'title' => 'Platform Administrator',
                'is_superadmin' => true,
                'status' => 'active',
                'suspended_at' => null,
                'email_verified_at' => now(),
            ]
        );
    }

    private function seedPlatformSettings(): void
    {
        foreach (PlatformSetting::defaultGroups() as $group => $fields) {
            foreach ($fields as $field => $defaultValue) {
                $fullKey = "{$group}.{$field}";
                $isEncrypted = in_array($fullKey, PlatformSetting::ENCRYPTED_KEYS, true);

                if (PlatformSetting::query()->where('key', $fullKey)->exists()) {
                    continue;
                }

                $stored = null;
                if ($defaultValue !== null) {
                    if (is_bool($defaultValue)) {
                        $stored = $defaultValue ? '1' : '0';
                    } elseif (is_array($defaultValue)) {
                        $stored = json_encode($defaultValue) ?: null;
                    } else {
                        $stored = (string) $defaultValue;
                    }
                }

                if ($isEncrypted && is_string($stored) && $stored !== '') {
                    $stored = Crypt::encryptString($stored);
                }

                PlatformSetting::query()->create([
                    'key' => $fullKey,
                    'group' => $group,
                    'value' => $stored,
                    'is_encrypted' => $isEncrypted,
                ]);
            }
        }
    }
}
