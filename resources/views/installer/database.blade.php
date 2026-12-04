@extends('installer.layout', ['panel' => $panel ?? null])

@section('title', 'Environment & Database')

@section('content')
    <h1>Environment &amp; Database Configuration</h1>
    <p class="lead">
        Configure your application URL and database credentials. On cPanel, CloudPanel, or Plesk, use the database name and user you created in your control panel.
    </p>

    <form method="POST" action="{{ route('installer.database.save') }}" id="db-form">
        @csrf

        <h2>Application Settings</h2>
        <div class="grid-2">
            <div class="field">
                <label for="app_name">Application Name</label>
                <input type="text" id="app_name" name="app_name" required value="{{ old('app_name', $defaults['app_name']) }}">
            </div>
            <div class="field">
                <label for="app_url">Application URL</label>
                <input type="url" id="app_url" name="app_url" required value="{{ old('app_url', $defaults['app_url']) }}" placeholder="https://crm.example.com">
            </div>
        </div>

        <div class="grid-3">
            <div class="field">
                <label for="app_env">Environment</label>
                <select id="app_env" name="app_env">
                    <option value="production" @selected(old('app_env', $defaults['app_env']) === 'production')>Production</option>
                    <option value="staging" @selected(old('app_env', $defaults['app_env']) === 'staging')>Staging</option>
                    <option value="local" @selected(old('app_env', $defaults['app_env']) === 'local')>Local</option>
                </select>
            </div>
            <div class="field">
                <label for="session_driver">Session Driver</label>
                <select id="session_driver" name="session_driver">
                    <option value="database" @selected(old('session_driver', $defaults['session_driver']) === 'database')>Database (Recommended)</option>
                    <option value="file" @selected(old('session_driver', $defaults['session_driver']) === 'file')>File (Shared Hosting)</option>
                </select>
            </div>
            <div class="field">
                <label for="queue_connection">Queue Driver</label>
                <select id="queue_connection" name="queue_connection">
                    <option value="database" @selected(old('queue_connection', $defaults['queue_connection']) === 'database')>Database (With Cron/Worker)</option>
                    <option value="sync" @selected(old('queue_connection', $defaults['queue_connection']) === 'sync')>Sync (No Background Worker)</option>
                </select>
            </div>
        </div>

        <input type="hidden" name="cache_store" value="{{ old('cache_store', $defaults['cache_store'] === 'file' ? 'file' : 'database') }}">

        <hr class="divider">

        <h2>Database Connection</h2>
        <div class="grid-2">
            <div class="field">
                <label for="db_connection">Database Engine</label>
                <select id="db_connection" name="db_connection">
                    <option value="mysql" @selected(old('db_connection', $defaults['db_connection']) === 'mysql')>MySQL</option>
                    <option value="mariadb" @selected(old('db_connection', $defaults['db_connection']) === 'mariadb')>MariaDB</option>
                    <option value="pgsql" @selected(old('db_connection', $defaults['db_connection']) === 'pgsql')>PostgreSQL</option>
                    <option value="sqlite" @selected(old('db_connection', $defaults['db_connection']) === 'sqlite')>SQLite (Single File)</option>
                </select>
            </div>
            <div class="field" id="field-db-database">
                <label for="db_database" id="label-db-database">Database Name</label>
                <input type="text" id="db_database" name="db_database" value="{{ old('db_database', $defaults['db_database']) }}" placeholder="modrixcrm">
                <div class="hint" id="hint-db-database">In cPanel this usually has your account prefix, e.g. <code>cpaneluser_crm</code>.</div>
            </div>
        </div>

        <div id="server-db-fields">
            <div class="grid-2">
                <div class="field">
                    <label for="db_host">Database Host</label>
                    <input type="text" id="db_host" name="db_host" value="{{ old('db_host', $defaults['db_host']) }}" placeholder="127.0.0.1">
                </div>
                <div class="field">
                    <label for="db_port">Database Port</label>
                    <input type="text" id="db_port" name="db_port" value="{{ old('db_port', $defaults['db_port']) }}" placeholder="3306">
                </div>
            </div>
            <div class="grid-2">
                <div class="field">
                    <label for="db_username">Database Username</label>
                    <input type="text" id="db_username" name="db_username" value="{{ old('db_username', $defaults['db_username']) }}" placeholder="root">
                </div>
                <div class="field">
                    <label for="db_password">Database Password</label>
                    <input type="password" id="db_password" name="db_password" value="" autocomplete="new-password" placeholder="Enter database password">
                </div>
            </div>
        </div>

        <div id="db-test-result" style="display:none;" class="alert"></div>

        <div class="actions">
            <div style="display:flex; gap:10px; flex-wrap:wrap;">
                <a href="{{ route('installer.index', ['review' => 1]) }}" class="btn btn-secondary">&larr; Back</a>
                <button type="button" id="btn-test-db" class="btn btn-secondary">Test Connection</button>
            </div>
            <button type="submit" class="btn btn-primary">Save &amp; Continue &rarr;</button>
        </div>
    </form>

    <script>
        (function () {
            const driverSelect = document.getElementById('db_connection');
            const serverFields = document.getElementById('server-db-fields');
            const portInput = document.getElementById('db_port');
            const dbLabel = document.getElementById('label-db-database');
            const dbHint = document.getElementById('hint-db-database');
            const testBtn = document.getElementById('btn-test-db');
            const testResult = document.getElementById('db-test-result');

            function syncDriverUI() {
                const driver = driverSelect.value;
                if (driver === 'sqlite') {
                    serverFields.style.display = 'none';
                    dbLabel.textContent = 'SQLite File Path';
                    dbHint.textContent = 'Leave blank to use database/database.sqlite automatically.';
                } else {
                    serverFields.style.display = 'block';
                    dbLabel.textContent = 'Database Name';
                    dbHint.innerHTML = 'In cPanel this usually has your account prefix, e.g. <code>cpaneluser_crm</code>.';
                    if (driver === 'pgsql' && (portInput.value === '' || portInput.value === '3306')) {
                        portInput.value = '5432';
                    } else if ((driver === 'mysql' || driver === 'mariadb') && (portInput.value === '' || portInput.value === '5432')) {
                        portInput.value = '3306';
                    }
                }
            }

            driverSelect.addEventListener('change', syncDriverUI);
            syncDriverUI();

            testBtn.addEventListener('click', async function () {
                testBtn.disabled = true;
                testBtn.textContent = 'Testing...';
                testResult.style.display = 'none';

                const payload = {
                    db_connection: driverSelect.value,
                    db_host: document.getElementById('db_host').value,
                    db_port: portInput.value,
                    db_database: document.getElementById('db_database').value,
                    db_username: document.getElementById('db_username').value,
                    db_password: document.getElementById('db_password').value,
                };

                try {
                    const res = await fetch('{{ route('installer.test-database') }}', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Accept': 'application/json',
                            'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]').content,
                        },
                        body: JSON.stringify(payload),
                    });
                    const data = await res.json();
                    testResult.style.display = 'block';
                    testResult.className = 'alert ' + (data.ok ? 'alert-success' : 'alert-error');
                    testResult.textContent = data.message || (data.ok ? 'Connection succeeded!' : 'Connection failed.');
                } catch (err) {
                    testResult.style.display = 'block';
                    testResult.className = 'alert alert-error';
                    testResult.textContent = 'Could not reach server to test database connection.';
                } finally {
                    testBtn.disabled = false;
                    testBtn.textContent = 'Test Connection';
                }
            });
        })();
    </script>
@endsection
