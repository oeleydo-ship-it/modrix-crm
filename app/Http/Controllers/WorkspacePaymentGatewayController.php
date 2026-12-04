<?php

namespace App\Http\Controllers;

use App\Models\WorkspacePaymentGateway;
use App\Services\AuditService;
use App\Services\WorkspacePaymentGatewayService;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class WorkspacePaymentGatewayController extends Controller
{
    public function __construct(
        private readonly WorkspacePaymentGatewayService $gateways,
        private readonly AuditService $audit,
    ) {}

    public function store(Request $request): RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org, 403, 'No active workspace.');

        if (! $org->hasPlanFeature('payment_gateways')) {
            return redirect()->back()->with('error', 'Payment gateways are not enabled on your current plan. Upgrade your workspace plan in Settings.');
        }

        $validated = $request->validate([
            'provider' => ['required', 'string', Rule::in(WorkspacePaymentGateway::PROVIDERS)],
            'display_name' => ['required', 'string', 'max:120'],
            'mode' => ['nullable', 'string', Rule::in(['sandbox', 'live'])],
            'is_enabled' => ['nullable', 'boolean'],
            'is_default' => ['nullable', 'boolean'],
            'supported_currencies' => ['nullable'],
            'credentials' => ['nullable', 'array'],
        ]);

        $gateway = $this->gateways->saveGateway($org, $validated);

        $this->audit->record('workspace_gateway.created', 'workspace_payment_gateway', $gateway->id, [
            'provider' => $gateway->provider,
            'display_name' => $gateway->display_name,
            'mode' => $gateway->mode,
        ]);

        return redirect()->back()->with('success', "Connected {$gateway->display_name} ({$gateway->providerLabel()}).");
    }

    public function update(Request $request, WorkspacePaymentGateway $gateway): RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org || $gateway->org_id !== $org->id, 404);

        $validated = $request->validate([
            'display_name' => ['required', 'string', 'max:120'],
            'mode' => ['nullable', 'string', Rule::in(['sandbox', 'live'])],
            'is_enabled' => ['nullable', 'boolean'],
            'is_default' => ['nullable', 'boolean'],
            'supported_currencies' => ['nullable'],
            'credentials' => ['nullable', 'array'],
        ]);

        $updated = $this->gateways->saveGateway($org, $validated, $gateway);

        $this->audit->record('workspace_gateway.updated', 'workspace_payment_gateway', $updated->id, [
            'provider' => $updated->provider,
            'display_name' => $updated->display_name,
            'mode' => $updated->mode,
        ]);

        return redirect()->back()->with('success', "Updated {$updated->display_name}.");
    }

    public function test(WorkspacePaymentGateway $gateway): RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org || $gateway->org_id !== $org->id, 404);

        $result = $this->gateways->testConnection($gateway);

        if ($result['ok']) {
            return redirect()->back()->with('success', $result['message']);
        }

        return redirect()->back()->with('error', $result['message']);
    }

    public function setDefault(WorkspacePaymentGateway $gateway): RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org || $gateway->org_id !== $org->id, 404);

        $this->gateways->saveGateway($org, ['is_default' => true, 'is_enabled' => true], $gateway);

        return redirect()->back()->with('success', "{$gateway->display_name} set as default payment gateway.");
    }

    public function toggle(WorkspacePaymentGateway $gateway): RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org || $gateway->org_id !== $org->id, 404);

        $gateway->update(['is_enabled' => ! $gateway->is_enabled]);
        $state = $gateway->is_enabled ? 'enabled' : 'disabled';

        return redirect()->back()->with('success', "{$gateway->display_name} {$state}.");
    }

    public function destroy(WorkspacePaymentGateway $gateway): RedirectResponse
    {
        $org = TenantContext::organization();
        abort_if(! $org || $gateway->org_id !== $org->id, 404);

        $id = $gateway->id;
        $name = $gateway->display_name;
        $wasDefault = $gateway->is_default;

        $gateway->delete();

        if ($wasDefault) {
            $next = WorkspacePaymentGateway::query()
                ->where('org_id', $org->id)
                ->where('is_enabled', true)
                ->orderBy('id')
                ->first();
            if ($next) {
                $next->update(['is_default' => true]);
            }
        }

        $this->audit->record('workspace_gateway.deleted', 'workspace_payment_gateway', $id, [
            'display_name' => $name,
        ]);

        return redirect()->back()->with('success', "Removed {$name}.");
    }
}
