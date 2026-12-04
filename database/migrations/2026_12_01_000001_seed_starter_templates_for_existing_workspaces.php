<?php

use App\Models\Organization;
use App\Services\WorkspaceStarterTemplateService;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        $service = app(WorkspaceStarterTemplateService::class);

        Organization::query()
            ->with(['users' => fn ($q) => $q->orderBy('users.id')])
            ->chunkById(50, function ($organizations) use ($service): void {
                foreach ($organizations as $organization) {
                    $owner = $organization->users->first();
                    $service->seedForOrganization($organization, $owner);
                }
            });
    }

    public function down(): void
    {
        // Starter templates are user-editable workspace data; do not delete on rollback.
    }
};
