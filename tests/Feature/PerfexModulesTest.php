<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\CompanyVaultItem;
use App\Models\CreditNote;
use App\Models\FileAttachment;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PerfexModulesTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

    private User $liam;

    private User $viewer;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        TenantContext::clear();

        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
        $this->starter = Organization::where('slug', 'starter-labs')->firstOrFail();
        $this->alex = User::where('email', 'alex@modrixcrm.io')->firstOrFail();
        $this->liam = User::where('email', 'liam@modrixcrm.io')->firstOrFail();
        $this->viewer = User::where('email', 'noah@modrixcrm.io')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_file_attachment_upload_download_toggle_delete_and_cross_org_404(): void
    {
        Storage::fake('local');

        $acmeCompany = Company::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->firstOrFail();

        $starterCompany = Company::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'name' => 'Starter Isolated Co',
        ]);

        $acting = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        // Cross-org target attachable returns 404
        $acting->post('/files', [
            'file' => UploadedFile::fake()->create('leak.pdf', 50, 'application/pdf'),
            'attachable_type' => 'company',
            'attachable_id' => $starterCompany->id,
        ])->assertNotFound();

        // Upload valid file in Acme
        $acting->post('/files', [
            'file' => UploadedFile::fake()->createWithContent('msa-signed.txt', 'Signed MSA Content'),
            'attachable_type' => 'company',
            'attachable_id' => $acmeCompany->id,
            'visible_to_client' => false,
            'description' => 'Executed MSA',
        ])->assertRedirect();

        $attachment = FileAttachment::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->latest('id')
            ->firstOrFail();

        $this->assertSame('msa-signed.txt', $attachment->original_name);
        $this->assertFalse($attachment->visible_to_client);
        Storage::disk('local')->assertExists($attachment->stored_path);

        // Download works in Acme
        $acting->get("/files/{$attachment->id}/download")
            ->assertOk()
            ->assertHeader('content-disposition', 'attachment; filename=msa-signed.txt');

        // Toggle client visibility
        $acting->patch("/files/{$attachment->id}/toggle-client")->assertRedirect();
        $this->assertTrue($attachment->fresh()->visible_to_client);

        // Cross-org download / toggle / delete return 404
        $starterActing = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->starter->id]);
        $starterActing->get("/files/{$attachment->id}/download")->assertNotFound();
        $starterActing->patch("/files/{$attachment->id}/toggle-client")->assertNotFound();
        $starterActing->delete("/files/{$attachment->id}")->assertNotFound();

        // Delete in Acme removes DB row + stored file + records audit
        $storedPath = $attachment->stored_path;
        $this->actingAs($this->liam)
            ->withSession(['current_org_id' => $this->acme->id])
            ->delete("/files/{$attachment->id}")
            ->assertRedirect();
        $this->assertDatabaseMissing('file_attachments', ['id' => $attachment->id]);
        Storage::disk('local')->assertMissing($storedPath);

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'action' => 'file.deleted',
            'resource_id' => $attachment->id,
        ]);
    }

    public function test_credit_note_crud_apply_to_invoice_and_over_apply_guard(): void
    {
        $acmeCompany = Company::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->firstOrFail();

        $starterCompany = Company::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'name' => 'Starter Billing Co',
        ]);

        $starterInvoice = Invoice::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'company_id' => $starterCompany->id,
            'status' => 'sent',
            'issue_date' => now()->toDateString(),
            'total' => 500,
            'amount_paid' => 0,
        ]);

        $acmeInvoice = Invoice::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $acmeCompany->id,
            'status' => 'sent',
            'issue_date' => now()->toDateString(),
            'subtotal' => 400,
            'total' => 400,
            'amount_paid' => 0,
        ]);

        $acting = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/credit-notes')->assertOk();

        // Cross-org company_id or invoice_id rejected
        $acting->post('/credit-notes', [
            'company_id' => $starterCompany->id,
            'line_items' => [
                ['description' => 'Credit', 'quantity' => 1, 'unit_price' => 100],
            ],
        ])->assertSessionHasErrors('company_id');

        $expectedCnNumber = CreditNote::nextNumberForOrg($this->acme->id);

        // Create Credit Note in Acme ($400 total)
        $acting->post('/credit-notes', [
            'company_id' => $acmeCompany->id,
            'reference' => 'ADJ-100',
            'notes' => 'Billing adjustment',
            'line_items' => [
                ['description' => 'SLA Adjustment', 'quantity' => 2, 'unit_price' => 200],
            ],
        ])->assertRedirect();

        $cn = CreditNote::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->latest('id')
            ->firstOrFail();

        $this->assertSame($expectedCnNumber, $cn->number);
        $this->assertSame('open', $cn->status);
        $this->assertEquals(400.0, (float) $cn->total);
        $this->assertEquals(400.0, $cn->remainingCredits());

        // Prevent applying to cross-org invoice
        $acting->post("/credit-notes/{$cn->id}/apply", [
            'invoice_id' => $starterInvoice->id,
            'amount' => 100,
        ])->assertSessionHasErrors('invoice_id');

        // Prevent over-applying (> remainingCredits)
        $acting->post("/credit-notes/{$cn->id}/apply", [
            'invoice_id' => $acmeInvoice->id,
            'amount' => 450,
        ])->assertSessionHasErrors('amount');

        // Apply $400 -> closes credit note & marks invoice paid
        $acting->post("/credit-notes/{$cn->id}/apply", [
            'invoice_id' => $acmeInvoice->id,
            'amount' => 400,
        ])->assertRedirect();

        $cn->refresh();
        $acmeInvoice->refresh();

        $this->assertEquals(400.0, (float) $cn->amount_applied);
        $this->assertSame('closed', $cn->status);
        $this->assertEquals(0.0, $cn->remainingCredits());

        $this->assertEquals(400.0, (float) $acmeInvoice->amount_paid);
        $this->assertSame('paid', $acmeInvoice->status);
        $this->assertNotNull($acmeInvoice->paid_at);

        // Cross-org apply & delete return 404
        $starterActing = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->starter->id]);
        $starterActing->post("/credit-notes/{$cn->id}/apply", [
            'invoice_id' => $starterInvoice->id,
            'amount' => 10,
        ])->assertNotFound();
        $starterActing->delete("/credit-notes/{$cn->id}")->assertNotFound();

        // Delete in Acme
        $this->actingAs($this->liam)
            ->withSession(['current_org_id' => $this->acme->id])
            ->delete("/credit-notes/{$cn->id}")
            ->assertRedirect();
        $this->assertDatabaseMissing('credit_notes', ['id' => $cn->id]);
    }

    public function test_company_vault_encrypts_reveals_deletes_and_enforces_cross_org_404(): void
    {
        $acmeCompany = Company::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->firstOrFail();

        $acting = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post("/companies/{$acmeCompany->id}/vault", [
            'title' => 'AWS Root IAM Key',
            'username' => 'aws-prod',
            'secret' => 'super_secret_token_9876',
            'host_url' => 'https://console.aws.amazon.com',
            'notes' => 'Break-glass credentials',
        ])->assertRedirect();

        $item = CompanyVaultItem::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->latest('id')
            ->firstOrFail();

        $this->assertNotSame('super_secret_token_9876', $item->secret_encrypted);
        $this->assertArrayNotHasKey('secret_encrypted', $item->toArray());

        // Reveal returns decrypted secret and records audit log
        $acting->getJson("/vault/{$item->id}/reveal")
            ->assertOk()
            ->assertExactJson(['secret' => 'super_secret_token_9876']);

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'action' => 'vault.revealed',
            'resource_id' => $item->id,
        ]);

        // Cross-org create / reveal / delete return 404
        $starterActing = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->starter->id]);
        $starterActing->post("/companies/{$acmeCompany->id}/vault", [
            'title' => 'Hack',
            'secret' => 'x',
        ])->assertNotFound();
        $starterActing->getJson("/vault/{$item->id}/reveal")->assertNotFound();
        $starterActing->delete("/vault/{$item->id}")->assertNotFound();

        // Delete in Acme
        $this->actingAs($this->liam)
            ->withSession(['current_org_id' => $this->acme->id])
            ->delete("/vault/{$item->id}")
            ->assertRedirect();
        $this->assertDatabaseMissing('company_vault_items', ['id' => $item->id]);
    }

    public function test_viewer_is_forbidden_on_all_mutations_and_vault_reveal(): void
    {
        Storage::fake('local');

        $acmeCompany = Company::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->firstOrFail();

        $invoice = Invoice::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $acmeCompany->id,
            'status' => 'sent',
            'issue_date' => now()->toDateString(),
            'total' => 200,
            'amount_paid' => 0,
        ]);

        $storedPath = "org_{$this->acme->id}/attachments/viewer-test.txt";
        Storage::disk('local')->put($storedPath, 'Hello Viewer');
        $file = FileAttachment::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'attachable_type' => 'company',
            'attachable_id' => $acmeCompany->id,
            'uploaded_by' => $this->liam->id,
            'original_name' => 'viewer-test.txt',
            'stored_path' => $storedPath,
            'mime_type' => 'text/plain',
            'size_bytes' => 12,
            'visible_to_client' => false,
        ]);

        $cn = CreditNote::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $acmeCompany->id,
            'status' => 'open',
            'issue_date' => now()->toDateString(),
            'total' => 200,
            'amount_applied' => 0,
        ]);

        $vaultItem = new CompanyVaultItem([
            'org_id' => $this->acme->id,
            'company_id' => $acmeCompany->id,
            'created_by' => $this->liam->id,
            'title' => 'Admin Key',
        ]);
        $vaultItem->setSecret('hidden-value')->save();

        $viewerActing = $this->actingAs($this->viewer)->withSession(['current_org_id' => $this->acme->id]);

        // Allowed reads for viewer
        $viewerActing->get('/credit-notes')->assertOk();
        $viewerActing->get("/files/{$file->id}/download")->assertOk();

        // Forbidden mutations & reveal for viewer
        $viewerActing->post('/files', [
            'file' => UploadedFile::fake()->create('test.txt', 10),
            'attachable_type' => 'company',
            'attachable_id' => $acmeCompany->id,
        ])->assertForbidden();
        $viewerActing->patch("/files/{$file->id}/toggle-client")->assertForbidden();
        $viewerActing->delete("/files/{$file->id}")->assertForbidden();

        $viewerActing->post('/credit-notes', [
            'company_id' => $acmeCompany->id,
            'line_items' => [
                ['description' => 'Item', 'quantity' => 1, 'unit_price' => 50],
            ],
        ])->assertForbidden();
        $viewerActing->post("/credit-notes/{$cn->id}/apply", [
            'invoice_id' => $invoice->id,
            'amount' => 50,
        ])->assertForbidden();
        $viewerActing->delete("/credit-notes/{$cn->id}")->assertForbidden();

        $viewerActing->post("/companies/{$acmeCompany->id}/vault", [
            'title' => 'New Secret',
            'secret' => '1234',
        ])->assertForbidden();
        $viewerActing->getJson("/vault/{$vaultItem->id}/reveal")->assertForbidden();
        $viewerActing->delete("/vault/{$vaultItem->id}")->assertForbidden();
    }

    public function test_media_library_index_batch_upload_photo_pdf_video_receipt_preview_and_metadata_update(): void
    {
        Storage::fake('local');

        $acting = $this->actingAs($this->liam)->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/media')->assertOk();

        // Batch upload a photo, PDF, video, and receipt to workspace media library
        $acting->post('/files', [
            'files' => [
                UploadedFile::fake()->image('office-photo.png', 400, 300),
                UploadedFile::fake()->create('proposal-spec.pdf', 120, 'application/pdf'),
                UploadedFile::fake()->create('demo-walkthrough.mp4', 500, 'video/mp4'),
                UploadedFile::fake()->image('hotel-receipt-2026.jpg', 300, 500),
            ],
            'attachable_type' => 'workspace',
            'category' => 'auto',
            'folder' => 'Brand & Receipts',
            'visible_to_client' => true,
            'description' => 'Batch media upload',
        ])->assertRedirect();

        $uploaded = FileAttachment::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('folder', 'Brand & Receipts')
            ->orderBy('id')
            ->get();

        $this->assertCount(4, $uploaded);
        $this->assertSame('photo', $uploaded[0]->category);
        $this->assertSame('pdf', $uploaded[1]->category);
        $this->assertSame('video', $uploaded[2]->category);
        $this->assertSame('receipt', $uploaded[3]->category);

        // Inline preview works
        $photo = $uploaded[0];
        $acting->get("/files/{$photo->id}/preview")
            ->assertOk()
            ->assertHeader('content-disposition', 'inline; filename="office-photo.png"');

        // Update metadata (category, folder, description, visible_to_client)
        $acting->put("/files/{$photo->id}", [
            'category' => 'receipt',
            'folder' => 'Receipts',
            'description' => 'Reclassified as expense receipt',
            'visible_to_client' => false,
        ])->assertRedirect();

        $photo->refresh();
        $this->assertSame('receipt', $photo->category);
        $this->assertSame('Receipts', $photo->folder);
        $this->assertSame('Reclassified as expense receipt', $photo->description);
        $this->assertFalse($photo->visible_to_client);
    }
}
