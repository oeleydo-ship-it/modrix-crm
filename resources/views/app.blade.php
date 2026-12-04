<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title inertia>{{ config('app.name', 'ModrixCRM') }}</title>

        @viteReactRefresh
        @vite(['resources/css/app.css', 'resources/js/app.tsx'])
        @inertiaHead
    </head>
    <body class="bg-[var(--crm-canvas)] text-[var(--crm-text)] font-sans antialiased selection:bg-[var(--crm-accent)]/20 selection:text-[var(--crm-text)]">
        @inertia
    </body>
</html>
