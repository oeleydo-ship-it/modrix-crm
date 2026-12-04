<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\CompanyVaultItem;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class CompanyVaultController extends Controller
{
    public function store(Request $request, Company $company, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'username' => ['nullable', 'string', 'max:255'],
            'secret' => ['required', 'string', 'max:5000'],
            'host_url' => ['nullable', 'string', 'max:500'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $item = new CompanyVaultItem([
            'org_id' => $company->org_id,
            'company_id' => $company->id,
            'created_by' => Auth::id(),
            'title' => $validated['title'],
            'username' => $validated['username'] ?? null,
            'host_url' => $validated['host_url'] ?? null,
            'notes' => $validated['notes'] ?? null,
        ]);
        $item->setSecret($validated['secret']);
        $item->save();

        $audit->record('vault.created', 'company_vault_item', $item->id, [
            'company_id' => $company->id,
            'title' => $item->title,
        ]);

        return redirect()->back()->with('success', "Vault entry \"{$item->title}\" stored.");
    }

    public function reveal(CompanyVaultItem $vaultItem, AuditService $audit): JsonResponse
    {
        $secret = $vaultItem->revealSecret();

        $audit->record('vault.revealed', 'company_vault_item', $vaultItem->id, [
            'company_id' => $vaultItem->company_id,
            'title' => $vaultItem->title,
        ]);

        return response()->json([
            'secret' => $secret,
        ]);
    }

    public function destroy(CompanyVaultItem $vaultItem, AuditService $audit): RedirectResponse
    {
        $id = $vaultItem->id;
        $companyId = $vaultItem->company_id;
        $title = $vaultItem->title;

        $vaultItem->delete();

        $audit->record('vault.deleted', 'company_vault_item', $id, [
            'company_id' => $companyId,
            'title' => $title,
        ]);

        return redirect()->back()->with('success', "Vault entry \"{$title}\" deleted.");
    }
}
