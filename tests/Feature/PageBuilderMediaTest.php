<?php

namespace Tests\Feature;

use App\Models\FileAttachment;
use App\Models\Organization;
use App\Models\User;
use App\Models\WebsitePage;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PageBuilderMediaTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        Storage::fake('public');
        Storage::fake('local');
        TenantContext::clear();
    }

    /** @return array{0: User, 1: Organization} */
    private function workspace(string $slug, string $role = 'owner'): array
    {
        $org = Organization::create(['name' => $slug, 'slug' => $slug, 'settings' => ['onboarding_completed' => true]]);
        $user = User::factory()->create();
        $org->users()->attach($user->id, ['role' => $role]);

        return [$user, $org];
    }

    private function upload(User $user)
    {
        return $this->actingAs($user)->withSession(['current_org_id' => null])
            ->postJson('/website-pages/upload-media', ['file' => UploadedFile::fake()->image('a.png')]);
    }

    private function library(User $user)
    {
        return $this->actingAs($user)->withSession(['current_org_id' => null])
            ->getJson('/website-pages/media-library')->assertOk();
    }

    public function test_workspaces_do_not_see_each_others_uploads(): void
    {
        [$anna, $annaOrg] = $this->workspace('anna-co');
        [$ben] = $this->workspace('ben-co');

        $url = $this->upload($anna)->assertOk()->json('url');

        $this->assertStringStartsWith("/storage/page-builder/org_{$annaOrg->id}/", $url);
        $this->assertSame([$url], array_column($this->library($anna)->json('uploaded'), 'url'));
        $this->library($ben)->assertJsonCount(0, 'uploaded');
    }

    public function test_older_shared_uploads_are_listed_only_for_the_workspace_that_uses_them(): void
    {
        [$anna, $annaOrg] = $this->workspace('anna-co');
        [$ben] = $this->workspace('ben-co');
        Storage::disk('public')->put('page-builder/pb-aaaaaaaaaaaa.png', 'x');
        Storage::disk('public')->put('page-builder/pb-bbbbbbbbbbbb.png', 'x');
        WebsitePage::create([
            'org_id' => $annaOrg->id, 'is_platform_page' => false, 'page_type' => 'landing_page',
            'title' => 'P', 'slug' => 'p', 'status' => 'draft',
            'blocks' => [['id' => 'b', 'type' => 'hero', 'style' => ['bgImageUrl' => '/storage/page-builder/pb-aaaaaaaaaaaa.png']]],
        ]);

        $this->assertSame(['pb-aaaaaaaaaaaa.png'], array_column($this->library($anna)->json('uploaded'), 'name'));
        $this->library($ben)->assertJsonCount(0, 'uploaded');
    }

    public function test_workspace_photos_are_listed_and_only_their_owner_can_import_them(): void
    {
        [$anna, $annaOrg] = $this->workspace('anna-co');
        [$ben] = $this->workspace('ben-co');
        Storage::disk('local')->put('files/photo.png', 'x');
        $photo = FileAttachment::create([
            'org_id' => $annaOrg->id, 'attachable_type' => Organization::class, 'attachable_id' => $annaOrg->id,
            'uploaded_by' => $anna->id, 'original_name' => 'photo.png', 'stored_path' => 'files/photo.png',
            'mime_type' => 'image/png', 'size_bytes' => 1, 'category' => 'photo',
        ]);

        $this->library($anna)->assertJsonPath('workspace.0.id', $photo->id);
        $this->library($ben)->assertJsonCount(0, 'workspace');
        $this->actingAs($anna)->withSession(['current_org_id' => null])->postJson("/website-pages/import-media/{$photo->id}")->assertOk();
        $this->actingAs($ben)->withSession(['current_org_id' => null])->postJson("/website-pages/import-media/{$photo->id}")->assertNotFound();
    }

    public function test_access_without_a_workspace_is_for_super_admins_only(): void
    {
        $root = User::factory()->create(['is_superadmin' => true]);
        $url = $this->upload($root)->assertOk()->json('url');
        $this->assertSame([$url], array_column($this->library($root)->json('uploaded'), 'url'));

        $outsider = User::factory()->create();
        $this->upload($outsider)->assertForbidden();
        $this->actingAs($outsider)->getJson('/website-pages/media-library')->assertForbidden();
    }

    public function test_viewers_cannot_upload(): void
    {
        [$viewer] = $this->workspace('anna-co', 'viewer');

        $this->upload($viewer)->assertForbidden();
    }
}
