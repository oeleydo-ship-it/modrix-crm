@extends('installer.layout', ['panel' => $panel ?? null])

@section('title', 'Migrate Database')

@section('content')
    <h1>Initialize Database &amp; Storage</h1>
    <p class="lead">
        Your database connection is ready. Run migrations now to create all ModrixCRM tables, initialize platform settings, and link public storage.
    </p>

    <div class="check-list" style="margin-bottom: 20px;">
        <div class="check-row">
            <span>Connected Database Engine</span>
            <span class="badge badge-ok">✓ {{ strtoupper($dbConnection) }}</span>
        </div>
        <div class="check-row">
            <span>Database Name / Path</span>
            <code>{{ $dbName }}</code>
        </div>
        <div class="check-row">
            <span>Migration Status</span>
            <span class="badge {{ $isMigrated ? 'badge-ok' : 'badge-warn' }}">
                {{ $isMigrated ? '✓ Core tables present' : 'Pending migration' }}
            </span>
        </div>
    </div>

    <form method="POST" action="{{ route('installer.migrate.run') }}" id="migrate-form">
        @csrf

        <label style="display:flex; align-items:flex-start; gap:10px; padding:14px 16px; border:1px solid var(--border); border-radius:12px; cursor:pointer; background:#F8FAFC;">
            <input type="checkbox" name="seed_demo" value="1" style="margin-top:3px;">
            <span>
                <strong style="display:block; font-size:13.5px;">Seed sample demo workspace data (optional)</strong>
                <span style="font-size:12.5px; color:var(--muted);">
                    Populates Acme Corp &amp; Starter Labs demo companies, contacts, deals, projects, and invoices for evaluation. Leave unchecked for a clean production install.
                </span>
            </span>
        </label>

        <div class="actions">
            <a href="{{ route('installer.database') }}" class="btn btn-secondary">&larr; Back</a>
            <button type="submit" id="btn-migrate" class="btn btn-primary">
                Run Migrations &amp; Continue &rarr;
            </button>
        </div>
    </form>

    <script>
        document.getElementById('migrate-form').addEventListener('submit', function () {
            const btn = document.getElementById('btn-migrate');
            btn.disabled = true;
            btn.textContent = 'Running migrations... please wait';
        });
    </script>
@endsection
