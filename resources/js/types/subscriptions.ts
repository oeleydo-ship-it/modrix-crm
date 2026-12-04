export type SubscriptionBillingCycle = 'monthly' | 'annual';

export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled';

export interface SubscriptionCompanyOption {
    id: number;
    name: string;
    domain?: string | null;
    industry?: string | null;
}

export interface SubscriptionProductOption {
    id: number;
    name: string;
    sku: string;
    unit_price: number | string;
    billing_type: 'one_time' | 'monthly' | 'annual';
    currency: string;
}

export interface Subscription {
    id: number;
    org_id: number;
    company_id: number;
    product_id: number | null;
    plan_name: string;
    billing_cycle: SubscriptionBillingCycle;
    amount: number | string;
    seats: number;
    status: SubscriptionStatus;
    started_at: string;
    current_period_end: string;
    canceled_at: string | null;
    auto_renew: boolean;
    mrr: number;
    company_health: number;
    company?: SubscriptionCompanyOption | null;
    product?: SubscriptionProductOption | null;
    created_at?: string;
    updated_at?: string;
}

export interface SubscriptionKpis {
    mrr: number;
    arr: number;
    activeCount: number;
    pastDueCount: number;
    renewingSoonCount: number;
}

export interface SubscriptionFilters {
    search?: string;
    status?: string;
    billing_cycle?: string;
}
