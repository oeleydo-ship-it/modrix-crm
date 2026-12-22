@extends('installer.layout', ['panel' => $panel ?? null])

@section('title', 'Super Admin Setup')

@section('content')
    <h1>Create Your Super Admin Account</h1>
    <p class="lead">
        Set up the primary platform administrator account. Once created, the installer will automatically lock itself for security.
    </p>

    @if(!empty($autoDetected))
        <div class="alert alert-info">
            <strong>Database detected &amp; migrated automatically.</strong> Complete your Super Admin account below to launch ModrixCRM.
        </div>
    @endif

    <form method="POST" action="{{ route('installer.superadmin.store') }}" id="superadmin-form">
        @csrf

        <h2>Super Admin Credentials</h2>
        <div class="grid-2">
            <div class="field">
                <label for="name">Full Name</label>
                <input type="text" id="name" name="name" required value="{{ old('name') }}" placeholder="Jane Doe" autofocus>
                @error('name') <div class="error-text">{{ $message }}</div> @enderror
            </div>
            <div class="field">
                <label for="email">Admin Email</label>
                <input type="email" id="email" name="email" required value="{{ old('email') }}" placeholder="admin@yourdomain.com">
                @error('email') <div class="error-text">{{ $message }}</div> @enderror
            </div>
        </div>

        <div class="grid-2">
            <div class="field">
                <label for="password">Password</label>
                <input type="password" id="password" name="password" required minlength="10" autocomplete="new-password" placeholder="Min. 10, with a letter and a number">
                @error('password') <div class="error-text">{{ $message }}</div> @enderror
            </div>
            <div class="field">
                <label for="password_confirmation">Confirm Password</label>
                <input type="password" id="password_confirmation" name="password_confirmation" required minlength="10" autocomplete="new-password" placeholder="Repeat password">
            </div>
        </div>

        <hr class="divider">

        <h2>Platform &amp; Initial Workspace</h2>
        <div class="grid-2">
            <div class="field">
                <label for="platform_name">Platform Name</label>
                <input type="text" id="platform_name" name="platform_name" value="{{ old('platform_name', $defaults['platform_name']) }}" placeholder="ModrixCRM">
            </div>
            <div class="field">
                <label for="base_domain">Base Domain (optional)</label>
                <input type="text" id="base_domain" name="base_domain" value="{{ old('base_domain', $defaults['base_domain']) }}" placeholder="crm.yourdomain.com">
                <div class="hint">Used for workspace subdomains and custom domains.</div>
            </div>
        </div>

        <div class="grid-2">
            <div class="field">
                <label for="workspace_name">Initial Workspace Name (optional)</label>
                <input type="text" id="workspace_name" name="workspace_name" value="{{ old('workspace_name', $defaults['workspace_name']) }}" placeholder="My Company HQ">
                <div class="hint">Creates a default CRM workspace owned by this Super Admin.</div>
            </div>
            <div class="field">
                <label for="support_email">Support Email (optional)</label>
                <input type="email" id="support_email" name="support_email" value="{{ old('support_email') }}" placeholder="Defaults to your Admin Email">
            </div>
        </div>

        <div class="actions">
            <span style="font-size: 12.5px; color: var(--muted);">
                Installer routes will be locked automatically after completion.
            </span>
            <button type="submit" id="btn-finish" class="btn btn-primary">
                Complete Setup &amp; Sign In &rarr;
            </button>
        </div>
    </form>

    <script>
        document.getElementById('superadmin-form').addEventListener('submit', function () {
            const btn = document.getElementById('btn-finish');
            btn.disabled = true;
            btn.textContent = 'Creating Super Admin...';
        });
    </script>
@endsection
