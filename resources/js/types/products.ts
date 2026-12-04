export type ProductBillingType = 'one_time' | 'monthly' | 'annual';

export type ProductStatus = 'active' | 'draft' | 'archived';

export interface Product {
    id: number;
    org_id: number;
    name: string;
    sku: string;
    category: string | null;
    description: string | null;
    unit_price: number | string;
    currency: string;
    billing_type: ProductBillingType;
    status: ProductStatus;
    taxable: boolean;
    stock_qty: number | null;
    created_at?: string;
    updated_at?: string;
}

export interface ProductKpis {
    total: number;
    active: number;
    recurring: number;
    avgPrice: number;
}

export interface ProductFilters {
    search?: string;
    status?: string;
    category?: string;
    billing_type?: string;
}
