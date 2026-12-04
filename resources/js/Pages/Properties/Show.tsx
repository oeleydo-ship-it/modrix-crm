import React, { useMemo, useRef, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    Archive,
    ArrowLeft,
    Bath,
    BedDouble,
    Briefcase,
    Building2,
    Calendar,
    Camera,
    Car,
    CheckCircle2,
    ChevronRight,
    Clock,
    Copy,
    DollarSign,
    Download,
    Edit3,
    ExternalLink,
    Eye,
    FileCheck,
    FileText,
    History,
    ImagePlus,
    KeyRound,
    MapPin,
    Maximize2,
    MoreHorizontal,
    Phone,
    Plus,
    RefreshCw,
    Save,
    ShieldCheck,
    Star,
    Tag,
    Trash2,
    Upload,
    User,
    UserCheck,
    UserPlus,
    Users,
    Wrench,
    XCircle,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import ActionDropdown from '@/Components/ActionDropdown';
import { Badge, type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import CustomFieldsCard from '@/Components/CustomFieldsCard';
import SearchableContactSelect from '@/Components/SearchableContactSelect';
import type {
    Company,
    Contact,
    Deal,
    PageProps,
    Property as BaseProperty,
    PropertyActivity,
    User as UserType,
} from '@/types';
import type { ModuleSetupConfig } from '@/types/setup';

export interface PropertyOwnerRecord {
    id: number;
    org_id?: number;
    property_id: number;
    company_id: number | null;
    contact_id: number | null;
    ownership_type?: string | null;
    ownership_percentage?: number | string | null;
    start_date?: string | null;
    end_date?: string | null;
    is_primary?: boolean;
    is_current?: boolean;
    notes?: string | null;
    created_at?: string;
    company?: Pick<Company, 'id' | 'name' | 'company_type' | 'email' | 'phone'> | null;
    contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone' | 'property_role'> | null;
}

export interface PropertyAgreement {
    id: number;
    org_id?: number;
    property_id: number;
    agreement_number?: string | null;
    parent_agreement_id?: number | null;
    version?: number;
    landlord_company_id?: number | null;
    landlord_contact_id?: number | null;
    tenant_company_id?: number | null;
    tenant_contact_id?: number | null;
    rental_type: 'rent' | 'lease' | string;
    rental_amount: number | string;
    currency?: string | null;
    payment_frequency: 'monthly' | 'quarterly' | 'yearly' | string;
    security_deposit?: number | string | null;
    start_date: string;
    end_date: string;
    duration_months?: number | null;
    payment_due_day?: number | null;
    next_renewal_date?: string | null;
    status:
        | 'draft'
        | 'pending_approval'
        | 'active'
        | 'expiring_soon'
        | 'renewal_pending'
        | 'renewed'
        | 'expired'
        | 'terminated'
        | string;
    renewal_terms?: string | null;
    additional_conditions?: string | null;
    notes?: string | null;
    terminated_at?: string | null;
    vacated_at?: string | null;
    termination_reason?: string | null;
    days_remaining?: number | null;
    is_overdue?: boolean;
    created_at?: string;
    landlord_company?: Pick<Company, 'id' | 'name'> | null;
    landlord_contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone'> | null;
    tenant_company?: Pick<Company, 'id' | 'name'> | null;
    tenant_contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone'> | null;
    parent_agreement?: { id: number; agreement_number?: string | null; version?: number } | null;
}

export interface PropertyPaymentRecord {
    id: number;
    org_id?: number;
    property_id: number;
    agreement_id?: number | null;
    tenant_contact_id?: number | null;
    invoice_id?: number | null;
    amount_due: number | string;
    amount_paid?: number | string | null;
    currency?: string | null;
    due_date: string;
    paid_date?: string | null;
    payment_method?: string | null;
    reference?: string | null;
    status: 'pending' | 'paid' | 'partially_paid' | 'overdue' | 'cancelled' | string;
    notes?: string | null;
    agreement?: { id: number; agreement_number?: string | null; version?: number } | null;
    tenant_contact?: Pick<Contact, 'id' | 'name' | 'email'> | null;
    invoice?: { id: number; invoice_number?: string | null; number?: string | null; status?: string | null } | null;
}

export interface PropertyMaintenanceRecord {
    id: number;
    org_id?: number;
    property_id: number;
    category?: string | null;
    title: string;
    description?: string | null;
    priority: 'low' | 'medium' | 'high' | 'urgent' | string;
    assigned_user_id?: number | null;
    vendor_name?: string | null;
    reported_date?: string | null;
    scheduled_date?: string | null;
    completion_date?: string | null;
    estimated_cost?: number | string | null;
    actual_cost?: number | string | null;
    currency?: string | null;
    status: 'open' | 'in_progress' | 'waiting_for_parts' | 'completed' | 'cancelled' | string;
    assigned_user?: Pick<UserType, 'id' | 'name' | 'email' | 'avatar_color'> | null;
}

export interface PropertyOfferRecord {
    id: number;
    org_id?: number;
    property_id: number;
    buyer_company_id?: number | null;
    buyer_contact_id?: number | null;
    deal_id?: number | null;
    agent_user_id?: number | null;
    offer_amount: number | string;
    negotiated_amount?: number | string | null;
    deposit_amount?: number | string | null;
    currency?: string | null;
    status: 'submitted' | 'negotiation' | 'accepted' | 'rejected' | 'withdrawn' | 'completed' | string;
    offered_at?: string | null;
    completed_at?: string | null;
    notes?: string | null;
    buyer_company?: Pick<Company, 'id' | 'name'> | null;
    buyer_contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone'> | null;
    deal?: Pick<Deal, 'id' | 'title' | 'stage' | 'value'> | null;
    agent?: Pick<UserType, 'id' | 'name'> | null;
}

export interface PropertyDocumentRecord {
    id: number;
    org_id?: number;
    property_id: number;
    agreement_id?: number | null;
    owner_id?: number | null;
    category:
        | 'title_deed'
        | 'rental_agreement'
        | 'lease_agreement'
        | 'certificate'
        | 'inspection_report'
        | 'ownership_doc'
        | 'tenant_doc'
        | 'other'
        | string;
    title: string;
    file_path: string;
    file_url?: string | null;
    file_name?: string | null;
    file_size?: number | null;
    uploaded_by?: number | null;
    created_at?: string;
    uploader?: Pick<UserType, 'id' | 'name'> | null;
    agreement?: { id: number; agreement_number?: string | null } | null;
}

export type PropertyDetail = BaseProperty & {
    building_name?: string | null;
    floor_number?: string | number | null;
    area_community?: string | null;
    street?: string | null;
    google_maps_url?: string | null;
    property_condition?: string | null;
    floor_plan_path?: string | null;
    is_for_lease?: boolean;
    rental_frequency?: 'monthly' | 'quarterly' | 'yearly' | string | null;
    lease_amount?: number | string | null;
    lease_frequency?: 'monthly' | 'quarterly' | 'yearly' | string | null;
    lease_duration_months?: number | null;
    minimum_rental_period?: string | null;
    available_from?: string | null;
    listing_expiry_date?: string | null;
    renewal_options?: string | null;
    current_agreement_id?: number | null;
    rented_at?: string | null;
    next_renewal_date?: string | null;
    archived_at?: string | null;
    current_agreement?: PropertyAgreement | null;
    currentAgreement?: PropertyAgreement | null;
    owners?: PropertyOwnerRecord[];
    agreements?: PropertyAgreement[];
    payments?: PropertyPaymentRecord[];
    maintenances?: PropertyMaintenanceRecord[];
    offers?: PropertyOfferRecord[];
    documents?: PropertyDocumentRecord[];
};

interface FinancialSummary {
    monthly_rental_income?: number;
    annual_rental_income?: number;
    collected_rent?: number;
    outstanding_rent?: number;
    overdue_rent?: number;
    security_deposits_held?: number;
    maintenance_spend?: number;
}

interface PortfolioStats {
    owner_properties_count?: number;
    owner_occupied_count?: number;
    owner_available_count?: number;
    owner_annual_rent?: number;
    tenant_active_rentals_count?: number;
    landlord?: {
        total_properties?: number;
        occupied_properties?: number;
        available_properties?: number;
        monthly_rent_roll?: number;
        properties?: Array<{
            id: number;
            code: string;
            name: string;
            status: string;
            monthly_rent?: number | string | null;
            currency?: string;
        }>;
    };
    tenant?: {
        active_rentals?: number;
        total_agreements?: number;
        total_paid?: number;
        properties?: Array<{
            id: number;
            code: string;
            name: string;
            status: string;
            monthly_rent?: number | string | null;
            lease_start_date?: string | null;
            lease_end_date?: string | null;
            currency?: string;
        }>;
    };
}

interface PropertyShowProps {
    property: PropertyDetail;
    propertySetup?: Partial<ModuleSetupConfig['properties']> & {
        default_view?: 'list' | 'gallery';
        enable_sales?: boolean;
        enable_rentals?: boolean;
        enable_leasing?: boolean;
        enable_renewals?: boolean;
        enable_maintenance?: boolean;
        renewal_reminder_days?: number[];
    };
    maintenanceSpend?: number;
    financialSummary?: FinancialSummary;
    portfolioStats?: PortfolioStats;
    leaseExpiryAlert?: {
        lease_end_date: string;
        days_remaining: number;
        is_overdue: boolean;
    } | null;
    companies: Array<Pick<Company, 'id' | 'name' | 'company_type'>>;
    contacts: Array<Pick<Contact, 'id' | 'company_id' | 'name' | 'email' | 'phone' | 'property_role'>>;
    members?: Array<Pick<UserType, 'id' | 'name' | 'email' | 'avatar_color'>>;
}

type ShowTabKey =
    | 'overview'
    | 'people'
    | 'agreements'
    | 'financials'
    | 'maintenance'
    | 'sales'
    | 'documents'
    | 'activity';

const PROPERTY_STATUS_META: Record<string, { label: string; variant: BadgeVariant }> = {
    available: { label: 'Available', variant: 'emerald' },
    leased: { label: 'Occupied / Leased', variant: 'sky' },
    occupied: { label: 'Occupied', variant: 'sky' },
    under_offer: { label: 'Reserved / Under Offer', variant: 'amber' },
    reserved: { label: 'Reserved', variant: 'amber' },
    sold: { label: 'Sold', variant: 'neutral' },
    maintenance: { label: 'Under Maintenance', variant: 'rose' },
};

const PROPERTY_TYPE_LABELS: Record<string, string> = {
    residential: 'Residential',
    commercial: 'Commercial',
    industrial: 'Industrial',
    retail: 'Retail',
    mixed_use: 'Mixed Use',
    land: 'Land',
    apartment: 'Apartment',
    villa: 'Villa',
    office: 'Office',
    warehouse: 'Warehouse',
    building: 'Building',
};

const SALE_STATUS_LABELS: Record<string, string> = {
    not_listed: 'Not Listed',
    active: 'Active For Sale',
    under_offer: 'Under Offer',
    under_contract: 'Under Contract',
    sold: 'Sold',
    off_market: 'Off Market',
};

const FURNISHED_LABELS: Record<string, string> = {
    unfurnished: 'Unfurnished',
    semi_furnished: 'Semi-Furnished',
    furnished: 'Furnished',
};

const AGREEMENT_STATUS_META: Record<string, { label: string; variant: BadgeVariant }> = {
    draft: { label: 'Draft', variant: 'neutral' },
    pending_approval: { label: 'Pending Approval', variant: 'amber' },
    active: { label: 'Active', variant: 'emerald' },
    expiring_soon: { label: 'Expiring Soon', variant: 'amber' },
    renewal_pending: { label: 'Renewal Pending', variant: 'indigo' },
    renewed: { label: 'Renewed', variant: 'sky' },
    expired: { label: 'Expired', variant: 'rose' },
    terminated: { label: 'Terminated', variant: 'rose' },
};

const PAYMENT_STATUS_META: Record<string, { label: string; variant: BadgeVariant }> = {
    pending: { label: 'Pending', variant: 'amber' },
    paid: { label: 'Paid', variant: 'emerald' },
    partially_paid: { label: 'Partially Paid', variant: 'sky' },
    overdue: { label: 'Overdue', variant: 'rose' },
    cancelled: { label: 'Cancelled', variant: 'neutral' },
};

const MAINTENANCE_STATUS_META: Record<string, { label: string; variant: BadgeVariant }> = {
    open: { label: 'Open', variant: 'amber' },
    in_progress: { label: 'In Progress', variant: 'sky' },
    waiting_for_parts: { label: 'Waiting for Parts', variant: 'violet' },
    completed: { label: 'Completed', variant: 'emerald' },
    cancelled: { label: 'Cancelled', variant: 'neutral' },
};

const OFFER_STATUS_META: Record<string, { label: string; variant: BadgeVariant }> = {
    submitted: { label: 'Submitted', variant: 'sky' },
    negotiation: { label: 'Under Negotiation', variant: 'amber' },
    accepted: { label: 'Accepted', variant: 'emerald' },
    rejected: { label: 'Rejected', variant: 'rose' },
    withdrawn: { label: 'Withdrawn', variant: 'neutral' },
    completed: { label: 'Completed (Sold)', variant: 'indigo' },
};

const DOCUMENT_CATEGORY_LABELS: Record<string, string> = {
    title_deed: 'Title Deed',
    rental_agreement: 'Rental Agreement',
    lease_agreement: 'Lease Agreement',
    certificate: 'Property Certificate',
    inspection_report: 'Inspection Report',
    ownership_doc: 'Ownership Document',
    tenant_doc: 'Tenant Document',
    other: 'Other Document',
};

const ACTIVITY_TYPE_LABELS: Record<string, string> = {
    viewing: 'Viewing',
    inspection: 'Inspection',
    maintenance: 'Maintenance',
    valuation: 'Valuation',
    handover: 'Handover',
};

const AMENITY_PRESETS = [
    'Pool',
    'Gym',
    'Balcony',
    '24/7 Security',
    'Concierge',
    'Central AC',
    'Covered Parking',
    'Smart Home',
    'Pet Friendly',
    'Sea View',
];

function fmtMoney(val: number | string | null | undefined, currency = 'USD'): string {
    const n = Number(val ?? 0);
    if (!Number.isFinite(n) || n === 0) return '—';
    try {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: currency || 'USD',
            maximumFractionDigits: 0,
        }).format(n);
    } catch {
        return `${currency} ${n.toLocaleString()}`;
    }
}

function fmtDate(val: string | null | undefined): string {
    if (!val) return '—';
    return val.slice(0, 10);
}

function calcDaysRemaining(endDateStr: string | null | undefined): number | null {
    if (!endDateStr) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const end = new Date(endDateStr.slice(0, 10) + 'T00:00:00');
    if (Number.isNaN(end.getTime())) return null;
    return Math.round((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function formatFrequencyLabel(freq: string | null | undefined): string {
    if (!freq) return 'Month';
    const lower = freq.toLowerCase();
    if (lower === 'yearly' || lower === 'annual' || lower === 'year') return 'Year';
    if (lower === 'quarterly' || lower === 'quarter') return 'Quarter';
    return 'Month';
}

export default function PropertyShow({
    property,
    propertySetup = {},
    maintenanceSpend = 0,
    financialSummary,
    portfolioStats,
    leaseExpiryAlert = null,
    companies = [],
    contacts = [],
    members = [],
}: PropertyShowProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const currency = property.currency || propertySetup.default_currency || 'USD';

    const enableForSale = propertySetup.enable_sales ?? propertySetup.enable_for_sale ?? true;
    const enableForRent = propertySetup.enable_rentals ?? propertySetup.enable_for_rent ?? true;
    const enableForLease = propertySetup.enable_leasing ?? true;
    const enableRenewals = propertySetup.enable_renewals ?? true;
    const enableMaintenance =
        propertySetup.enable_maintenance ?? propertySetup.enable_viewings_maintenance ?? true;
    const enablePhotoGallery = propertySetup.enable_photo_gallery ?? true;
    const enableOneClickDeal = propertySetup.enable_one_click_deal ?? true;
    const requirePermitNumber = propertySetup.require_permit_number ?? false;

    const configuredAmenities =
        propertySetup.default_amenities && propertySetup.default_amenities.length > 0
            ? propertySetup.default_amenities
            : AMENITY_PRESETS;
    const amenityChoices = Array.from(
        new Set([...configuredAmenities, ...(property.amenities ?? [])]),
    );

    const [activeTab, setActiveTab] = useState<ShowTabKey>('overview');

    // Derived collections from property
    const owners = useMemo(() => property.owners ?? [], [property.owners]);
    const agreements = useMemo(() => property.agreements ?? [], [property.agreements]);
    const payments = useMemo(() => property.payments ?? [], [property.payments]);
    const maintenances = useMemo(() => property.maintenances ?? [], [property.maintenances]);
    const offers = useMemo(() => property.offers ?? [], [property.offers]);
    const documents = useMemo(() => property.documents ?? [], [property.documents]);
    const activities = useMemo(() => property.activities ?? [], [property.activities]);
    const deals = useMemo(() => property.deals ?? [], [property.deals]);

    // Identify current active agreement
    const activeAgreement: PropertyAgreement | null = useMemo(() => {
        if (property.current_agreement) return property.current_agreement;
        if (property.currentAgreement) return property.currentAgreement;
        const found = agreements.find((a) =>
            ['active', 'expiring_soon', 'renewal_pending'].includes(a.status),
        );
        return found ?? null;
    }, [property.current_agreement, property.currentAgreement, agreements]);

    const currentTenant = activeAgreement?.tenant_contact ?? property.tenant_contact ?? null;
    const isOccupied =
        property.status === 'leased' ||
        Boolean(activeAgreement) ||
        Boolean(property.tenant_contact_id && property.status !== 'available' && property.status !== 'sold');

    const effectiveEndDate = activeAgreement?.end_date ?? property.lease_end_date ?? null;
    const effectiveStartDate = activeAgreement?.start_date ?? property.lease_start_date ?? null;
    const effectiveRentedDate =
        property.rented_at ?? activeAgreement?.start_date ?? property.lease_start_date ?? null;
    const effectiveRenewalDate =
        activeAgreement?.next_renewal_date ??
        property.next_renewal_date ??
        effectiveEndDate ??
        null;
    const daysRemaining =
        activeAgreement?.days_remaining !== undefined && activeAgreement?.days_remaining !== null
            ? activeAgreement.days_remaining
            : leaseExpiryAlert?.days_remaining ?? calcDaysRemaining(effectiveEndDate);

    const activeRentAmount =
        activeAgreement?.rental_amount ??
        (property.is_for_lease && property.lease_amount
            ? property.lease_amount
            : property.monthly_rent);
    const activeRentFrequency =
        activeAgreement?.payment_frequency ??
        property.rental_frequency ??
        (property.is_for_lease ? property.lease_frequency : 'monthly') ??
        'monthly';

    // Calculated financial summary fallback
    const computedFinancials = useMemo(() => {
        const monthlyRentVal =
            activeAgreement
                ? activeAgreement.payment_frequency === 'yearly'
                    ? Number(activeAgreement.rental_amount) / 12
                    : activeAgreement.payment_frequency === 'quarterly'
                      ? Number(activeAgreement.rental_amount) / 3
                      : Number(activeAgreement.rental_amount)
                : Number(property.monthly_rent ?? 0);
        const annualRentVal =
            activeAgreement && activeAgreement.payment_frequency === 'yearly'
                ? Number(activeAgreement.rental_amount)
                : monthlyRentVal * 12;

        const collected = payments.reduce((acc, p) => {
            if (p.status === 'paid' || p.status === 'partially_paid') {
                return acc + Number(p.amount_paid || p.amount_due || 0);
            }
            return acc;
        }, 0);

        const outstanding = payments.reduce((acc, p) => {
            if (p.status === 'pending' || p.status === 'overdue' || p.status === 'partially_paid') {
                const due = Number(p.amount_due || 0);
                const paid = Number(p.amount_paid || 0);
                return acc + Math.max(0, due - paid);
            }
            return acc;
        }, 0);

        const overdue = payments.reduce((acc, p) => {
            if (p.status === 'overdue') {
                const due = Number(p.amount_due || 0);
                const paid = Number(p.amount_paid || 0);
                return acc + Math.max(0, due - paid);
            }
            return acc;
        }, 0);

        const depositsHeld = activeAgreement
            ? Number(activeAgreement.security_deposit ?? property.security_deposit ?? 0)
            : Number(property.security_deposit ?? 0);

        const maintCostFromTable = maintenances.reduce(
            (acc, m) => acc + Number(m.actual_cost ?? m.estimated_cost ?? 0),
            0,
        );
        const totalMaint =
            financialSummary?.maintenance_spend ??
            (maintCostFromTable > 0 ? maintCostFromTable : maintenanceSpend);

        return {
            monthly_rental_income: financialSummary?.monthly_rental_income ?? monthlyRentVal,
            annual_rental_income: financialSummary?.annual_rental_income ?? annualRentVal,
            collected_rent: financialSummary?.collected_rent ?? collected,
            outstanding_rent: financialSummary?.outstanding_rent ?? outstanding,
            overdue_rent: financialSummary?.overdue_rent ?? overdue,
            security_deposits_held: financialSummary?.security_deposits_held ?? depositsHeld,
            maintenance_spend: totalMaint,
        };
    }, [
        activeAgreement,
        property.monthly_rent,
        property.security_deposit,
        payments,
        maintenances,
        maintenanceSpend,
        financialSummary,
    ]);

    // Photo gallery state
    const [uploadingPhotos, setUploadingPhotos] = useState(false);
    const photoInputRef = useRef<HTMLInputElement | null>(null);
    const gallery = property.photo_urls ?? [];
    const [activePhotoPath, setActivePhotoPath] = useState<string | null>(
        property.photo_path ?? gallery[0]?.path ?? null,
    );
    const activePhoto =
        gallery.find((g) => g.path === activePhotoPath) ?? gallery[0] ?? null;

    const handleUploadPhotos = (files: FileList | null) => {
        if (!files || files.length === 0) return;
        const formData = new FormData();
        Array.from(files).forEach((file) => {
            formData.append('photos[]', file);
        });
        setUploadingPhotos(true);
        router.post(`/properties/${property.id}/photos`, formData, {
            preserveScroll: true,
            forceFormData: true,
            onFinish: () => {
                setUploadingPhotos(false);
                if (photoInputRef.current) photoInputRef.current.value = '';
            },
        });
    };

    // =========================================================================
    // 1. EDIT PROPERTY MODAL STATE
    // =========================================================================
    const initialForSale = Boolean(
        property.is_for_sale ||
            property.listing_type === 'sale' ||
            property.listing_type === 'both',
    );
    const initialForRent = Boolean(
        property.is_for_rent ??
            (property.listing_type === 'lease' ||
                property.listing_type === 'both' ||
                property.listing_type === 'managed'),
    );
    const initialForLease = Boolean(property.is_for_lease);

    const [editModalOpen, setEditModalOpen] = useState(false);
    const [editName, setEditName] = useState(property.name);
    const [editPropertyType, setEditPropertyType] = useState<BaseProperty['property_type']>(
        property.property_type,
    );
    const [isForSale, setIsForSale] = useState(initialForSale);
    const [isForRent, setIsForRent] = useState(initialForRent);
    const [isForLease, setIsForLease] = useState(initialForLease);
    const [status, setStatus] = useState<BaseProperty['status']>(property.status);
    const [saleStatus, setSaleStatus] = useState<string>(property.sale_status ?? 'active');
    const [editBuildingName, setEditBuildingName] = useState(property.building_name ?? '');
    const [editFloorNumber, setEditFloorNumber] = useState(
        property.floor_number !== null && property.floor_number !== undefined
            ? String(property.floor_number)
            : '',
    );
    const [editUnitNumber, setEditUnitNumber] = useState(property.unit_number ?? '');
    const [editStreet, setEditStreet] = useState(property.street ?? '');
    const [editAreaCommunity, setEditAreaCommunity] = useState(property.area_community ?? '');
    const [editAddress, setEditAddress] = useState(property.address ?? '');
    const [editCity, setEditCity] = useState(property.city ?? '');
    const [editState, setEditState] = useState(property.state ?? '');
    const [editCountry, setEditCountry] = useState(property.country ?? '');
    const [editPostalCode, setEditPostalCode] = useState(property.postal_code ?? '');
    const [editGoogleMapsUrl, setEditGoogleMapsUrl] = useState(property.google_maps_url ?? '');
    const [editCondition, setEditCondition] = useState(property.property_condition ?? '');
    const [ownerCompanyId, setOwnerCompanyId] = useState(
        property.owner_company_id ? String(property.owner_company_id) : '',
    );
    const [ownerContactId, setOwnerContactId] = useState(
        property.owner_contact_id ? String(property.owner_contact_id) : '',
    );
    const [tenantContactId, setTenantContactId] = useState(
        property.tenant_contact_id ? String(property.tenant_contact_id) : '',
    );
    const [buyerContactId, setBuyerContactId] = useState(
        property.buyer_contact_id ? String(property.buyer_contact_id) : '',
    );
    const [agentUserId, setAgentUserId] = useState(
        property.agent_user_id ? String(property.agent_user_id) : '',
    );
    const [monthlyRent, setMonthlyRent] = useState(
        property.monthly_rent !== null && property.monthly_rent !== undefined
            ? String(property.monthly_rent)
            : '',
    );
    const [rentalFrequency, setRentalFrequency] = useState<string>(
        property.rental_frequency ?? 'monthly',
    );
    const [leaseAmount, setLeaseAmount] = useState(
        property.lease_amount !== null && property.lease_amount !== undefined
            ? String(property.lease_amount)
            : '',
    );
    const [leaseFrequency, setLeaseFrequency] = useState(
        property.lease_frequency ?? 'yearly',
    );
    const [leaseDurationMonths, setLeaseDurationMonths] = useState(
        property.lease_duration_months !== null && property.lease_duration_months !== undefined
            ? String(property.lease_duration_months)
            : '12',
    );
    const [securityDeposit, setSecurityDeposit] = useState(
        property.security_deposit !== null && property.security_deposit !== undefined
            ? String(property.security_deposit)
            : '',
    );
    const [serviceCharge, setServiceCharge] = useState(
        property.service_charge_annual !== null && property.service_charge_annual !== undefined
            ? String(property.service_charge_annual)
            : '',
    );
    const [askingPrice, setAskingPrice] = useState(
        property.asking_price !== null && property.asking_price !== undefined
            ? String(property.asking_price)
            : '',
    );
    const [commissionRate, setCommissionRate] = useState(
        property.commission_rate !== null && property.commission_rate !== undefined
            ? String(property.commission_rate)
            : propertySetup.default_commission_rate !== undefined
              ? String(propertySetup.default_commission_rate)
              : '',
    );
    const [soldPrice, setSoldPrice] = useState(
        property.sold_price !== null && property.sold_price !== undefined
            ? String(property.sold_price)
            : '',
    );
    const [bedrooms, setBedrooms] = useState(
        property.bedrooms !== null && property.bedrooms !== undefined
            ? String(property.bedrooms)
            : '',
    );
    const [bathrooms, setBathrooms] = useState(
        property.bathrooms !== null && property.bathrooms !== undefined
            ? String(property.bathrooms)
            : '',
    );
    const [areaSqft, setAreaSqft] = useState(
        property.area_sqft !== null && property.area_sqft !== undefined
            ? String(property.area_sqft)
            : '',
    );
    const [parkingSpaces, setParkingSpaces] = useState(
        property.parking_spaces !== null && property.parking_spaces !== undefined
            ? String(property.parking_spaces)
            : '',
    );
    const [yearBuilt, setYearBuilt] = useState(
        property.year_built !== null && property.year_built !== undefined
            ? String(property.year_built)
            : '',
    );
    const [furnishedStatus, setFurnishedStatus] = useState(
        property.furnished_status ?? '',
    );
    const [permitNumber, setPermitNumber] = useState(property.permit_number ?? '');
    const [leaseStart, setLeaseStart] = useState(
        property.lease_start_date ? property.lease_start_date.slice(0, 10) : '',
    );
    const [leaseEnd, setLeaseEnd] = useState(
        property.lease_end_date ? property.lease_end_date.slice(0, 10) : '',
    );
    const [editAvailableFrom, setEditAvailableFrom] = useState(
        property.available_from ? property.available_from.slice(0, 10) : '',
    );
    const [editNotes, setEditNotes] = useState(property.notes ?? '');
    const [amenities, setAmenities] = useState<string[]>(property.amenities ?? []);
    const [savingProperty, setSavingProperty] = useState(false);

    const toggleAmenity = (label: string) => {
        if (!canMutate) return;
        setAmenities((prev) =>
            prev.includes(label) ? prev.filter((a) => a !== label) : [...prev, label],
        );
    };

    const handleSaveProperty = (e: React.FormEvent) => {
        e.preventDefault();
        setSavingProperty(true);
        const derivedListing: BaseProperty['listing_type'] =
            isForSale && (isForRent || isForLease)
                ? 'both'
                : isForSale
                  ? 'sale'
                  : 'lease';

        router.put(
            `/properties/${property.id}`,
            {
                name: editName.trim() || property.name,
                property_type: editPropertyType,
                listing_type: derivedListing,
                is_for_sale: isForSale,
                is_for_rent: isForRent,
                is_for_lease: isForLease,
                status,
                sale_status: isForSale ? saleStatus : 'not_listed',
                building_name: editBuildingName || null,
                floor_number: editFloorNumber || null,
                unit_number: editUnitNumber || null,
                street: editStreet || null,
                area_community: editAreaCommunity || null,
                address: editAddress || null,
                city: editCity || null,
                state: editState || null,
                country: editCountry || null,
                postal_code: editPostalCode || null,
                google_maps_url: editGoogleMapsUrl || null,
                property_condition: editCondition || null,
                bedrooms: bedrooms ? Number(bedrooms) : null,
                bathrooms: bathrooms ? Number(bathrooms) : null,
                area_sqft: areaSqft ? Number(areaSqft) : null,
                parking_spaces: parkingSpaces ? Number(parkingSpaces) : null,
                year_built: yearBuilt ? Number(yearBuilt) : null,
                furnished_status: furnishedStatus || null,
                permit_number: permitNumber || null,
                amenities,
                monthly_rent: monthlyRent ? Number(monthlyRent) : null,
                rental_frequency: rentalFrequency || 'monthly',
                lease_amount: leaseAmount ? Number(leaseAmount) : null,
                lease_frequency: leaseFrequency || 'yearly',
                lease_duration_months: leaseDurationMonths ? Number(leaseDurationMonths) : null,
                security_deposit: securityDeposit ? Number(securityDeposit) : null,
                service_charge_annual: serviceCharge ? Number(serviceCharge) : null,
                asking_price: askingPrice ? Number(askingPrice) : null,
                commission_rate: commissionRate ? Number(commissionRate) : null,
                sold_price: soldPrice ? Number(soldPrice) : null,
                owner_company_id: ownerCompanyId ? Number(ownerCompanyId) : null,
                owner_contact_id: ownerContactId ? Number(ownerContactId) : null,
                tenant_contact_id: tenantContactId ? Number(tenantContactId) : null,
                buyer_contact_id: buyerContactId ? Number(buyerContactId) : null,
                agent_user_id: agentUserId ? Number(agentUserId) : null,
                lease_start_date: leaseStart || null,
                lease_end_date: leaseEnd || null,
                available_from: editAvailableFrom || null,
                notes: editNotes || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => setEditModalOpen(false),
                onFinish: () => setSavingProperty(false),
            },
        );
    };

    // =========================================================================
    // 2. ADD CO-OWNER / TRANSFER OWNERSHIP MODAL STATE
    // =========================================================================
    const [ownerModalOpen, setOwnerModalOpen] = useState(false);
    const [newOwnerCompanyId, setNewOwnerCompanyId] = useState('');
    const [newOwnerContactId, setNewOwnerContactId] = useState('');
    const [newOwnershipType, setNewOwnershipType] = useState('sole_owner');
    const [newOwnershipPct, setNewOwnershipPct] = useState('100');
    const [newOwnerStartDate, setNewOwnerStartDate] = useState(
        new Date().toISOString().slice(0, 10),
    );
    const [newOwnerEndDate, setNewOwnerEndDate] = useState('');
    const [newOwnerIsPrimary, setNewOwnerIsPrimary] = useState(true);
    const [newOwnerIsCurrent, setNewOwnerIsCurrent] = useState(true);
    const [newOwnerTransferReplace, setNewOwnerTransferReplace] = useState(false);
    const [newOwnerNotes, setNewOwnerNotes] = useState('');
    const [savingOwner, setSavingOwner] = useState(false);

    const handleSaveOwner = (e: React.FormEvent) => {
        e.preventDefault();
        setSavingOwner(true);
        router.post(
            `/properties/${property.id}/owners`,
            {
                company_id: newOwnerCompanyId ? Number(newOwnerCompanyId) : null,
                contact_id: newOwnerContactId ? Number(newOwnerContactId) : null,
                ownership_type: newOwnershipType,
                ownership_percentage: newOwnershipPct ? Number(newOwnershipPct) : 100,
                start_date: newOwnerStartDate || null,
                end_date: newOwnerEndDate || null,
                is_primary: newOwnerIsPrimary,
                is_current: newOwnerIsCurrent,
                transfer_ownership: newOwnerTransferReplace,
                replace_current: newOwnerTransferReplace,
                notes: newOwnerNotes || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setOwnerModalOpen(false);
                    setNewOwnerCompanyId('');
                    setNewOwnerContactId('');
                    setNewOwnerNotes('');
                },
                onFinish: () => setSavingOwner(false),
            },
        );
    };

    // =========================================================================
    // 3. CREATE RENTAL / LEASE AGREEMENT MODAL STATE
    // =========================================================================
    const [agreementModalOpen, setAgreementModalOpen] = useState(false);
    const [agrRentalType, setAgrRentalType] = useState<'rent' | 'lease'>('rent');
    const [agrTenantContactId, setAgrTenantContactId] = useState(
        property.tenant_contact_id ? String(property.tenant_contact_id) : '',
    );
    const [agrTenantCompanyId, setAgrTenantCompanyId] = useState('');
    const [agrLandlordContactId, setAgrLandlordContactId] = useState(
        property.owner_contact_id ? String(property.owner_contact_id) : '',
    );
    const [agrAmount, setAgrAmount] = useState(
        property.monthly_rent ? String(property.monthly_rent) : '',
    );
    const [agrFrequency, setAgrFrequency] = useState<'monthly' | 'quarterly' | 'yearly'>(
        (property.rental_frequency as 'monthly' | 'quarterly' | 'yearly') || 'monthly',
    );
    const [agrDeposit, setAgrDeposit] = useState(
        property.security_deposit ? String(property.security_deposit) : '',
    );
    const [agrStartDate, setAgrStartDate] = useState(new Date().toISOString().slice(0, 10));
    const [agrEndDate, setAgrEndDate] = useState(() => {
        const d = new Date();
        d.setFullYear(d.getFullYear() + 1);
        return d.toISOString().slice(0, 10);
    });
    const [agrDueDay, setAgrDueDay] = useState('1');
    const [agrStatus, setAgrStatus] = useState<'draft' | 'active'>('active');
    const [agrRenewalTerms, setAgrRenewalTerms] = useState('');
    const [agrConditions, setAgrConditions] = useState('');
    const [agrNotes, setAgrNotes] = useState('');
    const [savingAgreement, setSavingAgreement] = useState(false);

    const handleCreateAgreement = (e: React.FormEvent) => {
        e.preventDefault();
        setSavingAgreement(true);
        router.post(
            `/properties/${property.id}/agreements`,
            {
                rental_type: agrRentalType,
                tenant_contact_id: agrTenantContactId ? Number(agrTenantContactId) : null,
                tenant_company_id: agrTenantCompanyId ? Number(agrTenantCompanyId) : null,
                landlord_company_id: property.owner_company_id,
                landlord_contact_id: agrLandlordContactId ? Number(agrLandlordContactId) : null,
                rental_amount: Number(agrAmount || 0),
                currency,
                payment_frequency: agrFrequency,
                security_deposit: agrDeposit ? Number(agrDeposit) : null,
                start_date: agrStartDate,
                end_date: agrEndDate,
                payment_due_day: agrDueDay ? Number(agrDueDay) : 1,
                status: agrStatus,
                renewal_terms: agrRenewalTerms || null,
                additional_conditions: agrConditions || null,
                notes: agrNotes || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setAgreementModalOpen(false);
                    setActiveTab('agreements');
                },
                onFinish: () => setSavingAgreement(false),
            },
        );
    };

    // =========================================================================
    // 4. RENEW AGREEMENT MODAL STATE
    // =========================================================================
    const [renewModalOpen, setRenewModalOpen] = useState(false);
    const [renewTarget, setRenewTarget] = useState<PropertyAgreement | null>(null);
    const [renewAmount, setRenewAmount] = useState('');
    const [renewFrequency, setRenewFrequency] = useState<'monthly' | 'quarterly' | 'yearly'>('monthly');
    const [renewDeposit, setRenewDeposit] = useState('');
    const [renewStartDate, setRenewStartDate] = useState('');
    const [renewEndDate, setRenewEndDate] = useState('');
    const [renewDurationMonths, setRenewDurationMonths] = useState('12');
    const [renewTerms, setRenewTerms] = useState('');
    const [renewNotes, setRenewNotes] = useState('');
    const [savingRenewal, setSavingRenewal] = useState(false);

    const openRenewModal = (agr: PropertyAgreement) => {
        setRenewTarget(agr);
        setRenewAmount(String(agr.rental_amount ?? ''));
        setRenewFrequency(
            (agr.payment_frequency as 'monthly' | 'quarterly' | 'yearly') || 'monthly',
        );
        setRenewDeposit(agr.security_deposit ? String(agr.security_deposit) : '');
        const nextStart = agr.end_date ? agr.end_date.slice(0, 10) : new Date().toISOString().slice(0, 10);
        setRenewStartDate(nextStart);
        const endObj = new Date(nextStart + 'T00:00:00');
        endObj.setFullYear(endObj.getFullYear() + 1);
        setRenewEndDate(endObj.toISOString().slice(0, 10));
        setRenewDurationMonths(String(agr.duration_months ?? 12));
        setRenewTerms(agr.renewal_terms ?? '');
        setRenewNotes('');
        setRenewModalOpen(true);
    };

    const handleRenewAgreement = (e: React.FormEvent) => {
        e.preventDefault();
        if (!renewTarget) return;
        setSavingRenewal(true);
        router.post(
            `/properties/${property.id}/agreements/${renewTarget.id}/renew`,
            {
                rental_amount: Number(renewAmount || 0),
                payment_frequency: renewFrequency,
                security_deposit: renewDeposit ? Number(renewDeposit) : null,
                start_date: renewStartDate,
                end_date: renewEndDate,
                duration_months: renewDurationMonths ? Number(renewDurationMonths) : 12,
                renewal_terms: renewTerms || null,
                notes: renewNotes || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setRenewModalOpen(false);
                    setRenewTarget(null);
                },
                onFinish: () => setSavingRenewal(false),
            },
        );
    };

    // =========================================================================
    // 5. TERMINATE / TENANT VACATES MODAL STATE
    // =========================================================================
    const [terminateModalOpen, setTerminateModalOpen] = useState(false);
    const [terminateTarget, setTerminateTarget] = useState<PropertyAgreement | null>(null);
    const [vacatedAt, setVacatedAt] = useState(new Date().toISOString().slice(0, 10));
    const [terminationReason, setTerminationReason] = useState('');
    const [savingTermination, setSavingTermination] = useState(false);

    const openTerminateModal = (agr: PropertyAgreement) => {
        setTerminateTarget(agr);
        setVacatedAt(new Date().toISOString().slice(0, 10));
        setTerminationReason('');
        setTerminateModalOpen(true);
    };

    const handleTerminateAgreement = (e: React.FormEvent) => {
        e.preventDefault();
        if (!terminateTarget) return;
        setSavingTermination(true);
        router.post(
            `/properties/${property.id}/agreements/${terminateTarget.id}/terminate`,
            {
                vacated_at: vacatedAt,
                terminated_at: vacatedAt,
                termination_reason: terminationReason || 'Tenant vacated at end of term',
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setTerminateModalOpen(false);
                    setTerminateTarget(null);
                },
                onFinish: () => setSavingTermination(false),
            },
        );
    };

    // =========================================================================
    // 6. RECORD RENT PAYMENT MODAL STATE
    // =========================================================================
    const [paymentModalOpen, setPaymentModalOpen] = useState(false);
    const [payAgreementId, setPayAgreementId] = useState(
        activeAgreement ? String(activeAgreement.id) : '',
    );
    const [payTenantContactId, setPayTenantContactId] = useState(
        currentTenant ? String(currentTenant.id) : '',
    );
    const [payAmountDue, setPayAmountDue] = useState(
        activeRentAmount ? String(activeRentAmount) : '',
    );
    const [payAmountPaid, setPayAmountPaid] = useState(
        activeRentAmount ? String(activeRentAmount) : '',
    );
    const [payDueDate, setPayDueDate] = useState(new Date().toISOString().slice(0, 10));
    const [payPaidDate, setPayPaidDate] = useState(new Date().toISOString().slice(0, 10));
    const [payMethod, setPayMethod] = useState('bank_transfer');
    const [payReference, setPayReference] = useState('');
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
    const [deletingProperty, setDeletingProperty] = useState(false);
    const [statusModalOpen, setStatusModalOpen] = useState(false);
    const [newPropertyStatus, setNewPropertyStatus] = useState<string>(property.status || 'available');
    const [savingStatus, setSavingStatus] = useState(false);
    const [payStatus, setPayStatus] = useState<'pending' | 'paid' | 'partially_paid' | 'overdue'>('paid');
    const [quickPayTarget, setQuickPayTarget] = useState<PropertyPaymentRecord | null>(null);
    const [quickPayAmount, setQuickPayAmount] = useState('');
    const [quickPayDate, setQuickPayDate] = useState(new Date().toISOString().slice(0, 10));
    const [quickPayMethod, setQuickPayMethod] = useState('bank_transfer');
    const [quickPayRef, setQuickPayRef] = useState('');
    const [savingQuickPay, setSavingQuickPay] = useState(false);
    const [payNotes, setPayNotes] = useState('');
    const [savingPayment, setSavingPayment] = useState(false);

    const handleRecordPayment = (e: React.FormEvent) => {
        e.preventDefault();
        setSavingPayment(true);
        router.post(
            `/properties/${property.id}/payments`,
            {
                agreement_id: payAgreementId ? Number(payAgreementId) : null,
                tenant_contact_id: payTenantContactId ? Number(payTenantContactId) : null,
                amount_due: Number(payAmountDue || 0),
                amount_paid: payStatus === 'pending' ? 0 : Number(payAmountPaid || payAmountDue || 0),
                currency,
                due_date: payDueDate,
                paid_date: payStatus === 'paid' || payStatus === 'partially_paid' ? payPaidDate : null,
                payment_method: payMethod || null,
                reference: payReference || null,
                status: payStatus,
                notes: payNotes || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setPaymentModalOpen(false);
                    setPayReference('');
                    setPayNotes('');
                    setActiveTab('financials');
                },
                onFinish: () => setSavingPayment(false),
            },
        );
    };

    // =========================================================================
    // 7. NEW / UPDATE MAINTENANCE REQUEST MODAL STATE
    // =========================================================================
    const [maintModalOpen, setMaintModalOpen] = useState(false);
    const [editingMaint, setEditingMaint] = useState<PropertyMaintenanceRecord | null>(null);
    const [maintCategory, setMaintCategory] = useState('general');
    const [maintTitle, setMaintTitle] = useState('');
    const [maintDesc, setMaintDesc] = useState('');
    const [maintPriority, setMaintPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
    const [maintAssigneeId, setMaintAssigneeId] = useState('');
    const [maintVendor, setMaintVendor] = useState('');
    const [maintReportedDate, setMaintReportedDate] = useState(
        new Date().toISOString().slice(0, 10),
    );
    const [maintScheduledDate, setMaintScheduledDate] = useState('');
    const [maintCompletionDate, setMaintCompletionDate] = useState('');
    const [maintEstCost, setMaintEstCost] = useState('');
    const [maintActCost, setMaintActCost] = useState('');
    const [maintStatus, setMaintStatus] = useState<
        'open' | 'in_progress' | 'waiting_for_parts' | 'completed' | 'cancelled'
    >('open');
    const [savingMaint, setSavingMaint] = useState(false);

    const openNewMaintModal = () => {
        setEditingMaint(null);
        setMaintCategory('general');
        setMaintTitle('');
        setMaintDesc('');
        setMaintPriority('medium');
        setMaintAssigneeId('');
        setMaintVendor('');
        setMaintReportedDate(new Date().toISOString().slice(0, 10));
        setMaintScheduledDate('');
        setMaintCompletionDate('');
        setMaintEstCost('');
        setMaintActCost('');
        setMaintStatus('open');
        setMaintModalOpen(true);
    };

    const openEditMaintModal = (m: PropertyMaintenanceRecord) => {
        setEditingMaint(m);
        setMaintCategory(m.category ?? 'general');
        setMaintTitle(m.title);
        setMaintDesc(m.description ?? '');
        setMaintPriority((m.priority as 'low' | 'medium' | 'high' | 'urgent') || 'medium');
        setMaintAssigneeId(m.assigned_user_id ? String(m.assigned_user_id) : '');
        setMaintVendor(m.vendor_name ?? '');
        setMaintReportedDate(m.reported_date ? m.reported_date.slice(0, 10) : '');
        setMaintScheduledDate(m.scheduled_date ? m.scheduled_date.slice(0, 10) : '');
        setMaintCompletionDate(m.completion_date ? m.completion_date.slice(0, 10) : '');
        setMaintEstCost(m.estimated_cost ? String(m.estimated_cost) : '');
        setMaintActCost(m.actual_cost ? String(m.actual_cost) : '');
        setMaintStatus(
            (m.status as 'open' | 'in_progress' | 'waiting_for_parts' | 'completed' | 'cancelled') ||
                'open',
        );
        setMaintModalOpen(true);
    };

    const handleSaveMaintenance = (e: React.FormEvent) => {
        e.preventDefault();
        setSavingMaint(true);
        const payload = {
            category: maintCategory,
            title: maintTitle.trim(),
            description: maintDesc.trim() || null,
            priority: maintPriority,
            assigned_user_id: maintAssigneeId ? Number(maintAssigneeId) : null,
            vendor_name: maintVendor.trim() || null,
            reported_date: maintReportedDate || null,
            scheduled_date: maintScheduledDate || null,
            completion_date: maintCompletionDate || null,
            estimated_cost: maintEstCost ? Number(maintEstCost) : null,
            actual_cost: maintActCost ? Number(maintActCost) : null,
            currency,
            status: maintStatus,
        };

        if (editingMaint) {
            router.put(`/properties/${property.id}/maintenances/${editingMaint.id}`, payload, {
                preserveScroll: true,
                onSuccess: () => {
                    setMaintModalOpen(false);
                    setEditingMaint(null);
                },
                onFinish: () => setSavingMaint(false),
            });
        } else {
            router.post(`/properties/${property.id}/maintenances`, payload, {
                preserveScroll: true,
                onSuccess: () => {
                    setMaintModalOpen(false);
                    setActiveTab('maintenance');
                },
                onFinish: () => setSavingMaint(false),
            });
        }
    };

    // =========================================================================
    // 8. RECORD BUYER OFFER & COMPLETE SALE / MARK AS SOLD MODALS
    // =========================================================================
    const [offerModalOpen, setOfferModalOpen] = useState(false);
    const [offerBuyerContactId, setOfferBuyerContactId] = useState('');
    const [offerBuyerCompanyId, setOfferBuyerCompanyId] = useState('');
    const [offerDealId, setOfferDealId] = useState('');
    const [offerAgentId, setOfferAgentId] = useState(
        property.agent_user_id ? String(property.agent_user_id) : '',
    );
    const [offerAmount, setOfferAmount] = useState(
        property.asking_price ? String(property.asking_price) : '',
    );
    const [offerNegotiatedAmount, setOfferNegotiatedAmount] = useState('');
    const [offerDepositAmount, setOfferDepositAmount] = useState('');
    const [offerStatus, setOfferStatus] = useState<
        'submitted' | 'negotiation' | 'accepted' | 'rejected' | 'withdrawn'
    >('submitted');
    const [offerDate, setOfferDate] = useState(new Date().toISOString().slice(0, 10));
    const [offerNotes, setOfferNotes] = useState('');
    const [savingOffer, setSavingOffer] = useState(false);

    const handleRecordOffer = (e: React.FormEvent) => {
        e.preventDefault();
        setSavingOffer(true);
        router.post(
            `/properties/${property.id}/offers`,
            {
                buyer_contact_id: offerBuyerContactId ? Number(offerBuyerContactId) : null,
                buyer_company_id: offerBuyerCompanyId ? Number(offerBuyerCompanyId) : null,
                deal_id: offerDealId ? Number(offerDealId) : null,
                agent_user_id: offerAgentId ? Number(offerAgentId) : null,
                offer_amount: Number(offerAmount || 0),
                negotiated_amount: offerNegotiatedAmount ? Number(offerNegotiatedAmount) : null,
                deposit_amount: offerDepositAmount ? Number(offerDepositAmount) : null,
                currency,
                status: offerStatus,
                offered_at: offerDate || null,
                notes: offerNotes || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setOfferModalOpen(false);
                    setActiveTab('sales');
                },
                onFinish: () => setSavingOffer(false),
            },
        );
    };

    const [markSoldModalOpen, setMarkSoldModalOpen] = useState(false);
    const [soldBuyerContactId, setSoldBuyerContactId] = useState(
        property.buyer_contact_id ? String(property.buyer_contact_id) : '',
    );
    const [soldBuyerCompanyId, setSoldBuyerCompanyId] = useState('');
    const [soldFinalPrice, setSoldFinalPrice] = useState(
        property.sold_price
            ? String(property.sold_price)
            : property.asking_price
              ? String(property.asking_price)
              : '',
    );
    const [soldCompletionDate, setSoldCompletionDate] = useState(
        new Date().toISOString().slice(0, 10),
    );
    const [soldDealId, setSoldDealId] = useState(deals[0] ? String(deals[0].id) : '');
    const [soldOfferId, setSoldOfferId] = useState('');
    const [soldNotes, setSoldNotes] = useState('');
    const [savingMarkSold, setSavingMarkSold] = useState(false);

    const handleCompleteSale = (e: React.FormEvent) => {
        e.preventDefault();
        setSavingMarkSold(true);
        router.post(
            `/properties/${property.id}/mark-sold`,
            {
                buyer_contact_id: soldBuyerContactId ? Number(soldBuyerContactId) : null,
                buyer_company_id: soldBuyerCompanyId ? Number(soldBuyerCompanyId) : null,
                sold_price: Number(soldFinalPrice || 0),
                sold_at: soldCompletionDate,
                deal_id: soldDealId ? Number(soldDealId) : null,
                offer_id: soldOfferId ? Number(soldOfferId) : null,
                notes: soldNotes || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setMarkSoldModalOpen(false);
                },
                onFinish: () => setSavingMarkSold(false),
            },
        );
    };

    // =========================================================================
    // 9. UPLOAD DOCUMENT & LOG ACTIVITY STATE
    // =========================================================================
    const [docCategory, setDocCategory] = useState('title_deed');
    const [docTitle, setDocTitle] = useState('');
    const [docFile, setDocFile] = useState<File | null>(null);
    const [uploadingDoc, setUploadingDoc] = useState(false);
    const docInputRef = useRef<HTMLInputElement | null>(null);

    const handleUploadDocument = (e: React.FormEvent) => {
        e.preventDefault();
        if (!docFile && !docTitle.trim()) return;
        const formData = new FormData();
        formData.append('category', docCategory);
        formData.append('title', docTitle.trim() || docFile?.name || 'Property Document');
        if (docFile) {
            formData.append('file', docFile);
        }
        if (activeAgreement) {
            formData.append('agreement_id', String(activeAgreement.id));
        }
        setUploadingDoc(true);
        router.post(`/properties/${property.id}/documents`, formData, {
            preserveScroll: true,
            forceFormData: true,
            onSuccess: () => {
                setDocTitle('');
                setDocFile(null);
                if (docInputRef.current) docInputRef.current.value = '';
            },
            onFinish: () => setUploadingDoc(false),
        });
    };

    const [actType, setActType] = useState<PropertyActivity['activity_type']>('viewing');
    const [actTitle, setActTitle] = useState('');
    const [actDate, setActDate] = useState('');
    const [actContactId, setActContactId] = useState('');
    const [actCost, setActCost] = useState('');
    const [actNotes, setActNotes] = useState('');
    const [addingActivity, setAddingActivity] = useState(false);

    const handleAddActivity = (e: React.FormEvent) => {
        e.preventDefault();
        if (!actTitle.trim()) return;
        setAddingActivity(true);
        router.post(
            `/properties/${property.id}/activities`,
            {
                activity_type: actType,
                title: actTitle.trim(),
                scheduled_at: actDate || null,
                contact_id: actContactId ? Number(actContactId) : null,
                cost: actCost ? Number(actCost) : null,
                notes: actNotes.trim() || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setActTitle('');
                    setActDate('');
                    setActContactId('');
                    setActCost('');
                    setActNotes('');
                },
                onFinish: () => setAddingActivity(false),
            },
        );
    };

    const st = PROPERTY_STATUS_META[property.status] ?? {
        label: property.status,
        variant: 'neutral' as BadgeVariant,
    };

    const estCommission =
        askingPrice && commissionRate
            ? (Number(askingPrice) * Number(commissionRate)) / 100
            : null;

    const fullAddress = [
        property.unit_number ? `Unit ${property.unit_number}` : null,
        property.building_name,
        property.street || property.address,
        property.area_community,
        property.city,
        property.state,
        property.country,
    ]
        .filter(Boolean)
        .join(', ');

    const inputCls =
        'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none disabled:opacity-60';
    const labelCls = 'mb-1 block text-[11.5px] font-medium text-[var(--crm-text-muted)]';

    const TABS: Array<{ key: ShowTabKey; label: string; count?: number }> = [
        { key: 'overview', label: 'Overview' },
        {
            key: 'people',
            label: 'People',
            count:
                (owners.length || (property.owner_company_id || property.owner_contact_id ? 1 : 0)) +
                (currentTenant ? 1 : 0),
        },
        { key: 'agreements', label: 'Agreements', count: agreements.length },
        { key: 'financials', label: 'Financials', count: payments.length },
        { key: 'maintenance', label: 'Maintenance', count: maintenances.length },
        { key: 'sales', label: 'Sales', count: offers.length },
        { key: 'documents', label: 'Documents', count: documents.length },
        { key: 'activity', label: 'Activity', count: activities.length },
    ];

    const primaryCardAction = (() => {
        if (property.status === 'sold') {
            return {
                label: 'View Sale Details',
                icon: <Eye className="h-3.5 w-3.5" />,
                onClick: () => setActiveTab('sales'),
            };
        }
        if (property.status === 'maintenance') {
            return {
                label: 'Manage Maintenance',
                icon: <Wrench className="h-3.5 w-3.5" />,
                onClick: () => setActiveTab('maintenance'),
            };
        }
        if (property.status === 'under_offer') {
            return {
                label: 'Manage Reservation',
                icon: <Tag className="h-3.5 w-3.5" />,
                onClick: () => setActiveTab('sales'),
            };
        }
        if (isOccupied || activeAgreement) {
            return {
                label: 'Manage Rental',
                icon: <KeyRound className="h-3.5 w-3.5" />,
                onClick: () => setActiveTab('agreements'),
            };
        }
        if (isForRent && enableForRent) {
            return {
                label: 'Create Rental Agreement',
                icon: <FileCheck className="h-3.5 w-3.5" />,
                onClick: () => {
                    setAgrRentalType('rent');
                    setAgreementModalOpen(true);
                },
            };
        }
        if (isForLease && enableForLease) {
            return {
                label: 'Create Lease Agreement',
                icon: <FileCheck className="h-3.5 w-3.5" />,
                onClick: () => {
                    setAgrRentalType('lease');
                    setAgreementModalOpen(true);
                },
            };
        }
        if (isForSale && enableForSale) {
            return {
                label: 'Record Offer',
                icon: <Tag className="h-3.5 w-3.5" />,
                onClick: () => setOfferModalOpen(true),
            };
        }
        return {
            label: 'Create Rental Agreement',
            icon: <FileCheck className="h-3.5 w-3.5" />,
            onClick: () => setAgreementModalOpen(true),
        };
    })();

    return (
        <AppLayout
            title={`${property.code} · ${property.name}`}
            subtitle={`${PROPERTY_TYPE_LABELS[property.property_type] ?? property.property_type} Property${
                isForSale ? ' · For Sale' : ''
            }${isForRent ? ' · For Rent' : ''}${isForLease ? ' · For Lease' : ''}`}
            headerActions={
                canMutate ? (
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setEditModalOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                        >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit Property
                        </button>
                        <ActionDropdown
                            label="More"
                            icon={<MoreHorizontal className="h-3.5 w-3.5" />}
                            items={[
                                {
                                    key: 'archive',
                                    label: property.archived_at ? 'Unarchive Property' : 'Archive Property',
                                    icon: <Archive className="h-3.5 w-3.5" />,
                                    onClick: () =>
                                        router.post(
                                            `/properties/${property.id}/archive`,
                                            {},
                                            { preserveScroll: true },
                                        ),
                                },
                                {
                                    key: 'duplicate',
                                    label: 'Duplicate Property',
                                    icon: <Copy className="h-3.5 w-3.5" />,
                                    onClick: () =>
                                        router.post(`/properties/${property.id}/duplicate`),
                                },
                                {
                                    key: 'change-status',
                                    label: 'Change Property Status',
                                    icon: <RefreshCw className="h-3.5 w-3.5" />,
                                    onClick: () => {
                                        setNewPropertyStatus(property.status || 'available');
                                        setStatusModalOpen(true);
                                    },
                                },
                                {
                                    key: 'delete',
                                    label: 'Delete Property',
                                    icon: <Trash2 className="h-3.5 w-3.5" />,
                                    danger: true,
                                    dividerBefore: true,
                                    onClick: () => setDeleteConfirmOpen(true),
                                },
                            ]}
                        />
                    </div>
                ) : undefined
            }
        >
            <Head title={`${property.code} · ${property.name}`} />

            {/* Breadcrumb */}
            <nav
                aria-label="Breadcrumb"
                className="mb-3 flex items-center gap-1.5 text-[12.5px] text-[var(--crm-text-muted)]"
            >
                <Link
                    href="/properties"
                    className="font-medium transition hover:text-[var(--crm-text)] hover:underline"
                >
                    Properties
                </Link>
                <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                <span className="truncate font-semibold text-[var(--crm-text)]">
                    {property.name}
                </span>
            </nav>

            {/* ================================================================= */}
            {/* TOP PROPERTY HEADER CARD                                          */}
            {/* ================================================================= */}
            <div className="polaris-card mb-4 p-5">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                        {/* Thumbnail Image */}
                        <div className="relative h-24 w-32 shrink-0 overflow-hidden rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]">
                            {activePhoto ? (
                                <img
                                    src={activePhoto.url}
                                    alt={property.name}
                                    className="h-full w-full object-cover"
                                />
                            ) : (
                                <div className="flex h-full w-full flex-col items-center justify-center text-[var(--crm-text-muted)]">
                                    <Building2 className="h-7 w-7 opacity-60" />
                                    <span className="mt-1 text-[10px] font-medium">No Image</span>
                                </div>
                            )}
                        </div>

                        {/* Property Identity & Badges */}
                        <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[12.5px] font-bold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                                    {property.code}
                                </span>
                                <Badge variant={st.variant} dot size="md">
                                    {isOccupied && property.status === 'leased'
                                        ? 'Occupied'
                                        : st.label}
                                </Badge>
                                <Badge variant="neutral" size="md">
                                    {PROPERTY_TYPE_LABELS[property.property_type] ??
                                        property.property_type}
                                </Badge>
                                {isForSale && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11.5px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                                        <Tag className="h-3 w-3" />
                                        For Sale · {SALE_STATUS_LABELS[saleStatus] ?? 'Active'}
                                    </span>
                                )}
                                {isForRent && (
                                    <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11.5px] font-semibold text-sky-800 dark:bg-sky-500/20 dark:text-sky-300">
                                        For Rent
                                    </span>
                                )}
                                {isForLease && (
                                    <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11.5px] font-semibold text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-300">
                                        For Lease
                                    </span>
                                )}
                                {property.archived_at && (
                                    <Badge variant="rose" size="md">
                                        Archived
                                    </Badge>
                                )}
                            </div>

                            <h1 className="text-[20px] font-bold tracking-tight text-[var(--crm-text)]">
                                {property.name}
                            </h1>

                            <div className="flex flex-wrap items-center gap-3 text-[12.5px] text-[var(--crm-text-muted)]">
                                {fullAddress && (
                                    <span className="inline-flex items-center gap-1">
                                        <MapPin className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                        {fullAddress}
                                    </span>
                                )}
                                {property.permit_number && (
                                    <span className="font-mono text-[11.5px]">
                                        Permit #{property.permit_number}
                                    </span>
                                )}
                                {property.google_maps_url && (
                                    <a
                                        href={property.google_maps_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 font-medium text-[var(--crm-accent)] hover:underline"
                                    >
                                        Map <ExternalLink className="h-3 w-3" />
                                    </a>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Contextual Primary Action + Secondary Actions Dropdown */}
                    <div className="flex flex-wrap items-center gap-2">
                        {(canMutate || property.status === 'sold' || isOccupied) && (
                            <button
                                type="button"
                                onClick={primaryCardAction.onClick}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                            >
                                {primaryCardAction.icon}
                                {primaryCardAction.label}
                            </button>
                        )}
                        <ActionDropdown
                            label="Actions"
                            items={[
                                {
                                    key: 'record-payment',
                                    label: 'Record Rent Payment',
                                    icon: <DollarSign className="h-3.5 w-3.5 text-emerald-600" />,
                                    hidden: !canMutate,
                                    onClick: () => setPaymentModalOpen(true),
                                },
                                {
                                    key: 'create-maintenance',
                                    label: 'Create Maintenance Request',
                                    icon: <Wrench className="h-3.5 w-3.5 text-amber-600" />,
                                    hidden: !canMutate || !enableMaintenance,
                                    onClick: openNewMaintModal,
                                },
                                {
                                    key: 'record-offer',
                                    label: 'Record Property Offer',
                                    icon: <Tag className="h-3.5 w-3.5 text-indigo-600" />,
                                    hidden: !canMutate || !enableForSale || property.status === 'sold',
                                    onClick: () => setOfferModalOpen(true),
                                },
                                {
                                    key: 'mark-sold',
                                    label: 'Complete Sale / Mark Sold',
                                    icon: <CheckCircle2 className="h-3.5 w-3.5 text-amber-600" />,
                                    hidden: !canMutate || !enableForSale || property.status === 'sold',
                                    onClick: () => setMarkSoldModalOpen(true),
                                },
                                {
                                    key: 'create-deal',
                                    label: 'Create CRM Deal',
                                    icon: <Briefcase className="h-3.5 w-3.5 text-[var(--crm-accent)]" />,
                                    hidden: !canMutate || !enableOneClickDeal,
                                    onClick: () =>
                                        router.post(
                                            `/properties/${property.id}/create-deal`,
                                            { deal_type: isForSale ? 'sale' : 'lease' },
                                            { preserveScroll: true },
                                        ),
                                },
                                {
                                    key: 'manage-tenant',
                                    label: 'Manage Tenant',
                                    icon: <UserCheck className="h-3.5 w-3.5" />,
                                    dividerBefore: true,
                                    onClick: () => setActiveTab('people'),
                                },
                                {
                                    key: 'manage-landlord',
                                    label: 'Manage Landlord',
                                    icon: <Users className="h-3.5 w-3.5" />,
                                    onClick: () => setActiveTab('people'),
                                },
                                {
                                    key: 'view-agreements',
                                    label: 'View Agreements',
                                    icon: <FileCheck className="h-3.5 w-3.5" />,
                                    onClick: () => setActiveTab('agreements'),
                                },
                                {
                                    key: 'change-status',
                                    label: 'Change Status',
                                    icon: <RefreshCw className="h-3.5 w-3.5" />,
                                    hidden: !canMutate,
                                    dividerBefore: true,
                                    onClick: () => {
                                        setNewPropertyStatus(property.status || 'available');
                                        setStatusModalOpen(true);
                                    },
                                },
                                {
                                    key: 'terminate-vacate',
                                    label: 'Terminate / Vacate',
                                    icon: <XCircle className="h-3.5 w-3.5" />,
                                    danger: true,
                                    hidden: !canMutate || !activeAgreement,
                                    dividerBefore: true,
                                    onClick: () => {
                                        if (activeAgreement) {
                                            openTerminateModal(activeAgreement);
                                        }
                                    },
                                },
                            ]}
                        />
                    </div>
                </div>
            </div>

            {/* ================================================================= */}
            {/* CURRENT RENTAL SUMMARY (ONLY WHEN ACTIVE AGREEMENT EXISTS)        */}
            {/* ================================================================= */}
            {Boolean(activeAgreement) && activeAgreement && (
                <div className="polaris-card mb-4 p-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 flex-1 space-y-3">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                                    <KeyRound className="h-3.5 w-3.5" />
                                </span>
                                <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Current Rental Summary
                                </span>
                                {activeAgreement.agreement_number && (
                                    <span className="rounded border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--crm-text)]">
                                        {activeAgreement.agreement_number} (v{activeAgreement.version ?? 1})
                                    </span>
                                )}
                                <Badge
                                    variant={AGREEMENT_STATUS_META[activeAgreement.status]?.variant ?? 'emerald'}
                                    dot
                                >
                                    {AGREEMENT_STATUS_META[activeAgreement.status]?.label ?? activeAgreement.status}
                                </Badge>
                            </div>

                            {/* Two-Level Compact Summary Grid */}
                            <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-[12.5px] sm:grid-cols-4">
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">Current Tenant</div>
                                    <div className="font-semibold text-[var(--crm-text)]">
                                        {currentTenant ? (
                                            <Link
                                                href={`/contacts/${currentTenant.id}`}
                                                className="text-emerald-700 hover:underline dark:text-emerald-300"
                                            >
                                                {currentTenant.name}
                                            </Link>
                                        ) : activeAgreement.tenant_company ? (
                                            <Link
                                                href={`/companies/${activeAgreement.tenant_company.id}`}
                                                className="text-emerald-700 hover:underline dark:text-emerald-300"
                                            >
                                                {activeAgreement.tenant_company.name}
                                            </Link>
                                        ) : (
                                            'Assigned Tenant'
                                        )}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">Rental Amount &amp; Frequency</div>
                                    <div className="font-mono font-semibold text-[var(--crm-text)]">
                                        {fmtMoney(activeRentAmount, currency)} / {formatFrequencyLabel(activeRentFrequency)}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">Agreement Status</div>
                                    <div className="font-medium text-[var(--crm-text)]">
                                        {AGREEMENT_STATUS_META[activeAgreement.status]?.label ?? activeAgreement.status}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">Remaining Days</div>
                                    <div className="font-semibold">
                                        {daysRemaining !== null ? (
                                            <span
                                                className={
                                                    daysRemaining < 0
                                                        ? 'text-rose-600 dark:text-rose-400'
                                                        : daysRemaining <= 30
                                                          ? 'text-amber-600 dark:text-amber-400'
                                                          : 'text-emerald-700 dark:text-emerald-300'
                                                }
                                            >
                                                {daysRemaining < 0
                                                    ? `Overdue by ${Math.abs(daysRemaining)}d`
                                                    : daysRemaining === 0
                                                      ? 'Expires Today'
                                                      : `${daysRemaining} days left`}
                                            </span>
                                        ) : (
                                            '—'
                                        )}
                                    </div>
                                </div>

                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">Rented On</div>
                                    <div className="font-medium text-[var(--crm-text)]">{fmtDate(effectiveRentedDate)}</div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">Agreement Start</div>
                                    <div className="font-medium text-[var(--crm-text)]">{fmtDate(effectiveStartDate)}</div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">Expiry Date</div>
                                    <div className="font-medium text-[var(--crm-text)]">{fmtDate(effectiveEndDate)}</div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">Next Renewal Date</div>
                                    <div className="font-medium text-[var(--crm-text)]">{fmtDate(effectiveRenewalDate)}</div>
                                </div>
                            </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                            {canMutate && enableRenewals && (
                                <button
                                    type="button"
                                    onClick={() => openRenewModal(activeAgreement)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                >
                                    <RefreshCw className="h-3.5 w-3.5" />
                                    Renew Agreement
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setActiveTab('agreements')}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Eye className="h-3.5 w-3.5" />
                                View Agreement
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ================================================================= */}
            {/* 8 ORGANIZED PROFILE TABS                                          */}
            {/* ================================================================= */}
            <div className="mb-5 flex gap-1.5 overflow-x-auto border-b border-[var(--crm-border)] pb-2">
                {TABS.map((t) => {
                    const isActive = activeTab === t.key;
                    return (
                        <button
                            key={t.key}
                            type="button"
                            onClick={() => setActiveTab(t.key)}
                            className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition ${
                                isActive
                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] shadow-sm'
                                    : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                            }`}
                        >
                            <span>{t.label}</span>
                            {t.count !== undefined && (
                                <span
                                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                                        isActive
                                            ? 'bg-white/20 text-[var(--crm-primary-fg)]'
                                            : 'border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                    }`}
                                >
                                    {t.count}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            {/* ================================================================= */}
            {/* TAB 1: OVERVIEW                                                   */}
            {/* ================================================================= */}
            {activeTab === 'overview' && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    <div className="space-y-5 lg:col-span-2">
                        {/* Photo Gallery */}
                        {enablePhotoGallery && (
                            <div className="polaris-card overflow-hidden">
                                <div className="flex items-center justify-between border-b border-[var(--crm-border)] px-5 py-3">
                                    <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--crm-text)]">
                                        <Camera className="h-4 w-4 text-[var(--crm-accent)]" />
                                        Property Gallery ({gallery.length})
                                    </div>
                                    {canMutate && (
                                        <>
                                            <input
                                                ref={photoInputRef}
                                                type="file"
                                                accept="image/jpeg,image/png,image/webp"
                                                multiple
                                                className="hidden"
                                                onChange={(e) => handleUploadPhotos(e.target.files)}
                                            />
                                            <button
                                                type="button"
                                                disabled={uploadingPhotos}
                                                onClick={() => photoInputRef.current?.click()}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                            >
                                                <ImagePlus className="h-3.5 w-3.5" />
                                                {uploadingPhotos ? 'Uploading...' : 'Upload Photos'}
                                            </button>
                                        </>
                                    )}
                                </div>

                                {activePhoto ? (
                                    <div className="space-y-3 p-4">
                                        <div className="relative overflow-hidden rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]">
                                            <img
                                                src={activePhoto.url}
                                                alt={property.name}
                                                className="h-[280px] w-full object-cover sm:h-[340px]"
                                            />
                                            {property.photo_path === activePhoto.path && (
                                                <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                                                    <Star className="h-3 w-3 fill-[#FBBF24] text-[#FBBF24]" />
                                                    Cover Photo
                                                </span>
                                            )}
                                            {canMutate && (
                                                <div className="absolute right-3 top-3 flex items-center gap-1.5">
                                                    {property.photo_path !== activePhoto.path && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                router.post(
                                                                    `/properties/${property.id}/photos/primary`,
                                                                    { path: activePhoto.path },
                                                                    { preserveScroll: true },
                                                                )
                                                            }
                                                            className="inline-flex items-center gap-1 rounded-lg bg-black/70 px-2.5 py-1 text-[11.5px] font-semibold text-white backdrop-blur-sm hover:bg-black/85"
                                                        >
                                                            <Star className="h-3 w-3" />
                                                            Set as Cover
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            router.delete(
                                                                `/properties/${property.id}/photos`,
                                                                {
                                                                    data: { path: activePhoto.path },
                                                                    preserveScroll: true,
                                                                    onSuccess: () =>
                                                                        setActivePhotoPath(null),
                                                                },
                                                            )
                                                        }
                                                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600/90 px-2.5 py-1 text-[11.5px] font-semibold text-white backdrop-blur-sm hover:bg-rose-600"
                                                    >
                                                        <Trash2 className="h-3 w-3" />
                                                        Remove
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        {gallery.length > 1 && (
                                            <div className="flex gap-2 overflow-x-auto pb-1">
                                                {gallery.map((item) => (
                                                    <button
                                                        key={item.path}
                                                        type="button"
                                                        onClick={() => setActivePhotoPath(item.path)}
                                                        className={`relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                                                            activePhoto.path === item.path
                                                                ? 'border-[var(--crm-accent)] ring-2 ring-[var(--crm-accent)]/25'
                                                                : 'border-transparent opacity-75 hover:opacity-100'
                                                        }`}
                                                    >
                                                        <img
                                                            src={item.url}
                                                            alt=""
                                                            className="h-full w-full object-cover"
                                                        />
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div className="flex flex-col items-center justify-center gap-2 px-5 py-10 text-center">
                                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]">
                                            <Camera className="h-5 w-5" />
                                        </div>
                                        <div className="text-[13.5px] font-medium text-[var(--crm-text)]">
                                            No property photos uploaded yet
                                        </div>
                                        {canMutate && (
                                            <button
                                                type="button"
                                                onClick={() => photoInputRef.current?.click()}
                                                className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <ImagePlus className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                Choose Photos
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Specifications & Location Card */}
                        <div className="polaris-card space-y-5 p-5">
                            <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
                                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Property Specifications &amp; Location
                                </h3>
                                {canMutate && (
                                    <button
                                        type="button"
                                        onClick={() => setEditModalOpen(true)}
                                        className="text-[12px] font-semibold text-[var(--crm-accent)] hover:underline"
                                    >
                                        Edit Specs →
                                    </button>
                                )}
                            </div>

                            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--crm-surface-muted)]/60 p-3.5 text-[12.5px] sm:grid-cols-4">
                                <div>
                                    <div className="flex items-center gap-1 text-[11px] text-[var(--crm-text-muted)]">
                                        <BedDouble className="h-3.5 w-3.5" /> Bedrooms
                                    </div>
                                    <div className="mt-0.5 font-semibold text-[var(--crm-text)]">
                                        {property.bedrooms ?? '—'}
                                    </div>
                                </div>
                                <div>
                                    <div className="flex items-center gap-1 text-[11px] text-[var(--crm-text-muted)]">
                                        <Bath className="h-3.5 w-3.5" /> Bathrooms
                                    </div>
                                    <div className="mt-0.5 font-semibold text-[var(--crm-text)]">
                                        {property.bathrooms ?? '—'}
                                    </div>
                                </div>
                                <div>
                                    <div className="flex items-center gap-1 text-[11px] text-[var(--crm-text-muted)]">
                                        <Maximize2 className="h-3.5 w-3.5" /> Size / Area
                                    </div>
                                    <div className="mt-0.5 font-semibold text-[var(--crm-text)]">
                                        {property.area_sqft
                                            ? `${property.area_sqft.toLocaleString()} sq ft`
                                            : '—'}
                                    </div>
                                </div>
                                <div>
                                    <div className="flex items-center gap-1 text-[11px] text-[var(--crm-text-muted)]">
                                        <Car className="h-3.5 w-3.5" /> Parking Spaces
                                    </div>
                                    <div className="mt-0.5 font-semibold text-[var(--crm-text)]">
                                        {property.parking_spaces ?? '—'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                        Furnished Status
                                    </div>
                                    <div className="mt-0.5 font-semibold text-[var(--crm-text)]">
                                        {property.furnished_status
                                            ? FURNISHED_LABELS[property.furnished_status]
                                            : '—'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                        Property Condition
                                    </div>
                                    <div className="mt-0.5 font-semibold capitalize text-[var(--crm-text)]">
                                        {property.property_condition ?? '—'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                        Year Built
                                    </div>
                                    <div className="mt-0.5 font-semibold text-[var(--crm-text)]">
                                        {property.year_built ?? '—'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                        Building / Floor / Unit
                                    </div>
                                    <div className="mt-0.5 font-semibold text-[var(--crm-text)]">
                                        {[
                                            property.building_name,
                                            property.floor_number
                                                ? `Fl ${property.floor_number}`
                                                : null,
                                            property.unit_number
                                                ? `#${property.unit_number}`
                                                : null,
                                        ]
                                            .filter(Boolean)
                                            .join(' · ') || '—'}
                                    </div>
                                </div>
                            </div>

                            {/* Location Breakdown */}
                            <div className="grid grid-cols-2 gap-3 border-t border-[var(--crm-border)] pt-3.5 text-[12.5px] sm:grid-cols-3">
                                <div>
                                    <span className="text-[11px] text-[var(--crm-text-muted)]">
                                        Area / Community
                                    </span>
                                    <div className="font-medium text-[var(--crm-text)]">
                                        {property.area_community || '—'}
                                    </div>
                                </div>
                                <div>
                                    <span className="text-[11px] text-[var(--crm-text-muted)]">
                                        Street / Address
                                    </span>
                                    <div className="font-medium text-[var(--crm-text)]">
                                        {property.street || property.address || '—'}
                                    </div>
                                </div>
                                <div>
                                    <span className="text-[11px] text-[var(--crm-text-muted)]">
                                        City / State / Country
                                    </span>
                                    <div className="font-medium text-[var(--crm-text)]">
                                        {[property.city, property.state, property.country]
                                            .filter(Boolean)
                                            .join(', ') || '—'}
                                    </div>
                                </div>
                            </div>

                            {/* Amenities */}
                            {amenityChoices.length > 0 && (
                                <div className="border-t border-[var(--crm-border)] pt-3.5">
                                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        Amenities &amp; Features
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {amenityChoices.map((item) => {
                                            const active = amenities.includes(item);
                                            return (
                                                <span
                                                    key={item}
                                                    className={`rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium ${
                                                        active
                                                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                                                            : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[var(--crm-text-muted)]'
                                                    }`}
                                                >
                                                    {active ? '✓ ' : ''}
                                                    {item}
                                                </span>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {property.notes && (
                                <div className="border-t border-[var(--crm-border)] pt-3.5">
                                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        Description &amp; Notes
                                    </div>
                                    <p className="whitespace-pre-line text-[13px] text-[var(--crm-text)]">
                                        {property.notes}
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* Linked CRM Deals */}
                        <div className="polaris-card p-5">
                            <div className="mb-3 flex items-center justify-between">
                                <h3 className="flex items-center gap-1.5 text-[14px] font-semibold text-[var(--crm-text)]">
                                    <Briefcase className="h-4 w-4 text-[var(--crm-accent)]" />
                                    Linked CRM Deals ({deals.length})
                                </h3>
                                <Link
                                    href="/deals"
                                    className="text-[12px] font-semibold text-[var(--crm-accent)] hover:underline"
                                >
                                    Open Pipeline →
                                </Link>
                            </div>

                            {deals.length === 0 ? (
                                <p className="text-[13px] text-[var(--crm-text-muted)]">
                                    No deals linked to this property yet. Use &ldquo;Create CRM
                                    Deal&rdquo; above to start one.
                                </p>
                            ) : (
                                <ul className="divide-y divide-[var(--crm-border)]">
                                    {deals.map((d) => (
                                        <li
                                            key={d.id}
                                            className="flex items-center justify-between py-2.5 text-[13px]"
                                        >
                                            <div>
                                                <div className="font-semibold text-[var(--crm-text)]">
                                                    {d.title}
                                                </div>
                                                <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                    Stage: <span className="capitalize">{d.stage}</span>
                                                    {d.deal_type ? ` · ${d.deal_type}` : ''}
                                                </div>
                                            </div>
                                            <span className="font-mono font-semibold text-[var(--crm-text)]">
                                                {fmtMoney(d.value, currency)}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>

                    {/* Right Column: Stakeholders & Listing Summary */}
                    <div className="space-y-5">
                        <CustomFieldsCard
                            entityType="property"
                            entityId={property.id}
                            canEdit={canMutate}
                        />
                        {/* Stakeholders Card */}
                        <div className="polaris-card space-y-3.5 p-5">
                            <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-2.5">
                                <h3 className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                                    Key Stakeholders
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('people')}
                                    className="text-[11.5px] font-semibold text-[var(--crm-accent)] hover:underline"
                                >
                                    Manage →
                                </button>
                            </div>

                            <div className="space-y-2.5 text-[13px]">
                                <div className="rounded-lg border border-[var(--crm-border)] p-3">
                                    <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase text-[var(--crm-text-muted)]">
                                        <Building2 className="h-3.5 w-3.5" />
                                        Owner Company
                                    </div>
                                    <div className="mt-1 font-semibold text-[var(--crm-text)]">
                                        {property.owner_company ? (
                                            <Link
                                                href={`/companies/${property.owner_company.id}`}
                                                className="text-[var(--crm-accent)] hover:underline"
                                            >
                                                {property.owner_company.name}
                                            </Link>
                                        ) : (
                                            '—'
                                        )}
                                    </div>
                                </div>

                                <div className="rounded-lg border border-[var(--crm-border)] p-3">
                                    <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase text-[var(--crm-text-muted)]">
                                        <User className="h-3.5 w-3.5" />
                                        Landlord / Owner Contact
                                    </div>
                                    <div className="mt-1 font-semibold text-[var(--crm-text)]">
                                        {property.owner_contact ? (
                                            <Link
                                                href={`/contacts/${property.owner_contact.id}`}
                                                className="text-[var(--crm-accent)] hover:underline"
                                            >
                                                {property.owner_contact.name}
                                            </Link>
                                        ) : (
                                            '—'
                                        )}
                                    </div>
                                </div>

                                <div className="rounded-lg border border-[var(--crm-border)] p-3">
                                    <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase text-[var(--crm-text-muted)]">
                                        <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                                        Current Tenant
                                    </div>
                                    <div className="mt-1 font-semibold text-[var(--crm-text)]">
                                        {currentTenant ? (
                                            <Link
                                                href={`/contacts/${currentTenant.id}`}
                                                className="text-emerald-700 hover:underline dark:text-emerald-300"
                                            >
                                                {currentTenant.name}
                                            </Link>
                                        ) : (
                                            <span className="text-[var(--crm-text-muted)]">
                                                Vacant
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="rounded-lg border border-[var(--crm-border)] p-3">
                                    <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase text-[var(--crm-text-muted)]">
                                        <Tag className="h-3.5 w-3.5 text-amber-600" />
                                        Buyer / Assigned Agent
                                    </div>
                                    <div className="mt-1 font-semibold text-[var(--crm-text)]">
                                        {property.buyer_contact ? (
                                            <Link
                                                href={`/contacts/${property.buyer_contact.id}`}
                                                className="text-[var(--crm-accent)] hover:underline"
                                            >
                                                Buyer: {property.buyer_contact.name}
                                            </Link>
                                        ) : (
                                            property.agent?.name ?? 'Unassigned'
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Listing & Financial Snapshot */}
                        <div className="polaris-card space-y-3 p-5">
                            <h3 className="border-b border-[var(--crm-border)] pb-2.5 text-[13.5px] font-semibold text-[var(--crm-text)]">
                                Listing &amp; Commercial Terms
                            </h3>

                            {isForSale && (
                                <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 dark:border-amber-500/30 dark:bg-amber-500/10">
                                    <div className="text-[11px] font-bold uppercase text-amber-800 dark:text-amber-300">
                                        Sale Listing
                                    </div>
                                    <div className="mt-1 flex items-baseline justify-between">
                                        <span className="text-[12px] text-[var(--crm-text-muted)]">
                                            Asking Price
                                        </span>
                                        <span className="font-mono text-[15px] font-bold text-[var(--crm-text)]">
                                            {fmtMoney(property.asking_price, currency)}
                                        </span>
                                    </div>
                                    {property.sold_price && (
                                        <div className="mt-1 flex items-baseline justify-between">
                                            <span className="text-[12px] text-[var(--crm-text-muted)]">
                                                Sold Price
                                            </span>
                                            <span className="font-mono text-[14px] font-bold text-emerald-700 dark:text-emerald-300">
                                                {fmtMoney(property.sold_price, currency)}
                                            </span>
                                        </div>
                                    )}
                                    {estCommission !== null && estCommission > 0 && (
                                        <div className="mt-1 flex items-baseline justify-between text-[11.5px]">
                                            <span className="text-[var(--crm-text-muted)]">
                                                Commission ({property.commission_rate}%)
                                            </span>
                                            <span className="font-mono font-semibold">
                                                {fmtMoney(estCommission, currency)}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            )}

                            {(isForRent || isForLease) && (
                                <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-3 dark:border-sky-500/30 dark:bg-sky-500/10">
                                    <div className="text-[11px] font-bold uppercase text-sky-800 dark:text-sky-300">
                                        Rental / Lease Terms
                                    </div>
                                    <div className="mt-1 flex items-baseline justify-between">
                                        <span className="text-[12px] text-[var(--crm-text-muted)]">
                                            Rent Rate
                                        </span>
                                        <span className="font-mono text-[15px] font-bold text-[var(--crm-text)]">
                                            {fmtMoney(activeRentAmount, currency)} /{' '}
                                            {formatFrequencyLabel(activeRentFrequency)}
                                        </span>
                                    </div>
                                    <div className="mt-1 flex items-baseline justify-between text-[12px]">
                                        <span className="text-[var(--crm-text-muted)]">
                                            Security Deposit
                                        </span>
                                        <span className="font-mono font-semibold text-[var(--crm-text)]">
                                            {fmtMoney(
                                                activeAgreement?.security_deposit ??
                                                    property.security_deposit,
                                                currency,
                                            )}
                                        </span>
                                    </div>
                                    <div className="mt-1 flex items-baseline justify-between text-[12px]">
                                        <span className="text-[var(--crm-text-muted)]">
                                            Service Charge (Annual)
                                        </span>
                                        <span className="font-mono font-semibold text-[var(--crm-text)]">
                                            {fmtMoney(property.service_charge_annual, currency)}
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ================================================================= */}
            {/* TAB 2: PEOPLE (OWNERSHIP & TENANTS)                               */}
            {/* ================================================================= */}
            {activeTab === 'people' && (
                <div className="space-y-5">
                    {/* Landlord Portfolio Summary */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                        <div className="polaris-card p-4">
                            <div className="text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                Primary Owner Company
                            </div>
                            <div className="mt-1 text-[15px] font-bold text-[var(--crm-text)]">
                                {property.owner_company ? (
                                    <Link
                                        href={`/companies/${property.owner_company.id}`}
                                        className="text-[var(--crm-accent)] hover:underline"
                                    >
                                        {property.owner_company.name}
                                    </Link>
                                ) : (
                                    'Individual Ownership'
                                )}
                            </div>
                        </div>
                        <div className="polaris-card p-4">
                            <div className="text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                Primary Landlord Contact
                            </div>
                            <div className="mt-1 text-[15px] font-bold text-[var(--crm-text)]">
                                {property.owner_contact ? (
                                    <Link
                                        href={`/contacts/${property.owner_contact.id}`}
                                        className="text-[var(--crm-accent)] hover:underline"
                                    >
                                        {property.owner_contact.name}
                                    </Link>
                                ) : (
                                    '—'
                                )}
                            </div>
                        </div>
                        <div className="polaris-card p-4">
                            <div className="text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                Owner Portfolio Size
                            </div>
                            <div className="mt-1 font-mono text-[16px] font-bold text-[var(--crm-text)]">
                                {portfolioStats?.landlord?.total_properties ??
                                    portfolioStats?.owner_properties_count ??
                                    1}{' '}
                                Properties
                            </div>
                        </div>
                        <div className="polaris-card p-4">
                            <div className="text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                Co-Owners &amp; History Records
                            </div>
                            <div className="mt-1 font-mono text-[16px] font-bold text-[var(--crm-text)]">
                                {owners.length || (property.owner_company_id || property.owner_contact_id ? 1 : 0)}
                            </div>
                        </div>
                    </div>

                    <div className="polaris-card overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] px-5 py-3.5">
                            <div>
                                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Current Owners &amp; Ownership History
                                </h3>
                                <p className="text-[12px] text-[var(--crm-text-muted)]">
                                    Track sole owners, co-ownership shares, and historical ownership transfers linked to CRM Companies &amp; Contacts.
                                </p>
                            </div>
                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={() => setOwnerModalOpen(true)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                >
                                    <UserPlus className="h-3.5 w-3.5" />
                                    Add Co-Owner / Transfer Ownership
                                </button>
                            )}
                        </div>

                        {owners.length === 0 ? (
                            <div className="p-5">
                                {property.owner_company || property.owner_contact ? (
                                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--crm-border)] p-4">
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2">
                                                <Badge variant="emerald" dot>
                                                    Current Primary Owner
                                                </Badge>
                                                <span className="font-mono text-[12px] font-semibold">
                                                    100% Share
                                                </span>
                                            </div>
                                            <div className="text-[14px] font-bold text-[var(--crm-text)]">
                                                {property.owner_company && (
                                                    <Link
                                                        href={`/companies/${property.owner_company.id}`}
                                                        className="text-[var(--crm-accent)] hover:underline"
                                                    >
                                                        {property.owner_company.name}
                                                    </Link>
                                                )}
                                                {property.owner_company && property.owner_contact && ' · '}
                                                {property.owner_contact && (
                                                    <Link
                                                        href={`/contacts/${property.owner_contact.id}`}
                                                        className="text-[var(--crm-accent)] hover:underline"
                                                    >
                                                        {property.owner_contact.name}
                                                    </Link>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="text-[13px] text-[var(--crm-text-muted)]">
                                        No ownership records linked yet. Click &ldquo;Add Co-Owner /
                                        Transfer Ownership&rdquo; to assign an existing CRM Company or
                                        Contact.
                                    </p>
                                )}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-[13px]">
                                    <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[11px] font-semibold uppercase text-[var(--crm-text-muted)]">
                                        <tr>
                                            <th className="px-4 py-2.5">Owner (Company / Contact)</th>
                                            <th className="px-4 py-2.5">Ownership Type</th>
                                            <th className="px-4 py-2.5">Share %</th>
                                            <th className="px-4 py-2.5">Period</th>
                                            <th className="px-4 py-2.5">Status</th>
                                            <th className="px-4 py-2.5 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {owners.map((o) => (
                                            <tr key={o.id}>
                                                <td className="px-4 py-3 font-medium">
                                                    <div className="space-y-0.5">
                                                        {o.company && (
                                                            <div>
                                                                <Link
                                                                    href={`/companies/${o.company.id}`}
                                                                    className="font-semibold text-[var(--crm-accent)] hover:underline"
                                                                >
                                                                    {o.company.name}
                                                                </Link>
                                                            </div>
                                                        )}
                                                        {o.contact && (
                                                            <div>
                                                                <Link
                                                                    href={`/contacts/${o.contact.id}`}
                                                                    className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)] hover:underline"
                                                                >
                                                                    {o.contact.name}
                                                                </Link>
                                                            </div>
                                                        )}
                                                        {o.notes && (
                                                            <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                                {o.notes}
                                                            </div>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 capitalize">
                                                    {(o.ownership_type ?? 'owner').replace(/_/g, ' ')}
                                                </td>
                                                <td className="px-4 py-3 font-mono font-semibold">
                                                    {Number(o.ownership_percentage ?? 100)}%
                                                </td>
                                                <td className="px-4 py-3 text-[12px] text-[var(--crm-text-muted)]">
                                                    {fmtDate(o.start_date)} →{' '}
                                                    {o.end_date ? fmtDate(o.end_date) : 'Present'}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex items-center gap-1.5">
                                                        <Badge
                                                            variant={o.is_current ? 'emerald' : 'neutral'}
                                                            dot
                                                        >
                                                            {o.is_current ? 'Current Owner' : 'Previous Owner'}
                                                        </Badge>
                                                        {o.is_primary && (
                                                            <Badge variant="indigo">Primary</Badge>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    {canMutate && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                router.delete(
                                                                    `/properties/${property.id}/owners/${o.id}`,
                                                                    { preserveScroll: true },
                                                                )
                                                            }
                                                            className="text-[var(--crm-text-muted)] hover:text-rose-600"
                                                            title="Remove ownership record"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
            {/* ================================================================= */}
            {/* TENANTS SECTION (INSIDE PEOPLE TAB)                               */}
            {/* ================================================================= */}
                <div className="space-y-5">
                    {/* Current Tenant Profile Card */}
                    <div className="polaris-card p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] pb-3">
                            <h3 className="flex items-center gap-2 text-[14px] font-semibold text-[var(--crm-text)]">
                                <UserCheck className="h-4 w-4 text-emerald-600" />
                                Current Tenant Profile
                            </h3>
                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={() => setAgreementModalOpen(true)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)]"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    New Rental Agreement
                                </button>
                            )}
                        </div>

                        {currentTenant ? (
                            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                        Tenant Name
                                    </div>
                                    <div className="mt-0.5 text-[15px] font-bold text-[var(--crm-text)]">
                                        <Link
                                            href={`/contacts/${currentTenant.id}`}
                                            className="text-[var(--crm-accent)] hover:underline"
                                        >
                                            {currentTenant.name}
                                        </Link>
                                    </div>
                                    {currentTenant.email && (
                                        <div className="text-[12px] text-[var(--crm-text-muted)]">
                                            {currentTenant.email}
                                        </div>
                                    )}
                                    {currentTenant.phone && (
                                        <div className="mt-0.5 inline-flex items-center gap-1 text-[12px] text-[var(--crm-text-muted)]">
                                            <Phone className="h-3 w-3" /> {currentTenant.phone}
                                        </div>
                                    )}
                                </div>

                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                        Rent &amp; Deposit
                                    </div>
                                    <div className="mt-0.5 font-mono text-[14px] font-bold text-[var(--crm-text)]">
                                        {fmtMoney(activeRentAmount, currency)} /{' '}
                                        {formatFrequencyLabel(activeRentFrequency)}
                                    </div>
                                    <div className="text-[12px] text-[var(--crm-text-muted)]">
                                        Deposit:{' '}
                                        {fmtMoney(
                                            activeAgreement?.security_deposit ??
                                                property.security_deposit,
                                            currency,
                                        )}
                                    </div>
                                </div>

                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                        Lease Start &amp; Expiry
                                    </div>
                                    <div className="mt-0.5 text-[13px] font-semibold text-[var(--crm-text)]">
                                        {fmtDate(effectiveStartDate)} → {fmtDate(effectiveEndDate)}
                                    </div>
                                    <div className="text-[12px] text-[var(--crm-text-muted)]">
                                        Renewal: {fmtDate(effectiveRenewalDate)}
                                    </div>
                                </div>

                                <div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                        Occupancy Status
                                    </div>
                                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                        <Badge variant="emerald" dot>
                                            Active Tenant
                                        </Badge>
                                        {daysRemaining !== null && (
                                            <Badge
                                                variant={
                                                    daysRemaining < 0
                                                        ? 'rose'
                                                        : daysRemaining <= 30
                                                          ? 'amber'
                                                          : 'sky'
                                                }
                                            >
                                                {daysRemaining < 0
                                                    ? `${Math.abs(daysRemaining)}d overdue`
                                                    : `${daysRemaining}d left`}
                                            </Badge>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <p className="mt-3 text-[13px] text-[var(--crm-text-muted)]">
                                This property is currently vacant. Create and activate a Rental /
                                Lease Agreement to assign an existing CRM Contact as tenant.
                            </p>
                        )}
                    </div>

                    {/* Historical Tenants & Rental Agreements Table */}
                    <div className="polaris-card overflow-hidden">
                        <div className="border-b border-[var(--crm-border)] px-5 py-3.5">
                            <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                Previous Tenants &amp; Historical Rental Agreements ({agreements.length})
                            </h3>
                        </div>

                        {agreements.length === 0 ? (
                            <p className="p-5 text-[13px] text-[var(--crm-text-muted)]">
                                No tenant history recorded for this property yet.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-[13px]">
                                    <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[11px] font-semibold uppercase text-[var(--crm-text-muted)]">
                                        <tr>
                                            <th className="px-4 py-2.5">Tenant</th>
                                            <th className="px-4 py-2.5">Agreement #</th>
                                            <th className="px-4 py-2.5">Rent &amp; Frequency</th>
                                            <th className="px-4 py-2.5">Term Dates</th>
                                            <th className="px-4 py-2.5">Vacated / Terminated</th>
                                            <th className="px-4 py-2.5">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {agreements.map((agr) => {
                                            const meta = AGREEMENT_STATUS_META[agr.status] ?? {
                                                label: agr.status,
                                                variant: 'neutral' as BadgeVariant,
                                            };
                                            return (
                                                <tr key={agr.id}>
                                                    <td className="px-4 py-3 font-medium">
                                                        {agr.tenant_contact ? (
                                                            <Link
                                                                href={`/contacts/${agr.tenant_contact.id}`}
                                                                className="font-semibold text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                {agr.tenant_contact.name}
                                                            </Link>
                                                        ) : agr.tenant_company ? (
                                                            <Link
                                                                href={`/companies/${agr.tenant_company.id}`}
                                                                className="font-semibold text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                {agr.tenant_company.name}
                                                            </Link>
                                                        ) : (
                                                            '—'
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 font-mono text-[12px]">
                                                        {agr.agreement_number ?? `AGR-${agr.id}`} (v
                                                        {agr.version ?? 1})
                                                    </td>
                                                    <td className="px-4 py-3 font-mono font-semibold">
                                                        {fmtMoney(
                                                            agr.rental_amount,
                                                            agr.currency || currency,
                                                        )}{' '}
                                                        / {formatFrequencyLabel(agr.payment_frequency)}
                                                    </td>
                                                    <td className="px-4 py-3 text-[12px]">
                                                        {fmtDate(agr.start_date)} →{' '}
                                                        {fmtDate(agr.end_date)}
                                                    </td>
                                                    <td className="px-4 py-3 text-[12px] text-[var(--crm-text-muted)]">
                                                        {agr.vacated_at || agr.terminated_at
                                                            ? `${fmtDate(
                                                                  agr.vacated_at || agr.terminated_at,
                                                              )}${
                                                                  agr.termination_reason
                                                                      ? ` · ${agr.termination_reason}`
                                                                      : ''
                                                              }`
                                                            : '—'}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <Badge variant={meta.variant} dot>
                                                            {meta.label}
                                                        </Badge>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
                </div>
            )}

            {/* ================================================================= */}
            {/* TAB 4: AGREEMENTS                                                 */}
            {/* ================================================================= */}
            {activeTab === 'agreements' && (
                <div className="space-y-5">
                    <div className="polaris-card overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] px-5 py-3.5">
                            <div>
                                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Rental &amp; Lease Agreements ({agreements.length})
                                </h3>
                                <p className="text-[12px] text-[var(--crm-text-muted)]">
                                    Full version history of active, renewed, and terminated agreements. Renewing creates a linked version without overwriting past agreements.
                                </p>
                            </div>
                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={() => setAgreementModalOpen(true)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    Create Rental / Lease Agreement
                                </button>
                            )}
                        </div>

                        {agreements.length === 0 ? (
                            <div className="p-6 text-center">
                                <p className="text-[13px] text-[var(--crm-text-muted)]">
                                    No rental or lease agreements created yet.
                                </p>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-[13px]">
                                    <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[11px] font-semibold uppercase text-[var(--crm-text-muted)]">
                                        <tr>
                                            <th className="px-4 py-2.5">Agreement &amp; Version</th>
                                            <th className="px-4 py-2.5">Type</th>
                                            <th className="px-4 py-2.5">Tenant</th>
                                            <th className="px-4 py-2.5">Amount &amp; Frequency</th>
                                            <th className="px-4 py-2.5">Deposit</th>
                                            <th className="px-4 py-2.5">Start / End / Renewal</th>
                                            <th className="px-4 py-2.5">Status</th>
                                            <th className="px-4 py-2.5 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {agreements.map((agr) => {
                                            const meta = AGREEMENT_STATUS_META[agr.status] ?? {
                                                label: agr.status,
                                                variant: 'neutral' as BadgeVariant,
                                            };
                                            const isAct = ['active', 'expiring_soon', 'renewal_pending'].includes(
                                                agr.status,
                                            );
                                            const isDraft =
                                                agr.status === 'draft' ||
                                                agr.status === 'pending_approval';
                                            return (
                                                <tr key={agr.id}>
                                                    <td className="px-4 py-3">
                                                        <div className="font-mono font-semibold text-[var(--crm-text)]">
                                                            {agr.agreement_number ?? `AGR-${agr.id}`}
                                                            <span className="ml-1.5 rounded border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[11px] text-[var(--crm-text-muted)]">
                                                                v{agr.version ?? 1}
                                                            </span>
                                                        </div>
                                                        {agr.parent_agreement_id && (
                                                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                                Renewed from #{agr.parent_agreement_id}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 capitalize">
                                                        {agr.rental_type}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        {agr.tenant_contact ? (
                                                            <Link
                                                                href={`/contacts/${agr.tenant_contact.id}`}
                                                                className="font-semibold text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                {agr.tenant_contact.name}
                                                            </Link>
                                                        ) : agr.tenant_company ? (
                                                            <Link
                                                                href={`/companies/${agr.tenant_company.id}`}
                                                                className="font-semibold text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                {agr.tenant_company.name}
                                                            </Link>
                                                        ) : (
                                                            '—'
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 font-mono font-semibold">
                                                        {fmtMoney(
                                                            agr.rental_amount,
                                                            agr.currency || currency,
                                                        )}{' '}
                                                        / {formatFrequencyLabel(agr.payment_frequency)}
                                                    </td>
                                                    <td className="px-4 py-3 font-mono">
                                                        {fmtMoney(
                                                            agr.security_deposit,
                                                            agr.currency || currency,
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-[12px]">
                                                        <div>
                                                            {fmtDate(agr.start_date)} →{' '}
                                                            {fmtDate(agr.end_date)}
                                                        </div>
                                                        {agr.next_renewal_date && (
                                                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                                Renewal: {fmtDate(agr.next_renewal_date)}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <Badge variant={meta.variant} dot>
                                                            {meta.label}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        {canMutate && (
                                                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                                                                {isDraft && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            router.post(
                                                                                `/properties/${property.id}/agreements/${agr.id}/activate`,
                                                                                {},
                                                                                { preserveScroll: true },
                                                                            )
                                                                        }
                                                                        className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-emerald-700"
                                                                    >
                                                                        Activate
                                                                    </button>
                                                                )}
                                                                {isAct && enableRenewals && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openRenewModal(agr)}
                                                                        className="rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                                    >
                                                                        Renew
                                                                    </button>
                                                                )}
                                                                {isAct && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            openTerminateModal(agr)
                                                                        }
                                                                        className="rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11.5px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                                                                    >
                                                                        Terminate / Vacate
                                                                    </button>
                                                                )}
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ================================================================= */}
            {/* TAB 5: FINANCIALS                                                 */}
            {/* ================================================================= */}
            {activeTab === 'financials' && (
                <div className="space-y-5">
                    {/* 6 Financial KPI Cards */}
                    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
                        <div className="polaris-card p-4">
                            <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                Monthly Rental Income
                            </div>
                            <div className="mt-1 font-mono text-[16px] font-bold text-[var(--crm-text)]">
                                {fmtMoney(computedFinancials.monthly_rental_income, currency)}
                            </div>
                        </div>
                        <div className="polaris-card p-4">
                            <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                Annual Rental Income
                            </div>
                            <div className="mt-1 font-mono text-[16px] font-bold text-[var(--crm-text)]">
                                {fmtMoney(computedFinancials.annual_rental_income, currency)}
                            </div>
                        </div>
                        <div className="polaris-card p-4">
                            <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                                Collected Rent
                            </div>
                            <div className="mt-1 font-mono text-[16px] font-bold text-emerald-700 dark:text-emerald-300">
                                {fmtMoney(computedFinancials.collected_rent, currency)}
                            </div>
                        </div>
                        <div className="polaris-card p-4">
                            <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                Outstanding / Overdue
                            </div>
                            <div className="mt-1 font-mono text-[16px] font-bold text-amber-700 dark:text-amber-300">
                                {fmtMoney(computedFinancials.outstanding_rent, currency)}
                            </div>
                        </div>
                        <div className="polaris-card p-4">
                            <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                Security Deposits Held
                            </div>
                            <div className="mt-1 font-mono text-[16px] font-bold text-[var(--crm-text)]">
                                {fmtMoney(computedFinancials.security_deposits_held, currency)}
                            </div>
                        </div>
                        <div className="polaris-card p-4">
                            <div className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                                Maintenance Spend
                            </div>
                            <div className="mt-1 font-mono text-[16px] font-bold text-rose-700 dark:text-rose-300">
                                {fmtMoney(computedFinancials.maintenance_spend, currency)}
                            </div>
                        </div>
                    </div>

                    {/* Rent Payments Schedule & History Table */}
                    <div className="polaris-card overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] px-5 py-3.5">
                            <div>
                                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Rent Payments Schedule &amp; History ({payments.length})
                                </h3>
                                <p className="text-[12px] text-[var(--crm-text-muted)]">
                                    Scheduled rent installments and recorded collections linked to agreements and CRM Invoices.
                                </p>
                            </div>
                            <div className="flex items-center gap-3">
                                <Link
                                    href="/invoices"
                                    className="text-[12.5px] font-medium text-[var(--crm-accent)] hover:underline"
                                >
                                    CRM Invoices →
                                </Link>
                                {canMutate && (
                                    <button
                                        type="button"
                                        onClick={() => setPaymentModalOpen(true)}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Record Payment
                                    </button>
                                )}
                            </div>
                        </div>

                        {payments.length === 0 ? (
                            <p className="p-5 text-[13px] text-[var(--crm-text-muted)]">
                                No rent payments scheduled or logged yet. Activating an agreement
                                automatically generates its payment schedule, or click &ldquo;Record
                                Rent Payment&rdquo;.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-[13px]">
                                    <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[11px] font-semibold uppercase text-[var(--crm-text-muted)]">
                                        <tr>
                                            <th className="px-4 py-2.5">Due Date</th>
                                            <th className="px-4 py-2.5">Tenant</th>
                                            <th className="px-4 py-2.5">Amount Due</th>
                                            <th className="px-4 py-2.5">Amount Paid</th>
                                            <th className="px-4 py-2.5">Paid Date &amp; Method</th>
                                            <th className="px-4 py-2.5">Reference / Invoice</th>
                                            <th className="px-4 py-2.5">Status</th>
                                            <th className="px-4 py-2.5 text-right">Quick Update</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {payments.map((p) => {
                                            const meta = PAYMENT_STATUS_META[p.status] ?? {
                                                label: p.status,
                                                variant: 'neutral' as BadgeVariant,
                                            };
                                            return (
                                                <tr key={p.id}>
                                                    <td className="px-4 py-3 font-medium">
                                                        {fmtDate(p.due_date)}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        {p.tenant_contact ? (
                                                            <Link
                                                                href={`/contacts/${p.tenant_contact.id}`}
                                                                className="text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                {p.tenant_contact.name}
                                                            </Link>
                                                        ) : currentTenant ? (
                                                            currentTenant.name
                                                        ) : (
                                                            '—'
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 font-mono font-semibold">
                                                        {fmtMoney(p.amount_due, p.currency || currency)}
                                                    </td>
                                                    <td className="px-4 py-3 font-mono text-emerald-700 dark:text-emerald-300">
                                                        {fmtMoney(p.amount_paid, p.currency || currency)}
                                                    </td>
                                                    <td className="px-4 py-3 text-[12px]">
                                                        {p.paid_date ? fmtDate(p.paid_date) : '—'}
                                                        {p.payment_method
                                                            ? ` · ${p.payment_method.replace(/_/g, ' ')}`
                                                            : ''}
                                                    </td>
                                                    <td className="px-4 py-3 font-mono text-[12px]">
                                                        {p.invoice_id ? (
                                                            <Link
                                                                href={`/invoices/${p.invoice_id}`}
                                                                className="text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                Invoice #{p.invoice_id}
                                                            </Link>
                                                        ) : (
                                                            p.reference || '—'
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <Badge variant={meta.variant} dot>
                                                            {meta.label}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        {canMutate && (
                                                            <select
                                                                value={p.status}
                                                                onChange={(e) => {
                                                                    const nextStatus = e.target.value;
                                                                    if (
                                                                        nextStatus === 'paid' ||
                                                                        nextStatus === 'partially_paid'
                                                                    ) {
                                                                        const defaultAmt =
                                                                            nextStatus === 'paid'
                                                                                ? String(p.amount_due ?? 0)
                                                                                : Number(p.amount_paid || 0) > 0
                                                                                  ? String(p.amount_paid)
                                                                                  : String(p.amount_due ?? 0);
                                                                        setQuickPayTarget(p);
                                                                        setQuickPayAmount(defaultAmt);
                                                                        setQuickPayDate(
                                                                            p.paid_date
                                                                                ? String(p.paid_date).slice(0, 10)
                                                                                : new Date().toISOString().slice(0, 10),
                                                                        );
                                                                        setQuickPayMethod(
                                                                            p.payment_method || 'bank_transfer',
                                                                        );
                                                                        setQuickPayRef(p.reference || '');
                                                                        return;
                                                                    }
                                                                    router.patch(
                                                                        `/properties/${property.id}/payments/${p.id}`,
                                                                        {
                                                                            status: nextStatus,
                                                                            amount_paid: 0,
                                                                            paid_date: null,
                                                                        },
                                                                        { preserveScroll: true },
                                                                    );
                                                                }}
                                                                className="rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11.5px] text-[var(--crm-text)]"
                                                            >
                                                                <option value="pending">Pending</option>
                                                                <option value="paid">Paid</option>
                                                                <option value="partially_paid">
                                                                    Partially Paid
                                                                </option>
                                                                <option value="overdue">Overdue</option>
                                                                <option value="cancelled">
                                                                    Cancelled
                                                                </option>
                                                            </select>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ================================================================= */}
            {/* TAB 6: MAINTENANCE                                                */}
            {/* ================================================================= */}
            {activeTab === 'maintenance' && (
                <div className="space-y-5">
                    <div className="polaris-card overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] px-5 py-3.5">
                            <div>
                                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Property Maintenance &amp; Service Requests ({maintenances.length})
                                </h3>
                                <p className="text-[12px] text-[var(--crm-text-muted)]">
                                    Total Maintenance Spend:{' '}
                                    <span className="font-mono font-bold text-rose-700 dark:text-rose-300">
                                        {fmtMoney(computedFinancials.maintenance_spend, currency)}
                                    </span>
                                </p>
                            </div>
                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={openNewMaintModal}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    New Maintenance Request
                                </button>
                            )}
                        </div>

                        {maintenances.length === 0 ? (
                            <p className="p-5 text-[13px] text-[var(--crm-text-muted)]">
                                No maintenance requests logged for this property yet.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-[13px]">
                                    <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[11px] font-semibold uppercase text-[var(--crm-text-muted)]">
                                        <tr>
                                            <th className="px-4 py-2.5">Issue &amp; Category</th>
                                            <th className="px-4 py-2.5">Priority</th>
                                            <th className="px-4 py-2.5">Vendor / Assigned Staff</th>
                                            <th className="px-4 py-2.5">Reported / Completed</th>
                                            <th className="px-4 py-2.5">Est. vs Actual Cost</th>
                                            <th className="px-4 py-2.5">Status</th>
                                            <th className="px-4 py-2.5 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {maintenances.map((m) => {
                                            const meta = MAINTENANCE_STATUS_META[m.status] ?? {
                                                label: m.status,
                                                variant: 'neutral' as BadgeVariant,
                                            };
                                            return (
                                                <tr key={m.id}>
                                                    <td className="px-4 py-3">
                                                        <div className="font-semibold text-[var(--crm-text)]">
                                                            {m.title}
                                                        </div>
                                                        <div className="text-[11.5px] capitalize text-[var(--crm-text-muted)]">
                                                            {m.category ?? 'General'}
                                                            {m.description ? ` · ${m.description}` : ''}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <Badge
                                                            variant={
                                                                m.priority === 'urgent' ||
                                                                m.priority === 'high'
                                                                    ? 'rose'
                                                                    : m.priority === 'medium'
                                                                      ? 'amber'
                                                                      : 'neutral'
                                                            }
                                                        >
                                                            <span className="capitalize">
                                                                {m.priority}
                                                            </span>
                                                        </Badge>
                                                    </td>
                                                    <td className="px-4 py-3 text-[12.5px]">
                                                        {m.vendor_name ||
                                                            m.assigned_user?.name ||
                                                            'Unassigned'}
                                                    </td>
                                                    <td className="px-4 py-3 text-[12px]">
                                                        <div>Reported: {fmtDate(m.reported_date)}</div>
                                                        {m.completion_date && (
                                                            <div className="text-emerald-700 dark:text-emerald-300">
                                                                Done: {fmtDate(m.completion_date)}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 font-mono text-[12px]">
                                                        <div>
                                                            Est:{' '}
                                                            {fmtMoney(
                                                                m.estimated_cost,
                                                                m.currency || currency,
                                                            )}
                                                        </div>
                                                        <div className="font-semibold">
                                                            Act:{' '}
                                                            {fmtMoney(
                                                                m.actual_cost,
                                                                m.currency || currency,
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <Badge variant={meta.variant} dot>
                                                            {meta.label}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        {canMutate && (
                                                            <div className="flex items-center justify-end gap-2">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openEditMaintModal(m)}
                                                                    className="text-[12px] font-semibold text-[var(--crm-accent)] hover:underline"
                                                                >
                                                                    Edit
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        router.delete(
                                                                            `/properties/${property.id}/maintenances/${m.id}`,
                                                                            { preserveScroll: true },
                                                                        )
                                                                    }
                                                                    className="text-[var(--crm-text-muted)] hover:text-rose-600"
                                                                >
                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                </button>
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ================================================================= */}
            {/* TAB 6: SALES                                                      */}
            {/* ================================================================= */}
            {activeTab === 'sales' && (
                <div className="space-y-5">
                    {/* Sale Listing Summary Bar */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                        <div className="polaris-card p-4">
                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                Sale Listing Status
                            </div>
                            <div className="mt-1 text-[15px] font-bold text-[var(--crm-text)]">
                                {SALE_STATUS_LABELS[property.sale_status ?? 'not_listed'] ??
                                    property.sale_status}
                            </div>
                        </div>
                        <div className="polaris-card p-4">
                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                Asking Sale Price
                            </div>
                            <div className="mt-1 font-mono text-[16px] font-bold text-[var(--crm-text)]">
                                {fmtMoney(property.asking_price, currency)}
                            </div>
                        </div>
                        <div className="polaris-card p-4">
                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                Sold Price &amp; Date
                            </div>
                            <div className="mt-1 font-mono text-[15px] font-bold text-emerald-700 dark:text-emerald-300">
                                {property.sold_price
                                    ? `${fmtMoney(property.sold_price, currency)} (${fmtDate(
                                          property.sold_at,
                                      )})`
                                    : 'Not Sold'}
                            </div>
                        </div>
                        <div className="polaris-card p-4">
                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                Buyer Contact
                            </div>
                            <div className="mt-1 text-[15px] font-bold text-[var(--crm-text)]">
                                {property.buyer_contact ? (
                                    <Link
                                        href={`/contacts/${property.buyer_contact.id}`}
                                        className="text-[var(--crm-accent)] hover:underline"
                                    >
                                        {property.buyer_contact.name}
                                    </Link>
                                ) : (
                                    '—'
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Buyer Offers Table */}
                    <div className="polaris-card overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] px-5 py-3.5">
                            <div>
                                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Buyer Offers &amp; Sale Negotiations ({offers.length})
                                </h3>
                                <p className="text-[12px] text-[var(--crm-text-muted)]">
                                    Track submitted buyer offers, negotiated amounts, deposits, and complete the property sale.
                                </p>
                            </div>
                            {canMutate && (
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setOfferModalOpen(true)}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Record Buyer Offer
                                    </button>
                                    {property.status !== 'sold' && (
                                        <button
                                            type="button"
                                            onClick={() => setMarkSoldModalOpen(true)}
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-[12.5px] font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
                                        >
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                            Complete Sale / Mark Sold
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>

                        {offers.length === 0 ? (
                            <p className="p-5 text-[13px] text-[var(--crm-text-muted)]">
                                No buyer offers recorded yet.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-[13px]">
                                    <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[11px] font-semibold uppercase text-[var(--crm-text-muted)]">
                                        <tr>
                                            <th className="px-4 py-2.5">Buyer</th>
                                            <th className="px-4 py-2.5">Offer Amount</th>
                                            <th className="px-4 py-2.5">Negotiated / Deposit</th>
                                            <th className="px-4 py-2.5">Offered Date</th>
                                            <th className="px-4 py-2.5">Linked Deal</th>
                                            <th className="px-4 py-2.5">Status</th>
                                            <th className="px-4 py-2.5 text-right">Update Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {offers.map((o) => {
                                            const meta = OFFER_STATUS_META[o.status] ?? {
                                                label: o.status,
                                                variant: 'neutral' as BadgeVariant,
                                            };
                                            return (
                                                <tr key={o.id}>
                                                    <td className="px-4 py-3 font-medium">
                                                        {o.buyer_contact ? (
                                                            <Link
                                                                href={`/contacts/${o.buyer_contact.id}`}
                                                                className="font-semibold text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                {o.buyer_contact.name}
                                                            </Link>
                                                        ) : o.buyer_company ? (
                                                            <Link
                                                                href={`/companies/${o.buyer_company.id}`}
                                                                className="font-semibold text-[var(--crm-accent)] hover:underline"
                                                            >
                                                                {o.buyer_company.name}
                                                            </Link>
                                                        ) : (
                                                            '—'
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 font-mono font-bold">
                                                        {fmtMoney(o.offer_amount, o.currency || currency)}
                                                    </td>
                                                    <td className="px-4 py-3 font-mono text-[12px]">
                                                        <div>
                                                            Neg:{' '}
                                                            {fmtMoney(
                                                                o.negotiated_amount,
                                                                o.currency || currency,
                                                            )}
                                                        </div>
                                                        <div className="text-[var(--crm-text-muted)]">
                                                            Dep:{' '}
                                                            {fmtMoney(
                                                                o.deposit_amount,
                                                                o.currency || currency,
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 text-[12px]">
                                                        {fmtDate(o.offered_at)}
                                                    </td>
                                                    <td className="px-4 py-3 text-[12px]">
                                                        {o.deal ? o.deal.title : '—'}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <Badge variant={meta.variant} dot>
                                                            {meta.label}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        {canMutate && (
                                                            <select
                                                                value={o.status}
                                                                onChange={(e) =>
                                                                    router.patch(
                                                                        `/properties/${property.id}/offers/${o.id}`,
                                                                        { status: e.target.value },
                                                                        { preserveScroll: true },
                                                                    )
                                                                }
                                                                className="rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11.5px] text-[var(--crm-text)]"
                                                            >
                                                                <option value="submitted">Submitted</option>
                                                                <option value="negotiation">
                                                                    Under Negotiation
                                                                </option>
                                                                <option value="accepted">Accepted</option>
                                                                <option value="rejected">Rejected</option>
                                                                <option value="withdrawn">Withdrawn</option>
                                                                <option value="completed">
                                                                    Completed (Sold)
                                                                </option>
                                                            </select>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ================================================================= */}
            {/* TAB 7: DOCUMENTS                                                  */}
            {/* ================================================================= */}
            {activeTab === 'documents' && (
                <div className="space-y-5">
                    {/* Categorized Property Documents */}
                    <div className="polaris-card space-y-4 p-5">
                        <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
                            <h3 className="flex items-center gap-1.5 text-[14px] font-semibold text-[var(--crm-text)]">
                                <FileText className="h-4 w-4 text-[var(--crm-accent)]" />
                                Property Documents ({documents.length})
                            </h3>
                        </div>

                        {canMutate && (
                            <form
                                onSubmit={handleUploadDocument}
                                className="grid grid-cols-1 gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3 sm:grid-cols-6"
                            >
                                <select
                                    value={docCategory}
                                    onChange={(e) => setDocCategory(e.target.value)}
                                    className={`${inputCls} sm:col-span-2`}
                                >
                                    {Object.entries(DOCUMENT_CATEGORY_LABELS).map(([k, v]) => (
                                        <option key={k} value={k}>
                                            {v}
                                        </option>
                                    ))}
                                </select>
                                <input
                                    type="text"
                                    value={docTitle}
                                    onChange={(e) => setDocTitle(e.target.value)}
                                    placeholder="Document title (e.g. Title Deed 2026)"
                                    className={`${inputCls} sm:col-span-4`}
                                />
                                <input
                                    ref={docInputRef}
                                    type="file"
                                    onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                                    className="text-[12px] text-[var(--crm-text-muted)] sm:col-span-4"
                                />
                                <button
                                    type="submit"
                                    disabled={uploadingDoc}
                                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50 sm:col-span-2"
                                >
                                    <Upload className="h-3.5 w-3.5" />
                                    {uploadingDoc ? 'Uploading...' : 'Upload Doc'}
                                </button>
                            </form>
                        )}

                        {documents.length === 0 ? (
                            <p className="text-[13px] text-[var(--crm-text-muted)]">
                                No property documents uploaded yet (Title Deed, Rental Agreement,
                                Inspection Report, etc.).
                            </p>
                        ) : (
                            <ul className="divide-y divide-[var(--crm-border)]">
                                {documents.map((doc) => {
                                    const href =
                                        doc.file_url ||
                                        (doc.file_path?.startsWith('/') ||
                                        doc.file_path?.startsWith('http')
                                            ? doc.file_path
                                            : `/storage/${doc.file_path}`);
                                    return (
                                        <li
                                            key={doc.id}
                                            className="flex items-center justify-between gap-2 py-2.5 text-[13px]"
                                        >
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <Badge variant="indigo">
                                                        {DOCUMENT_CATEGORY_LABELS[doc.category] ??
                                                            doc.category}
                                                    </Badge>
                                                    <a
                                                        href={href}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)] hover:underline"
                                                    >
                                                        {doc.title}
                                                    </a>
                                                </div>
                                                <div className="mt-0.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                    {doc.file_name ?? doc.file_path} ·{' '}
                                                    {fmtDate(doc.created_at)}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <a
                                                    href={href}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="text-[var(--crm-text-muted)] hover:text-[var(--crm-accent)]"
                                                    title="Download / View"
                                                >
                                                    <Download className="h-4 w-4" />
                                                </a>
                                                {canMutate && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            router.delete(
                                                                `/properties/${property.id}/documents/${doc.id}`,
                                                                { preserveScroll: true },
                                                            )
                                                        }
                                                        className="text-[var(--crm-text-muted)] hover:text-rose-600"
                                                        title="Delete Document"
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </button>
                                                )}
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                </div>
            )}

            {/* ================================================================= */}
            {/* TAB 8: ACTIVITY                                                   */}
            {/* ================================================================= */}
            {activeTab === 'activity' && (
                <div className="space-y-5">
                    {/* Chronological Property Activity Timeline */}
                    <div className="polaris-card space-y-4 p-5">
                        <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
                            <h3 className="flex items-center gap-1.5 text-[14px] font-semibold text-[var(--crm-text)]">
                                <History className="h-4 w-4 text-[var(--crm-accent)]" />
                                Property Activity Timeline ({activities.length})
                            </h3>
                        </div>

                        {canMutate && (
                            <form
                                onSubmit={handleAddActivity}
                                className="grid grid-cols-1 gap-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3 sm:grid-cols-6"
                            >
                                <select
                                    value={actType}
                                    onChange={(e) =>
                                        setActType(
                                            e.target.value as PropertyActivity['activity_type'],
                                        )
                                    }
                                    className={`${inputCls} sm:col-span-2`}
                                >
                                    {Object.entries(ACTIVITY_TYPE_LABELS).map(([k, v]) => (
                                        <option key={k} value={k}>
                                            {v}
                                        </option>
                                    ))}
                                </select>
                                <input
                                    type="text"
                                    required
                                    value={actTitle}
                                    onChange={(e) => setActTitle(e.target.value)}
                                    placeholder="e.g. Buyer viewing / Handover inspection..."
                                    className={`${inputCls} sm:col-span-4`}
                                />
                                <input
                                    type="datetime-local"
                                    value={actDate}
                                    onChange={(e) => setActDate(e.target.value)}
                                    className={`${inputCls} sm:col-span-2`}
                                />
                                <SearchableContactSelect
                                    contacts={contacts}
                                    value={actContactId}
                                    onChange={setActContactId}
                                    placeholder="Contact (optional)..."
                                    emptyOptionLabel="No contact"
                                    className="sm:col-span-2"
                                />
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={actCost}
                                    onChange={(e) => setActCost(e.target.value)}
                                    placeholder="Cost"
                                    className={`${inputCls} sm:col-span-1`}
                                />
                                <button
                                    type="submit"
                                    disabled={addingActivity}
                                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50 sm:col-span-1"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    Log
                                </button>
                            </form>
                        )}

                        {activities.length === 0 ? (
                            <p className="text-[13px] text-[var(--crm-text-muted)]">
                                No property activities logged yet.
                            </p>
                        ) : (
                            <ul className="divide-y divide-[var(--crm-border)]">
                                {activities.map((a) => (
                                    <li
                                        key={a.id}
                                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]"
                                    >
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <Badge
                                                    variant={
                                                        a.activity_type === 'maintenance'
                                                            ? 'rose'
                                                            : a.activity_type === 'viewing'
                                                              ? 'amber'
                                                              : 'sky'
                                                    }
                                                >
                                                    {ACTIVITY_TYPE_LABELS[a.activity_type] ??
                                                        a.activity_type}
                                                </Badge>
                                                <span className="font-semibold text-[var(--crm-text)]">
                                                    {a.title}
                                                </span>
                                            </div>
                                            <div className="mt-0.5 flex flex-wrap items-center gap-3 text-[11.5px] text-[var(--crm-text-muted)]">
                                                {a.scheduled_at && (
                                                    <span className="inline-flex items-center gap-1">
                                                        <Calendar className="h-3 w-3" />
                                                        {new Date(a.scheduled_at).toLocaleString()}
                                                    </span>
                                                )}
                                                {a.contact && <span>Contact: {a.contact.name}</span>}
                                                {a.cost ? (
                                                    <span className="font-mono font-semibold text-[var(--crm-text)]">
                                                        Cost: {fmtMoney(a.cost, currency)}
                                                    </span>
                                                ) : null}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            {canMutate ? (
                                                <>
                                                    <select
                                                        value={a.status}
                                                        onChange={(e) =>
                                                            router.patch(
                                                                `/properties/${property.id}/activities/${a.id}`,
                                                                { status: e.target.value },
                                                                { preserveScroll: true },
                                                            )
                                                        }
                                                        className="rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[11.5px] text-[var(--crm-text)]"
                                                    >
                                                        <option value="scheduled">Scheduled</option>
                                                        <option value="in_progress">In Progress</option>
                                                        <option value="completed">Completed</option>
                                                        <option value="cancelled">Cancelled</option>
                                                    </select>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            router.delete(
                                                                `/properties/${property.id}/activities/${a.id}`,
                                                                { preserveScroll: true },
                                                            )
                                                        }
                                                        className="text-[var(--crm-text-muted)] hover:text-rose-600"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </>
                                            ) : (
                                                <Badge variant="neutral">{a.status}</Badge>
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            )}

            {/* ================================================================= */}
            {/* MODAL 1: EDIT PROPERTY                                            */}
            {/* ================================================================= */}
            <Modal
                open={editModalOpen}
                onClose={() => setEditModalOpen(false)}
                title={`Edit ${property.code} · ${property.name}`}
                subtitle="Update property specifications, location, ownership, and listing details."
                maxWidth="2xl"
            >
                <form onSubmit={handleSaveProperty} className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="sm:col-span-2">
                            <label className={labelCls}>Property Name *</label>
                            <input
                                type="text"
                                required
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Property Type</label>
                            <select
                                value={editPropertyType}
                                onChange={(e) =>
                                    setEditPropertyType(
                                        e.target.value as BaseProperty['property_type'],
                                    )
                                }
                                className={inputCls}
                            >
                                {Object.entries(PROPERTY_TYPE_LABELS).map(([k, v]) => (
                                    <option key={k} value={k}>
                                        {v}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 rounded-lg bg-[var(--crm-surface-muted)]/60 px-3.5 py-2.5">
                        {enableForSale && (
                            <label className="flex items-center gap-1.5 text-[12.5px] font-semibold">
                                <input
                                    type="checkbox"
                                    checked={isForSale}
                                    onChange={(e) => setIsForSale(e.target.checked)}
                                    className="h-3.5 w-3.5 rounded"
                                />
                                For Sale
                            </label>
                        )}
                        {enableForRent && (
                            <label className="flex items-center gap-1.5 text-[12.5px] font-semibold">
                                <input
                                    type="checkbox"
                                    checked={isForRent}
                                    onChange={(e) => setIsForRent(e.target.checked)}
                                    className="h-3.5 w-3.5 rounded"
                                />
                                For Rent
                            </label>
                        )}
                        {enableForLease && (
                            <label className="flex items-center gap-1.5 text-[12.5px] font-semibold">
                                <input
                                    type="checkbox"
                                    checked={isForLease}
                                    onChange={(e) => setIsForLease(e.target.checked)}
                                    className="h-3.5 w-3.5 rounded"
                                />
                                For Lease
                            </label>
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div>
                            <label className={labelCls}>Property Status</label>
                            <select
                                value={status}
                                onChange={(e) =>
                                    setStatus(e.target.value as BaseProperty['status'])
                                }
                                className={inputCls}
                            >
                                <option value="available">Available</option>
                                <option value="leased">Occupied / Leased</option>
                                <option value="under_offer">Reserved / Under Offer</option>
                                <option value="sold">Sold</option>
                                <option value="maintenance">Under Maintenance</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Furnished Status</label>
                            <select
                                value={furnishedStatus}
                                onChange={(e) => setFurnishedStatus(e.target.value)}
                                className={inputCls}
                            >
                                <option value="">Select...</option>
                                {Object.entries(FURNISHED_LABELS).map(([k, v]) => (
                                    <option key={k} value={k}>
                                        {v}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Condition</label>
                            <input
                                type="text"
                                value={editCondition}
                                onChange={(e) => setEditCondition(e.target.value)}
                                placeholder="New / Excellent / Renovated"
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>
                                Permit #{requirePermitNumber ? ' *' : ''}
                            </label>
                            <input
                                type="text"
                                required={requirePermitNumber}
                                value={permitNumber}
                                onChange={(e) => setPermitNumber(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                        <div>
                            <label className={labelCls}>Bedrooms</label>
                            <input
                                type="number"
                                min="0"
                                value={bedrooms}
                                onChange={(e) => setBedrooms(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Bathrooms</label>
                            <input
                                type="number"
                                min="0"
                                step="0.5"
                                value={bathrooms}
                                onChange={(e) => setBathrooms(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Area (sq ft)</label>
                            <input
                                type="number"
                                min="0"
                                value={areaSqft}
                                onChange={(e) => setAreaSqft(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Parking</label>
                            <input
                                type="number"
                                min="0"
                                value={parkingSpaces}
                                onChange={(e) => setParkingSpaces(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Year Built</label>
                            <input
                                type="number"
                                min="1800"
                                max="2100"
                                value={yearBuilt}
                                onChange={(e) => setYearBuilt(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    {/* Location fields */}
                    <div className="grid grid-cols-2 gap-3 border-t border-[var(--crm-border)] pt-3 sm:grid-cols-4">
                        <div>
                            <label className={labelCls}>Building Name</label>
                            <input
                                type="text"
                                value={editBuildingName}
                                onChange={(e) => setEditBuildingName(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Floor #</label>
                            <input
                                type="text"
                                value={editFloorNumber}
                                onChange={(e) => setEditFloorNumber(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Unit #</label>
                            <input
                                type="text"
                                value={editUnitNumber}
                                onChange={(e) => setEditUnitNumber(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Area / Community</label>
                            <input
                                type="text"
                                value={editAreaCommunity}
                                onChange={(e) => setEditAreaCommunity(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <label className={labelCls}>Street / Address</label>
                            <input
                                type="text"
                                value={editAddress}
                                onChange={(e) => setEditAddress(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>City</label>
                            <input
                                type="text"
                                value={editCity}
                                onChange={(e) => setEditCity(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Country</label>
                            <input
                                type="text"
                                value={editCountry}
                                onChange={(e) => setEditCountry(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    {/* Stakeholders & Pricing */}
                    <div className="grid grid-cols-2 gap-3 border-t border-[var(--crm-border)] pt-3 sm:grid-cols-4">
                        <div>
                            <label className={labelCls}>Owner Company</label>
                            <select
                                value={ownerCompanyId}
                                onChange={(e) => setOwnerCompanyId(e.target.value)}
                                className={inputCls}
                            >
                                <option value="">None</option>
                                {companies.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Owner Contact</label>
                            <SearchableContactSelect
                                contacts={contacts}
                                value={ownerContactId}
                                onChange={setOwnerContactId}
                                placeholder="Search owner contact..."
                                emptyOptionLabel="None"
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Tenant Contact</label>
                            <SearchableContactSelect
                                contacts={contacts}
                                value={tenantContactId}
                                onChange={setTenantContactId}
                                placeholder="Search tenant contact..."
                                emptyOptionLabel="None"
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Buyer Contact</label>
                            <SearchableContactSelect
                                contacts={contacts}
                                value={buyerContactId}
                                onChange={setBuyerContactId}
                                placeholder="Search buyer contact..."
                                emptyOptionLabel="None"
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Assigned Agent</label>
                            <select
                                value={agentUserId}
                                onChange={(e) => setAgentUserId(e.target.value)}
                                className={inputCls}
                            >
                                <option value="">Unassigned</option>
                                {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Asking Sale Price</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={askingPrice}
                                onChange={(e) => setAskingPrice(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Rent Amount</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={monthlyRent}
                                onChange={(e) => setMonthlyRent(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Rental Frequency</label>
                            <select
                                value={rentalFrequency}
                                onChange={(e) => setRentalFrequency(e.target.value)}
                                className={inputCls}
                            >
                                <option value="monthly">Monthly</option>
                                <option value="quarterly">Quarterly</option>
                                <option value="yearly">Yearly</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Security Deposit</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={securityDeposit}
                                onChange={(e) => setSecurityDeposit(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Annual Service Charge</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={serviceCharge}
                                onChange={(e) => setServiceCharge(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    {/* Amenities Toggle */}
                    <div className="border-t border-[var(--crm-border)] pt-3">
                        <label className={labelCls}>Amenities</label>
                        <div className="flex flex-wrap gap-1.5">
                            {amenityChoices.map((item) => {
                                const active = amenities.includes(item);
                                return (
                                    <button
                                        key={item}
                                        type="button"
                                        onClick={() => toggleAmenity(item)}
                                        className={`rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium ${
                                            active
                                                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                                                : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                        }`}
                                    >
                                        {active ? '✓ ' : '+ '}
                                        {item}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div>
                        <label className={labelCls}>Description &amp; Notes</label>
                        <textarea
                            rows={2}
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            className={inputCls}
                        />
                    </div>

                    <div className="flex items-center justify-end gap-2 border-t border-[var(--crm-border)] pt-3">
                        <button
                            type="button"
                            onClick={() => setEditModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={savingProperty}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] disabled:opacity-50"
                        >
                            <Save className="h-3.5 w-3.5" />
                            {savingProperty ? 'Saving...' : 'Save Changes'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* ================================================================= */}
            {/* MODAL 2: ADD CO-OWNER / TRANSFER OWNERSHIP                        */}
            {/* ================================================================= */}
            <Modal
                open={ownerModalOpen}
                onClose={() => setOwnerModalOpen(false)}
                title="Add Co-Owner / Transfer Ownership"
                subtitle="Link an existing CRM Company or Contact as property owner or transfer primary ownership."
            >
                <form onSubmit={handleSaveOwner} className="space-y-3.5">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelCls}>Owner Company (CRM)</label>
                            <select
                                value={newOwnerCompanyId}
                                onChange={(e) => setNewOwnerCompanyId(e.target.value)}
                                className={inputCls}
                            >
                                <option value="">Select company...</option>
                                {companies.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Owner Contact (CRM)</label>
                            <SearchableContactSelect
                                contacts={contacts}
                                value={newOwnerContactId}
                                onChange={setNewOwnerContactId}
                                placeholder="Search owner contact..."
                                emptyOptionLabel="Select contact..."
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Ownership Type</label>
                            <select
                                value={newOwnershipType}
                                onChange={(e) => setNewOwnershipType(e.target.value)}
                                className={inputCls}
                            >
                                <option value="sole_owner">Sole Owner</option>
                                <option value="co_owner">Co-Owner</option>
                                <option value="corporate_landlord">Corporate Landlord</option>
                                <option value="beneficial_owner">Beneficial Owner</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Ownership Percentage (%)</label>
                            <input
                                type="number"
                                min="1"
                                max="100"
                                step="0.01"
                                value={newOwnershipPct}
                                onChange={(e) => setNewOwnershipPct(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Ownership Start Date</label>
                            <input
                                type="date"
                                value={newOwnerStartDate}
                                onChange={(e) => setNewOwnerStartDate(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Ownership End Date (if historical)</label>
                            <input
                                type="date"
                                value={newOwnerEndDate}
                                onChange={(e) => setNewOwnerEndDate(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="space-y-2 rounded-lg bg-[var(--crm-surface-muted)]/60 p-3 text-[12.5px]">
                        <label className="flex items-center gap-2 font-medium">
                            <input
                                type="checkbox"
                                checked={newOwnerIsPrimary}
                                onChange={(e) => setNewOwnerIsPrimary(e.target.checked)}
                            />
                            Set as Primary Landlord / Owner on this Property
                        </label>
                        <label className="flex items-center gap-2 font-medium">
                            <input
                                type="checkbox"
                                checked={newOwnerIsCurrent}
                                onChange={(e) => setNewOwnerIsCurrent(e.target.checked)}
                            />
                            Current Active Owner
                        </label>
                        <label className="flex items-center gap-2 font-medium text-amber-800 dark:text-amber-300">
                            <input
                                type="checkbox"
                                checked={newOwnerTransferReplace}
                                onChange={(e) => setNewOwnerTransferReplace(e.target.checked)}
                            />
                            Transfer Ownership (archive existing current owners to history)
                        </label>
                    </div>

                    <div>
                        <label className={labelCls}>Ownership Notes</label>
                        <textarea
                            rows={2}
                            value={newOwnerNotes}
                            onChange={(e) => setNewOwnerNotes(e.target.value)}
                            placeholder="Title deed reference or share transfer notes..."
                            className={inputCls}
                        />
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[var(--crm-border)] pt-3">
                        <button
                            type="button"
                            onClick={() => setOwnerModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={savingOwner}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] disabled:opacity-50"
                        >
                            {savingOwner ? 'Saving...' : 'Save Ownership'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* ================================================================= */}
            {/* MODAL 3: CREATE RENTAL / LEASE AGREEMENT                          */}
            {/* ================================================================= */}
            <Modal
                open={agreementModalOpen}
                onClose={() => setAgreementModalOpen(false)}
                title="Create Rental / Lease Agreement"
                subtitle="Select an existing CRM tenant contact, configure rental terms, and activate to mark property Occupied."
                maxWidth="xl"
            >
                <form onSubmit={handleCreateAgreement} className="space-y-3.5">
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Agreement Type *</label>
                            <select
                                value={agrRentalType}
                                onChange={(e) =>
                                    setAgrRentalType(e.target.value as 'rent' | 'lease')
                                }
                                className={inputCls}
                            >
                                <option value="rent">Rental Agreement</option>
                                <option value="lease">Long-Term Lease Agreement</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Initial Agreement Status</label>
                            <select
                                value={agrStatus}
                                onChange={(e) =>
                                    setAgrStatus(e.target.value as 'draft' | 'active')
                                }
                                className={inputCls}
                            >
                                <option value="active">
                                    Active (Mark Occupied &amp; Generate Schedule)
                                </option>
                                <option value="draft">Draft (Activate Later)</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                            <label className={labelCls}>Tenant Contact (Existing CRM Contact) *</label>
                            <SearchableContactSelect
                                required={!agrTenantCompanyId}
                                contacts={contacts}
                                value={agrTenantContactId}
                                onChange={setAgrTenantContactId}
                                placeholder="Search tenant contact..."
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Tenant Company (Optional)</label>
                            <select
                                value={agrTenantCompanyId}
                                onChange={(e) => setAgrTenantCompanyId(e.target.value)}
                                className={inputCls}
                            >
                                <option value="">Individual Tenant</option>
                                {companies.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Landlord Contact (CRM)</label>
                            <SearchableContactSelect
                                contacts={contacts}
                                value={agrLandlordContactId}
                                onChange={setAgrLandlordContactId}
                                placeholder="Search landlord contact..."
                                emptyOptionLabel="None"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div>
                            <label className={labelCls}>Rental Amount ({currency}) *</label>
                            <input
                                type="number"
                                required
                                min="0"
                                step="0.01"
                                value={agrAmount}
                                onChange={(e) => setAgrAmount(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Payment Frequency *</label>
                            <select
                                value={agrFrequency}
                                onChange={(e) =>
                                    setAgrFrequency(
                                        e.target.value as 'monthly' | 'quarterly' | 'yearly',
                                    )
                                }
                                className={inputCls}
                            >
                                <option value="monthly">Monthly</option>
                                <option value="quarterly">Quarterly</option>
                                <option value="yearly">Yearly</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Security Deposit</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={agrDeposit}
                                onChange={(e) => setAgrDeposit(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Payment Due Day (1-28)</label>
                            <input
                                type="number"
                                min="1"
                                max="28"
                                value={agrDueDay}
                                onChange={(e) => setAgrDueDay(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Start Date *</label>
                            <input
                                type="date"
                                required
                                value={agrStartDate}
                                onChange={(e) => setAgrStartDate(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>End / Expiry Date *</label>
                            <input
                                type="date"
                                required
                                value={agrEndDate}
                                onChange={(e) => setAgrEndDate(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    {(() => {
                        const monthlyAmt = Number(agrAmount || 0);
                        const dueDayNum = Math.max(1, Math.min(28, Number(agrDueDay || 1)));
                        if (agrFrequency !== 'monthly' || monthlyAmt <= 0 || !agrStartDate) {
                            return null;
                        }
                        const [yStr, mStr, dStr] = agrStartDate.split('-');
                        const y = Number(yStr);
                        const m = Number(mStr);
                        const d = Number(dStr);
                        if (!y || !m || !d || d === dueDayNum) {
                            return null;
                        }
                        const daysInStartMonth = new Date(y, m, 0).getDate();
                        let nextDate: Date;
                        if (d < dueDayNum) {
                            nextDate = new Date(y, m - 1, Math.min(dueDayNum, daysInStartMonth));
                        } else {
                            const nextM = m === 12 ? 1 : m + 1;
                            const nextY = m === 12 ? y + 1 : y;
                            const daysInNext = new Date(nextY, nextM, 0).getDate();
                            nextDate = new Date(nextY, nextM - 1, Math.min(dueDayNum, daysInNext));
                        }
                        const startObj = new Date(y, m - 1, d);
                        const daysCovered = Math.max(
                            1,
                            Math.round((nextDate.getTime() - startObj.getTime()) / 86400000),
                        );
                        const prorated = Math.round(monthlyAmt * (daysCovered / daysInStartMonth) * 100) / 100;
                        const nextIso = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}-${String(nextDate.getDate()).padStart(2, '0')}`;

                        return (
                            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[12px] text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                                <div className="font-semibold">
                                    Prorated First Installment (Auto-Calculated):{' '}
                                    <span className="tabular-nums">
                                        {fmtMoney(prorated, currency)}
                                    </span>
                                </div>
                                <div className="mt-0.5 text-[11.5px] opacity-90">
                                    {agrStartDate} → {nextIso} ({daysCovered} / {daysInStartMonth}{' '}
                                    days × {fmtMoney(monthlyAmt, currency)}), then{' '}
                                    {fmtMoney(monthlyAmt, currency)}/mo from {nextIso}.
                                </div>
                            </div>
                        );
                    })()}

                    <div>
                        <label className={labelCls}>Renewal Terms</label>
                        <input
                            type="text"
                            value={agrRenewalTerms}
                            onChange={(e) => setAgrRenewalTerms(e.target.value)}
                            placeholder="e.g. 90 days notice prior to expiry, max 5% escalation"
                            className={inputCls}
                        />
                    </div>

                    <div>
                        <label className={labelCls}>Notes &amp; Special Conditions</label>
                        <textarea
                            rows={2}
                            value={agrNotes}
                            onChange={(e) => setAgrNotes(e.target.value)}
                            className={inputCls}
                        />
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[var(--crm-border)] pt-3">
                        <button
                            type="button"
                            onClick={() => setAgreementModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={savingAgreement}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] disabled:opacity-50"
                        >
                            {savingAgreement ? 'Creating...' : 'Create Agreement'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* ================================================================= */}
            {/* MODAL 4: RENEW AGREEMENT                                          */}
            {/* ================================================================= */}
            <Modal
                open={renewModalOpen}
                onClose={() => setRenewModalOpen(false)}
                title={`Renew Agreement ${renewTarget?.agreement_number ?? ''}`}
                subtitle="Creates a new linked agreement version (v+1), preserves the previous agreement as Renewed, and keeps the property Occupied."
            >
                <form onSubmit={handleRenewAgreement} className="space-y-3.5">
                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className={labelCls}>New Rent Amount ({currency}) *</label>
                            <input
                                type="number"
                                required
                                min="0"
                                step="0.01"
                                value={renewAmount}
                                onChange={(e) => setRenewAmount(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Payment Frequency *</label>
                            <select
                                value={renewFrequency}
                                onChange={(e) =>
                                    setRenewFrequency(
                                        e.target.value as 'monthly' | 'quarterly' | 'yearly',
                                    )
                                }
                                className={inputCls}
                            >
                                <option value="monthly">Monthly</option>
                                <option value="quarterly">Quarterly</option>
                                <option value="yearly">Yearly</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Security Deposit</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={renewDeposit}
                                onChange={(e) => setRenewDeposit(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className={labelCls}>New Start Date *</label>
                            <input
                                type="date"
                                required
                                value={renewStartDate}
                                onChange={(e) => setRenewStartDate(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>New End Date *</label>
                            <input
                                type="date"
                                required
                                value={renewEndDate}
                                onChange={(e) => setRenewEndDate(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Duration (Months)</label>
                            <input
                                type="number"
                                min="1"
                                value={renewDurationMonths}
                                onChange={(e) => setRenewDurationMonths(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div>
                        <label className={labelCls}>Updated Renewal Terms</label>
                        <input
                            type="text"
                            value={renewTerms}
                            onChange={(e) => setRenewTerms(e.target.value)}
                            className={inputCls}
                        />
                    </div>

                    <div>
                        <label className={labelCls}>Renewal Notes</label>
                        <textarea
                            rows={2}
                            value={renewNotes}
                            onChange={(e) => setRenewNotes(e.target.value)}
                            className={inputCls}
                        />
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[var(--crm-border)] pt-3">
                        <button
                            type="button"
                            onClick={() => setRenewModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={savingRenewal}
                            className="rounded-lg bg-emerald-700 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                            {savingRenewal ? 'Renewing...' : 'Confirm Renewal'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* ================================================================= */}
            {/* MODAL 5: TERMINATE / TENANT VACATES                               */}
            {/* ================================================================= */}
            <Modal
                open={terminateModalOpen}
                onClose={() => setTerminateModalOpen(false)}
                title="Terminate Agreement / Tenant Vacates"
                subtitle="Records the vacating date and reason, marks this agreement Terminated, and reverts the property to Available if no other active agreement exists."
            >
                <form onSubmit={handleTerminateAgreement} className="space-y-3.5">
                    <div>
                        <label className={labelCls}>Vacating / Termination Date *</label>
                        <input
                            type="date"
                            required
                            value={vacatedAt}
                            onChange={(e) => setVacatedAt(e.target.value)}
                            className={inputCls}
                        />
                    </div>
                    <div>
                        <label className={labelCls}>Reason for Vacating / Termination *</label>
                        <textarea
                            rows={3}
                            required
                            value={terminationReason}
                            onChange={(e) => setTerminationReason(e.target.value)}
                            placeholder="e.g. Lease term completed, tenant relocated, mutual termination..."
                            className={inputCls}
                        />
                    </div>
                    <div className="flex justify-end gap-2 border-t border-[var(--crm-border)] pt-3">
                        <button
                            type="button"
                            onClick={() => setTerminateModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={savingTermination}
                            className="rounded-lg bg-rose-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                        >
                            {savingTermination ? 'Processing...' : 'Confirm Tenant Vacated'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* ================================================================= */}
            {/* MODAL 6: RECORD RENT PAYMENT                                      */}
            {/* ================================================================= */}
            <Modal
                open={paymentModalOpen}
                onClose={() => setPaymentModalOpen(false)}
                title="Record Rent Payment"
                subtitle="Log a rent collection or schedule a rent installment for this property."
            >
                <form onSubmit={handleRecordPayment} className="space-y-3.5">
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Agreement</label>
                            <select
                                value={payAgreementId}
                                onChange={(e) => {
                                    const nextId = e.target.value;
                                    const prevAgr = agreements.find(
                                        (a) => String(a.id) === String(payAgreementId),
                                    );
                                    const nextAgr = agreements.find(
                                        (a) => String(a.id) === String(nextId),
                                    );
                                    setPayAgreementId(nextId);
                                    if (
                                        nextAgr?.tenant_contact_id &&
                                        (!payTenantContactId ||
                                            (prevAgr?.tenant_contact_id &&
                                                String(prevAgr.tenant_contact_id) ===
                                                    String(payTenantContactId)))
                                    ) {
                                        setPayTenantContactId(String(nextAgr.tenant_contact_id));
                                    }
                                }}
                                className={inputCls}
                            >
                                <option value="">Select agreement...</option>
                                {agreements.map((a) => (
                                    <option key={a.id} value={a.id}>
                                        {a.agreement_number ?? `AGR-${a.id}`} (v{a.version ?? 1})
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Tenant Contact</label>
                            <SearchableContactSelect
                                contacts={contacts}
                                value={payTenantContactId}
                                onChange={setPayTenantContactId}
                                placeholder="Search tenant contact..."
                                emptyOptionLabel="Select tenant..."
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Amount Due ({currency}) *</label>
                            <input
                                type="number"
                                required
                                min="0"
                                step="0.01"
                                value={payAmountDue}
                                onChange={(e) => setPayAmountDue(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Amount Paid ({currency})</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={payAmountPaid}
                                onChange={(e) => {
                                    const nextPaid = e.target.value;
                                    setPayAmountPaid(nextPaid);
                                    const paidNum = Number(nextPaid || 0);
                                    const dueNum = Number(payAmountDue || 0);
                                    if (dueNum > 0 && paidNum >= dueNum) {
                                        setPayStatus('paid');
                                    } else if (paidNum > 0 && paidNum < dueNum) {
                                        setPayStatus('partially_paid');
                                    }
                                }}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Due Date *</label>
                            <input
                                type="date"
                                required
                                value={payDueDate}
                                onChange={(e) => setPayDueDate(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Paid Date</label>
                            <input
                                type="date"
                                value={payPaidDate}
                                onChange={(e) => setPayPaidDate(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className={labelCls}>Payment Status</label>
                            <select
                                value={payStatus}
                                onChange={(e) =>
                                    setPayStatus(
                                        e.target.value as
                                            | 'pending'
                                            | 'paid'
                                            | 'partially_paid'
                                            | 'overdue',
                                    )
                                }
                                className={inputCls}
                            >
                                <option value="paid">Paid</option>
                                <option value="partially_paid">Partially Paid</option>
                                <option value="pending">Pending</option>
                                <option value="overdue">Overdue</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Payment Method</label>
                            <select
                                value={payMethod}
                                onChange={(e) => setPayMethod(e.target.value)}
                                className={inputCls}
                            >
                                <option value="bank_transfer">Bank Transfer</option>
                                <option value="cheque">Cheque</option>
                                <option value="card">Card</option>
                                <option value="cash">Cash</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Reference / Cheque #</label>
                            <input
                                type="text"
                                value={payReference}
                                onChange={(e) => setPayReference(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div>
                        <label className={labelCls}>Notes</label>
                        <input
                            type="text"
                            value={payNotes}
                            onChange={(e) => setPayNotes(e.target.value)}
                            className={inputCls}
                        />
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[var(--crm-border)] pt-3">
                        <button
                            type="button"
                            onClick={() => setPaymentModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={savingPayment}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] disabled:opacity-50"
                        >
                            {savingPayment ? 'Saving...' : 'Save Payment'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* ================================================================= */}
            {/* MODAL 7: NEW / UPDATE MAINTENANCE REQUEST                         */}
            {/* ================================================================= */}
            <Modal
                open={maintModalOpen}
                onClose={() => setMaintModalOpen(false)}
                title={editingMaint ? 'Update Maintenance Request' : 'New Maintenance Request'}
                subtitle="Log maintenance issue, assign vendor or team member, and track estimated vs actual costs."
            >
                <form onSubmit={handleSaveMaintenance} className="space-y-3.5">
                    <div className="grid grid-cols-3 gap-3">
                        <div className="col-span-2">
                            <label className={labelCls}>Issue Title *</label>
                            <input
                                type="text"
                                required
                                value={maintTitle}
                                onChange={(e) => setMaintTitle(e.target.value)}
                                placeholder="e.g. AC compressor repair in master bedroom"
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Category</label>
                            <select
                                value={maintCategory}
                                onChange={(e) => setMaintCategory(e.target.value)}
                                className={inputCls}
                            >
                                <option value="general">General</option>
                                <option value="hvac">HVAC / AC</option>
                                <option value="plumbing">Plumbing</option>
                                <option value="electrical">Electrical</option>
                                <option value="appliances">Appliances</option>
                                <option value="painting">Painting &amp; Civil</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Priority</label>
                            <select
                                value={maintPriority}
                                onChange={(e) =>
                                    setMaintPriority(
                                        e.target.value as 'low' | 'medium' | 'high' | 'urgent',
                                    )
                                }
                                className={inputCls}
                            >
                                <option value="low">Low</option>
                                <option value="medium">Medium</option>
                                <option value="high">High</option>
                                <option value="urgent">Urgent</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Status</label>
                            <select
                                value={maintStatus}
                                onChange={(e) =>
                                    setMaintStatus(
                                        e.target.value as
                                            | 'open'
                                            | 'in_progress'
                                            | 'waiting_for_parts'
                                            | 'completed'
                                            | 'cancelled',
                                    )
                                }
                                className={inputCls}
                            >
                                <option value="open">Open</option>
                                <option value="in_progress">In Progress</option>
                                <option value="waiting_for_parts">Waiting for Parts</option>
                                <option value="completed">Completed</option>
                                <option value="cancelled">Cancelled</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Assigned Team Member</label>
                            <select
                                value={maintAssigneeId}
                                onChange={(e) => setMaintAssigneeId(e.target.value)}
                                className={inputCls}
                            >
                                <option value="">Unassigned</option>
                                {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>External Vendor / Contractor</label>
                            <input
                                type="text"
                                value={maintVendor}
                                onChange={(e) => setMaintVendor(e.target.value)}
                                placeholder="e.g. CoolAir Facilities LLC"
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className={labelCls}>Reported Date</label>
                            <input
                                type="date"
                                value={maintReportedDate}
                                onChange={(e) => setMaintReportedDate(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Scheduled Date</label>
                            <input
                                type="date"
                                value={maintScheduledDate}
                                onChange={(e) => setMaintScheduledDate(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Completion Date</label>
                            <input
                                type="date"
                                value={maintCompletionDate}
                                onChange={(e) => setMaintCompletionDate(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Estimated Cost ({currency})</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={maintEstCost}
                                onChange={(e) => setMaintEstCost(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Actual Cost ({currency})</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={maintActCost}
                                onChange={(e) => setMaintActCost(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div>
                        <label className={labelCls}>Description</label>
                        <textarea
                            rows={2}
                            value={maintDesc}
                            onChange={(e) => setMaintDesc(e.target.value)}
                            className={inputCls}
                        />
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[var(--crm-border)] pt-3">
                        <button
                            type="button"
                            onClick={() => setMaintModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={savingMaint}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] disabled:opacity-50"
                        >
                            {savingMaint ? 'Saving...' : 'Save Maintenance'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* ================================================================= */}
            {/* MODAL 8: RECORD BUYER OFFER                                       */}
            {/* ================================================================= */}
            <Modal
                open={offerModalOpen}
                onClose={() => setOfferModalOpen(false)}
                title="Record Buyer Offer"
                subtitle="Log an incoming buyer offer from an existing CRM Contact or Company."
            >
                <form onSubmit={handleRecordOffer} className="space-y-3.5">
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Buyer Contact *</label>
                            <SearchableContactSelect
                                required={!offerBuyerCompanyId}
                                contacts={contacts}
                                value={offerBuyerContactId}
                                onChange={setOfferBuyerContactId}
                                placeholder="Search buyer contact..."
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Buyer Company (Optional)</label>
                            <select
                                value={offerBuyerCompanyId}
                                onChange={(e) => setOfferBuyerCompanyId(e.target.value)}
                                className={inputCls}
                            >
                                <option value="">Individual Buyer</option>
                                {companies.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className={labelCls}>Offer Amount ({currency}) *</label>
                            <input
                                type="number"
                                required
                                min="0"
                                step="0.01"
                                value={offerAmount}
                                onChange={(e) => setOfferAmount(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Negotiated Amount</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={offerNegotiatedAmount}
                                onChange={(e) => setOfferNegotiatedAmount(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Deposit Amount</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={offerDepositAmount}
                                onChange={(e) => setOfferDepositAmount(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className={labelCls}>Offer Status</label>
                            <select
                                value={offerStatus}
                                onChange={(e) =>
                                    setOfferStatus(
                                        e.target.value as
                                            | 'submitted'
                                            | 'negotiation'
                                            | 'accepted'
                                            | 'rejected'
                                            | 'withdrawn',
                                    )
                                }
                                className={inputCls}
                            >
                                <option value="submitted">Submitted</option>
                                <option value="negotiation">Under Negotiation</option>
                                <option value="accepted">Accepted</option>
                                <option value="rejected">Rejected</option>
                                <option value="withdrawn">Withdrawn</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Offer Date</label>
                            <input
                                type="date"
                                value={offerDate}
                                onChange={(e) => setOfferDate(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Linked CRM Deal</label>
                            <select
                                value={offerDealId}
                                onChange={(e) => setOfferDealId(e.target.value)}
                                className={inputCls}
                            >
                                <option value="">None</option>
                                {deals.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.title}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className={labelCls}>Notes</label>
                        <textarea
                            rows={2}
                            value={offerNotes}
                            onChange={(e) => setOfferNotes(e.target.value)}
                            className={inputCls}
                        />
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[var(--crm-border)] pt-3">
                        <button
                            type="button"
                            onClick={() => setOfferModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={savingOffer}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] disabled:opacity-50"
                        >
                            {savingOffer ? 'Saving...' : 'Record Offer'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* ================================================================= */}
            {/* MODAL 9: COMPLETE SALE / MARK AS SOLD                             */}
            {/* ================================================================= */}
            <Modal
                open={markSoldModalOpen}
                onClose={() => setMarkSoldModalOpen(false)}
                title="Complete Sale / Mark Property as Sold"
                subtitle="Assigns buyer contact, records final sold price and completion date, links CRM Deal, and updates status to Sold."
            >
                <form onSubmit={handleCompleteSale} className="space-y-3.5">
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Buyer Contact (CRM) *</label>
                            <SearchableContactSelect
                                required={!soldBuyerCompanyId}
                                contacts={contacts}
                                value={soldBuyerContactId}
                                onChange={setSoldBuyerContactId}
                                placeholder="Search buyer contact..."
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Buyer Company (Optional)</label>
                            <select
                                value={soldBuyerCompanyId}
                                onChange={(e) => setSoldBuyerCompanyId(e.target.value)}
                                className={inputCls}
                            >
                                <option value="">Individual Buyer</option>
                                {companies.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Final Sold Price ({currency}) *</label>
                            <input
                                type="number"
                                required
                                min="0"
                                step="0.01"
                                value={soldFinalPrice}
                                onChange={(e) => setSoldFinalPrice(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Sale Completion Date *</label>
                            <input
                                type="date"
                                required
                                value={soldCompletionDate}
                                onChange={(e) => setSoldCompletionDate(e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Linked CRM Deal</label>
                            <select
                                value={soldDealId}
                                onChange={(e) => setSoldDealId(e.target.value)}
                                className={inputCls}
                            >
                                <option value="">None</option>
                                {deals.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.title}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Accepted Offer (Optional)</label>
                            <select
                                value={soldOfferId}
                                onChange={(e) => setSoldOfferId(e.target.value)}
                                className={inputCls}
                            >
                                <option value="">None</option>
                                {offers.map((o) => (
                                    <option key={o.id} value={o.id}>
                                        Offer #{o.id} · {fmtMoney(o.offer_amount, currency)}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className={labelCls}>Sale Completion Notes</label>
                        <textarea
                            rows={2}
                            value={soldNotes}
                            onChange={(e) => setSoldNotes(e.target.value)}
                            className={inputCls}
                        />
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[var(--crm-border)] pt-3">
                        <button
                            type="button"
                            onClick={() => setMarkSoldModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={savingMarkSold}
                            className="rounded-lg bg-amber-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                        >
                            {savingMarkSold ? 'Completing Sale...' : 'Complete Sale & Mark Sold'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Quick Update Payment Amount Modal (supports full & partial payment) */}
            <Modal
                open={Boolean(quickPayTarget)}
                onClose={() => setQuickPayTarget(null)}
                title="Confirm Rent Payment"
                subtitle={
                    quickPayTarget
                        ? `Installment due ${fmtDate(quickPayTarget.due_date)} · Amount Due: ${fmtMoney(quickPayTarget.amount_due, quickPayTarget.currency || currency)}`
                        : ''
                }
            >
                {quickPayTarget && (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            const due = Number(quickPayTarget.amount_due || 0);
                            const paid = Number(quickPayAmount || 0);
                            const computedStatus =
                                due > 0 && paid >= due
                                    ? 'paid'
                                    : paid > 0
                                      ? 'partially_paid'
                                      : 'pending';
                            setSavingQuickPay(true);
                            router.patch(
                                `/properties/${property.id}/payments/${quickPayTarget.id}`,
                                {
                                    status: computedStatus,
                                    amount_paid: paid,
                                    paid_date: paid > 0 ? quickPayDate : null,
                                    payment_method: quickPayMethod || null,
                                    reference: quickPayRef || null,
                                },
                                {
                                    preserveScroll: true,
                                    onSuccess: () => setQuickPayTarget(null),
                                    onFinish: () => setSavingQuickPay(false),
                                },
                            );
                        }}
                        className="space-y-3.5"
                    >
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className={labelCls}>
                                    Amount Paid ({quickPayTarget.currency || currency}) *
                                </label>
                                <input
                                    type="number"
                                    required
                                    min="0.01"
                                    step="0.01"
                                    value={quickPayAmount}
                                    onChange={(e) => setQuickPayAmount(e.target.value)}
                                    className={inputCls}
                                />
                                <p className="mt-1 text-[11px] text-[var(--crm-text-muted)]">
                                    {Number(quickPayAmount || 0) <
                                    Number(quickPayTarget.amount_due || 0)
                                        ? 'Will be marked as Partially Paid'
                                        : 'Will be marked as Paid'}
                                </p>
                            </div>
                            <div>
                                <label className={labelCls}>Paid Date *</label>
                                <input
                                    type="date"
                                    required
                                    value={quickPayDate}
                                    onChange={(e) => setQuickPayDate(e.target.value)}
                                    className={inputCls}
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className={labelCls}>Payment Method</label>
                                <select
                                    value={quickPayMethod}
                                    onChange={(e) => setQuickPayMethod(e.target.value)}
                                    className={inputCls}
                                >
                                    <option value="bank_transfer">Bank Transfer</option>
                                    <option value="cash">Cash</option>
                                    <option value="cheque">Cheque</option>
                                    <option value="card">Card</option>
                                    <option value="online">Online Gateway</option>
                                </select>
                            </div>
                            <div>
                                <label className={labelCls}>Reference / Cheque #</label>
                                <input
                                    type="text"
                                    value={quickPayRef}
                                    onChange={(e) => setQuickPayRef(e.target.value)}
                                    placeholder="e.g. TXN-1234"
                                    className={inputCls}
                                />
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 border-t border-[var(--crm-border)] pt-3">
                            <button
                                type="button"
                                onClick={() => setQuickPayTarget(null)}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={savingQuickPay}
                                className="rounded-lg bg-emerald-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                                {savingQuickPay ? 'Saving...' : 'Save Payment'}
                            </button>
                        </div>
                    </form>
                )}
            </Modal>

            {/* Change Property Status Modal */}
            <Modal
                open={statusModalOpen}
                onClose={() => setStatusModalOpen(false)}
                title="Change Property Status"
                subtitle={`Update availability status for ${property.code} · ${property.name}`}
            >
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        setSavingStatus(true);
                        router.patch(
                            `/properties/${property.id}/status`,
                            { status: newPropertyStatus },
                            {
                                preserveScroll: true,
                                onSuccess: () => setStatusModalOpen(false),
                                onFinish: () => setSavingStatus(false),
                            },
                        );
                    }}
                    className="space-y-4"
                >
                    <div>
                        <label className={labelCls}>Property Status</label>
                        <select
                            value={newPropertyStatus}
                            onChange={(e) => setNewPropertyStatus(e.target.value)}
                            className={inputCls}
                        >
                            <option value="available">Available</option>
                            <option value="leased">Occupied / Leased</option>
                            <option value="under_offer">Reserved / Under Offer</option>
                            <option value="maintenance">Under Maintenance</option>
                            <option value="sold">Sold</option>
                        </select>
                    </div>
                    <div className="flex justify-end gap-2 border-t border-[var(--crm-border)] pt-3">
                        <button
                            type="button"
                            onClick={() => setStatusModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={savingStatus}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {savingStatus ? 'Updating...' : 'Update Status'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Delete Property Confirmation Modal */}
            <Modal
                open={deleteConfirmOpen}
                onClose={() => setDeleteConfirmOpen(false)}
                title="Delete Property"
                subtitle="This action permanently removes this property record."
            >
                <div className="space-y-4">
                    <p className="text-[13px] text-[var(--crm-text)]">
                        Are you sure you want to delete{' '}
                        <strong>
                            {property.code} · {property.name}
                        </strong>
                        ? All associated agreements, payments, and maintenance records on this property will be removed.
                    </p>
                    <div className="flex justify-end gap-2 border-t border-[var(--crm-border)] pt-3">
                        <button
                            type="button"
                            onClick={() => setDeleteConfirmOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={deletingProperty}
                            onClick={() => {
                                setDeletingProperty(true);
                                router.delete(`/properties/${property.id}`, {
                                    onFinish: () => setDeletingProperty(false),
                                });
                            }}
                            className="rounded-lg bg-rose-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                        >
                            {deletingProperty ? 'Deleting...' : 'Delete Property'}
                        </button>
                    </div>
                </div>
            </Modal>
        </AppLayout>
    );
}
