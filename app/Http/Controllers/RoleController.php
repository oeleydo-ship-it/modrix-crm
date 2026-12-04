<?php

namespace App\Http\Controllers;

use App\Models\Role;
use App\Models\User;
use App\Services\AuditService;
use App\Support\PermissionCatalog;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class RoleController extends Controller
{
    public function index(): Response
    {
        $org = TenantContext::organization();

        $orgUsers = $org->users()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_color', 'users.title']);

        $customRoles = Role::query()
            ->orderBy('name')
            ->get();

        $customRoleById = $customRoles->keyBy('id');
        $customRoleCounts = [];
        $systemRoleCounts = [
            'owner' => 0,
            'admin' => 0,
            'member' => 0,
            'viewer' => 0,
        ];

        $members = $orgUsers->map(function (User $member) use ($customRoleById, &$customRoleCounts, &$systemRoleCounts): array {
            $baseRole = $member->pivot?->role ?? 'member';
            $customRoleId = $member->pivot?->custom_role_id ? (int) $member->pivot->custom_role_id : null;
            $customRole = $customRoleId ? $customRoleById->get($customRoleId) : null;

            if ($customRole) {
                $customRoleCounts[$customRole->id] = ($customRoleCounts[$customRole->id] ?? 0) + 1;
            } elseif (isset($systemRoleCounts[$baseRole])) {
                $systemRoleCounts[$baseRole]++;
            }

            $overrides = $this->decodeOverrides($member->pivot?->custom_permissions);
            $effectivePermissions = PermissionCatalog::resolveEffectivePermissions(
                $baseRole,
                $customRole?->permissions,
                $overrides
            );

            return [
                'id' => $member->id,
                'name' => $member->name,
                'email' => $member->email,
                'avatar_color' => $member->avatar_color,
                'title' => $member->title,
                'base_role' => $baseRole,
                'pivot' => [
                    'role' => $baseRole,
                    'custom_role_id' => $customRole?->id,
                    'custom_permissions' => $overrides,
                ],
                'custom_role_id' => $customRole?->id,
                'custom_role' => $customRole ? [
                    'id' => $customRole->id,
                    'name' => $customRole->name,
                    'slug' => $customRole->slug,
                    'color' => $customRole->color,
                    'base_role' => $customRole->base_role,
                ] : null,
                'custom_permissions' => $overrides,
                'effective_permissions' => $effectivePermissions,
            ];
        })->values()->all();

        $systemDefinitions = [
            [
                'slug' => 'owner',
                'name' => 'Owner',
                'description' => 'Full workspace ownership including plan billing, organization deletion, and unrestricted privileges.',
                'color' => '#7C3AED',
            ],
            [
                'slug' => 'admin',
                'name' => 'Admin',
                'description' => 'Manage team members, custom roles, API keys, webhooks, theme, and all CRM and delivery modules.',
                'color' => '#008060',
            ],
            [
                'slug' => 'member',
                'name' => 'Member',
                'description' => 'Create and manage CRM records, deals, quotes, invoices, projects, tasks, tickets, and AI tools.',
                'color' => '#2563EB',
            ],
            [
                'slug' => 'viewer',
                'name' => 'Viewer',
                'description' => 'Read-only access across workspace modules, dashboards, and analytics reports.',
                'color' => '#6B7280',
            ],
        ];

        $systemRoles = array_map(static function (array $def) use ($systemRoleCounts): array {
            $slug = $def['slug'];

            return [
                'id' => null,
                'org_id' => null,
                'name' => $def['name'],
                'slug' => $slug,
                'description' => $def['description'],
                'base_role' => $slug,
                'permissions' => PermissionCatalog::defaultsForBaseRole($slug),
                'is_system' => true,
                'color' => $def['color'],
                'members_count' => $systemRoleCounts[$slug] ?? 0,
                'created_at' => null,
                'updated_at' => null,
            ];
        }, $systemDefinitions);

        $customRolePayloads = $customRoles->map(static fn (Role $role): array => [
            'id' => $role->id,
            'org_id' => $role->org_id,
            'name' => $role->name,
            'slug' => $role->slug,
            'description' => $role->description,
            'base_role' => $role->base_role,
            'permissions' => $role->permissions ?? [],
            'is_system' => (bool) $role->is_system,
            'color' => $role->color,
            'members_count' => $customRoleCounts[$role->id] ?? 0,
            'created_at' => $role->created_at?->toIso8601String(),
            'updated_at' => $role->updated_at?->toIso8601String(),
        ])->values()->all();

        $baseRoleDefaults = [
            'owner' => PermissionCatalog::defaultsForBaseRole('owner'),
            'admin' => PermissionCatalog::defaultsForBaseRole('admin'),
            'member' => PermissionCatalog::defaultsForBaseRole('member'),
            'viewer' => PermissionCatalog::defaultsForBaseRole('viewer'),
        ];

        return Inertia::render('Roles/Index', [
            'roles' => array_merge($systemRoles, $customRolePayloads),
            'permissionGroups' => PermissionCatalog::modules(),
            'baseRoleDefaults' => $baseRoleDefaults,
            'members' => $members,
        ]);
    }

    public function store(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $this->validateRolePayload($request);

        $slug = $this->uniqueSlug($validated['name']);

        $role = Role::create([
            'name' => $validated['name'],
            'slug' => $slug,
            'description' => $validated['description'] ?? null,
            'base_role' => $validated['base_role'],
            'permissions' => array_values(array_unique($validated['permissions'])),
            'is_system' => false,
            'color' => strtoupper($validated['color'] ?? '#6366F1'),
        ]);

        $audit->record('role.created', 'role', $role->id, [
            'name' => $role->name,
            'slug' => $role->slug,
            'base_role' => $role->base_role,
            'permissions_count' => count($role->permissions ?? []),
        ]);

        return redirect()->back()->with('success', "Role \"{$role->name}\" created.");
    }

    public function update(Request $request, Role $role, AuditService $audit): RedirectResponse
    {
        if ($role->is_system) {
            abort(403, 'System roles cannot be modified.');
        }

        $validated = $this->validateRolePayload($request);

        $role->update([
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'base_role' => $validated['base_role'],
            'permissions' => array_values(array_unique($validated['permissions'])),
            'color' => strtoupper($validated['color'] ?? $role->color ?? '#6366F1'),
        ]);

        $audit->record('role.updated', 'role', $role->id, [
            'name' => $role->name,
            'base_role' => $role->base_role,
            'permissions_count' => count($role->permissions ?? []),
        ]);

        return redirect()->back()->with('success', "Role \"{$role->name}\" updated.");
    }

    public function destroy(Role $role, AuditService $audit): RedirectResponse
    {
        if ($role->is_system) {
            abort(403, 'System roles cannot be deleted.');
        }

        $id = $role->id;
        $name = $role->name;

        $role->delete();

        $audit->record('role.deleted', 'role', $id, [
            'name' => $name,
        ]);

        return redirect()->back()->with('success', "Role \"{$name}\" deleted.");
    }

    public function updateMemberAccess(Request $request, User $user, AuditService $audit): RedirectResponse
    {
        $orgId = TenantContext::id();
        $validKeys = PermissionCatalog::allKeys();

        $validated = $request->validate([
            'role' => ['sometimes', 'required', 'in:viewer,member,admin,owner'],
            'custom_role_id' => [
                'nullable',
                'integer',
                Rule::exists('roles', 'id')->where('org_id', $orgId),
            ],
            'custom_permissions' => ['nullable', 'array'],
            'custom_permissions.allow' => ['nullable', 'array'],
            'custom_permissions.allow.*' => ['string', Rule::in($validKeys)],
            'custom_permissions.deny' => ['nullable', 'array'],
            'custom_permissions.deny.*' => ['string', Rule::in($validKeys)],
        ]);

        $org = TenantContext::organization();
        $member = $org->users()->where('users.id', $user->id)->firstOrFail();
        $currentMemberRole = $member->pivot?->role ?? 'member';
        $newRole = $validated['role'] ?? $currentMemberRole;

        if (($currentMemberRole === 'owner' || $newRole === 'owner') && TenantContext::role() !== 'owner') {
            abort(403, 'Only organization owners can assign or modify owner access.');
        }

        if ($currentMemberRole === 'owner' && $newRole !== 'owner') {
            $ownerCount = $org->users()->wherePivot('role', 'owner')->count();
            if ($ownerCount <= 1) {
                return redirect()->back()->with('error', 'Cannot demote the last owner of the organization.');
            }
        }

        $pivotUpdates = [];

        if (array_key_exists('role', $validated)) {
            $pivotUpdates['role'] = $newRole;
        }

        if (array_key_exists('custom_role_id', $validated)) {
            $pivotUpdates['custom_role_id'] = $validated['custom_role_id'];
        }

        $allow = [];
        $deny = [];
        if (array_key_exists('custom_permissions', $validated)) {
            $raw = $validated['custom_permissions'] ?? [];
            $allow = array_values(array_unique($raw['allow'] ?? []));
            $deny = array_values(array_unique($raw['deny'] ?? []));

            $pivotUpdates['custom_permissions'] = ($allow === [] && $deny === [])
                ? null
                : json_encode(['allow' => $allow, 'deny' => $deny]);
        }

        if ($pivotUpdates !== []) {
            $org->users()->updateExistingPivot($user->id, $pivotUpdates);
        }

        $audit->record('member.access_updated', 'user', $user->id, [
            'email' => $user->email,
            'base_role' => $newRole,
            'custom_role_id' => array_key_exists('custom_role_id', $validated)
                ? $validated['custom_role_id']
                : $member->pivot?->custom_role_id,
            'allow_count' => count($allow),
            'deny_count' => count($deny),
        ]);

        return redirect()->back()->with('success', "Updated access privileges for {$user->name}.");
    }

    /**
     * @return array{name: string, description?: ?string, base_role: string, permissions: array<int, string>, color?: ?string}
     */
    private function validateRolePayload(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:500'],
            'base_role' => ['required', 'in:viewer,member,admin'],
            'permissions' => ['required', 'array'],
            'permissions.*' => ['string', Rule::in(PermissionCatalog::allKeys())],
            'color' => ['nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
        ]);
    }

    private function uniqueSlug(string $name): string
    {
        $base = Str::slug($name) ?: 'custom-role';
        $slug = $base;
        $counter = 2;

        while (Role::query()->where('slug', $slug)->exists()) {
            $slug = "{$base}-{$counter}";
            $counter++;
        }

        return $slug;
    }

    /**
     * @return array{allow: array<int, string>, deny: array<int, string>}
     */
    private function decodeOverrides(mixed $raw): array
    {
        $decoded = null;

        if (is_string($raw) && $raw !== '') {
            $json = json_decode($raw, true);
            if (is_array($json)) {
                $decoded = $json;
            }
        } elseif (is_array($raw)) {
            $decoded = $raw;
        }

        $allow = array_values(array_filter(
            is_array($decoded['allow'] ?? null) ? $decoded['allow'] : [],
            'is_string'
        ));
        $deny = array_values(array_filter(
            is_array($decoded['deny'] ?? null) ? $decoded['deny'] : [],
            'is_string'
        ));

        return [
            'allow' => $allow,
            'deny' => $deny,
        ];
    }
}
