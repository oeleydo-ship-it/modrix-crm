<?php

namespace Tests\Feature;

use App\Models\AppNotification;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\Event;
use App\Models\Organization;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use App\Services\NotificationService;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class CalendarNotificationTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

    private User $maya;

    private User $liam;

    private User $noah;

    private User $starterUser;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        TenantContext::clear();

        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
        $this->starter = Organization::where('slug', 'starter-labs')->firstOrFail();
        $this->alex = User::where('email', 'alex@modrixcrm.io')->firstOrFail();
        $this->maya = User::where('email', 'maya@modrixcrm.io')->firstOrFail();
        $this->liam = User::where('email', 'liam@modrixcrm.io')->firstOrFail();
        $this->noah = User::where('email', 'noah@modrixcrm.io')->firstOrFail();
        $this->starterUser = User::factory()->create(['email' => 'starter-only@modrixcrm.io']);
        $this->starter->users()->attach($this->starterUser->id, ['role' => 'member']);
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_calendar_index_aggregates_events_tasks_and_deals_with_date_filter(): void
    {
        $project = Project::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $inRangeDate = '2026-06-15';
        $outRangeDate = '2026-08-20';

        Event::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'owner_id' => $this->maya->id,
            'title' => 'June Board Prep',
            'type' => 'meeting',
            'starts_at' => "{$inRangeDate} 10:00:00",
            'ends_at' => "{$inRangeDate} 11:00:00",
        ]);

        Event::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'owner_id' => $this->maya->id,
            'title' => 'August Offsite',
            'type' => 'meeting',
            'starts_at' => "{$outRangeDate} 10:00:00",
        ]);

        Task::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $project->id,
            'assignee_id' => $this->maya->id,
            'title' => 'June Deliverable',
            'status' => 'todo',
            'priority' => 'high',
            'due_date' => $inRangeDate,
        ]);

        Deal::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'owner_id' => $this->alex->id,
            'title' => 'June Enterprise Close',
            'value' => 50000,
            'stage' => 'negotiation',
            'probability' => 75,
            'expected_close_date' => $inRangeDate,
        ]);

        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get('/calendar?start=2026-06-01&end=2026-06-30')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Calendar/Index')
                ->where('items', function ($items) {
                    $titles = collect($items)->pluck('title')->all();

                    return in_array('June Board Prep', $titles, true)
                        && in_array('June Deliverable', $titles, true)
                        && in_array('June Enterprise Close', $titles, true)
                        && ! in_array('August Offsite', $titles, true);
                })
            );
    }

    public function test_event_crud_move_and_attendee_notifications(): void
    {
        $contact = Contact::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $mayaInvitedBefore = AppNotification::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('user_id', $this->maya->id)
            ->where('type', 'event.invited')
            ->count();

        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post('/events', [
            'title' => 'QBR Review Call',
            'description' => 'Quarterly metrics review',
            'type' => 'call',
            'starts_at' => '2026-07-10 14:00:00',
            'ends_at' => '2026-07-10 15:00:00',
            'all_day' => false,
            'location' => 'Zoom',
            'contact_id' => $contact->id,
            'attendees' => [$this->alex->id, $this->maya->id],
            'reminder_minutes' => 30,
        ])->assertRedirect();

        $event = Event::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('title', 'QBR Review Call')
            ->firstOrFail();

        // Alex (attendee) notified, Maya (actor) not notified for this new event
        $this->assertDatabaseHas('app_notifications', [
            'org_id' => $this->acme->id,
            'user_id' => $this->alex->id,
            'type' => 'event.invited',
            'body' => 'Fri, Jul 10 · 2:00 PM',
        ]);
        $this->assertSame(
            $mayaInvitedBefore,
            AppNotification::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('user_id', $this->maya->id)
                ->where('type', 'event.invited')
                ->count()
        );

        // Update event
        $acting->put("/events/{$event->id}", [
            'title' => 'QBR Review Call Updated',
            'type' => 'meeting',
            'attendees' => [$this->alex->id, $this->liam->id],
        ])->assertRedirect();

        $this->assertDatabaseHas('events', [
            'id' => $event->id,
            'title' => 'QBR Review Call Updated',
            'type' => 'meeting',
        ]);
        $this->assertDatabaseHas('app_notifications', [
            'org_id' => $this->acme->id,
            'user_id' => $this->liam->id,
            'type' => 'event.invited',
        ]);

        // Drag-to-move preserves duration (1 hour)
        $acting->patchJson("/events/{$event->id}/move", [
            'starts_at' => '2026-07-12 16:00:00',
        ])->assertOk();

        $event->refresh();
        $this->assertSame('2026-07-12 16:00:00', $event->starts_at->format('Y-m-d H:i:s'));
        $this->assertSame('2026-07-12 17:00:00', $event->ends_at->format('Y-m-d H:i:s'));

        // Delete event
        $acting->delete("/events/{$event->id}")->assertRedirect();
        $this->assertDatabaseMissing('events', ['id' => $event->id]);
    }

    public function test_viewer_rbac_and_tenant_isolation_on_calendar_and_notifications(): void
    {
        $acmeEvent = Event::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'owner_id' => $this->alex->id,
            'title' => 'Acme Secret Meeting',
            'type' => 'meeting',
            'starts_at' => '2026-06-20 09:00:00',
        ]);

        $acmeNotif = AppNotification::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'user_id' => $this->alex->id,
            'type' => 'task.assigned',
            'title' => 'Acme Private Notice',
        ]);

        // Viewer (Noah) can read calendar & notifications, forbidden on mutations
        $viewer = $this->actingAs($this->noah)->withSession(['current_org_id' => $this->acme->id]);
        $viewer->get('/calendar')->assertOk();
        $viewer->getJson('/notifications')->assertOk();

        $viewer->post('/events', [
            'title' => 'Blocked Event',
            'type' => 'meeting',
            'starts_at' => '2026-06-21 10:00:00',
        ])->assertForbidden();

        $viewer->put("/events/{$acmeEvent->id}", ['title' => 'Tampered'])->assertForbidden();
        $viewer->patch("/events/{$acmeEvent->id}/move", ['starts_at' => '2026-06-22 10:00:00'])->assertForbidden();
        $viewer->delete("/events/{$acmeEvent->id}")->assertForbidden();

        // Starter Labs user isolated from Acme Corp events & notifications
        $otherOrg = $this->actingAs($this->starterUser)->withSession(['current_org_id' => $this->starter->id]);
        $otherOrg->get('/calendar?start=2026-06-01&end=2026-06-30')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('items', fn ($items) => ! collect($items)->pluck('title')->contains('Acme Secret Meeting'))
            );

        $otherOrg->put("/events/{$acmeEvent->id}", ['title' => 'Cross Tenant'])->assertNotFound();
        $otherOrg->patch("/events/{$acmeEvent->id}/move", ['starts_at' => '2026-06-22 10:00:00'])->assertNotFound();
        $otherOrg->delete("/events/{$acmeEvent->id}")->assertNotFound();
        $otherOrg->patchJson("/notifications/{$acmeNotif->id}/read")->assertNotFound();
    }

    public function test_notifications_endpoints_and_mark_read(): void
    {
        $baselineCount = AppNotification::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('user_id', $this->maya->id)
            ->count();
        $baselineUnread = AppNotification::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('user_id', $this->maya->id)
            ->whereNull('read_at')
            ->count();

        $service = app(NotificationService::class);
        $n1 = $service->notify($this->maya, 'task.assigned', 'First Notice', 'Body 1', '/tasks', $this->acme->id);
        $n2 = $service->notify($this->maya, 'task.mentioned', 'Second Notice', 'Body 2', '/tasks', $this->acme->id);
        $otherUserNotif = $service->notify($this->alex, 'task.assigned', 'Alex Only', null, '/tasks', $this->acme->id);

        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $acting->getJson('/notifications')
            ->assertOk()
            ->assertJsonPath('unread_count', $baselineUnread + 2)
            ->assertJsonCount(min(30, $baselineCount + 2), 'notifications');

        // Cannot mark another user's notification read
        $acting->patchJson("/notifications/{$otherUserNotif->id}/read")->assertNotFound();

        // Mark n1 read
        $acting->patchJson("/notifications/{$n1->id}/read")
            ->assertOk()
            ->assertJsonPath('unread_count', $baselineUnread + 1);

        $this->assertNotNull($n1->fresh()->read_at);
        $this->assertNull($n2->fresh()->read_at);

        // Mark all read
        $acting->postJson('/notifications/read-all')
            ->assertOk()
            ->assertJsonPath('unread_count', 0);

        $this->assertNotNull($n2->fresh()->read_at);
    }

    public function test_task_assignment_and_comment_mention_notifications(): void
    {
        $project = Project::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        // Assigning on store notifies Alex
        $acting->post("/projects/{$project->id}/tasks", [
            'title' => 'Configure Webhook Signing',
            'assignee_id' => $this->alex->id,
            'status' => 'todo',
            'priority' => 'high',
        ])->assertRedirect();

        $task = Task::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('title', 'Configure Webhook Signing')
            ->firstOrFail();

        $this->assertDatabaseHas('app_notifications', [
            'org_id' => $this->acme->id,
            'user_id' => $this->alex->id,
            'type' => 'task.assigned',
            'title' => 'Task assigned: Configure Webhook Signing',
        ]);

        // Reassigning on update notifies Liam
        $acting->put("/tasks/{$task->id}", [
            'assignee_id' => $this->liam->id,
        ])->assertRedirect();

        $this->assertDatabaseHas('app_notifications', [
            'org_id' => $this->acme->id,
            'user_id' => $this->liam->id,
            'type' => 'task.assigned',
            'title' => 'Task assigned: Configure Webhook Signing',
        ]);

        // Comment mentioning @alex notifies Alex (mentioned) and Liam (task assignee)
        $acting->post("/tasks/{$task->id}/comments", [
            'body' => 'Hey @alex can you review the payload format with us?',
        ])->assertRedirect();

        $this->assertDatabaseHas('app_notifications', [
            'org_id' => $this->acme->id,
            'user_id' => $this->alex->id,
            'type' => 'task.mentioned',
            'title' => 'Mentioned in task: Configure Webhook Signing',
        ]);

        $this->assertDatabaseHas('app_notifications', [
            'org_id' => $this->acme->id,
            'user_id' => $this->liam->id,
            'type' => 'task.commented',
            'title' => 'New comment on: Configure Webhook Signing',
        ]);
    }

    public function test_modrix_reminders_command_sends_event_and_task_reminders_without_duplicates(): void
    {
        $project = Project::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();

        $upcomingEvent = Event::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'owner_id' => $this->maya->id,
            'title' => 'Imminent Standup',
            'type' => 'meeting',
            'starts_at' => now()->addMinutes(10),
            'attendees' => [$this->alex->id],
            'reminder_minutes' => 30,
        ]);

        $dueTodayTask = Task::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $project->id,
            'assignee_id' => $this->liam->id,
            'title' => 'Ship Hotfix Today',
            'status' => 'in_progress',
            'priority' => 'urgent',
            'due_date' => now()->toDateString(),
        ]);

        $overdueTask = Task::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $project->id,
            'assignee_id' => $this->alex->id,
            'title' => 'Past Due Compliance Check',
            'status' => 'todo',
            'priority' => 'high',
            'due_date' => now()->subDays(2)->toDateString(),
        ]);

        Task::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'project_id' => $project->id,
            'assignee_id' => $this->alex->id,
            'title' => 'Already Completed Task',
            'status' => 'done',
            'priority' => 'low',
            'due_date' => now()->toDateString(),
        ]);

        $this->artisan('modrix:reminders')->assertSuccessful();

        $this->assertNotNull($upcomingEvent->fresh()->reminded_at);
        $this->assertDatabaseHas('app_notifications', [
            'org_id' => $this->acme->id,
            'user_id' => $this->maya->id,
            'type' => 'event.reminder',
            'title' => 'Upcoming meeting: Imminent Standup',
        ]);
        $this->assertDatabaseHas('app_notifications', [
            'org_id' => $this->acme->id,
            'user_id' => $this->alex->id,
            'type' => 'event.reminder',
            'title' => 'Upcoming meeting: Imminent Standup',
        ]);
        $this->assertDatabaseHas('app_notifications', [
            'org_id' => $this->acme->id,
            'user_id' => $this->liam->id,
            'type' => 'task.due_today',
            'title' => "Task due today: {$dueTodayTask->title}",
        ]);
        $this->assertDatabaseHas('app_notifications', [
            'org_id' => $this->acme->id,
            'user_id' => $this->alex->id,
            'type' => 'task.overdue',
            'title' => "Overdue task: {$overdueTask->title}",
        ]);
        $this->assertDatabaseMissing('app_notifications', [
            'title' => 'Task due today: Already Completed Task',
        ]);

        $countAfterFirstRun = AppNotification::withoutGlobalScopes()->count();

        // Running again must not create duplicates
        $this->artisan('modrix:reminders')->assertSuccessful();
        $this->assertSame($countAfterFirstRun, AppNotification::withoutGlobalScopes()->count());
    }
}
