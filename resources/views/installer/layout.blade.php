<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>@yield('title', 'Install') — ModrixCRM Setup</title>
    <style>
        :root {
            --brand: #102D84;
            --brand-dark: #0B2061;
            --brand-soft: #EEF2FF;
            --bg: #F4F6FA;
            --surface: #FFFFFF;
            --border: #E2E8F0;
            --border-strong: #CBD5E1;
            --text: #0F172A;
            --muted: #64748B;
            --ok-bg: #ECFDF5;
            --ok-text: #065F46;
            --ok-border: #A7F3D0;
            --err-bg: #FEF2F2;
            --err-text: #991B1B;
            --err-border: #FECACA;
            --warn-bg: #FFFBEB;
            --warn-text: #92400E;
            --warn-border: #FDE68A;
        }
        * { box-sizing: border-box; }
        body {
            margin: 0;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif;
            background: var(--bg);
            color: var(--text);
            line-height: 1.5;
            min-height: 100vh;
            display: flex;
            flex-direction: column;
        }
        .topbar {
            background: var(--brand);
            color: #fff;
            padding: 18px 24px;
            box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12);
        }
        .topbar-inner {
            max-width: 920px;
            margin: 0 auto;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            flex-wrap: wrap;
        }
        .brand {
            display: flex;
            align-items: center;
            gap: 12px;
        }
        .brand-mark {
            width: 38px;
            height: 38px;
            border-radius: 10px;
            background: rgba(255, 255, 255, 0.16);
            border: 1px solid rgba(255, 255, 255, 0.25);
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: 700;
            font-size: 16px;
        }
        .brand-title { font-weight: 700; font-size: 17px; letter-spacing: -0.01em; }
        .brand-sub { font-size: 12px; color: rgba(255, 255, 255, 0.78); }
        .env-pill {
            font-size: 12px;
            font-weight: 500;
            padding: 5px 11px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.14);
            border: 1px solid rgba(255, 255, 255, 0.22);
        }
        .container {
            width: 100%;
            max-width: 920px;
            margin: 28px auto 48px;
            padding: 0 20px;
            flex: 1;
        }
        .stepper {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 10px;
            margin-bottom: 24px;
        }
        @media (max-width: 680px) {
            .stepper { grid-template-columns: repeat(2, 1fr); }
        }
        .step-item {
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: 12px;
            padding: 12px 14px;
            display: flex;
            align-items: center;
            gap: 10px;
            font-size: 13px;
            color: var(--muted);
        }
        .step-item.active {
            border-color: var(--brand);
            background: var(--brand-soft);
            color: var(--brand);
            font-weight: 600;
        }
        .step-item.done {
            border-color: var(--ok-border);
            background: var(--ok-bg);
            color: var(--ok-text);
            font-weight: 500;
        }
        .step-num {
            width: 24px;
            height: 24px;
            border-radius: 999px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 12px;
            font-weight: 700;
            flex-shrink: 0;
            background: var(--border);
            color: var(--text);
        }
        .step-item.active .step-num { background: var(--brand); color: #fff; }
        .step-item.done .step-num { background: #10B981; color: #fff; }
        .card {
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: 16px;
            padding: 28px;
            box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
        }
        h1 { margin: 0 0 6px; font-size: 22px; letter-spacing: -0.02em; }
        .lead { margin: 0 0 22px; font-size: 14px; color: var(--muted); }
        h2 { margin: 22px 0 12px; font-size: 15px; font-weight: 600; color: var(--text); }
        .alert {
            padding: 12px 16px;
            border-radius: 10px;
            font-size: 13.5px;
            margin-bottom: 18px;
            border: 1px solid;
        }
        .alert-success { background: var(--ok-bg); color: var(--ok-text); border-color: var(--ok-border); }
        .alert-error { background: var(--err-bg); color: var(--err-text); border-color: var(--err-border); }
        .alert-info { background: var(--brand-soft); color: var(--brand); border-color: #C7D2FE; }
        .alert-warn { background: var(--warn-bg); color: var(--warn-text); border-color: var(--warn-border); }
        .grid-2 {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 16px;
        }
        .grid-3 {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 14px;
        }
        @media (max-width: 680px) {
            .grid-2, .grid-3 { grid-template-columns: 1fr; }
        }
        .field { margin-bottom: 14px; }
        .field label {
            display: block;
            font-size: 13px;
            font-weight: 600;
            margin-bottom: 6px;
            color: var(--text);
        }
        .field input[type="text"],
        .field input[type="email"],
        .field input[type="password"],
        .field input[type="url"],
        .field select {
            width: 100%;
            height: 40px;
            padding: 0 12px;
            border: 1px solid var(--border-strong);
            border-radius: 9px;
            font-size: 14px;
            background: #fff;
            color: var(--text);
            outline: none;
            transition: border-color 0.15s, box-shadow 0.15s;
        }
        .field input:focus, .field select:focus {
            border-color: var(--brand);
            box-shadow: 0 0 0 3px rgba(16, 45, 132, 0.12);
        }
        .hint { font-size: 12px; color: var(--muted); margin-top: 4px; }
        .error-text { font-size: 12px; color: var(--err-text); margin-top: 4px; }
        .check-list {
            border: 1px solid var(--border);
            border-radius: 12px;
            overflow: hidden;
        }
        .check-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 11px 15px;
            border-bottom: 1px solid var(--border);
            font-size: 13.5px;
        }
        .check-row:last-child { border-bottom: none; }
        .badge {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            font-size: 12px;
            font-weight: 600;
            padding: 3px 10px;
            border-radius: 999px;
        }
        .badge-ok { background: var(--ok-bg); color: var(--ok-text); }
        .badge-err { background: var(--err-bg); color: var(--err-text); }
        .badge-warn { background: var(--warn-bg); color: var(--warn-text); }
        .actions {
            margin-top: 26px;
            padding-top: 20px;
            border-top: 1px solid var(--border);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            flex-wrap: wrap;
        }
        .btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            height: 42px;
            padding: 0 20px;
            border-radius: 10px;
            font-size: 14px;
            font-weight: 600;
            text-decoration: none;
            cursor: pointer;
            border: 1px solid transparent;
            transition: background 0.15s, opacity 0.15s;
        }
        .btn-primary { background: var(--brand); color: #fff; }
        .btn-primary:hover { background: var(--brand-dark); }
        .btn-secondary { background: #fff; color: var(--text); border-color: var(--border-strong); }
        .btn-secondary:hover { background: #F8FAFC; }
        .btn:disabled { opacity: 0.55; cursor: not-allowed; }
        .divider { border: 0; border-top: 1px solid var(--border); margin: 22px 0; }
        .footer {
            text-align: center;
            padding: 18px;
            font-size: 12px;
            color: var(--muted);
        }
        code {
            background: #F1F5F9;
            padding: 2px 6px;
            border-radius: 5px;
            font-size: 12.5px;
        }
    </style>
</head>
<body>
    <header class="topbar">
        <div class="topbar-inner">
            <div class="brand">
                <div class="brand-mark">M</div>
                <div>
                    <div class="brand-title">ModrixCRM Installer</div>
                    <div class="brand-sub">Control Panel &amp; Auto-Deploy Setup Wizard</div>
                </div>
            </div>
            @if(!empty($panel))
                <div class="env-pill">Detected: {{ $panel }}</div>
            @endif
        </div>
    </header>

    <main class="container">
        @php
            $currentStep = $step ?? 1;
            $steps = [
                1 => 'Server Checks',
                2 => 'Environment & DB',
                3 => 'Migrate Database',
                4 => 'Super Admin',
            ];
        @endphp

        <nav class="stepper" aria-label="Installation steps">
            @foreach($steps as $num => $label)
                <div class="step-item {{ $currentStep === $num ? 'active' : ($currentStep > $num ? 'done' : '') }}">
                    <span class="step-num">{{ $currentStep > $num ? '✓' : $num }}</span>
                    <span>{{ $label }}</span>
                </div>
            @endforeach
        </nav>

        <section class="card">
            @if(session('status'))
                <div class="alert alert-success">{{ session('status') }}</div>
            @endif

            @if($errors->any())
                <div class="alert alert-error">
                    <strong>Please fix the following:</strong>
                    <ul style="margin: 6px 0 0; padding-left: 18px;">
                        @foreach($errors->all() as $error)
                            <li>{{ $error }}</li>
                        @endforeach
                    </ul>
                </div>
            @endif

            @yield('content')
        </section>
    </main>

    <footer class="footer">
        ModrixCRM &bull; Supports cPanel, CloudPanel, Ploi, Laravel Forge, Plesk, CyberPanel &amp; VPS deployments
    </footer>
</body>
</html>
