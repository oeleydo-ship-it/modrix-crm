<?php

namespace Tests\Feature;

use App\Mail\ContactTemplateMail;
use App\Models\Activity;
use App\Models\AuditLog;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Deal;
use App\Models\EmailTemplate;
use App\Models\Organization;
use App\Models\User;
use App\Support\TenantContext;
use Database\Seeders\EmailTemplateSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ReportsImportTemplatesTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

    private User $liam;

    private User $noah;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
        $this->seed(EmailTemplateSeeder::class);
        TenantContext::clear();

        $this->acme = Organization::where('slug', 'acme-corp')->firstOrFail();
        $this->starter = Organization::where('slug', 'starter-labs')->firstOrFail();
        $this->alex = User::where('email', 'alex@modrixcrm.io')->firstOrFail();
        $this->liam = User::where('email', 'liam@modrixcrm.io')->firstOrFail();
        $this->noah = User::where('email', 'noah@modrixcrm.io')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_reports_index_renders_analytics_and_respects_date_filter_and_tenant_isolation(): void
    {
        $actingAcme = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $actingAcme->get('/reports')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Reports/Index')
                ->has('revenueByMonth', 12)
                ->has('pipelineForecast')
                ->has('winLossByOwner', 4)
                ->has('dealVelocity', 6)
                ->has('leadFunnel', 5)
                ->has('projectHours', 3)
                ->has('taskCompletionTrend')
                ->where('summary.wonRevenue', 193000)
            );

        // Date filter that excludes current seeded window yields 0 won revenue
        $actingAcme->get('/reports?from=2020-01-01&to=2020-12-31')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Reports/Index')
                ->where('filters.from', '2020-01-01')
                ->where('filters.to', '2020-12-31')
                ->where('summary.wonRevenue', 0)
            );

        // Tenant isolation: Starter Labs sees only its own data (0 won revenue, 1 owner, 1 project)
        $actingStarter = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->starter->id]);

        $actingStarter->get('/reports')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Reports/Index')
                ->has('winLossByOwner', 1)
                ->has('projectHours', 1)
                ->where('summary.wonRevenue', 0)
            );
    }

    public function test_reports_and_crm_csv_exports_are_streamed_and_org_scoped(): void
    {
        $actingStarter = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->starter->id]);

        $dealsExport = $actingStarter->get('/reports/export?type=deals');
        $dealsExport->assertOk();
        $this->assertStringContainsString('text/csv', (string) $dealsExport->headers->get('content-type'));
        $dealsCsv = $dealsExport->streamedContent();
        $this->assertStringContainsString('Apex Annual Team Plan', $dealsCsv);
        $this->assertStringNotContainsString('Vanguard Enterprise Platform Rollout', $dealsCsv);

        $revenueExport = $actingStarter->get('/reports/export?type=revenue');
        $revenueExport->assertOk();
        $this->assertStringContainsString('Won Deals Count', $revenueExport->streamedContent());

        $contactsCsv = $actingStarter->get('/contacts/export.csv')->assertOk()->streamedContent();
        $this->assertStringContainsString('Jordan Blake', $contactsCsv);
        $this->assertStringNotContainsString('Elena Rostova', $contactsCsv);

        $companiesCsv = $actingStarter->get('/companies/export.csv')->assertOk()->streamedContent();
        $this->assertStringContainsString('Apex Indie Studio', $companiesCsv);
        $this->assertStringNotContainsString('Vanguard Cloud Systems', $companiesCsv);

        $dealsListCsv = $actingStarter->get('/deals/export.csv')->assertOk()->streamedContent();
        $this->assertStringContainsString('Apex Annual Team Plan', $dealsListCsv);
        $this->assertStringNotContainsString('Vanguard Enterprise Platform Rollout', $dealsListCsv);
    }

    public function test_csv_import_contacts_and_companies_with_mapping_dedupe_errors_and_audit(): void
    {
        $acting = $this->actingAs($this->liam)
            ->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/import')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('Import/Index'));

        // Contacts CSV:
        // Row 2: Valid new contact linked to Vanguard Cloud Systems
        // Row 3: Duplicate of existing seeded Elena (ELENA@vanguardcloud.io) -> skipped
        // Row 4: Missing name -> row error
        // Row 5: Invalid email -> row error
        $contactsCsv = implode("\n", [
            'Full Name,Work Email,Job Title,Account,Status,Score',
            'Nora Lindqvist,nora@vanguardcloud.io,Director of QA,Vanguard Cloud Systems,qualified,88',
            'Elena Dup,ELENA@vanguardcloud.io,VP Eng,Vanguard Cloud Systems,customer,95',
            ',missingname@example.com,Engineer,Vanguard Cloud Systems,new,50',
            'Bad Email User,not-an-email,Analyst,Vanguard Cloud Systems,new,50',
        ]);

        $file = UploadedFile::fake()->createWithContent('contacts.csv', $contactsCsv);

        $response = $acting->postJson('/import/contacts', [
            'file' => $file,
            'duplicate_mode' => 'skip',
            'mapping' => json_encode([
                'name' => 'Full Name',
                'email' => 'Work Email',
                'role_title' => 'Job Title',
                'company' => 'Account',
                'lead_status' => 'Status',
                'lead_score' => 'Score',
            ]),
        ]);

        $response->assertOk()
            ->assertJsonPath('imported', 1)
            ->assertJsonPath('skipped', 1)
            ->assertJsonCount(2, 'errors');

        $nora = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('email', 'nora@vanguardcloud.io')
            ->first();
        $this->assertNotNull($nora);
        $this->assertSame('qualified', $nora->lead_status);
        $this->assertSame(88, $nora->lead_score);

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'actor_id' => $this->liam->id,
            'action' => 'import.contacts',
        ]);

        // Companies CSV:
        // Row 2: Valid new company
        // Row 3: Duplicate domain (https://www.vanguardcloud.io) -> skipped
        // Row 4: Invalid ARR -> row error
        $companiesCsv = implode("\n", [
            'name,domain,industry,size,arr,location',
            'Quantum Mesh Inc,quantummesh.io,Infrastructure,100-200,150000,Denver CO',
            'Vanguard Duplicate,https://www.vanguardcloud.io/,Cloud,500-1000,240000,SF',
            'Broken ARR Co,brokenarr.io,SaaS,10-50,not_a_number,NY',
        ]);

        $companyFile = UploadedFile::fake()->createWithContent('companies.csv', $companiesCsv);

        $acting->postJson('/import/companies', [
            'file' => $companyFile,
            'duplicate_mode' => 'skip',
        ])
            ->assertOk()
            ->assertJsonPath('imported', 1)
            ->assertJsonPath('skipped', 1)
            ->assertJsonCount(1, 'errors');

        $this->assertDatabaseHas('companies', [
            'org_id' => $this->acme->id,
            'domain' => 'quantummesh.io',
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'org_id' => $this->acme->id,
            'actor_id' => $this->liam->id,
            'action' => 'import.companies',
        ]);
    }

    public function test_email_templates_crud_ai_improve_and_send_email_with_merge_fields(): void
    {
        Mail::fake();

        $acting = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id]);

        $acting->get('/email-templates')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('EmailTemplates/Index')
                ->has('templates', 4)
            );

        // Create template
        $acting->post('/email-templates', [
            'name' => 'Q4 Renewal Check-In',
            'category' => 'renewal',
            'subject' => 'Renewal review for {{company.name}} — {{deal.title}}',
            'body' => 'Hi {{contact.name}}, checking in on {{deal.title}}. Best, {{user.name}}',
        ])->assertRedirect();

        $template = EmailTemplate::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'Q4 Renewal Check-In')
            ->firstOrFail();

        // Update template
        $acting->put("/email-templates/{$template->id}", [
            'name' => 'Q4 Renewal Check-In Updated',
            'category' => 'renewal',
            'subject' => 'Renewal for {{company.name}} ({{deal.title}})',
            'body' => 'Hello {{contact.name}}, excited to review {{deal.title}} with {{company.name}}. Regards, {{user.name}}',
        ])->assertRedirect();

        $template->refresh();
        $this->assertSame('Q4 Renewal Check-In Updated', $template->name);

        // AI improve consumes 1 credit and returns improved body preserving merge tags
        $creditsBefore = $this->acme->fresh()->ai_credits_used;
        $acting->postJson('/email-templates/ai-improve', [
            'subject' => $template->subject,
            'body' => $template->body,
            'tone' => 'persuasive',
        ])
            ->assertOk()
            ->assertJsonStructure(['improved_body', 'provider', 'model', 'aiQuota']);
        $this->assertSame($creditsBefore + 1, $this->acme->fresh()->ai_credits_used);

        // Send email to Elena Rostova using template + deal
        $elena = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('email', 'elena@vanguardcloud.io')
            ->firstOrFail();
        $deal = Deal::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('contact_id', $elena->id)
            ->firstOrFail();

        $acting->post("/contacts/{$elena->id}/send-email", [
            'template_id' => $template->id,
            'deal_id' => $deal->id,
        ])->assertRedirect();

        Mail::assertSent(ContactTemplateMail::class, function (ContactTemplateMail $mail) use ($elena, $deal) {
            return $mail->hasTo($elena->email)
                && str_contains($mail->emailSubject, 'Vanguard Cloud Systems')
                && str_contains($mail->emailSubject, $deal->title)
                && str_contains($mail->emailBody, 'Elena Rostova')
                && str_contains($mail->emailBody, 'Alex Rivera');
        });

        $activity = Activity::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('contact_id', $elena->id)
            ->where('type', 'email')
            ->latest('id')
            ->first();

        $this->assertNotNull($activity);
        $this->assertStringContainsString('Vanguard Cloud Systems', $activity->subject);
        $this->assertStringContainsString('Elena Rostova', (string) $activity->body);

        // Tenant isolation: Starter Labs cannot edit/delete Acme's template or send email to Acme's contact
        $actingStarter = $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->starter->id]);

        $actingStarter->put("/email-templates/{$template->id}", [
            'name' => 'Cross Tenant Hack',
            'subject' => 'Hack',
            'body' => 'Hack',
        ])->assertNotFound();

        $actingStarter->post("/contacts/{$elena->id}/send-email", [
            'subject' => 'Cross Tenant',
            'body' => 'Blocked',
        ])->assertNotFound();

        // Delete template (restore Acme org session after cross-tenant check)
        $this->actingAs($this->alex)
            ->withSession(['current_org_id' => $this->acme->id])
            ->delete("/email-templates/{$template->id}")
            ->assertRedirect();
        $this->assertDatabaseMissing('email_templates', ['id' => $template->id]);

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'contact.email_sent')
                ->exists()
        );
    }

    public function test_viewer_can_read_reports_exports_and_templates_but_gets_403_on_mutations(): void
    {
        $template = EmailTemplate::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->firstOrFail();
        $contact = Contact::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->firstOrFail();

        $actingViewer = $this->actingAs($this->noah)
            ->withSession(['current_org_id' => $this->acme->id]);

        // Read endpoints succeed
        $actingViewer->get('/reports')->assertOk();
        $actingViewer->get('/reports/export?type=deals')->assertOk();
        $actingViewer->get('/contacts/export.csv')->assertOk();
        $actingViewer->get('/deals/export.csv')->assertOk();
        $actingViewer->get('/companies/export.csv')->assertOk();
        $actingViewer->get('/import')->assertOk();
        $actingViewer->get('/email-templates')->assertOk();

        // Mutations return 403
        $file = UploadedFile::fake()->createWithContent('c.csv', "name,email\nTest,t@example.com");
        $actingViewer->post('/import/contacts', ['file' => $file])->assertForbidden();
        $actingViewer->post('/import/companies', ['file' => $file])->assertForbidden();

        $actingViewer->post('/email-templates', [
            'name' => 'Blocked',
            'subject' => 'Blocked',
            'body' => 'Blocked',
        ])->assertForbidden();
        $actingViewer->put("/email-templates/{$template->id}", [
            'name' => 'Blocked',
            'subject' => 'Blocked',
            'body' => 'Blocked',
        ])->assertForbidden();
        $actingViewer->delete("/email-templates/{$template->id}")->assertForbidden();
        $actingViewer->post('/email-templates/ai-improve', ['body' => 'Blocked'])->assertForbidden();
        $actingViewer->post("/contacts/{$contact->id}/send-email", [
            'subject' => 'Blocked',
            'body' => 'Blocked',
        ])->assertForbidden();
    }
}
