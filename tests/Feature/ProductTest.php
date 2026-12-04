<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Organization;
use App\Models\Product;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ProductTest extends TestCase
{
    use RefreshDatabase;

    private Organization $acme;

    private Organization $starter;

    private User $alex;

    private User $maya;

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
        $this->maya = User::where('email', 'maya@modrixcrm.io')->firstOrFail();
        $this->viewer = User::where('email', 'noah@modrixcrm.io')->firstOrFail();
    }

    protected function tearDown(): void
    {
        TenantContext::clear();
        parent::tearDown();
    }

    public function test_product_crud_and_filtering_with_audit_logs(): void
    {
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        // Create
        $acting->post('/products', [
            'name' => 'Modrix AI Addon',
            'sku' => 'MOD-AI-PRO',
            'category' => 'Add-ons',
            'description' => 'Unlimited AI summaries and forecasting.',
            'unit_price' => 299.50,
            'currency' => 'USD',
            'billing_type' => 'monthly',
            'status' => 'active',
            'taxable' => true,
            'stock_qty' => 50,
        ])->assertRedirect('/products');

        $product = Product::withoutGlobalScopes()
            ->where('org_id', $this->acme->id)
            ->where('sku', 'MOD-AI-PRO')
            ->firstOrFail();

        $this->assertSame('Modrix AI Addon', $product->name);
        $this->assertEquals(299.50, (float) $product->unit_price);
        $this->assertTrue($product->taxable);
        $this->assertSame(50, $product->stock_qty);

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'product.created')
                ->where('resource_type', 'product')
                ->where('resource_id', $product->id)
                ->exists()
        );

        // Index renders Inertia component with filters and KPIs
        $acting->get('/products?search=MOD-AI&status=active&category=Add-ons&billing_type=monthly')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Products/Index')
                ->has('products', 1)
                ->where('products.0.sku', 'MOD-AI-PRO')
                ->has('kpis.total')
                ->has('kpis.active')
                ->has('kpis.recurring')
                ->has('kpis.avgPrice')
            );

        // Update
        $acting->put("/products/{$product->id}", [
            'name' => 'Modrix AI Copilot Suite',
            'sku' => 'MOD-AI-PRO',
            'category' => 'AI Modules',
            'description' => 'Updated description',
            'unit_price' => 349.00,
            'currency' => 'USD',
            'billing_type' => 'annual',
            'status' => 'active',
            'taxable' => false,
            'stock_qty' => null,
        ])->assertRedirect();

        $product->refresh();
        $this->assertSame('Modrix AI Copilot Suite', $product->name);
        $this->assertSame('AI Modules', $product->category);
        $this->assertEquals(349.00, (float) $product->unit_price);
        $this->assertSame('annual', $product->billing_type);
        $this->assertFalse($product->taxable);
        $this->assertNull($product->stock_qty);

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'product.updated')
                ->where('resource_id', $product->id)
                ->exists()
        );

        // Delete
        $acting->delete("/products/{$product->id}")->assertRedirect('/products');
        $this->assertDatabaseMissing('products', ['id' => $product->id]);

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'product.deleted')
                ->where('resource_id', $product->id)
                ->exists()
        );
    }

    public function test_sku_is_unique_per_organization_but_reusable_across_orgs(): void
    {
        $acmeActing = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $acmeActing->post('/products', [
            'name' => 'Core License',
            'sku' => 'SKU-CORE-01',
            'unit_price' => 100,
            'billing_type' => 'monthly',
        ])->assertRedirect('/products');

        // Duplicate SKU in same org fails
        $acmeActing->post('/products', [
            'name' => 'Duplicate Core License',
            'sku' => 'SKU-CORE-01',
            'unit_price' => 150,
            'billing_type' => 'monthly',
        ])->assertSessionHasErrors('sku');

        // Same SKU in Starter Labs succeeds
        $starterActing = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->starter->id]);
        $starterActing->post('/products', [
            'name' => 'Starter Core License',
            'sku' => 'SKU-CORE-01',
            'unit_price' => 49,
            'billing_type' => 'monthly',
        ])->assertRedirect('/products');

        $this->assertSame(
            2,
            Product::withoutGlobalScopes()->where('sku', 'SKU-CORE-01')->count()
        );
    }

    public function test_status_toggle_and_catalog_json_endpoint(): void
    {
        $acting = $this->actingAs($this->maya)->withSession(['current_org_id' => $this->acme->id]);

        $activeProduct = Product::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Active Service',
            'sku' => 'ACT-001',
            'unit_price' => 500,
            'billing_type' => 'one_time',
            'status' => 'active',
        ]);

        $draftProduct = Product::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Draft Service',
            'sku' => 'DRF-001',
            'unit_price' => 750,
            'billing_type' => 'monthly',
            'status' => 'draft',
        ]);

        // Starter Labs active product should not show up in Acme's catalog
        Product::withoutGlobalScopes()->create([
            'org_id' => $this->starter->id,
            'name' => 'Starter Only Product',
            'sku' => 'STR-001',
            'unit_price' => 99,
            'billing_type' => 'monthly',
            'status' => 'active',
        ]);

        $acting->getJson('/products/catalog')
            ->assertOk()
            ->assertJsonFragment(['sku' => 'ACT-001'])
            ->assertJsonMissing(['sku' => 'DRF-001'])
            ->assertJsonMissing(['sku' => 'STR-001']);

        // Toggle draft -> active
        $acting->patch("/products/{$draftProduct->id}/status", [
            'status' => 'active',
        ])->assertRedirect();

        $this->assertSame('active', $draftProduct->fresh()->status);

        $this->assertTrue(
            AuditLog::withoutGlobalScopes()
                ->where('org_id', $this->acme->id)
                ->where('action', 'product.status_updated')
                ->where('resource_id', $draftProduct->id)
                ->exists()
        );

        // Toggle active -> archived removes it from catalog
        $acting->patch("/products/{$activeProduct->id}/status", [
            'status' => 'archived',
        ])->assertRedirect();

        $acting->getJson('/products/catalog')
            ->assertOk()
            ->assertJsonFragment(['sku' => 'DRF-001'])
            ->assertJsonMissing(['sku' => 'ACT-001']);
    }

    public function test_tenant_isolation_blocks_cross_org_product_access(): void
    {
        $acmeProduct = Product::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Acme Secret SKU',
            'sku' => 'ACME-SEC-99',
            'unit_price' => 999,
            'billing_type' => 'annual',
            'status' => 'active',
        ]);

        $starterActing = $this->actingAs($this->alex)->withSession(['current_org_id' => $this->starter->id]);

        $starterActing->get('/products')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Products/Index')
                ->where('products', fn ($items) => collect($items)->where('sku', 'ACME-SEC-99')->isEmpty())
            );

        $starterActing->getJson('/products/catalog')
            ->assertOk()
            ->assertJsonMissing(['sku' => 'ACME-SEC-99']);

        $starterActing->put("/products/{$acmeProduct->id}", [
            'name' => 'Hacked',
            'sku' => 'ACME-SEC-99',
            'unit_price' => 1,
            'billing_type' => 'one_time',
        ])->assertNotFound();

        $starterActing->patch("/products/{$acmeProduct->id}/status", [
            'status' => 'archived',
        ])->assertNotFound();

        $starterActing->delete("/products/{$acmeProduct->id}")->assertNotFound();
    }

    public function test_viewer_can_read_products_but_gets_403_on_mutations(): void
    {
        $product = Product::withoutGlobalScopes()->create([
            'org_id' => $this->acme->id,
            'name' => 'Viewer Test Product',
            'sku' => 'VIEW-001',
            'unit_price' => 199,
            'billing_type' => 'monthly',
            'status' => 'active',
        ]);

        $viewerActing = $this->actingAs($this->viewer)->withSession(['current_org_id' => $this->acme->id]);

        $viewerActing->get('/products')->assertOk();
        $viewerActing->getJson('/products/catalog')->assertOk();

        $viewerActing->post('/products', [
            'name' => 'Blocked',
            'sku' => 'BLK-001',
            'unit_price' => 10,
            'billing_type' => 'one_time',
        ])->assertForbidden();

        $viewerActing->put("/products/{$product->id}", [
            'name' => 'Blocked Update',
            'sku' => 'VIEW-001',
            'unit_price' => 20,
            'billing_type' => 'monthly',
        ])->assertForbidden();

        $viewerActing->patch("/products/{$product->id}/status", [
            'status' => 'archived',
        ])->assertForbidden();

        $viewerActing->delete("/products/{$product->id}")->assertForbidden();
    }
}
