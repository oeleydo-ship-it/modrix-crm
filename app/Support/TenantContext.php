<?php

namespace App\Support;

use App\Models\Organization;
use App\Models\Role;

class TenantContext
{
    private static ?Organization $organization = null;

    private static ?string $role = null;

    private static ?Role $customRole = null;

    /**
     * @var array<int, string>
     */
    private static array $permissions = [];

    private static bool $hasCustomOverrides = false;

    /**
     * @param  array<int, string>|null  $permissions
     */
    public static function set(
        ?Organization $organization,
        ?string $role = null,
        ?Role $customRole = null,
        ?array $permissions = null,
        bool $hasCustomOverrides = false,
    ): void {
        static::$organization = $organization;
        static::$role = $role;
        static::$customRole = $customRole;
        static::$hasCustomOverrides = $hasCustomOverrides;
        static::$permissions = $permissions ?? ($role !== null ? PermissionCatalog::defaultsForBaseRole($role) : []);
    }

    public static function organization(): ?Organization
    {
        return static::$organization;
    }

    public static function id(): ?int
    {
        return static::$organization?->id;
    }

    public static function role(): ?string
    {
        return static::$role;
    }

    public static function customRole(): ?Role
    {
        return static::$customRole;
    }

    /**
     * @return array<int, string>
     */
    public static function permissions(): array
    {
        return static::$permissions;
    }

    public static function hasPermission(string $permission): bool
    {
        return in_array('*', static::$permissions, true)
            || in_array($permission, static::$permissions, true);
    }

    public static function hasCustomOverrides(): bool
    {
        return static::$hasCustomOverrides;
    }

    public static function clear(): void
    {
        static::$organization = null;
        static::$role = null;
        static::$customRole = null;
        static::$permissions = [];
        static::$hasCustomOverrides = false;
    }
}
