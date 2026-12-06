<?php

namespace App\Http\Controllers\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\AppVersion;
use App\Services\VersionService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class SystemController extends Controller
{
    public function index(VersionService $versions): Response
    {
        return Inertia::render('SuperAdmin/System', [
            'version' => [
                'code' => $versions->codeVersion(),
                'released_at' => $versions->releasedAt(),
                'installed' => $versions->installedVersion(),
                'update_pending' => $versions->isUpdatePending(),
                'pending_migrations' => count($versions->pendingMigrations()),
            ],
            'updateCheck' => $versions->checkForUpdates(),
            'history' => $versions->history()->map(fn (AppVersion $v) => [
                'id' => $v->id,
                'version' => $v->version,
                'previous_version' => $v->previous_version,
                'type' => $v->type,
                'migrations_run' => $v->migrations_run,
                'source' => $v->source,
                'notes' => $v->notes,
                'applied_at' => $v->applied_at?->toIso8601String(),
                'applied_by' => $v->appliedBy ? ['name' => $v->appliedBy->name, 'email' => $v->appliedBy->email] : null,
            ])->values(),
            'environment' => $versions->environment(),
        ]);
    }

    public function update(Request $request, VersionService $versions): RedirectResponse
    {
        if (! $versions->isUpdatePending()) {
            return redirect()->back()->with('success', 'ModrixCRM is already up to date.');
        }

        try {
            $result = $versions->applyUpdate($request->user(), 'web');
        } catch (Throwable $e) {
            report($e);

            return redirect()->back()->with('error', 'The update failed. Nothing was recorded; check storage/logs/laravel.log, fix the cause and try again.');
        }

        return redirect()->back()->with('success', "Updated to ModrixCRM {$result['to']} ({$result['migrations_run']} database migrations).");
    }

    public function check(VersionService $versions): RedirectResponse
    {
        $feed = $versions->checkForUpdates(true);

        $message = match (true) {
            ! $feed['configured'] => ['error', 'No update feed is configured. Set MODRIX_UPDATE_FEED_URL in .env.'],
            ! $feed['ok'] => ['error', (string) $feed['error']],
            $feed['is_newer'] => ['success', "ModrixCRM {$feed['latest']} is available."],
            default => ['success', 'You are on the latest release.'],
        };

        return redirect()->back()->with($message[0], $message[1]);
    }
}
