<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Company;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\Product;
use App\Models\Subscription;
use App\Models\Ticket;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class SubscriptionTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

    private User $maya;

    private User $viewer;

    private Company $acmeCompany;

    private Company $starterCompany;

    private Product $acmeProduct;

    private Product $starterProduct;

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
        $this->viewer = User::where('email', 'noah@modrixcrm.io')->firstOrFail();

        $this->acmeCompany = Company::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->firstOrFail();

        $this->starterCompany = Company::withoutGlobalScopes()
            ->where('org_id', $this->starter->id)
            ->firstOrFail();

        $this->acmeProduct = Product::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Enterprise Suite',
            'sku' => 'SUB-ENT-01',
            'unit_price' => 12000.00,
            'billing_type' => 'annual',
            'status' => 'active',
        ]);

        $this->starterProduct = Product::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'name' => 'Starter Plan',
            'sku' => 'SUB-STR-01',
            'unit_price' => 99.00,
            'billing_type' => 'monthly',
            'status' => 'active',
        ]);
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_subscription_crud_status_update_and_audit_logs(): void
    {
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $startedAt = now()->toDateString();
        $periodEnd = now()->addMonth()->toDateString();

        // Create
        $acting->post('/subscriptions', [
            'company_id' => $this->acmeCompany->id,
            'product_id' => $this->acmeProduct->id,
            'plan_name' => 'Acme Monthly Expansion',
            'billing_cycle' => 'monthly',
            'amount' => 1500.00,
            'seats' => 15,
            'status' => 'active',
            'started_at' => $startedAt,
            'current_period_end' => $periodEnd,
            'auto_renew' => true,
        ])->assertRedirect('/subscriptions');

        $sub = Subscription::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('plan_name', 'Acme Monthly Expansion')
            ->firstOrFail();

        $this->assertEquals(1500.00, (float) $sub->amount);
        $this->assertSame(15, $sub->seats);
        $this->assertSame('active', $sub->status);
        $this->assertTrue($sub->auto_renew);

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'subscription.created')
                ->where('resource_type', 'subscription')
                ->where('resource_id', $sub->id)
                ->exists()
        );

        // Update
        $acting->put("/subscriptions/{$sub->id}", [
            'company_id' => $this->acmeCompany->id,
            'product_id' => $this->acmeProduct->id,
            'plan_name' => 'Acme Annual Platform',
            'billing_cycle' => 'annual',
            'amount' => 18000.00,
            'seats' => 25,
            'status' => 'active',
            'started_at' => $startedAt,
            'current_period_end' => now()->addYear()->toDateString(),
            'auto_renew' => false,
        ])->assertRedirect();

        $sub->refresh();
        $this->assertSame('Acme Annual Platform', $sub->plan_name);
        $this->assertSame('annual', $sub->billing_cycle);
        $this->assertEquals(18000.00, (float) $sub->amount);
        $this->assertSame(25, $sub->seats);
        $this->assertFalse($sub->auto_renew);

        // Status patch to canceled sets canceled_at
        $acting->patch("/subscriptions/{$sub->id}/status", [
            'status' => 'canceled',
        ])->assertRedirect();

        $sub->refresh();
        $this->assertSame('canceled', $sub->status);
        $this->assertNotNull($sub->canceled_at);

        // Delete
        $acting->delete("/subscriptions/{$sub->id}")->assertRedirect('/subscriptions');
        $this->assertDatabaseMissing('subscriptions', ['id' => $sub->id]);

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'subscription.deleted')
                ->where('resource_id', $sub->id)
                ->exists()
        );
    }

    public function test_mrr_arr_and_company_health_calculation_for_monthly_and_annual(): void
    {
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $baselineSubs = Subscription::withoutGlobalScopes()->where('org_id', $this->acme->id)->get();
        $baselineActive = $baselineSubs->where('status', 'active')->count();
        $baselineMrr = round((float) $baselineSubs->where('status', 'active')->sum(fn (Subscription $s) => $s->mrr()), 2);
        $baselineRenewing = $baselineSubs->whereIn('status', ['active', 'trialing'])
            ->filter(fn (Subscription $s) => $s->current_period_end && $s->current_period_end->between(now()->startOfDay(), now()->addDays(30)->endOfDay()))
            ->count();

        $healthCompany = Company::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Health Score Test Co',
            'domain' => 'healthscore.test',
        ]);

        // Monthly active: MRR = 500
        Subscription::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $healthCompany->id,
            'product_id' => $this->acmeProduct->id,
            'plan_name' => 'Monthly Active Plan',
            'billing_cycle' => 'monthly',
            'amount' => 500.00,
            'seats' => 5,
            'status' => 'active',
            'started_at' => now()->subDays(15)->toDateString(),
            'current_period_end' => now()->addDays(15)->toDateString(),
        ]);

        // Annual active: 12000 / 12 => MRR = 1000
        $annualSub = Subscription::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $healthCompany->id,
            'product_id' => $this->acmeProduct->id,
            'plan_name' => 'Annual Active Plan',
            'billing_cycle' => 'annual',
            'amount' => 12000.00,
            'seats' => 20,
            'status' => 'active',
            'started_at' => now()->subMonths(6)->toDateString(),
            'current_period_end' => now()->addMonths(6)->toDateString(),
        ]);

        // Canceled plan should not contribute to active MRR
        Subscription::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $healthCompany->id,
            'plan_name' => 'Canceled Legacy Plan',
            'billing_cycle' => 'monthly',
            'amount' => 900.00,
            'seats' => 10,
            'status' => 'canceled',
            'started_at' => now()->subMonths(3)->toDateString(),
            'current_period_end' => now()->subDays(10)->toDateString(),
            'canceled_at' => now()->subDays(10),
        ]);

        $this->assertEquals(1000.00, $annualSub->mrr());

        // Add 1 open urgent ticket (-15) and 1 overdue invoice (-20) on healthCompany => health 65
        Ticket::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $healthCompany->id,
            'subject' => 'Urgent Production Outage',
            'status' => 'open',
            'priority' => 'urgent',
        ]);

        Invoice::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $healthCompany->id,
            'status' => 'overdue',
            'issue_date' => now()->subDays(45)->toDateString(),
            'due_date' => now()->subDays(15)->toDateString(),
            'total' => 500.00,
        ]);

        $acting->get('/subscriptions?status=active')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Subscriptions/Index')
                ->has('subscriptions', $baselineActive + 2)
                ->where('kpis.mrr', fn ($v) => abs((float) $v - ($baselineMrr + 1500)) < 0.01)
                ->where('kpis.arr', fn ($v) => abs((float) $v - (($baselineMrr + 1500) * 12)) < 0.01)
                ->where('kpis.activeCount', $baselineActive + 2)
                ->where('kpis.renewingSoonCount', $baselineRenewing + 1)
                ->where('subscriptions', fn ($subs) => collect($subs)->firstWhere('id', $annualSub->id)['company_health'] === 65)
            );
    }

    public function test_generate_renewal_invoice_creates_sequential_invoice_and_advances_period(): void
    {
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $initialPeriodEnd = '2026-12-01';

        $monthlySub = Subscription::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $this->acmeCompany->id,
            'product_id' => $this->acmeProduct->id,
            'plan_name' => 'Renewal Test Monthly',
            'billing_cycle' => 'monthly',
            'amount' => 750.00,
            'seats' => 8,
            'status' => 'active',
            'started_at' => '2026-11-01',
            'current_period_end' => $initialPeriodEnd,
        ]);

        $acting->post("/subscriptions/{$monthlySub->id}/invoice")
            ->assertRedirect();

        $monthlySub->refresh();
        $this->assertSame(
            Carbon::parse($initialPeriodEnd)->addMonth()->toDateString(),
            $monthlySub->current_period_end->toDateString()
        );

        $invoice = Invoice::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('company_id', $this->acmeCompany->id)
            ->latest('id')
            ->firstOrFail();

        $this->assertMatchesRegularExpression('/^INV-\d{4}$/', $invoice->number);
        $this->assertEquals(750.00, (float) $invoice->total);
        $this->assertCount(1, $invoice->lineItems);
        $this->assertStringContainsString('Renewal Test Monthly', $invoice->lineItems->first()->description);

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'subscription.invoice_generated')
                ->where('resource_id', $monthlySub->id)
                ->exists()
        );

        // Annual subscription advances by 1 year
        $annualPeriodEnd = '2026-12-15';
        $annualSub = Subscription::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $this->acmeCompany->id,
            'plan_name' => 'Renewal Test Annual',
            'billing_cycle' => 'annual',
            'amount' => 12000.00,
            'seats' => 20,
            'status' => 'active',
            'started_at' => '2025-12-15',
            'current_period_end' => $annualPeriodEnd,
        ]);

        $acting->post("/subscriptions/{$annualSub->id}/invoice")
            ->assertRedirect();

        $annualSub->refresh();
        $this->assertSame(
            Carbon::parse($annualPeriodEnd)->addYear()->toDateString(),
            $annualSub->current_period_end->toDateString()
        );
    }

    public function test_cross_org_company_and_product_are_rejected(): void
    {
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $acting->post('/subscriptions', [
            'company_id' => $this->starterCompany->id,
            'plan_name' => 'Cross Org Company',
            'billing_cycle' => 'monthly',
            'amount' => 100.00,
            'seats' => 1,
            'started_at' => now()->toDateString(),
            'current_period_end' => now()->addMonth()->toDateString(),
        ])->assertSessionHasErrors('company_id');

        $acting->post('/subscriptions', [
            'company_id' => $this->acmeCompany->id,
            'product_id' => $this->starterProduct->id,
            'plan_name' => 'Cross Org Product',
            'billing_cycle' => 'monthly',
            'amount' => 100.00,
            'seats' => 1,
            'started_at' => now()->toDateString(),
            'current_period_end' => now()->addMonth()->toDateString(),
        ])->assertSessionHasErrors('product_id');
    }

    public function test_tenant_isolation_and_viewer_rbac(): void
    {
        $starterSub = Subscription::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'company_id' => $this->starterCompany->id,
            'plan_name' => 'Starter Labs Only Plan',
            'billing_cycle' => 'monthly',
            'amount' => 199.00,
            'seats' => 3,
            'status' => 'active',
            'started_at' => now()->toDateString(),
            'current_period_end' => now()->addMonth()->toDateString(),
        ]);

        // Acme user cannot view, update, invoice, or delete Starter Labs subscription
        $acmeActing = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $acmeCount = Subscription::withoutGlobalScopes()->where('org_id', $this->acme->id)->count();

        $acmeActing->get('/subscriptions')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Subscriptions/Index')
                ->has('subscriptions', $acmeCount)
                ->where('subscriptions', fn ($subs) => ! collect($subs)->pluck('plan_name')->contains('Starter Labs Only Plan'))
            );

        $acmeActing->put("/subscriptions/{$starterSub->id}", [
            'company_id' => $this->acmeCompany->id,
            'plan_name' => 'Hijacked',
            'billing_cycle' => 'monthly',
            'amount' => 1,
            'started_at' => now()->toDateString(),
            'current_period_end' => now()->addMonth()->toDateString(),
        ])->assertNotFound();

        $acmeActing->patch("/subscriptions/{$starterSub->id}/status", [
            'status' => 'canceled',
        ])->assertNotFound();

        $acmeActing->post("/subscriptions/{$starterSub->id}/invoice")
            ->assertNotFound();

        $acmeActing->delete("/subscriptions/{$starterSub->id}")
            ->assertNotFound();

        // Viewer can read /subscriptions but gets 403 on mutations
        $acmeSub = Subscription::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'company_id' => $this->acmeCompany->id,
            'plan_name' => 'Acme Viewer Read Plan',
            'billing_cycle' => 'monthly',
            'amount' => 299.00,
            'seats' => 5,
            'status' => 'active',
            'started_at' => now()->toDateString(),
            'current_period_end' => now()->addMonth()->toDateString(),
        ]);

        $viewerActing = $this->actingAs($this->viewer)->withSession(['current_org_id' => $this->acme->id]);

        $viewerActing->get('/subscriptions')->assertOk();

        $viewerActing->post('/subscriptions', [
            'company_id' => $this->acmeCompany->id,
            'plan_name' => 'Viewer Forbidden',
            'billing_cycle' => 'monthly',
            'amount' => 100.00,
            'started_at' => now()->toDateString(),
            'current_period_end' => now()->addMonth()->toDateString(),
        ])->assertForbidden();

        $viewerActing->put("/subscriptions/{$acmeSub->id}", [
            'company_id' => $this->acmeCompany->id,
            'plan_name' => 'Viewer Forbidden Update',
            'billing_cycle' => 'monthly',
            'amount' => 100.00,
            'started_at' => now()->toDateString(),
            'current_period_end' => now()->addMonth()->toDateString(),
        ])->assertForbidden();

        $viewerActing->patch("/subscriptions/{$acmeSub->id}/status", [
            'status' => 'canceled',
        ])->assertForbidden();

        $viewerActing->post("/subscriptions/{$acmeSub->id}/invoice")
            ->assertForbidden();

        $viewerActing->delete("/subscriptions/{$acmeSub->id}")
            ->assertForbidden();
    }
}
