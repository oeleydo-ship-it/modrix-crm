<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Services\AuditService;
use App\Support\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ProductController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $status = trim((string) $request->query('status', ''));
        $category = trim((string) $request->query('category', ''));
        $billingType = trim((string) $request->query('billing_type', ''));

        $products = Product::query()
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(name) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(sku) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(category, \'\')) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(description, \'\')) LIKE ?', [$like]);
                });
            })
            ->when($status !== '', fn ($q) => $q->where('status', $status))
            ->when($category !== '', fn ($q) => $q->where('category', $category))
            ->when($billingType !== '', fn ($q) => $q->where('billing_type', $billingType))
            ->orderBy('name')
            ->orderByDesc('id')
            ->get();

        $categories = Product::query()
            ->whereNotNull('category')
            ->where('category', '!=', '')
            ->distinct()
            ->orderBy('category')
            ->pluck('category')
            ->values();

        $baseQuery = Product::query();
        $total = (clone $baseQuery)->count();
        $active = (clone $baseQuery)->where('status', 'active')->count();
        $recurring = (clone $baseQuery)->whereIn('billing_type', ['monthly', 'annual'])->count();
        $avgPrice = round((float) ((clone $baseQuery)->avg('unit_price') ?? 0), 2);

        return Inertia::render('Products/Index', [
            'products' => $products,
            'categories' => $categories,
            'kpis' => [
                'total' => $total,
                'active' => $active,
                'recurring' => $recurring,
                'avgPrice' => $avgPrice,
            ],
            'filters' => [
                'search' => $search,
                'status' => $status,
                'category' => $category,
                'billing_type' => $billingType,
            ],
        ]);
    }

    public function catalog(Request $request): JsonResponse
    {
        $search = trim((string) $request->query('search', ''));

        $products = Product::query()
            ->where('status', 'active')
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like) {
                    $sub->whereRaw('LOWER(name) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(sku) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(COALESCE(category, \'\')) LIKE ?', [$like]);
                });
            })
            ->orderBy('name')
            ->get([
                'id',
                'name',
                'sku',
                'category',
                'description',
                'unit_price',
                'currency',
                'billing_type',
                'taxable',
                'stock_qty',
            ]);

        return response()->json([
            'products' => $products,
        ]);
    }

    public function store(Request $request, AuditService $audit): RedirectResponse
    {
        $validated = $this->validateProduct($request);

        $product = Product::create([
            'name' => trim($validated['name']),
            'sku' => trim($validated['sku']),
            'category' => isset($validated['category']) && trim($validated['category']) !== '' ? trim($validated['category']) : null,
            'description' => $validated['description'] ?? null,
            'unit_price' => $validated['unit_price'],
            'currency' => strtoupper($validated['currency'] ?? 'USD'),
            'billing_type' => $validated['billing_type'] ?? 'one_time',
            'status' => $validated['status'] ?? 'active',
            'taxable' => (bool) ($validated['taxable'] ?? true),
            'stock_qty' => $validated['stock_qty'] ?? null,
        ]);

        $audit->record('product.created', 'product', $product->id, [
            'name' => $product->name,
            'sku' => $product->sku,
            'unit_price' => (float) $product->unit_price,
        ]);

        return redirect()->route('products.index')
            ->with('success', "Product {$product->name} ({$product->sku}) created.");
    }

    public function update(Request $request, Product $product, AuditService $audit): RedirectResponse
    {
        $validated = $this->validateProduct($request, $product);

        $product->update([
            'name' => trim($validated['name']),
            'sku' => trim($validated['sku']),
            'category' => isset($validated['category']) && trim($validated['category']) !== '' ? trim($validated['category']) : null,
            'description' => $validated['description'] ?? null,
            'unit_price' => $validated['unit_price'],
            'currency' => strtoupper($validated['currency'] ?? $product->currency ?? 'USD'),
            'billing_type' => $validated['billing_type'] ?? $product->billing_type,
            'status' => $validated['status'] ?? $product->status,
            'taxable' => array_key_exists('taxable', $validated) ? (bool) $validated['taxable'] : $product->taxable,
            'stock_qty' => array_key_exists('stock_qty', $validated) ? $validated['stock_qty'] : $product->stock_qty,
        ]);

        $audit->record('product.updated', 'product', $product->id, [
            'name' => $product->name,
            'sku' => $product->sku,
            'unit_price' => (float) $product->unit_price,
        ]);

        return redirect()->back()
            ->with('success', "Product {$product->name} updated.");
    }

    public function updateStatus(Request $request, Product $product, AuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', Rule::in(Product::STATUSES)],
        ]);

        $product->update(['status' => $validated['status']]);

        $audit->record('product.status_updated', 'product', $product->id, [
            'sku' => $product->sku,
            'status' => $validated['status'],
        ]);

        return redirect()->back()
            ->with('success', "Product {$product->name} marked as {$validated['status']}.");
    }

    public function destroy(Product $product, AuditService $audit): RedirectResponse
    {
        $id = $product->id;
        $name = $product->name;
        $sku = $product->sku;

        $product->delete();

        $audit->record('product.deleted', 'product', $id, [
            'name' => $name,
            'sku' => $sku,
        ]);

        return redirect()->route('products.index')
            ->with('success', "Product {$name} deleted.");
    }

    private function validateProduct(Request $request, ?Product $product = null): array
    {
        $orgId = TenantContext::id();

        $skuUniqueRule = Rule::unique('products', 'sku')
            ->where(fn ($query) => $query->where('org_id', $orgId));

        if ($product !== null) {
            $skuUniqueRule->ignore($product->id);
        }

        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'sku' => ['required', 'string', 'max:100', $skuUniqueRule],
            'category' => ['nullable', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:2000'],
            'unit_price' => ['required', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'size:3'],
            'billing_type' => ['required', Rule::in(Product::BILLING_TYPES)],
            'status' => ['nullable', Rule::in(Product::STATUSES)],
            'taxable' => ['nullable', 'boolean'],
            'stock_qty' => ['nullable', 'integer', 'min:0'],
        ]);
    }
}
