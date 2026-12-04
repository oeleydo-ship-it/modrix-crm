<?php

namespace App\Console\Commands;

use App\Models\AppNotification;
use App\Models\Event;
use App\Models\Task;
use App\Services\NotificationService;
use Illuminate\Console\Command;

class SendDueReminders extends Command
{
    protected $signature = 'modrix:reminders';

    protected $description = 'Create in-app notifications for upcoming calendar events and due/overdue tasks';

    public function handle(NotificationService $notifications): int
    {
        $now = now();
        $eventCount = 0;
        $taskCount = 0;

        // 1. Upcoming events with a configured reminder window not yet notified
        $events = Event::withoutGlobalScopes()
            ->whereNull('reminded_at')
            ->whereNotNull('reminder_minutes')
            ->where('starts_at', '>=', $now->copy()->subMinutes(5))
            ->where('starts_at', '<=', $now->copy()->addMinutes(10080))
            ->get();

        foreach ($events as $event) {
            $triggerAt = $event->starts_at->copy()->subMinutes((int) $event->reminder_minutes);

            if ($now->lt($triggerAt)) {
                continue;
            }

            $recipients = collect($event->attendees ?? [])
                ->push($event->owner_id)
                ->filter()
                ->map(fn ($id) => (int) $id)
                ->unique();

            foreach ($recipients as $userId) {
                $notifications->notify(
                    $userId,
                    'event.reminder',
                    "Upcoming {$event->type}: {$event->title}",
                    'Starts '.$event->starts_at->format('D, M j · g:i A').($event->location ? " ({$event->location})" : ''),
                    '/calendar?date='.$event->starts_at->toDateString(),
                    $event->org_id,
                );
                $eventCount++;
            }

            $event->forceFill(['reminded_at' => $now])->save();
        }

        // 2. Tasks due today or overdue (not done), deduplicated per task per day
        $today = $now->toDateString();

        $tasks = Task::withoutGlobalScopes()
            ->with('project:id,name,owner_id')
            ->where('status', '!=', 'done')
            ->whereNotNull('due_date')
            ->whereDate('due_date', '<=', $today)
            ->get();

        foreach ($tasks as $task) {
            $recipientId = $task->assignee_id ?: $task->project?->owner_id;
            if (! $recipientId) {
                continue;
            }

            $isOverdue = $task->due_date->toDateString() < $today;
            $type = $isOverdue ? 'task.overdue' : 'task.due_today';
            $title = $isOverdue
                ? "Overdue task: {$task->title}"
                : "Task due today: {$task->title}";
            $url = $task->project_id
                ? "/projects/{$task->project_id}?task={$task->id}"
                : "/tasks?task={$task->id}";

            $alreadySentToday = AppNotification::withoutGlobalScopes()
                ->where('org_id', $task->org_id)
                ->where('user_id', $recipientId)
                ->where('type', $type)
                ->where('url', $url)
                ->whereDate('created_at', $today)
                ->exists();

            if ($alreadySentToday) {
                continue;
            }

            $body = $task->project?->name
                ? "Project: {$task->project->name} · Due {$task->due_date->format('M j, Y')}"
                : "Due {$task->due_date->format('M j, Y')}";

            $notifications->notify(
                $recipientId,
                $type,
                $title,
                $body,
                $url,
                $task->org_id,
            );
            $taskCount++;
        }

        $this->info("Sent {$eventCount} event reminder(s) and {$taskCount} task reminder(s).");

        return self::SUCCESS;
    }
}
