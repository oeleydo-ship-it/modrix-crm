<?php

namespace Tests;

use App\Support\TenantContext;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /**
     * Tests switch users inside one session, which no real visitor can do.
     * Drop the previous user's password marker, or AuthenticateSession would
     * (rightly) treat the session as stale and sign the new user out.
     */
    public function be(Authenticatable $user, $guard = null)
    {
        $session = $this->app['session'];

        if ($session->has('password_hash_web')) {
            $session->forget('password_hash_web');
            $session->save();
        }

        return parent::be($user, $guard);
    }

    protected function tearDown(): void
    {
        // Static state would otherwise carry the workspace into the next test.
        TenantContext::clear();

        parent::tearDown();
    }
}
