<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Web Installer Enabled
    |--------------------------------------------------------------------------
    |
    | Controls whether the first-run web installer and superadmin setup wizard
    | are active when the application has not been installed yet.
    |
    */
    'enabled' => env('INSTALLER_ENABLED', true),

    /*
    |--------------------------------------------------------------------------
    | Auto-Migrate on Pre-Configured Database (Ploi / Forge / CloudPanel)
    |--------------------------------------------------------------------------
    |
    | When deploying on platforms like Ploi, Forge, or Docker where database
    | credentials are already provided in .env, automatically run pending
    | migrations on the first visit and jump straight to Super Admin setup.
    |
    */
    'auto_migrate' => env('INSTALLER_AUTO_MIGRATE', true),

    /*
    |--------------------------------------------------------------------------
    | Lock File Path
    |--------------------------------------------------------------------------
    |
    | Once installation and Super Admin setup finish, this lock file is written
    | so all installer endpoints are permanently disabled.
    |
    */
    'lock_file' => storage_path('app/installed.lock'),

    /*
    |--------------------------------------------------------------------------
    | Minimum PHP Version & Required Extensions
    |--------------------------------------------------------------------------
    */
    'min_php_version' => '8.3.0',

    'required_extensions' => [
        'pdo',
        'mbstring',
        'openssl',
        'tokenizer',
        'xml',
        'ctype',
        'json',
        'bcmath',
        'fileinfo',
        'curl',
    ],

    /*
    |--------------------------------------------------------------------------
    | Testing Override
    |--------------------------------------------------------------------------
    |
    | Existing test suites skip installer redirects automatically. Installer
    | feature tests toggle this flag to exercise the full middleware flow.
    |
    */
    'force_in_tests' => false,
];
