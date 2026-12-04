<?php

namespace Tests\Feature;

use App\Models\Contract;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\Project;
use App\Models\Quote;
use App\Models\Ticket;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ModuleSetupTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

    private User $maya;

    private User $liam;

    private User $noah;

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
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_setup_page_renders_and_rbac_enforced_for_updates(): void
    {
        $this->actingAs($this->maya)
            ->withSession(['current_org_id' => $this->acme->id])
            ->get('/setup')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Setup/Index')
                ->has('setup.modules')
                ->has('setup.companies')
                ->has('setup.contacts')
                ->has('setup.deals')
                ->has('setup.sales')
                ->has('setup.projects')
                ->has('setup.tasks')
                ->has('setup.support')
                ->has('moduleSetup')
            );

        // Member and viewer cannot mutate module setup
        $this->actingAs($this->liam)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patchJson('/setup/modules', [
                'config' => ['credit_notes' => false],
            ])
            ->assertForbidden();

        $this->actingAs($this->noah)
            ->withSession(['current_org_id' => $this->acme->id])
            ->patchJson('/setup/sales', [
                'config' => ['invoice_prefix' => 'X-'],
            ])
            ->assertForbidden();
    }

    public function test_updating_modules_sales_projects_and_support_setup_drives_feature_behavior(): void
    {
        $admin = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        // 1. Toggle modules visibility
        $admin->patchJson('/setup/modules', [
            'config' => [
                'credit_notes' => false,
                'sequences' => false,
                'invoices' => true,
            ],
        ])->assertOk()
            ->assertJsonPath('setup.modules.credit_notes', false)
            ->assertJsonPath('setup.modules.sequences', false)
            ->assertJsonPath('setup.modules.invoices', true);

        // 2. Customize Sales & Billing setup (prefixes, currency, tax presets)
        $admin->patchJson('/setup/sales', [
            'config' => [
                'invoice_prefix' => 'BILL-',
                'quote_prefix' => 'EST-',
                'contract_prefix' => 'AGR-',
                'default_currency' => 'EUR',
                'default_tax_rate' => 19,
                'invoice_payment_terms' => 15,
                'tax_presets' => [
                    ['name' => 'DE VAT', 'rate' => 19],
                ],
            ],
        ])->assertOk()
            ->assertJsonPath('setup.sales.invoice_prefix', 'BILL-')
            ->assertJsonPath('setup.sales.quote_prefix', 'EST-')
            ->assertJsonPath('setup.sales.contract_prefix', 'AGR-');

        $this->acme->refresh();
        $this->assertSame('BILL-', $this->acme->resolvedSettings()['invoice_prefix']);
        $this->assertSame('EUR', $this->acme->resolvedSettings()['default_currency']);

        // Verify new Quote, Invoice, and Contract use the configured prefixes for Acme
        TenantContext::set($this->acme, 'admin');
        $quote = Quote::create([
            'org_id' => $this->acme->id,
            'status' => 'draft',
            'currency' => 'EUR',
        ]);
        $invoice = Invoice::create([
            'org_id' => $this->acme->id,
            'status' => 'draft',
            'currency' => 'EUR',
        ]);
        $contract = Contract::create([
            'org_id' => $this->acme->id,
            'title' => 'Custom Prefix Contract',
            'value' => 5000,
            'terms' => 'Standard MSA terms',
        ]);
        TenantContext::clear();

        $this->assertStringStartsWith('EST-', $quote->number);
        $this->assertStringStartsWith('BILL-', $invoice->number);
        $this->assertStringStartsWith('AGR-', $contract->number);

        // Starter Labs remains isolated with default INV- prefix
        TenantContext::set($this->starter, 'owner');
        $starterInv = Invoice::create([
            'org_id' => $this->starter->id,
            'status' => 'draft',
        ]);
        TenantContext::clear();
        $this->assertStringStartsWith('INV-', $starterInv->number);

        // 3. Customize Projects setup (auto-create default milestones)
        $admin->patchJson('/setup/projects', [
            'config' => [
                'default_hourly_rate' => 220,
                'default_status' => 'active',
                'default_priority' => 'high',
                'auto_create_default_milestones' => true,
                'default_milestones' => ['Alpha Kickoff', 'Beta Launch'],
            ],
        ])->assertOk();

        $admin->post('/projects', [
            'name' => 'Auto Milestone Project',
            'budget' => 12000,
        ])->assertRedirect();

        $createdProject = Project::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('name', 'Auto Milestone Project')
            ->firstOrFail();

        $this->assertSame('active', $createdProject->status);
        $this->assertSame('high', $createdProject->priority);
        $this->assertSame(2, $createdProject->milestones()->count());

        // 4. Customize Support setup (ticket prefix, auto SLA, predefined replies)
        $admin->patchJson('/setup/support', [
            'config' => [
                'ticket_prefix' => 'SUP-',
                'auto_assign_sla' => true,
                'sla_hours' => ['low' => 48, 'medium' => 24, 'high' => 8, 'urgent' => 2],
                'require_resolution_on_resolved' => true,
                'predefined_replies' => [
                    ['title' => 'Fast Canned', 'body' => 'We are on it!'],
                ],
            ],
        ])->assertOk();

        $admin->post('/tickets', [
            'subject' => 'Custom prefix & auto SLA ticket',
            'priority' => 'urgent',
            'category' => 'support',
        ])->assertRedirect();

        $ticket = Ticket::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('subject', 'Custom prefix & auto SLA ticket')
            ->firstOrFail();

        $this->assertStringStartsWith('SUP-', $ticket->number);
        $this->assertNotNull($ticket->sla_due_at);

        // 5. Reset section restores defaults
        $admin->postJson('/setup/reset', ['section' => 'sales'])
            ->assertOk()
            ->assertJsonPath('setup.sales.invoice_prefix', 'INV-');
    }
}
