export type WorkspaceGatewayProvider =
    | 'stripe'
    | 'paypal'
    | 'razorpay'
    | 'square'
    | 'paddle'
    | 'manual';

export interface ProviderFieldSpec {
    key: string;
    label: string;
    placeholder?: string;
    type?: 'text' | 'textarea';
}

export interface PaymentProviderCatalogItem {
    provider: WorkspaceGatewayProvider;
    label: string;
    description: string;
    supports_live_checkout: boolean;
    supports_all_currencies?: boolean;
    supported_currencies?: string[];
    public_fields: ProviderFieldSpec[];
    secret_field: ProviderFieldSpec | null;
    webhook_secret_field: ProviderFieldSpec | null;
}

export interface WorkspacePaymentGateway {
    id: number;
    org_id: number;
    provider: WorkspaceGatewayProvider;
    provider_label: string;
    display_name: string;
    mode: 'sandbox' | 'live';
    is_enabled: boolean;
    is_default: boolean;
    supported_currencies: string[];
    public_fields: Record<string, string>;
    has_secret: boolean;
    secret_preview: string;
    has_webhook_secret: boolean;
    webhook_secret_preview: string;
    webhook_url: string;
    last_tested_at: string | null;
    last_test_status: 'connected' | 'failed' | null;
    last_test_message: string | null;
    created_at?: string;
}

export interface PublicCheckoutGateway {
    id: number;
    provider: WorkspaceGatewayProvider;
    provider_label: string;
    display_name: string;
    mode: 'sandbox' | 'live';
    is_default: boolean;
    supported_currencies: string[];
    instructions?: string | null;
}
