import type {
    Company,
    Contact,
    Deal,
    PropertyActivity,
    User,
} from './index';

export type PropertyType =
    | 'residential'
    | 'commercial'
    | 'industrial'
    | 'retail'
    | 'mixed_use'
    | 'land';

export type PropertyListingType = 'lease' | 'sale' | 'both' | 'managed';

export type PropertyStatus =
    | 'available'
    | 'leased'
    | 'under_offer'
    | 'sold'
    | 'maintenance';

export type PropertySaleStatus =
    | 'not_listed'
    | 'active'
    | 'under_offer'
    | 'under_contract'
    | 'sold'
    | 'off_market';

export type PropertyCondition =
    | 'new'
    | 'excellent'
    | 'good'
    | 'fair'
    | 'needs_renovation';

export type FurnishedStatus = 'unfurnished' | 'semi_furnished' | 'furnished';

export type RentalFrequency = 'monthly' | 'quarterly' | 'yearly';

export interface PropertyOwnerRecord {
    id: number;
    org_id: number;
    property_id: number;
    company_id: number | null;
    contact_id: number | null;
    ownership_type: 'sole' | 'joint' | 'corporate' | 'trust' | string;
    ownership_percentage: number | string;
    start_date: string | null;
    end_date: string | null;
    is_primary: boolean;
    is_current: boolean;
    notes: string | null;
    created_at?: string;
    updated_at?: string;
    company?: Pick<Company, 'id' | 'name' | 'company_type' | 'phone' | 'email'> | null;
    contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone' | 'property_role'> | null;
}

export type PropertyAgreementStatus =
    | 'draft'
    | 'pending_approval'
    | 'active'
    | 'expiring_soon'
    | 'renewal_pending'
    | 'renewed'
    | 'expired'
    | 'terminated';

export interface PropertyAgreement {
    id: number;
    org_id: number;
    property_id: number;
    agreement_number: string;
    parent_agreement_id: number | null;
    version: number;
    landlord_company_id: number | null;
    landlord_contact_id: number | null;
    tenant_company_id: number | null;
    tenant_contact_id: number | null;
    rental_type: 'rent' | 'lease';
    rental_amount: number | string;
    currency: string;
    payment_frequency: RentalFrequency;
    security_deposit: number | string | null;
    start_date: string;
    end_date: string;
    duration_months: number | null;
    payment_due_day: number | null;
    next_renewal_date: string | null;
    status: PropertyAgreementStatus;
    renewal_terms: string | null;
    additional_conditions: string | null;
    notes: string | null;
    terminated_at: string | null;
    vacated_at: string | null;
    termination_reason: string | null;
    days_remaining?: number | null;
    is_overdue?: boolean;
    created_at?: string;
    updated_at?: string;
    landlord_company?: Pick<Company, 'id' | 'name' | 'company_type' | 'phone' | 'email'> | null;
    landlord_contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone' | 'property_role'> | null;
    tenant_company?: Pick<Company, 'id' | 'name' | 'company_type' | 'phone' | 'email'> | null;
    tenant_contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone' | 'property_role'> | null;
    parent_agreement?: PropertyAgreement | null;
    renewals?: PropertyAgreement[];
    payments?: PropertyPaymentRecord[];
}

export type PropertyPaymentStatus =
    | 'pending'
    | 'paid'
    | 'partially_paid'
    | 'overdue'
    | 'cancelled';

export interface PropertyPaymentRecord {
    id: number;
    org_id: number;
    property_id: number;
    agreement_id: number | null;
    tenant_contact_id: number | null;
    invoice_id: number | null;
    amount_due: number | string;
    amount_paid: number | string;
    currency: string;
    due_date: string;
    paid_date: string | null;
    payment_method: string | null;
    reference: string | null;
    status: PropertyPaymentStatus;
    notes: string | null;
    created_at?: string;
    updated_at?: string;
    agreement?: Pick<PropertyAgreement, 'id' | 'agreement_number' | 'rental_type' | 'version'> | null;
    tenant_contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone'> | null;
    invoice?: {
        id: number;
        number: string;
        status?: string;
        total?: number | string;
    } | null;
}

export type PropertyMaintenanceStatus =
    | 'open'
    | 'in_progress'
    | 'waiting_for_parts'
    | 'completed'
    | 'cancelled';

export type PropertyMaintenancePriority = 'low' | 'medium' | 'high' | 'urgent';

export interface PropertyMaintenanceRecord {
    id: number;
    org_id: number;
    property_id: number;
    category: string;
    title: string;
    description: string | null;
    priority: PropertyMaintenancePriority;
    assigned_user_id: number | null;
    vendor_name: string | null;
    reported_date: string | null;
    scheduled_date: string | null;
    completion_date: string | null;
    estimated_cost: number | string | null;
    actual_cost: number | string | null;
    currency: string;
    status: PropertyMaintenanceStatus;
    created_at?: string;
    updated_at?: string;
    assigned_user?: Pick<User, 'id' | 'name' | 'email' | 'avatar_color'> | null;
}

export type PropertyOfferStatus =
    | 'submitted'
    | 'negotiation'
    | 'accepted'
    | 'rejected'
    | 'withdrawn'
    | 'completed';

export interface PropertyOfferRecord {
    id: number;
    org_id: number;
    property_id: number;
    buyer_company_id: number | null;
    buyer_contact_id: number | null;
    deal_id: number | null;
    agent_user_id: number | null;
    offer_amount: number | string;
    negotiated_amount: number | string | null;
    deposit_amount: number | string | null;
    currency: string;
    status: PropertyOfferStatus;
    offered_at: string | null;
    completed_at: string | null;
    notes: string | null;
    created_at?: string;
    updated_at?: string;
    buyer_company?: Pick<Company, 'id' | 'name' | 'company_type' | 'phone' | 'email'> | null;
    buyer_contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone'> | null;
    deal?: Pick<Deal, 'id' | 'title' | 'stage' | 'value'> | null;
    agent?: Pick<User, 'id' | 'name' | 'email' | 'avatar_color'> | null;
}

export type PropertyDocumentCategory =
    | 'title_deed'
    | 'rental_agreement'
    | 'lease_agreement'
    | 'certificate'
    | 'inspection_report'
    | 'ownership_doc'
    | 'tenant_doc'
    | 'other';

export interface PropertyDocumentRecord {
    id: number;
    org_id: number;
    property_id: number;
    agreement_id: number | null;
    owner_id: number | null;
    category: PropertyDocumentCategory;
    title: string;
    file_path: string;
    file_url?: string | null;
    file_name: string | null;
    file_size: number | null;
    uploaded_by: number | null;
    created_at?: string;
    updated_at?: string;
    uploader?: Pick<User, 'id' | 'name' | 'email' | 'avatar_color'> | null;
    agreement?: Pick<PropertyAgreement, 'id' | 'agreement_number'> | null;
}

export interface PropertySetupConfig {
    property_prefix: string;
    default_currency: string;
    default_commission_rate: number;
    default_listing_mode: 'lease' | 'sale' | 'both';
    default_view?: 'list' | 'gallery';
    enable_for_sale: boolean;
    enable_for_rent: boolean;
    enable_sales?: boolean;
    enable_rentals?: boolean;
    enable_leasing?: boolean;
    enable_renewals?: boolean;
    enable_maintenance?: boolean;
    enable_photo_gallery: boolean;
    enable_viewings_maintenance: boolean;
    enable_one_click_deal: boolean;
    require_permit_number: boolean;
    renewal_reminder_days?: number[];
    default_amenities: string[];
}

export interface Property {
    id: number;
    org_id: number;
    code: string;
    name: string;
    photo_path?: string | null;
    photos?: string[] | null;
    photo_url?: string | null;
    photo_urls?: Array<{ path: string; url: string }>;
    floor_plan_path?: string | null;
    floor_plan_url?: string | null;
    property_type: PropertyType;
    listing_type: PropertyListingType;
    is_for_sale?: boolean;
    is_for_rent?: boolean;
    is_for_lease?: boolean;
    status: PropertyStatus;
    sale_status?: PropertySaleStatus | null;
    property_condition?: PropertyCondition | string | null;
    building_name?: string | null;
    floor_number?: string | number | null;
    unit_number: string | null;
    street?: string | null;
    area_community?: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    postal_code: string | null;
    google_maps_url?: string | null;
    bedrooms: number | null;
    bathrooms: number | string | null;
    area_sqft: number | null;
    year_built?: number | null;
    parking_spaces?: number | null;
    furnished_status?: FurnishedStatus | null;
    permit_number?: string | null;
    amenities?: string[] | null;
    asking_price: number | string | null;
    commission_rate?: number | string | null;
    sold_price?: number | string | null;
    listed_at?: string | null;
    listing_expiry_date?: string | null;
    sold_at?: string | null;
    monthly_rent: number | string | null;
    rental_frequency?: RentalFrequency | null;
    minimum_rental_period?: string | number | null;
    available_from?: string | null;
    lease_amount?: number | string | null;
    lease_frequency?: RentalFrequency | null;
    lease_duration_months?: number | null;
    renewal_options?: string | null;
    security_deposit?: number | string | null;
    service_charge_annual?: number | string | null;
    currency: string;
    owner_company_id: number | null;
    owner_contact_id: number | null;
    tenant_contact_id: number | null;
    buyer_contact_id?: number | null;
    agent_user_id?: number | null;
    current_agreement_id?: number | null;
    rented_at?: string | null;
    lease_start_date: string | null;
    lease_end_date: string | null;
    next_renewal_date?: string | null;
    archived_at?: string | null;
    notes: string | null;
    deals_count?: number;
    activities_count?: number;
    agreements_count?: number;
    payments_count?: number;
    maintenances_count?: number;
    offers_count?: number;
    documents_count?: number;
    days_until_expiry?: number | null;
    created_at?: string;
    updated_at?: string;
    owner_company?: Pick<Company, 'id' | 'name' | 'company_type' | 'phone' | 'email'> | null;
    owner_contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone' | 'property_role'> | null;
    tenant_contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone' | 'property_role'> | null;
    buyer_contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone' | 'property_role'> | null;
    agent?: Pick<User, 'id' | 'name' | 'email' | 'avatar_color'> | null;
    current_agreement?: PropertyAgreement | null;
    owners?: PropertyOwnerRecord[];
    agreements?: PropertyAgreement[];
    payments?: PropertyPaymentRecord[];
    maintenances?: PropertyMaintenanceRecord[];
    offers?: PropertyOfferRecord[];
    documents?: PropertyDocumentRecord[];
    deals?: Deal[];
    activities?: PropertyActivity[];
}
