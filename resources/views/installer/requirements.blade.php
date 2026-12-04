@extends('installer.layout', ['panel' => $requirements['panel'] ?? null])

@section('title', 'Server Requirements')

@section('content')
    <h1>Welcome to ModrixCRM Setup</h1>
    <p class="lead">
        Let’s verify that your server meets the requirements for running ModrixCRM before configuring your database and Super Admin account.
    </p>

    <h2>PHP &amp; Core Extensions</h2>
    <div class="check-list">
        <div class="check-row">
            <div>
                <strong>PHP Version</strong>
                <span style="color: var(--muted); margin-left: 6px;">Required &ge; {{ $requirements['php']['minimum'] }}</span>
            </div>
            <span class="badge {{ $requirements['php']['ok'] ? 'badge-ok' : 'badge-err' }}">
                {{ $requirements['php']['ok'] ? '✓' : '✕' }} PHP {{ $requirements['php']['current'] }}
            </span>
        </div>
        @foreach($requirements['extensions'] as $ext)
            <div class="check-row">
                <span>PHP Extension: <code>{{ $ext['name'] }}</code></span>
                <span class="badge {{ $ext['ok'] ? 'badge-ok' : 'badge-err' }}">
                    {{ $ext['ok'] ? '✓ Loaded' : '✕ Missing' }}
                </span>
            </div>
        @endforeach
    </div>

    <h2>Database Drivers (at least one required)</h2>
    <div class="check-list">
        @foreach($requirements['db_drivers'] as $driver)
            <div class="check-row">
                <span>{{ $driver['label'] }}</span>
                <span class="badge {{ $driver['ok'] ? 'badge-ok' : 'badge-warn' }}">
                    {{ $driver['ok'] ? '✓ Available' : 'Not loaded' }}
                </span>
            </div>
        @endforeach
    </div>

    <h2>Directory &amp; File Permissions</h2>
    <div class="check-list">
        @foreach($requirements['permissions'] as $perm)
            <div class="check-row">
                <span><code>{{ $perm['path'] }}</code></span>
                <span class="badge {{ $perm['ok'] ? 'badge-ok' : 'badge-err' }}">
                    {{ $perm['ok'] ? '✓ Writable' : '✕ Not writable' }}
                </span>
            </div>
        @endforeach
    </div>

    <h2>Deployment Checks (Recommended)</h2>
    <div class="check-list">
        @foreach($requirements['optional'] as $opt)
            <div class="check-row">
                <div>
                    <div>{{ $opt['name'] }}</div>
                    @if(!$opt['ok'])
                        <div class="hint">{{ $opt['hint'] }}</div>
                    @endif
                </div>
                <span class="badge {{ $opt['ok'] ? 'badge-ok' : 'badge-warn' }}">
                    {{ $opt['ok'] ? '✓ Ready' : 'Notice' }}
                </span>
            </div>
        @endforeach
    </div>

    <div class="actions">
        <a href="{{ route('installer.index', ['review' => 1]) }}" class="btn btn-secondary">
            Re-check Server
        </a>

        @if($requirements['all_passed'])
            <a href="{{ route('installer.database') }}" class="btn btn-primary">
                Continue to Environment &amp; Database &rarr;
            </a>
        @else
            <button type="button" class="btn btn-primary" disabled>
                Fix Required Checks to Continue
            </button>
        @endif
    </div>
@endsection
