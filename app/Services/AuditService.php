<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Support\TenantContext;
use Illuminate\Support\Facades\Auth;

class AuditService
{
    public function record(
        string $action,
        string $resourceType,
        ?int $resourceId = null,
        array $metadata = [],
        ?int $actorId = null
    ): ?AuditLog {
        $orgId = TenantContext::id() ?? ($metadata['org_id'] ?? null);

        if ($orgId === null) {
            return null;
        }

        return AuditLog::withoutGlobalScopes()->create([
            'org_id' => $orgId,
            'actor_id' => $actorId ?? Auth::id(),
            'action' => $action,
            'resource_type' => $resourceType,
            'resource_id' => $resourceId,
            'metadata' => $metadata ?: null,
        ]);
    }
}
