<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Route as RoutingRoute;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Opens every GET page with the demo data and fails on any server error.
 */
class AllPagesLoadTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        Http::fake();
        $this->seed();
        TenantContext::clear();
    }

    /** @return array<string, array{string, bool}> */
    public static function visitors(): array
    {
        return [
            'workspace owner' => ['alex@modrixcrm.io', true],
            'workspace viewer' => ['noah@modrixcrm.io', true],
            'super admin without a workspace' => ['superadmin@modrixcrm.io', false],
            'new workspace without data' => ['fresh@example.com', false],
            'guest' => ['', false],
        ];
    }

    #[DataProvider('visitors')]
    public function test_every_page_loads(string $email, bool $inAcme): void
    {
        $acme = Organization::where('slug', 'acme-corp')->firstOrFail();

        if ($email === 'fresh@example.com') {
            $user = User::factory()->create(['email' => $email]);
            $this->actingAs($user)->post('/organizations', ['name' => 'Fresh Co'])->assertRedirect('/onboarding');
        } else {
            $user = User::where('email', $email)->first();
        }

        $failures = [];
        $opened = 0;

        foreach (Route::getRoutes() as $route) {
            if (! in_array('GET', $route->methods(), true)) {
                continue;
            }

            $path = $this->pathFor($route, $acme);
            if ($path === null) {
                continue;
            }

            TenantContext::clear();
            if ($user) {
                $this->actingAs($user);
            }
            if ($inAcme) {
                $this->withSession(['current_org_id' => $acme->id]);
            }

            $response = $this->get($path);
            $opened++;

            if ($response->getStatusCode() >= 500) {
                $failures[] = $path.' → '.$response->getStatusCode().' '.($response->exception?->getMessage() ?? '');
            }
        }

        $this->assertSame([], $failures);
        $this->assertGreaterThan(80, $opened);
    }

    /**
     * Fill route parameters with an existing record. Returns null when the demo
     * data has no such record.
     */
    private function pathFor(RoutingRoute $route, Organization $org): ?string
    {
        $path = '/'.ltrim($route->uri(), '/');

        if (preg_match_all('/\{(\w+)\??\}/', $path, $matches) === 0) {
            return $path;
        }

        foreach ($matches[1] as $name) {
            $model = $this->modelFor($route, $name);
            $record = $model
                ? $model::withoutGlobalScopes()->when(
                    in_array('org_id', $model->getFillable(), true),
                    fn ($query) => $query->where('org_id', $org->id),
                )->first()
                : null;

            if (! $record) {
                return null;
            }

            $path = (string) preg_replace('/\{'.$name.'\??\}/', (string) $record->getRouteKey(), $path);
        }

        return $path;
    }

    private function modelFor(RoutingRoute $route, string $name): ?Model
    {
        foreach ($route->signatureParameters() as $parameter) {
            $type = $parameter->getType();
            if ($parameter->getName() === $name && $type instanceof \ReflectionNamedType
                && is_subclass_of($type->getName(), Model::class)) {
                return new ($type->getName());
            }
        }

        $class = 'App\\Models\\'.ucfirst($name);

        return class_exists($class) && is_subclass_of($class, Model::class) ? new $class : null;
    }
}
