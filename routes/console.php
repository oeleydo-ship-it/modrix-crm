<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('modrix:reminders')->everyMinute();
Schedule::command('whatsapp:process-followups')->everyMinute();
Schedule::command('modrix:sync-accounts')->everyFiveMinutes();
Schedule::command('modrix:process-subscriptions')->hourly();
