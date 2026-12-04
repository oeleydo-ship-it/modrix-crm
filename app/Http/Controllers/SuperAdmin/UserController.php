<?php

namespace App\Http\Controllers\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class UserController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $role = trim((string) $request->query('role', ''));
        $status = trim((string) $request->query('status', ''));

        $users = User::query()
            ->withCount('organizations')
            ->with(['organizations:id,name,slug,plan'])
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(name) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(email) LIKE ?', [$like])
                        ->orWhereRaw("LOWER(COALESCE(title, '')) LIKE ?", [$like]);
                });
            })
            ->when($role === 'superadmin', fn ($q) => $q->where('is_superadmin', true))
            ->when($role === 'user', fn ($q) => $q->where('is_superadmin', false))
            ->when(in_array($status, ['active', 'suspended'], true), fn ($q) => $q->where('status', $status))
            ->latest('id')
            ->paginate(15)
            ->withQueryString();

        $organizations = Organization::query()
            ->orderBy('name')
            ->get(['id', 'name', 'slug']);

        return Inertia::render('SuperAdmin/Users', [
            'users' => $users,
            'filters' => [
                'search' => $search,
                'role' => $role,
                'status' => $status,
            ],
            'organizations' => $organizations,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8'],
            'title' => ['nullable', 'string', 'max:255'],
            'is_superadmin' => ['sometimes', 'boolean'],
            'status' => ['sometimes', 'in:active,suspended'],
        ]);

        $palette = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9'];
        $status = $validated['status'] ?? 'active';

        $user = User::create([
            'name' => $validated['name'],
            'email' => strtolower(trim($validated['email'])),
            'password' => $validated['password'],
            'title' => $validated['title'] ?? null,
            'avatar_color' => $palette[array_rand($palette)],
            'is_superadmin' => (bool) ($validated['is_superadmin'] ?? false),
            'status' => $status,
            'suspended_at' => $status === 'suspended' ? now() : null,
            'email_verified_at' => now(),
        ]);

        return redirect()->back()->with('success', "User \"{$user->name}\" created.");
    }

    public function update(Request $request, User $user): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
            'password' => ['nullable', 'string', 'min:8'],
            'title' => ['nullable', 'string', 'max:255'],
            'is_superadmin' => ['sometimes', 'boolean'],
            'status' => ['required', 'in:active,suspended'],
        ]);

        $actor = $request->user();
        $nextSuperAdmin = array_key_exists('is_superadmin', $validated)
            ? (bool) $validated['is_superadmin']
            : (bool) $user->is_superadmin;

        if ($user->id === $actor->id && ! $nextSuperAdmin) {
            return redirect()->back()->with('error', 'You cannot remove your own superadmin privileges.');
        }

        if ($user->id === $actor->id && $validated['status'] === 'suspended') {
            return redirect()->back()->with('error', 'You cannot suspend your own account.');
        }

        if ($user->is_superadmin && ! $nextSuperAdmin && User::where('is_superadmin', true)->count() <= 1) {
            return redirect()->back()->with('error', 'Cannot remove the last platform superadmin.');
        }

        $attributes = [
            'name' => $validated['name'],
            'email' => strtolower(trim($validated['email'])),
            'title' => $validated['title'] ?? null,
            'is_superadmin' => $nextSuperAdmin,
            'status' => $validated['status'],
            'suspended_at' => $validated['status'] === 'suspended' ? ($user->suspended_at ?? now()) : null,
        ];

        if (! empty($validated['password'])) {
            $attributes['password'] = $validated['password'];
        }

        $user->update($attributes);

        return redirect()->back()->with('success', "User \"{$user->name}\" updated.");
    }

    public function toggleSuperAdmin(Request $request, User $user): RedirectResponse
    {
        if ($user->id === $request->user()->id) {
            return redirect()->back()->with('error', 'You cannot remove your own superadmin privileges.');
        }

        if ($user->is_superadmin && User::where('is_superadmin', true)->count() <= 1) {
            return redirect()->back()->with('error', 'Cannot demote the last platform superadmin.');
        }

        $next = ! (bool) $user->is_superadmin;
        $user->update(['is_superadmin' => $next]);

        return redirect()->back()->with(
            'success',
            $next ? "{$user->name} is now a Super Admin." : "Removed Super Admin role from {$user->name}."
        );
    }

    public function toggleStatus(Request $request, User $user): RedirectResponse
    {
        if ($user->id === $request->user()->id) {
            return redirect()->back()->with('error', 'You cannot suspend your own account.');
        }

        $nextStatus = $user->isSuspended() ? 'active' : 'suspended';
        $user->update([
            'status' => $nextStatus,
            'suspended_at' => $nextStatus === 'suspended' ? now() : null,
        ]);

        return redirect()->back()->with('success', "User \"{$user->name}\" is now {$nextStatus}.");
    }

    public function syncWorkspaces(Request $request, User $user): RedirectResponse
    {
        $validated = $request->validate([
            'workspaces' => ['present', 'array'],
            'workspaces.*.org_id' => ['required', 'integer', 'exists:organizations,id'],
            'workspaces.*.role' => ['required', 'in:owner,admin,member,viewer'],
        ]);

        $syncPayload = [];
        foreach ($validated['workspaces'] as $entry) {
            $syncPayload[(int) $entry['org_id']] = ['role' => $entry['role']];
        }

        $user->organizations()->sync($syncPayload);

        return redirect()->back()->with('success', "Updated workspace memberships for {$user->name}.");
    }

    public function destroy(Request $request, User $user): RedirectResponse
    {
        if ($user->id === $request->user()->id) {
            return redirect()->back()->with('error', 'You cannot delete your own account.');
        }

        if ($user->is_superadmin && User::where('is_superadmin', true)->count() <= 1) {
            return redirect()->back()->with('error', 'Cannot delete the last platform superadmin.');
        }

        $name = $user->name;
        $user->delete();

        return redirect()->back()->with('success', "User \"{$name}\" deleted.");
    }
}
