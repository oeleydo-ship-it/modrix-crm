<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Milestone;
use App\Models\Organization;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskComment;
use App\Models\TimeEntry;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProjectTaskTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private User $maya;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        TenantContext::clear();

        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
        $this->maya = User::where('email', 'maya@modrixcrm.io')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_project_and_milestone_crud_and_toggle(): void
    {
        $company = Company::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/projects')->assertOk();

        // Create Project
        $acting->post('/projects', [
            'name' => 'Zero-Trust Rollout',
            'description' => 'Deploy mTLS and audit pipelines.',
            'company_id' => $company->id,
            'status' => 'active',
            'priority' => 'urgent',
            'budget' => 75000,
            'start_date' => now()->toDateString(),
            'due_date' => now()->addDays(30)->toDateString(),
        ])->assertRedirect();

        $project = Project::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'Zero-Trust Rollout')
            ->firstOrFail();

        $acting->get("/projects/{$project->id}")->assertOk();

        // Update Project
        $acting->put("/projects/{$project->id}", [
            'name' => 'Zero-Trust Rollout v2',
            'status' => 'on_hold',
            'budget' => 82000,
        ])->assertRedirect();

        $this->assertDatabaseHas('projects', [
            'id' => $project->id,
            'name' => 'Zero-Trust Rollout v2',
            'status' => 'on_hold',
        ]);

        // Create Milestone
        $acting->post("/projects/{$project->id}/milestones", [
            'title' => 'Phase 1: CA Provisioning',
            'due_date' => now()->addDays(10)->toDateString(),
            'completed' => false,
        ])->assertRedirect();

        $milestone = Milestone::withoutGlobalScopes()
            ->where('project_id', $project->id)
            ->where('title', 'Phase 1: CA Provisioning')
            ->firstOrFail();
        $this->assertFalse($milestone->completed);

        // Toggle Milestone completed true -> false
        $acting->patch("/milestones/{$milestone->id}", ['completed' => true])->assertRedirect();
        $this->assertTrue($milestone->fresh()->completed);

        $acting->patch("/milestones/{$milestone->id}", ['completed' => false])->assertRedirect();
        $this->assertFalse($milestone->fresh()->completed);

        // Delete Milestone & Project
        $acting->delete("/milestones/{$milestone->id}")->assertRedirect();
        $this->assertDatabaseMissing('milestones', ['id' => $milestone->id]);

        $acting->delete("/projects/{$project->id}")->assertRedirect('/projects');
        $this->assertDatabaseMissing('projects', ['id' => $project->id]);
    }

    public function test_task_subtask_status_transition_comments_and_time_entry_hours_recalculation(): void
    {
        $project = Project::withoutGlobalScopes()->where('org_id', $this->acme->id)->firstOrFail();
        $milestone = Milestone::withoutGlobalScopes()->where('project_id', $project->id)->firstOrFail();

        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/tasks')->assertOk();

        // Create Parent Task
        $acting->post("/projects/{$project->id}/tasks", [
            'title' => 'Build OAuth Token Rotator',
            'description' => 'Rotate refresh tokens cleanly.',
            'milestone_id' => $milestone->id,
            'assignee_id' => $this->maya->id,
            'status' => 'todo',
            'priority' => 'high',
            'estimated_hours' => 10,
            'tags' => ['auth', 'security'],
        ])->assertRedirect();

        $parentTask = Task::withoutGlobalScopes()
            ->where('project_id', $project->id)
            ->where('title', 'Build OAuth Token Rotator')
            ->firstOrFail();

        $this->assertEquals(0.0, (float) $parentTask->logged_hours);

        // Create Subtask via parent_task_id
        $acting->post("/projects/{$project->id}/tasks", [
            'title' => 'Add token revocation unit tests',
            'parent_task_id' => $parentTask->id,
            'assignee_id' => $this->maya->id,
            'status' => 'backlog',
            'priority' => 'medium',
            'estimated_hours' => 3,
        ])->assertRedirect();

        $subtask = Task::withoutGlobalScopes()
            ->where('project_id', $project->id)
            ->where('parent_task_id', $parentTask->id)
            ->firstOrFail();

        $this->assertSame($parentTask->id, $subtask->parent_task_id);

        // Status transitions (redirect & JSON)
        $acting->patch("/tasks/{$parentTask->id}/status", [
            'status' => 'in_progress',
            'position' => 4,
        ])->assertRedirect();

        $parentTask->refresh();
        $this->assertSame('in_progress', $parentTask->status);
        $this->assertSame(4, $parentTask->position);

        $acting->patchJson("/tasks/{$subtask->id}/status", [
            'status' => 'done',
        ])->assertOk()->assertJsonPath('task.status', 'done');

        // Task update
        $acting->put("/tasks/{$parentTask->id}", [
            'title' => 'Build OAuth2 Token Rotator',
            'priority' => 'urgent',
        ])->assertRedirect();
        $this->assertSame('Build OAuth2 Token Rotator', $parentTask->fresh()->title);

        // Task Comments
        $acting->post("/tasks/{$parentTask->id}/comments", [
            'body' => 'Token rotation verified against staging IdP.',
        ])->assertRedirect();

        $comment = TaskComment::withoutGlobalScopes()
            ->where('task_id', $parentTask->id)
            ->where('body', 'Token rotation verified against staging IdP.')
            ->firstOrFail();

        $acting->delete("/task-comments/{$comment->id}")->assertRedirect();
        $this->assertDatabaseMissing('task_comments', ['id' => $comment->id]);

        // Time Entries update tasks.logged_hours and recalculate on delete
        $acting->post("/projects/{$project->id}/time-entries", [
            'task_id' => $parentTask->id,
            'hours' => 2.5,
            'note' => 'Initial implementation',
        ])->assertRedirect();

        $this->assertEquals(2.5, (float) $parentTask->fresh()->logged_hours);

        $acting->post("/projects/{$project->id}/time-entries", [
            'task_id' => $parentTask->id,
            'hours' => 1.75,
            'note' => 'Integration hardening',
        ])->assertRedirect();

        $this->assertEquals(4.25, (float) $parentTask->fresh()->logged_hours);

        $firstEntry = TimeEntry::withoutGlobalScopes()
            ->where('task_id', $parentTask->id)
            ->where('note', 'Initial implementation')
            ->firstOrFail();
        $secondEntry = TimeEntry::withoutGlobalScopes()
            ->where('task_id', $parentTask->id)
            ->where('note', 'Integration hardening')
            ->firstOrFail();

        $acting->delete("/time-entries/{$firstEntry->id}")->assertRedirect();
        $this->assertEquals(1.75, (float) $parentTask->fresh()->logged_hours);

        $acting->delete("/time-entries/{$secondEntry->id}")->assertRedirect();
        $this->assertEquals(0.0, (float) $parentTask->fresh()->logged_hours);

        // Delete subtask & parent task
        $acting->delete("/tasks/{$subtask->id}")->assertRedirect();
        $this->assertDatabaseMissing('tasks', ['id' => $subtask->id]);

        $acting->delete("/tasks/{$parentTask->id}")->assertRedirect();
        $this->assertDatabaseMissing('tasks', ['id' => $parentTask->id]);
    }
}
