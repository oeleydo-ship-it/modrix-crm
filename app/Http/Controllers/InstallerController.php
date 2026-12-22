<?php

namespace App\Http\Controllers;

use App\Rules\StrongPassword;
use App\Services\InstallerService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\View\View;

class InstallerController extends Controller
{
    public function __construct(private readonly InstallerService $installer) {}

    public function index(Request $request): View|RedirectResponse
    {
        if ($response = $this->guardInstalled($request)) {
            return $response;
        }

        // If DB is already configured & migrated (e.g. Ploi / Forge auto-deploy),
        // jump straight to Super Admin setup unless user explicitly asked for requirements.
        if (! $request->boolean('review') && $this->installer->isMigrated()) {
            return redirect()->route('installer.superadmin');
        }

        $requirements = $this->installer->checkRequirements();

        return view('installer.requirements', [
            'step' => 1,
            'requirements' => $requirements,
            'dbConnected' => $this->installer->isDatabaseConnected(),
            'isMigrated' => $this->installer->isMigrated(),
        ]);
    }

    public function database(Request $request): View|RedirectResponse
    {
        if ($response = $this->guardInstalled($request)) {
            return $response;
        }

        $connection = (string) config('database.default', 'mysql');
        if (! in_array($connection, ['mysql', 'mariadb', 'pgsql', 'sqlite'], true)) {
            $connection = 'mysql';
        }

        $panel = $this->installer->detectHostingPanel();

        return view('installer.database', [
            'step' => 2,
            'panel' => $panel,
            'defaults' => [
                'app_name' => (string) config('app.name', 'ModrixCRM'),
                'app_url' => $request->getSchemeAndHttpHost(),
                'app_env' => app()->environment('local') ? 'production' : (string) config('app.env', 'production'),
                'db_connection' => $connection,
                'db_host' => (string) config("database.connections.{$connection}.host", '127.0.0.1'),
                'db_port' => (string) config("database.connections.{$connection}.port", $connection === 'pgsql' ? '5432' : '3306'),
                'db_database' => (string) config("database.connections.{$connection}.database", $connection === 'sqlite' ? database_path('database.sqlite') : ''),
                'db_username' => (string) config("database.connections.{$connection}.username", ''),
                'session_driver' => (string) config('session.driver', 'database'),
                'cache_store' => (string) config('cache.default', 'database'),
                'queue_connection' => (string) config('queue.default', 'database'),
            ],
        ]);
    }

    public function testDatabase(Request $request): JsonResponse
    {
        if ($this->installer->isInstalled()) {
            abort(404);
        }

        $validated = $request->validate([
            'db_connection' => ['required', 'in:mysql,mariadb,pgsql,sqlite'],
            'db_host' => ['nullable', 'string', 'max:255'],
            'db_port' => ['nullable', 'string', 'max:10'],
            'db_database' => ['nullable', 'string', 'max:255'],
            'db_username' => ['nullable', 'string', 'max:255'],
            'db_password' => ['nullable', 'string', 'max:255'],
        ]);

        $result = $this->installer->testDatabaseConnection($validated);

        return response()->json($result, $result['ok'] ? 200 : 422);
    }

    public function saveDatabase(Request $request): RedirectResponse
    {
        if ($this->installer->isInstalled()) {
            abort(404);
        }

        $validated = $request->validate([
            'app_name' => ['required', 'string', 'max:120'],
            'app_url' => ['required', 'url', 'max:255'],
            'app_env' => ['required', 'in:production,staging,local'],
            'db_connection' => ['required', 'in:mysql,mariadb,pgsql,sqlite'],
            'db_host' => ['required_unless:db_connection,sqlite', 'nullable', 'string', 'max:255'],
            'db_port' => ['required_unless:db_connection,sqlite', 'nullable', 'string', 'max:10'],
            'db_database' => ['required_unless:db_connection,sqlite', 'nullable', 'string', 'max:255'],
            'db_username' => ['required_unless:db_connection,sqlite', 'nullable', 'string', 'max:255'],
            'db_password' => ['nullable', 'string', 'max:255'],
            'session_driver' => ['required', 'in:database,file'],
            'cache_store' => ['required', 'in:database,file'],
            'queue_connection' => ['required', 'in:database,sync'],
        ]);

        $test = $this->installer->testDatabaseConnection($validated);
        if (! $test['ok']) {
            return back()
                ->withInput($request->except('db_password'))
                ->withErrors(['db_connection' => 'Database connection failed: '.$test['message']]);
        }

        $envUpdates = [
            'APP_NAME' => $validated['app_name'],
            'APP_ENV' => $validated['app_env'],
            'APP_DEBUG' => $validated['app_env'] === 'local' ? 'true' : 'false',
            'APP_URL' => rtrim($validated['app_url'], '/'),
            'DB_CONNECTION' => $validated['db_connection'],
            'SESSION_DRIVER' => $validated['session_driver'],
            'CACHE_STORE' => $validated['cache_store'],
            'QUEUE_CONNECTION' => $validated['queue_connection'],
        ];

        if ($validated['db_connection'] === 'sqlite') {
            $envUpdates['DB_DATABASE'] = trim((string) ($validated['db_database'] ?? '')) ?: database_path('database.sqlite');
        } else {
            $envUpdates['DB_HOST'] = (string) $validated['db_host'];
            $envUpdates['DB_PORT'] = (string) $validated['db_port'];
            $envUpdates['DB_DATABASE'] = (string) $validated['db_database'];
            $envUpdates['DB_USERNAME'] = (string) $validated['db_username'];
            $envUpdates['DB_PASSWORD'] = (string) ($validated['db_password'] ?? '');
        }

        $this->installer->bootstrapEnvironmentIfNeeded();
        $this->installer->updateEnv($envUpdates);
        $this->installer->applyRuntimeDatabaseConfig($validated);

        try {
            Artisan::call('config:clear');
        } catch (\Throwable) {
            // Safe to ignore if config is not cached.
        }

        return redirect()
            ->route('installer.migrate')
            ->with('status', 'Environment configuration saved and database connection verified.');
    }

    public function showMigrate(Request $request): View|RedirectResponse
    {
        if ($response = $this->guardInstalled($request)) {
            return $response;
        }

        if (! $this->installer->isDatabaseConnected()) {
            return redirect()
                ->route('installer.database')
                ->withErrors(['db_connection' => 'Please configure a valid database connection first.']);
        }

        return view('installer.migrate', [
            'step' => 3,
            'isMigrated' => $this->installer->isMigrated(),
            'panel' => $this->installer->detectHostingPanel(),
            'dbConnection' => (string) config('database.default'),
            'dbName' => (string) config('database.connections.'.config('database.default').'.database'),
        ]);
    }

    public function runMigrate(Request $request): RedirectResponse
    {
        if ($this->installer->isInstalled()) {
            abort(404);
        }

        if (! $this->installer->isDatabaseConnected()) {
            return redirect()
                ->route('installer.database')
                ->withErrors(['db_connection' => 'Database connection is not available.']);
        }

        try {
            $this->installer->runMigrations();
            $this->installer->seedDefaultPlatformSettings();
            $this->installer->ensureStorageLink();

            if ($request->boolean('seed_demo')) {
                Artisan::call('db:seed', [
                    '--class' => DatabaseSeeder::class,
                    '--force' => true,
                ]);
                // Remove any seeded default superadmin so the user creates their own credentials
                \App\Models\User::query()
                    ->where('email', 'superadmin@modrixcrm.io')
                    ->where('is_superadmin', true)
                    ->delete();
            }
        } catch (\Throwable $e) {
            return back()->withErrors(['migrate' => 'Migration failed: '.$e->getMessage()]);
        }

        return redirect()
            ->route('installer.superadmin')
            ->with('status', 'Database migrated successfully! Create your Super Admin account to finish setup.');
    }

    public function showSuperAdmin(Request $request): View|RedirectResponse
    {
        if ($response = $this->guardInstalled($request)) {
            return $response;
        }

        if (! $this->installer->isMigrated()) {
            $auto = $this->installer->tryAutoMigrateForPreconfiguredDb();
            if (! $auto['migrated']) {
                return redirect()
                    ->route($this->installer->isDatabaseConnected() ? 'installer.migrate' : 'installer.database')
                    ->withErrors($auto['error'] ? ['migrate' => $auto['error']] : []);
            }
        }

        $host = strtolower(trim($request->getHost()));
        $defaultBaseDomain = (filter_var($host, FILTER_VALIDATE_IP) === false && $host !== 'localhost')
            ? preg_replace('/^www\./', '', $host)
            : '';

        return view('installer.superadmin', [
            'step' => 4,
            'panel' => $this->installer->detectHostingPanel(),
            'autoDetected' => $this->installer->hasConfiguredDatabase(),
            'defaults' => [
                'platform_name' => (string) config('app.name', 'ModrixCRM'),
                'base_domain' => (string) $defaultBaseDomain,
                'workspace_name' => (string) config('app.name', 'ModrixCRM').' HQ',
            ],
        ]);
    }

    public function storeSuperAdmin(Request $request): RedirectResponse
    {
        if ($this->installer->isInstalled()) {
            abort(404);
        }

        if (! $this->installer->isMigrated()) {
            return redirect()->route('installer.migrate');
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'confirmed', new StrongPassword($request->input('email'))],
            'platform_name' => ['nullable', 'string', 'max:120'],
            'base_domain' => ['nullable', 'string', 'max:255'],
            'support_email' => ['nullable', 'email', 'max:255'],
            'workspace_name' => ['nullable', 'string', 'max:120'],
        ]);

        $created = $this->installer->createSuperAdminAndFinalize($validated);

        Auth::login($created['user'], true);
        if ($request->hasSession()) {
            $request->session()->regenerate();
            if ($created['organization']) {
                $request->session()->put('current_org_id', $created['organization']->id);
            }
        }

        return redirect('/superadmin')
            ->with('success', 'Installation complete! Welcome to your Super Admin console.');
    }

    private function guardInstalled(Request $request): ?RedirectResponse
    {
        if (! $this->installer->isInstalled()) {
            return null;
        }

        if ($request->expectsJson() || ! $request->isMethod('GET')) {
            abort(404);
        }

        return redirect('/login');
    }
}
