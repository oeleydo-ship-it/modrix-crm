import React, { useEffect, useMemo, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    Archive,
    ArrowUpDown,
    Bath,
    BedDouble,
    Building2,
    Calendar,
    CheckCircle2,
    Download,
    Edit3,
    ExternalLink,
    FileText,
    Filter,
    Home,
    KeyRound,
    LayoutGrid,
    List,
    MapPin,
    Maximize2,
    Plus,
    RefreshCw,
    RotateCcw,
    Search,
    Tag,
    UserCheck,
    Users,
    Wrench,
    X,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge, type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import SearchableContactSelect from '@/Components/SearchableContactSelect';
import type { Company, Contact, PageProps, Property as BaseProperty, User } from '@/types';
import type { ModuleSetupConfig } from '@/types/setup';

export interface PropertyAgreementSummary {
    id: number;
    agreement_number?: string | null;
    version?: number;
    rental_type?: 'rent' | 'lease' | string;
    rental_amount?: number | string | null;
    currency?: string | null;
    payment_frequency?: 'monthly' | 'quarterly' | 'yearly' | string | null;
    security_deposit?: number | string | null;
    start_date?: string | null;
    end_date?: string | null;
    next_renewal_date?: string | null;
    status?: string | null;
    days_remaining?: number | null;
    tenant_contact_id?: number | null;
    tenant_company_id?: number | null;
    tenant_contact?: Pick<Contact, 'id' | 'name' | 'email' | 'phone'> | null;
    tenant_company?: Pick<Company, 'id' | 'name'> | null;
}

export interface PropertyOwnerSummary {
    id: number;
    company_id?: number | null;
    contact_id?: number | null;
    ownership_type?: string | null;
    ownership_percentage?: number | string | null;
    is_primary?: boolean;
    is_current?: boolean;
    company?: Pick<Company, 'id' | 'name'> | null;
    contact?: Pick<Contact, 'id' | 'name' | 'email'> | null;
}

export type PropertyRecord = Omit<BaseProperty, 'current_agreement' | 'owners'> & {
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
    minimum_rental_period?: string | number | null;
    available_from?: string | null;
    listing_expiry_date?: string | null;
    renewal_options?: string | null;
    current_agreement_id?: number | null;
    rented_at?: string | null;
    next_renewal_date?: string | null;
    archived_at?: string | null;
    days_remaining?: number | null;
    days_until_expiry?: number | null;
    current_agreement?: PropertyAgreementSummary | null;
    currentAgreement?: PropertyAgreementSummary | null;
    owners?: PropertyOwnerSummary[];
};

interface LeaseExpiryAlert {
    id: number;
    code: string;
    name: string;
    lease_end_date: string;
    days_remaining: number;
    is_overdue: boolean;
    tenant_name?: string | null;
    monthly_rent?: number | null;
    currency?: string;
}

type PropertySetupExtended = Partial<ModuleSetupConfig['properties']> & {
    default_view?: 'list' | 'gallery';
    enable_sales?: boolean;
    enable_rentals?: boolean;
    enable_leasing?: boolean;
    enable_renewals?: boolean;
    enable_maintenance?: boolean;
    renewal_reminder_days?: number[];
};

export type PropertySectionTab =
    | 'all'
    | 'for_sale'
    | 'for_rent'
    | 'for_lease'
    | 'occupied'
    | 'available'
    | 'sold'
    | 'archived';

interface PropertiesIndexProps {
    properties: PropertyRecord[];
    kpis: {
        total: number;
        available: number;
        leased: number;
        forSale?: number;
        forRent?: number;
        forLease?: number;
        sold?: number;
        archived?: number;
        underOffer: number;
        monthlyRentRoll: number;
        portfolioValue: number;
        maintenanceSpend?: number;
    };
    leaseExpiryAlerts?: LeaseExpiryAlert[];
    propertySetup?: PropertySetupExtended;
    companies: Array<Pick<Company, 'id' | 'name' | 'company_type'>>;
    contacts: Array<Pick<Contact, 'id' | 'company_id' | 'name' | 'email' | 'property_role'>>;
    members?: Array<Pick<User, 'id' | 'name' | 'email' | 'avatar_color'>>;
    filters?: {
        tab?: string;
        section?: string;
        search?: string;
        status?: string;
        property_type?: string;
        listing_type?: string;
        for_sale?: boolean;
        owner_company_id?: string | number | null;
        owner_contact_id?: string | number | null;
        tenant_contact_id?: string | number | null;
        sort?: string;
    };
}

export const PROPERTY_STATUS_META: Record<
    BaseProperty['status'],
    { label: string; badgeLabel?: string; variant: BadgeVariant }
> = {
    available: { label: 'Available', badgeLabel: 'Available', variant: 'emerald' },
    leased: { label: 'Occupied', badgeLabel: 'Occupied', variant: 'sky' },
    under_offer: { label: 'Reserved', badgeLabel: 'Reserved', variant: 'amber' },
    sold: { label: 'Sold', badgeLabel: 'Sold', variant: 'neutral' },
    maintenance: { label: 'Maintenance', badgeLabel: 'Maintenance', variant: 'rose' },
};

export const SALE_STATUS_LABELS: Record<string, string> = {
    not_listed: 'Not Listed',
    active: 'Active For Sale',
    under_offer: 'Under Offer',
    under_contract: 'Under Contract',
    sold: 'Sold',
    off_market: 'Off Market',
};

export const PROPERTY_TYPE_LABELS: Record<BaseProperty['property_type'], string> = {
    residential: 'Residential',
    commercial: 'Commercial',
    industrial: 'Industrial',
    retail: 'Retail',
    mixed_use: 'Mixed Use',
    land: 'Land',
};

export const FURNISHED_LABELS: Record<string, string> = {
    unfurnished: 'Unfurnished',
    semi_furnished: 'Semi-Furnished',
    furnished: 'Furnished',
};

export const PROPERTY_CONDITION_LABELS: Record<string, string> = {
    new: 'Brand New',
    excellent: 'Excellent',
    good: 'Good Condition',
    fair: 'Fair',
    needs_renovation: 'Needs Renovation',
    ready: 'Ready / Move-in',
    renovated: 'Newly Renovated',
    shell_and_core: 'Shell & Core',
    off_plan: 'Off-Plan',
    under_construction: 'Under Construction',
    needs_maintenance: 'Needs Maintenance',
};

export const LISTING_TYPE_LABELS: Record<BaseProperty['listing_type'], string> = {
    lease: 'For Rent / Lease',
    sale: 'For Sale',
    both: 'Sale & Rent/Lease',
    managed: 'Managed',
};

const FREQUENCY_SUFFIX: Record<string, string> = {
    monthly: '/mo',
    quarterly: '/qtr',
    yearly: '/yr',
    annual: '/yr',
};

function fmtMoney(val: number | string | null | undefined, currency = 'USD'): string {
    const n = Number(val ?? 0);
    if (!n) return '—';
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

function fmtDateShort(dateStr: string | null | undefined): string | null {
    if (!dateStr) return null;
    return String(dateStr).slice(0, 10);
}

function computeDaysRemaining(endDateStr: string | null | undefined): number | null {
    if (!endDateStr) return null;
    const parsed = new Date(endDateStr);
    if (Number.isNaN(parsed.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    parsed.setHours(0, 0, 0, 0);
    return Math.round((parsed.getTime() - today.getTime()) / 86400000);
}

type ModalTabKey = 'basic' | 'location' | 'ownership' | 'listing';

export default function PropertiesIndex({
    properties = [],
    kpis,
    leaseExpiryAlerts = [],
    propertySetup = {},
    companies = [],
    contacts = [],
    members = [],
    filters = {},
}: PropertiesIndexProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const enableForSale = (propertySetup.enable_sales ?? propertySetup.enable_for_sale) ?? true;
    const enableForRent = (propertySetup.enable_rentals ?? propertySetup.enable_for_rent) ?? true;
    const enableForLease = (propertySetup.enable_leasing ?? propertySetup.enable_for_rent) ?? true;
    const enablePhotoGallery = propertySetup.enable_photo_gallery ?? true;
    const enableViewingsMaintenance =
        (propertySetup.enable_maintenance ?? propertySetup.enable_viewings_maintenance) ?? true;
    const requirePermitNumber = propertySetup.require_permit_number ?? false;
    const defaultCurrency = propertySetup.default_currency ?? 'USD';
    const defaultCommissionRate = String(propertySetup.default_commission_rate ?? 2);
    const defaultListingMode = propertySetup.default_listing_mode ?? 'both';

    const defaultIsForSale =
        enableForSale && (defaultListingMode === 'sale' || defaultListingMode === 'both');
    const defaultIsForRent =
        enableForRent && (defaultListingMode === 'lease' || defaultListingMode === 'both');

    const initialViewMode: 'list' | 'grid' =
        propertySetup?.default_view === 'gallery' ? 'grid' : 'list';

    const initialTab = ((filters.tab || filters.section) as PropertySectionTab) || (filters.for_sale ? 'for_sale' : 'all');

    const [viewMode, setViewMode] = useState<'list' | 'grid'>(initialViewMode);
    const [activeTab, setActiveTab] = useState<PropertySectionTab>(initialTab);
    const [search, setSearch] = useState(filters.search ?? '');
    const [listingFilter, setListingFilter] = useState(filters.listing_type ?? '');
    const [statusFilter, setStatusFilter] = useState(filters.status ?? '');
    const [typeFilter, setTypeFilter] = useState(filters.property_type ?? '');
    const [ownerFilter, setOwnerFilter] = useState<string>(() => {
        if (filters.owner_company_id) return `company:${filters.owner_company_id}`;
        if (filters.owner_contact_id) return `contact:${filters.owner_contact_id}`;
        return '';
    });
    const [tenantFilter, setTenantFilter] = useState<string>(
        filters.tenant_contact_id ? String(filters.tenant_contact_id) : '',
    );
    const [sortBy, setSortBy] = useState<string>(filters.sort ?? 'newest');
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [bulkStatusTarget, setBulkStatusTarget] = useState<BaseProperty['status'] | ''>('');

    useEffect(() => {
        if (propertySetup?.default_view) {
            setViewMode(propertySetup.default_view === 'gallery' ? 'grid' : 'list');
        }
    }, [propertySetup?.default_view]);

    // Multi-Tab New / Edit Property Modal state
    const [modalOpen, setModalOpen] = useState(false);
    const [editingProperty, setEditingProperty] = useState<PropertyRecord | null>(null);
    const [modalTab, setModalTab] = useState<ModalTabKey>('basic');
    const [submitting, setSubmitting] = useState(false);

    // Tab A: Basic Info & Specs
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [propertyType, setPropertyType] = useState<BaseProperty['property_type']>('residential');
    const [status, setStatus] = useState<BaseProperty['status']>('available');
    const [propertyCondition, setPropertyCondition] = useState('ready');
    const [furnishedStatus, setFurnishedStatus] = useState('');
    const [bedrooms, setBedrooms] = useState('');
    const [bathrooms, setBathrooms] = useState('');
    const [areaSqft, setAreaSqft] = useState('');
    const [floorNumber, setFloorNumber] = useState('');
    const [buildingName, setBuildingName] = useState('');
    const [unitNumber, setUnitNumber] = useState('');
    const [parkingSpaces, setParkingSpaces] = useState('');
    const [yearBuilt, setYearBuilt] = useState('');
    const [permitNumber, setPermitNumber] = useState('');
    const [photoFile, setPhotoFile] = useState<File | null>(null);
    const [notes, setNotes] = useState('');

    // Tab B: Location
    const [country, setCountry] = useState('');
    const [stateRegion, setStateRegion] = useState('');
    const [city, setCity] = useState('');
    const [areaCommunity, setAreaCommunity] = useState('');
    const [street, setStreet] = useState('');
    const [address, setAddress] = useState('');
    const [postalCode, setPostalCode] = useState('');
    const [googleMapsUrl, setGoogleMapsUrl] = useState('');

    // Tab C: Ownership
    const [ownerCompanyId, setOwnerCompanyId] = useState('');
    const [ownerContactId, setOwnerContactId] = useState('');
    const [tenantContactId, setTenantContactId] = useState('');

    // Tab D: Listing Details
    const [isForSale, setIsForSale] = useState(defaultIsForSale);
    const [askingPrice, setAskingPrice] = useState('');
    const [currency, setCurrency] = useState(defaultCurrency);
    const [commissionRate, setCommissionRate] = useState(defaultCommissionRate);
    const [listedAt, setListedAt] = useState('');
    const [listingExpiryDate, setListingExpiryDate] = useState('');
    const [agentUserId, setAgentUserId] = useState('');
    const [saleStatus, setSaleStatus] = useState('active');

    const [isForRent, setIsForRent] = useState(defaultIsForRent || !defaultIsForSale);
    const [monthlyRent, setMonthlyRent] = useState('');
    const [rentalFrequency, setRentalFrequency] = useState<'monthly' | 'quarterly' | 'yearly'>('monthly');
    const [securityDeposit, setSecurityDeposit] = useState('');
    const [serviceChargeAnnual, setServiceChargeAnnual] = useState('');
    const [minimumRentalPeriod, setMinimumRentalPeriod] = useState('');
    const [availableFrom, setAvailableFrom] = useState('');

    const [isForLease, setIsForLease] = useState(false);
    const [leaseAmount, setLeaseAmount] = useState('');
    const [leaseFrequency, setLeaseFrequency] = useState<'monthly' | 'quarterly' | 'yearly'>('yearly');
    const [leaseDurationMonths, setLeaseDurationMonths] = useState('');
    const [leaseStartDate, setLeaseStartDate] = useState('');
    const [leaseEndDate, setLeaseEndDate] = useState('');
    const [renewalOptions, setRenewalOptions] = useState('');

    const isPropertyForSale = (p: PropertyRecord) =>
        Boolean(p.is_for_sale || p.listing_type === 'sale' || p.listing_type === 'both');

    const isPropertyForRent = (p: PropertyRecord) =>
        Boolean(
            p.is_for_rent ||
                p.listing_type === 'lease' ||
                p.listing_type === 'both' ||
                Number(p.monthly_rent ?? 0) > 0,
        );

    const isPropertyForLease = (p: PropertyRecord) =>
        Boolean(
            p.is_for_lease ||
                Number(p.lease_amount ?? 0) > 0 ||
                (p.current_agreement ?? p.currentAgreement)?.rental_type === 'lease' ||
                (!p.is_for_rent && (p.listing_type === 'lease' || p.listing_type === 'both')),
        );

    const isPropertyOccupied = (p: PropertyRecord) =>
        Boolean(
            p.status === 'leased' ||
                p.tenant_contact_id ||
                p.tenant_contact ||
                p.current_agreement ||
                p.currentAgreement,
        );

    const getOccupancyDetails = (p: PropertyRecord) => {
        const agreement = p.current_agreement ?? p.currentAgreement ?? null;
        const tenant = p.tenant_contact ?? agreement?.tenant_contact ?? null;
        const tenantCompany = agreement?.tenant_company ?? null;
        const startDate = fmtDateShort(agreement?.start_date ?? p.lease_start_date ?? p.rented_at);
        const endDate = fmtDateShort(agreement?.end_date ?? p.lease_end_date);
        const renewalDate = fmtDateShort(agreement?.next_renewal_date ?? p.next_renewal_date);
        const daysRemaining =
            typeof p.days_remaining === 'number'
                ? p.days_remaining
                : typeof p.days_until_expiry === 'number'
                  ? p.days_until_expiry
                  : typeof agreement?.days_remaining === 'number'
                    ? agreement.days_remaining
                    : computeDaysRemaining(endDate);

        return {
            agreement,
            tenant,
            tenantCompany,
            startDate,
            endDate,
            renewalDate,
            daysRemaining,
        };
    };

    const syncUrlParams = (overrides: Record<string, string | undefined> = {}) => {
        const nextTab = overrides.tab ?? activeTab;
        const nextSearch = overrides.search ?? search;
        const nextStatus = overrides.status ?? statusFilter;
        const nextType = overrides.property_type ?? typeFilter;
        const nextListing = overrides.listing_type ?? listingFilter;
        const nextOwner = overrides.owner ?? ownerFilter;
        const nextTenant = overrides.tenant_contact_id ?? tenantFilter;
        const nextSort = overrides.sort ?? sortBy;

        const query: Record<string, string> = {};
        if (nextTab && nextTab !== 'all') {
            query.tab = nextTab;
            query.section = nextTab;
        }
        if (nextSearch.trim()) query.search = nextSearch.trim();
        if (nextStatus) query.status = nextStatus;
        if (nextType) query.property_type = nextType;
        if (nextListing) query.listing_type = nextListing;
        if (nextOwner.startsWith('company:')) {
            query.owner_company_id = nextOwner.replace('company:', '');
        } else if (nextOwner.startsWith('contact:')) {
            query.owner_contact_id = nextOwner.replace('contact:', '');
        }
        if (nextTenant) query.tenant_contact_id = nextTenant;
        if (nextSort && nextSort !== 'newest') query.sort = nextSort;

        router.get('/properties', query, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const handleTabSelect = (tab: PropertySectionTab) => {
        setActiveTab(tab);
        setSelectedIds([]);
        // If switching to/from archived, or switching tabs, sync with backend URL params
        syncUrlParams({ tab });
    };

    const tabCounts = useMemo(() => {
        const nonArchived = properties.filter((p) => !p.archived_at);
        const archivedList = properties.filter((p) => Boolean(p.archived_at));
        return {
            all: nonArchived.length || kpis.total || 0,
            for_sale: nonArchived.filter(isPropertyForSale).length || kpis.forSale || 0,
            for_rent: nonArchived.filter(isPropertyForRent).length || kpis.forRent || 0,
            for_lease: nonArchived.filter(isPropertyForLease).length || kpis.forLease || 0,
            occupied: nonArchived.filter(isPropertyOccupied).length || kpis.leased || 0,
            available: nonArchived.filter((p) => p.status === 'available').length || kpis.available || 0,
            sold:
                nonArchived.filter((p) => p.status === 'sold' || p.sale_status === 'sold').length ||
                kpis.sold ||
                0,
            archived: archivedList.length || kpis.archived || 0,
        };
    }, [properties, kpis]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();

        const list = properties.filter((p) => {
            const isArchived = Boolean(p.archived_at);

            if (activeTab === 'archived') {
                // When in archived tab, show archived items (or if backend already scoped the query)
                if (!isArchived && properties.some((item) => Boolean(item.archived_at))) {
                    return false;
                }
            } else {
                if (isArchived) return false;
            }

            if (activeTab === 'for_sale' && !isPropertyForSale(p)) return false;
            if (activeTab === 'for_rent' && !isPropertyForRent(p)) return false;
            if (activeTab === 'for_lease' && !isPropertyForLease(p)) return false;
            if (activeTab === 'occupied' && !isPropertyOccupied(p)) return false;
            if (activeTab === 'available' && p.status !== 'available') return false;
            if (activeTab === 'sold' && p.status !== 'sold' && p.sale_status !== 'sold') return false;

            if (statusFilter && p.status !== statusFilter) return false;
            if (typeFilter && p.property_type !== typeFilter) return false;

            if (listingFilter) {
                if (listingFilter === 'for_sale' && !isPropertyForSale(p)) return false;
                else if (listingFilter === 'for_rent' && !isPropertyForRent(p)) return false;
                else if (listingFilter === 'for_lease' && !isPropertyForLease(p)) return false;
                else if (
                    !['for_sale', 'for_rent', 'for_lease'].includes(listingFilter) &&
                    p.listing_type !== listingFilter
                ) {
                    return false;
                }
            }

            if (ownerFilter) {
                if (ownerFilter.startsWith('company:')) {
                    const cid = Number(ownerFilter.replace('company:', ''));
                    const matchPrimary = p.owner_company_id === cid;
                    const matchOwners = p.owners?.some((o) => o.company_id === cid) ?? false;
                    if (!matchPrimary && !matchOwners) return false;
                } else if (ownerFilter.startsWith('contact:')) {
                    const pid = Number(ownerFilter.replace('contact:', ''));
                    const matchPrimary = p.owner_contact_id === pid;
                    const matchOwners = p.owners?.some((o) => o.contact_id === pid) ?? false;
                    if (!matchPrimary && !matchOwners) return false;
                }
            }

            if (tenantFilter) {
                const tid = Number(tenantFilter);
                const occ = getOccupancyDetails(p);
                const matchTenant =
                    p.tenant_contact_id === tid ||
                    occ.tenant?.id === tid ||
                    occ.agreement?.tenant_contact_id === tid;
                if (!matchTenant) return false;
            }

            if (q) {
                const occ = getOccupancyDetails(p);
                const ownerNames = (p.owners ?? [])
                    .map((o) => `${o.company?.name ?? ''} ${o.contact?.name ?? ''}`)
                    .join(' ');
                const hit = [
                    p.code,
                    p.name,
                    p.building_name ?? '',
                    p.address ?? '',
                    p.street ?? '',
                    p.area_community ?? '',
                    p.city ?? '',
                    p.state ?? '',
                    p.country ?? '',
                    p.unit_number ?? '',
                    p.permit_number ?? '',
                    p.owner_company?.name ?? '',
                    p.owner_contact?.name ?? '',
                    p.tenant_contact?.name ?? '',
                    occ.tenant?.name ?? '',
                    p.buyer_contact?.name ?? '',
                    ownerNames,
                ]
                    .join(' ')
                    .toLowerCase()
                    .includes(q);
                if (!hit) return false;
            }

            return true;
        });

        return [...list].sort((a, b) => {
            if (sortBy === 'price_desc' || sortBy === 'price_asc') {
                const valA = Number(a.asking_price || a.monthly_rent || a.lease_amount || 0);
                const valB = Number(b.asking_price || b.monthly_rent || b.lease_amount || 0);
                return sortBy === 'price_desc' ? valB - valA : valA - valB;
            }
            if (sortBy === 'code_asc') {
                return (a.code || '').localeCompare(b.code || '');
            }
            if (sortBy === 'expiry_asc') {
                const daysA = getOccupancyDetails(a).daysRemaining ?? 999999;
                const daysB = getOccupancyDetails(b).daysRemaining ?? 999999;
                return daysA - daysB;
            }
            return b.id - a.id;
        });
    }, [
        properties,
        activeTab,
        search,
        statusFilter,
        typeFilter,
        listingFilter,
        ownerFilter,
        tenantFilter,
        sortBy,
    ]);

    const openCreateModal = () => {
        setEditingProperty(null);
        setModalTab('basic');
        setName('');
        setCode('');
        setPropertyType('residential');
        setStatus('available');
        setPropertyCondition('ready');
        setFurnishedStatus('');
        setBedrooms('');
        setBathrooms('');
        setAreaSqft('');
        setFloorNumber('');
        setBuildingName('');
        setUnitNumber('');
        setParkingSpaces('');
        setYearBuilt('');
        setPermitNumber('');
        setPhotoFile(null);
        setNotes('');

        setCountry('');
        setStateRegion('');
        setCity('');
        setAreaCommunity('');
        setStreet('');
        setAddress('');
        setPostalCode('');
        setGoogleMapsUrl('');

        setOwnerCompanyId('');
        setOwnerContactId('');
        setTenantContactId('');

        setIsForSale(defaultIsForSale);
        setAskingPrice('');
        setCurrency(defaultCurrency);
        setCommissionRate(defaultCommissionRate);
        setListedAt('');
        setListingExpiryDate('');
        setAgentUserId('');
        setSaleStatus('active');

        setIsForRent(defaultIsForRent || !defaultIsForSale);
        setMonthlyRent('');
        setRentalFrequency('monthly');
        setSecurityDeposit('');
        setServiceChargeAnnual('');
        setMinimumRentalPeriod('');
        setAvailableFrom('');

        setIsForLease(false);
        setLeaseAmount('');
        setLeaseFrequency('yearly');
        setLeaseDurationMonths('');
        setLeaseStartDate('');
        setLeaseEndDate('');
        setRenewalOptions('');

        setModalOpen(true);
    };

    const openEditModal = (p: PropertyRecord) => {
        setEditingProperty(p);
        setModalTab('basic');
        setName(p.name ?? '');
        setCode(p.code ?? '');
        setPropertyType(p.property_type ?? 'residential');
        setStatus(p.status ?? 'available');
        setPropertyCondition(p.property_condition ?? 'ready');
        setFurnishedStatus(p.furnished_status ?? '');
        setBedrooms(p.bedrooms !== null && p.bedrooms !== undefined ? String(p.bedrooms) : '');
        setBathrooms(p.bathrooms !== null && p.bathrooms !== undefined ? String(p.bathrooms) : '');
        setAreaSqft(p.area_sqft !== null && p.area_sqft !== undefined ? String(p.area_sqft) : '');
        setFloorNumber(
            p.floor_number !== null && p.floor_number !== undefined ? String(p.floor_number) : '',
        );
        setBuildingName(p.building_name ?? '');
        setUnitNumber(p.unit_number ?? '');
        setParkingSpaces(
            p.parking_spaces !== null && p.parking_spaces !== undefined
                ? String(p.parking_spaces)
                : '',
        );
        setYearBuilt(p.year_built !== null && p.year_built !== undefined ? String(p.year_built) : '');
        setPermitNumber(p.permit_number ?? '');
        setPhotoFile(null);
        setNotes(p.notes ?? '');

        setCountry(p.country ?? '');
        setStateRegion(p.state ?? '');
        setCity(p.city ?? '');
        setAreaCommunity(p.area_community ?? '');
        setStreet(p.street ?? '');
        setAddress(p.address ?? '');
        setPostalCode(p.postal_code ?? '');
        setGoogleMapsUrl(p.google_maps_url ?? '');

        setOwnerCompanyId(p.owner_company_id ? String(p.owner_company_id) : '');
        setOwnerContactId(p.owner_contact_id ? String(p.owner_contact_id) : '');
        setTenantContactId(p.tenant_contact_id ? String(p.tenant_contact_id) : '');

        const saleFlag = isPropertyForSale(p);
        const rentFlag = isPropertyForRent(p);
        const leaseFlag = Boolean(p.is_for_lease || Number(p.lease_amount ?? 0) > 0);

        setIsForSale(saleFlag);
        setAskingPrice(
            p.asking_price !== null && p.asking_price !== undefined ? String(p.asking_price) : '',
        );
        setCurrency(p.currency || defaultCurrency);
        setCommissionRate(
            p.commission_rate !== null && p.commission_rate !== undefined
                ? String(p.commission_rate)
                : defaultCommissionRate,
        );
        setListedAt(fmtDateShort(p.listed_at) ?? '');
        setListingExpiryDate(fmtDateShort(p.listing_expiry_date) ?? '');
        setAgentUserId(p.agent_user_id ? String(p.agent_user_id) : '');
        setSaleStatus(p.sale_status || 'active');

        setIsForRent(rentFlag);
        setMonthlyRent(
            p.monthly_rent !== null && p.monthly_rent !== undefined ? String(p.monthly_rent) : '',
        );
        setRentalFrequency(
            (p.rental_frequency as 'monthly' | 'quarterly' | 'yearly') || 'monthly',
        );
        setSecurityDeposit(
            p.security_deposit !== null && p.security_deposit !== undefined
                ? String(p.security_deposit)
                : '',
        );
        setServiceChargeAnnual(
            p.service_charge_annual !== null && p.service_charge_annual !== undefined
                ? String(p.service_charge_annual)
                : '',
        );
        setMinimumRentalPeriod(
            p.minimum_rental_period !== null && p.minimum_rental_period !== undefined
                ? String(p.minimum_rental_period)
                : '',
        );
        setAvailableFrom(fmtDateShort(p.available_from) ?? '');

        setIsForLease(leaseFlag);
        setLeaseAmount(
            p.lease_amount !== null && p.lease_amount !== undefined ? String(p.lease_amount) : '',
        );
        setLeaseFrequency((p.lease_frequency as 'monthly' | 'quarterly' | 'yearly') || 'yearly');
        setLeaseDurationMonths(
            p.lease_duration_months !== null && p.lease_duration_months !== undefined
                ? String(p.lease_duration_months)
                : '',
        );
        setLeaseStartDate(fmtDateShort(p.lease_start_date) ?? '');
        setLeaseEndDate(fmtDateShort(p.lease_end_date) ?? '');
        setRenewalOptions(p.renewal_options ?? '');

        setModalOpen(true);
    };

    const handleSaveProperty = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);

        const hasRentOrLease = isForRent || isForLease;
        const derivedListing: BaseProperty['listing_type'] =
            isForSale && hasRentOrLease ? 'both' : isForSale ? 'sale' : 'lease';

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const payload: Record<string, any> = {
            name,
            code: code.trim() || null,
            property_type: propertyType,
            listing_type: derivedListing,
            is_for_sale: isForSale,
            is_for_rent: isForRent,
            is_for_lease: isForLease,
            sale_status: isForSale ? saleStatus : 'not_listed',
            status,
            property_condition: propertyCondition || null,
            furnished_status: furnishedStatus || null,
            bedrooms: bedrooms !== '' ? Number(bedrooms) : null,
            bathrooms: bathrooms !== '' ? Number(bathrooms) : null,
            area_sqft: areaSqft !== '' ? Number(areaSqft) : null,
            floor_number: floorNumber.trim() || null,
            building_name: buildingName.trim() || null,
            unit_number: unitNumber.trim() || null,
            parking_spaces: parkingSpaces !== '' ? Number(parkingSpaces) : null,
            year_built: yearBuilt !== '' ? Number(yearBuilt) : null,
            permit_number: permitNumber.trim() || null,
            notes: notes.trim() || null,

            country: country.trim() || null,
            state: stateRegion.trim() || null,
            city: city.trim() || null,
            area_community: areaCommunity.trim() || null,
            street: street.trim() || null,
            address: address.trim() || null,
            postal_code: postalCode.trim() || null,
            google_maps_url: googleMapsUrl.trim() || null,

            owner_company_id: ownerCompanyId ? Number(ownerCompanyId) : null,
            owner_contact_id: ownerContactId ? Number(ownerContactId) : null,
            tenant_contact_id: tenantContactId ? Number(tenantContactId) : null,
            agent_user_id: agentUserId ? Number(agentUserId) : null,

            currency: currency || defaultCurrency,
            asking_price: isForSale && askingPrice !== '' ? Number(askingPrice) : null,
            commission_rate: isForSale && commissionRate !== '' ? Number(commissionRate) : null,
            listed_at: isForSale && listedAt ? listedAt : null,
            listing_expiry_date: isForSale && listingExpiryDate ? listingExpiryDate : null,

            monthly_rent:
                (isForRent || isForLease) && monthlyRent !== ''
                    ? Number(monthlyRent)
                    : isForLease && leaseAmount !== ''
                      ? Number(leaseAmount)
                      : null,
            rental_frequency: isForRent ? rentalFrequency : isForLease ? leaseFrequency : 'monthly',
            security_deposit:
                (isForRent || isForLease) && securityDeposit !== ''
                    ? Number(securityDeposit)
                    : null,
            service_charge_annual:
                serviceChargeAnnual !== '' ? Number(serviceChargeAnnual) : null,
            minimum_rental_period: minimumRentalPeriod.trim() || null,
            available_from: availableFrom || null,

            lease_amount: isForLease && leaseAmount !== '' ? Number(leaseAmount) : null,
            lease_frequency: isForLease ? leaseFrequency : null,
            lease_duration_months:
                isForLease && leaseDurationMonths !== '' ? Number(leaseDurationMonths) : null,
            lease_start_date: leaseStartDate || null,
            lease_end_date: leaseEndDate || null,
            renewal_options: isForLease && renewalOptions.trim() ? renewalOptions.trim() : null,
        };

        if (photoFile) {
            payload.photo = photoFile;
        }

        if (editingProperty) {
            if (photoFile) {
                router.post(
                    `/properties/${editingProperty.id}`,
                    {
                        ...payload,
                        _method: 'PUT',
                    },
                    {
                        preserveScroll: true,
                        forceFormData: true,
                        onSuccess: () => {
                            setModalOpen(false);
                            setEditingProperty(null);
                        },
                        onFinish: () => setSubmitting(false),
                    },
                );
            } else {
                router.put(`/properties/${editingProperty.id}`, payload, {
                    preserveScroll: true,
                    onSuccess: () => {
                        setModalOpen(false);
                        setEditingProperty(null);
                    },
                    onFinish: () => setSubmitting(false),
                });
            }
        } else {
            router.post('/properties', payload, {
                preserveScroll: true,
                forceFormData: Boolean(photoFile),
                onSuccess: () => {
                    setModalOpen(false);
                },
                onFinish: () => setSubmitting(false),
            });
        }
    };

    const handleArchiveProperty = (p: PropertyRecord) => {
        router.post(
            `/properties/${p.id}/archive`,
            {},
            {
                preserveScroll: true,
            },
        );
    };

    const toggleSelectAll = () => {
        if (selectedIds.length === filtered.length && filtered.length > 0) {
            setSelectedIds([]);
        } else {
            setSelectedIds(filtered.map((p) => p.id));
        }
    };

    const toggleSelectOne = (id: number) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
        );
    };

    const handleBulkStatusApply = () => {
        if (!bulkStatusTarget || selectedIds.length === 0) return;
        const selectedProps = properties.filter((p) => selectedIds.includes(p.id));
        selectedProps.forEach((p, idx) => {
            router.put(
                `/properties/${p.id}`,
                {
                    name: p.name,
                    property_type: p.property_type,
                    listing_type: p.listing_type,
                    status: bulkStatusTarget,
                },
                {
                    preserveScroll: true,
                    onSuccess: () => {
                        if (idx === selectedProps.length - 1) {
                            setSelectedIds([]);
                            setBulkStatusTarget('');
                        }
                    },
                },
            );
        });
    };

    const handleBulkArchive = () => {
        if (selectedIds.length === 0) return;
        selectedIds.forEach((id, idx) => {
            router.post(
                `/properties/${id}/archive`,
                {},
                {
                    preserveScroll: true,
                    onSuccess: () => {
                        if (idx === selectedIds.length - 1) {
                            setSelectedIds([]);
                        }
                    },
                },
            );
        });
    };

    const handleExportCsv = () => {
        const targetList =
            selectedIds.length > 0
                ? filtered.filter((p) => selectedIds.includes(p.id))
                : filtered;
        if (targetList.length === 0) return;

        const headers = [
            'Code',
            'Property Name',
            'Type',
            'Listing',
            'Status',
            'Address',
            'City',
            'Owner Company',
            'Owner Contact',
            'Current Tenant / Buyer',
            'Lease Start',
            'Lease End',
            'Days Remaining',
            'Sale Price',
            'Rent / Lease',
            'Currency',
            'Deals',
        ];

        const rows = targetList.map((p) => {
            const occ = getOccupancyDetails(p);
            const st = PROPERTY_STATUS_META[p.status]?.label ?? p.status;
            const listingParts: string[] = [];
            if (isPropertyForSale(p)) listingParts.push('For Sale');
            if (isPropertyForRent(p)) listingParts.push('For Rent');
            if (isPropertyForLease(p)) listingParts.push('For Lease');

            return [
                p.code,
                p.name,
                PROPERTY_TYPE_LABELS[p.property_type] ?? p.property_type,
                listingParts.join(' / ') || LISTING_TYPE_LABELS[p.listing_type],
                st,
                [p.unit_number, p.building_name, p.address].filter(Boolean).join(' · '),
                p.city ?? '',
                p.owner_company?.name ?? '',
                p.owner_contact?.name ?? '',
                occ.tenant?.name ?? p.buyer_contact?.name ?? 'Vacant',
                occ.startDate ?? '',
                occ.endDate ?? '',
                occ.daysRemaining !== null ? String(occ.daysRemaining) : '',
                p.asking_price ?? '',
                occ.agreement?.rental_amount ?? p.monthly_rent ?? p.lease_amount ?? '',
                p.currency || defaultCurrency,
                String(p.deals_count ?? 0),
            ];
        });

        const csvContent = [headers, ...rows]
            .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
            .join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `properties-export-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const clearAllFilters = () => {
        setActiveTab('all');
        setSearch('');
        setListingFilter('');
        setStatusFilter('');
        setTypeFilter('');
        setOwnerFilter('');
        setTenantFilter('');
        setSortBy('newest');
        router.get('/properties', {}, { preserveState: true, preserveScroll: true, replace: true });
    };

    const hasActiveFilters =
        activeTab !== 'all' ||
        Boolean(
            search.trim() ||
                listingFilter ||
                statusFilter ||
                typeFilter ||
                ownerFilter ||
                tenantFilter ||
                sortBy !== 'newest',
        );

    const renderDaysRemainingPill = (daysRemaining: number | null) => {
        if (daysRemaining === null || Number.isNaN(daysRemaining)) return null;
        if (daysRemaining < 0) {
            return (
                <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[10.5px] font-semibold text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/20 dark:text-rose-200">
                    Overdue {Math.abs(daysRemaining)}d
                </span>
            );
        }
        if (daysRemaining === 0) {
            return (
                <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[10.5px] font-semibold text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/20 dark:text-rose-200">
                    Expires today
                </span>
            );
        }
        if (daysRemaining <= 30) {
            return (
                <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[10.5px] font-semibold text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/20 dark:text-rose-200">
                    Expiring soon · {daysRemaining}d left
                </span>
            );
        }
        if (daysRemaining <= 60) {
            return (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-200">
                    Expiring soon · {daysRemaining}d left
                </span>
            );
        }
        return (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                {daysRemaining}d left
            </span>
        );
    };

    const renderPriceAndRent = (p: PropertyRecord) => {
        const forSale = isPropertyForSale(p);
        const forRent = isPropertyForRent(p);
        const forLease = isPropertyForLease(p);
        const occ = getOccupancyDetails(p);
        const cur = p.currency || defaultCurrency;

        const activeRentAmount = occ.agreement?.rental_amount ?? p.monthly_rent;
        const activeRentFreq =
            occ.agreement?.payment_frequency ?? p.rental_frequency ?? 'monthly';
        const rentSuffix = FREQUENCY_SUFFIX[activeRentFreq] ?? '/mo';

        const leaseVal = p.lease_amount;
        const leaseFreq = p.lease_frequency ?? 'yearly';
        const leaseSuffix = FREQUENCY_SUFFIX[leaseFreq] ?? '/yr';

        const hasAny =
            (forSale && Number(p.asking_price ?? 0) > 0) ||
            Number(p.sold_price ?? 0) > 0 ||
            Number(activeRentAmount ?? 0) > 0 ||
            (forLease && Number(leaseVal ?? 0) > 0);

        if (!hasAny) {
            return <span className="text-[var(--crm-text-muted)]">—</span>;
        }

        return (
            <div className="space-y-0.5">
                {p.status === 'sold' && Number(p.sold_price ?? 0) > 0 ? (
                    <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                        Sold: {fmtMoney(p.sold_price, cur)}
                    </div>
                ) : forSale && Number(p.asking_price ?? 0) > 0 ? (
                    <div className="font-semibold text-amber-700 dark:text-amber-300">
                        Sale: {fmtMoney(p.asking_price, cur)}
                    </div>
                ) : null}

                {(forRent || Number(activeRentAmount ?? 0) > 0) && Number(activeRentAmount ?? 0) > 0 && (
                    <div className="text-[12px] font-medium text-[var(--crm-text)]">
                        Rent: {fmtMoney(activeRentAmount, cur)}
                        <span className="text-[11px] text-[var(--crm-text-muted)]">{rentSuffix}</span>
                    </div>
                )}

                {forLease &&
                    Number(leaseVal ?? 0) > 0 &&
                    Number(leaseVal) !== Number(activeRentAmount ?? 0) && (
                        <div className="text-[12px] font-medium text-indigo-700 dark:text-indigo-300">
                            Lease: {fmtMoney(leaseVal, cur)}
                            <span className="text-[11px] opacity-80">{leaseSuffix}</span>
                        </div>
                    )}
            </div>
        );
    };

    const sectionTabs: Array<{ key: PropertySectionTab; label: string; count: number }> = [
        { key: 'all', label: 'All Properties', count: tabCounts.all },
        ...(enableForSale ? [{ key: 'for_sale' as const, label: 'For Sale', count: tabCounts.for_sale }] : []),
        ...(enableForRent ? [{ key: 'for_rent' as const, label: 'For Rent', count: tabCounts.for_rent }] : []),
        ...(enableForLease ? [{ key: 'for_lease' as const, label: 'For Lease', count: tabCounts.for_lease }] : []),
        { key: 'occupied', label: 'Currently Occupied', count: tabCounts.occupied },
        { key: 'available', label: 'Available Properties', count: tabCounts.available },
        { key: 'sold', label: 'Sold Properties', count: tabCounts.sold },
        { key: 'archived', label: 'Archived Properties', count: tabCounts.archived },
    ];

    const inputCls =
        'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

    const MODAL_TABS: Array<{ key: ModalTabKey; step: string; label: string }> = [
        { key: 'basic', step: 'A', label: 'Basic Info & Specs' },
        { key: 'location', step: 'B', label: 'Location' },
        { key: 'ownership', step: 'C', label: 'Ownership' },
        { key: 'listing', step: 'D', label: 'Listing Details' },
    ];

    return (
        <AppLayout
            title="Properties"
            subtitle="Manage real estate units, For Sale listings, landlord companies, tenants, viewings, and property deals."
            headerActions={
                <div className="flex items-center gap-2">
                    {enablePhotoGallery && (
                        <div className="inline-flex rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5">
                            <button
                                type="button"
                                onClick={() => setViewMode('list')}
                                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[12px] font-medium transition ${
                                    viewMode === 'list'
                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                        : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                }`}
                            >
                                <List className="h-3.5 w-3.5" />
                                List
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode('grid')}
                                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[12px] font-medium transition ${
                                    viewMode === 'grid'
                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                        : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                }`}
                            >
                                <LayoutGrid className="h-3.5 w-3.5" />
                                Gallery
                            </button>
                        </div>
                    )}
                    {canMutate && (
                        <button
                            type="button"
                            onClick={openCreateModal}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            New Property
                        </button>
                    )}
                </div>
            }
        >
            <Head title="Properties" />

            <div className="space-y-4">
                {/* Lease Expiry Alert Banner */}
                {(enableForRent || enableForLease) && leaseExpiryAlerts.length > 0 && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50/90 px-4 py-3 dark:border-amber-500/40 dark:bg-amber-500/10">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-[13px] font-semibold text-amber-900 dark:text-amber-200">
                                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                                Lease &amp; Rental Expiry Alerts ({leaseExpiryAlerts.length}{' '}
                                {leaseExpiryAlerts.length === 1 ? 'property' : 'properties'} expiring soon or overdue)
                            </div>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                            {leaseExpiryAlerts.slice(0, 6).map((alert) => (
                                <Link
                                    key={alert.id}
                                    href={`/properties/${alert.id}`}
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] font-medium transition hover:opacity-90 ${
                                        alert.is_overdue
                                            ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/20 dark:text-rose-200'
                                            : 'border-amber-300 bg-white/80 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200'
                                    }`}
                                >
                                    <span className="font-mono text-[11px] font-bold">
                                        {alert.code}
                                    </span>
                                    <span>{alert.name}</span>
                                    {alert.tenant_name && (
                                        <span className="text-[11px] opacity-80">
                                            ({alert.tenant_name})
                                        </span>
                                    )}
                                    <span className="opacity-75">·</span>
                                    <span className="font-semibold">
                                        {alert.is_overdue
                                            ? `Overdue ${Math.abs(alert.days_remaining)}d`
                                            : alert.days_remaining === 0
                                              ? 'Expires today'
                                              : `${alert.days_remaining}d left`}
                                    </span>
                                </Link>
                            ))}
                        </div>
                    </div>
                )}

                {/* 6 Dynamic Summary KPI Cards (matching screenshot layout) */}
                <div className="grid grid-cols-2 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] sm:grid-cols-3 lg:grid-cols-6 sm:divide-x sm:divide-y-0">
                    <button
                        type="button"
                        onClick={() => handleTabSelect('all')}
                        className="px-4 py-3 text-left transition hover:bg-[var(--crm-surface-muted)]/50"
                    >
                        <div className="flex items-center justify-between text-[12px] text-[var(--crm-text-muted)]">
                            <span>Total Properties</span>
                            <Home className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                        </div>
                        <div className="mt-0.5 text-[18px] font-semibold text-[var(--crm-text)]">
                            {kpis.total}
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() =>
                            handleTabSelect(activeTab === 'for_sale' ? 'all' : 'for_sale')
                        }
                        className="px-4 py-3 text-left transition hover:bg-[var(--crm-surface-muted)]/50"
                    >
                        <div className="flex items-center justify-between text-[12px] text-[var(--crm-text-muted)]">
                            <span>For Sale</span>
                            <Tag className="h-3.5 w-3.5 text-amber-600" />
                        </div>
                        <div className="mt-0.5 text-[18px] font-semibold text-amber-700 dark:text-amber-300">
                            {kpis.forSale ?? 0}
                        </div>
                        <div className="text-[11px] text-[var(--crm-text-muted)]">
                            {fmtMoney(kpis.portfolioValue, defaultCurrency)} volume
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() =>
                            handleTabSelect(activeTab === 'available' ? 'all' : 'available')
                        }
                        className="px-4 py-3 text-left transition hover:bg-[var(--crm-surface-muted)]/50"
                    >
                        <div className="flex items-center justify-between text-[12px] text-[var(--crm-text-muted)]">
                            <span>Available</span>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        </div>
                        <div className="mt-0.5 text-[18px] font-semibold text-emerald-700 dark:text-emerald-300">
                            {kpis.available}
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() =>
                            handleTabSelect(activeTab === 'occupied' ? 'all' : 'occupied')
                        }
                        className="px-4 py-3 text-left transition hover:bg-[var(--crm-surface-muted)]/50"
                    >
                        <div className="flex items-center justify-between text-[12px] text-[var(--crm-text-muted)]">
                            <span>Leased Units</span>
                            <KeyRound className="h-3.5 w-3.5 text-sky-600" />
                        </div>
                        <div className="mt-0.5 text-[18px] font-semibold text-sky-700 dark:text-sky-300">
                            {kpis.leased}
                        </div>
                    </button>

                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between text-[12px] text-[var(--crm-text-muted)]">
                            <span>Monthly Rent Roll</span>
                            <Building2 className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                        </div>
                        <div className="mt-0.5 text-[18px] font-semibold text-[var(--crm-text)]">
                            {fmtMoney(kpis.monthlyRentRoll, defaultCurrency)}
                        </div>
                    </div>

                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between text-[12px] text-[var(--crm-text-muted)]">
                            <span>Maintenance Spend</span>
                            <Wrench className="h-3.5 w-3.5 text-rose-600" />
                        </div>
                        <div className="mt-0.5 text-[18px] font-semibold text-[var(--crm-text)]">
                            {fmtMoney(kpis.maintenanceSpend ?? 0, defaultCurrency)}
                        </div>
                    </div>
                </div>

                {/* Properties Section Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5">
                    {sectionTabs.map((tab) => {
                        const isActive = activeTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => handleTabSelect(tab.key)}
                                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition ${
                                    isActive
                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] shadow-sm'
                                        : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                                }`}
                            >
                                <span>{tab.label}</span>
                                <span
                                    className={`rounded-full px-1.5 py-0.2 text-[10.5px] font-bold ${
                                        isActive
                                            ? 'bg-white/20 text-[var(--crm-primary-fg)]'
                                            : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                    }`}
                                >
                                    {tab.count}
                                </span>
                            </button>
                        );
                    })}
                </div>

                {/* Search, Filters & Sort Bar */}
                <div className="polaris-card space-y-2.5 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="relative min-w-[240px] flex-1">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        syncUrlParams({ search });
                                    }
                                }}
                                placeholder="Search code, name, address, permit #, owner, tenant..."
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-8 pr-8 text-[13.5px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearch('');
                                        syncUrlParams({ search: '' });
                                    }}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>

                        {enableForSale && (
                            <button
                                type="button"
                                onClick={() =>
                                    handleTabSelect(activeTab === 'for_sale' ? 'all' : 'for_sale')
                                }
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-semibold transition ${
                                    activeTab === 'for_sale'
                                        ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                                        : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                }`}
                            >
                                <Tag className="h-3.5 w-3.5" />
                                For Sale Only
                            </button>
                        )}

                        <select
                            value={listingFilter}
                            onChange={(e) => {
                                setListingFilter(e.target.value);
                                syncUrlParams({ listing_type: e.target.value });
                            }}
                            aria-label="Filter by Listing Type"
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] text-[var(--crm-text)]"
                        >
                            <option value="">All Listing Types</option>
                            <option value="for_sale">For Sale</option>
                            <option value="for_rent">For Rent</option>
                            <option value="for_lease">For Lease</option>
                            <option value="both">Sale &amp; Lease</option>
                            <option value="managed">Managed Only</option>
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(e) => {
                                setStatusFilter(e.target.value);
                                syncUrlParams({ status: e.target.value });
                            }}
                            aria-label="Filter by Status"
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] text-[var(--crm-text)]"
                        >
                            <option value="">All Statuses</option>
                            <option value="available">Available</option>
                            <option value="leased">Occupied / Leased</option>
                            <option value="under_offer">Reserved / Under Offer</option>
                            <option value="sold">Sold</option>
                            <option value="maintenance">Maintenance</option>
                        </select>

                        <select
                            value={typeFilter}
                            onChange={(e) => {
                                setTypeFilter(e.target.value);
                                syncUrlParams({ property_type: e.target.value });
                            }}
                            aria-label="Filter by Property Type"
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] text-[var(--crm-text)]"
                        >
                            <option value="">All Property Types</option>
                            {Object.entries(PROPERTY_TYPE_LABELS).map(([k, v]) => (
                                <option key={k} value={k}>
                                    {v}
                                </option>
                            ))}
                        </select>

                        <select
                            value={ownerFilter}
                            onChange={(e) => {
                                setOwnerFilter(e.target.value);
                                syncUrlParams({ owner: e.target.value });
                            }}
                            aria-label="Filter by Owner"
                            className="max-w-[200px] rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] text-[var(--crm-text)]"
                        >
                            <option value="">All Owners (Company/Contact)</option>
                            {companies.length > 0 && (
                                <optgroup label="Owner Companies">
                                    {companies.map((c) => (
                                        <option key={`company:${c.id}`} value={`company:${c.id}`}>
                                            {c.name}
                                        </option>
                                    ))}
                                </optgroup>
                            )}
                            {contacts.length > 0 && (
                                <optgroup label="Owner Contacts">
                                    {contacts.map((c) => (
                                        <option key={`contact:${c.id}`} value={`contact:${c.id}`}>
                                            {c.name}
                                        </option>
                                    ))}
                                </optgroup>
                            )}
                        </select>

                        <select
                            value={tenantFilter}
                            onChange={(e) => {
                                setTenantFilter(e.target.value);
                                syncUrlParams({ tenant_contact_id: e.target.value });
                            }}
                            aria-label="Filter by Tenant"
                            className="max-w-[180px] rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] text-[var(--crm-text)]"
                        >
                            <option value="">All Tenants</option>
                            {contacts.map((c) => (
                                <option key={c.id} value={String(c.id)}>
                                    {c.name}
                                </option>
                            ))}
                        </select>

                        <div className="inline-flex items-center gap-1.5">
                            <ArrowUpDown className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                            <select
                                value={sortBy}
                                onChange={(e) => {
                                    setSortBy(e.target.value);
                                    syncUrlParams({ sort: e.target.value });
                                }}
                                aria-label="Sort Properties"
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] text-[var(--crm-text)]"
                            >
                                <option value="newest">Sort: Newest</option>
                                <option value="price_desc">Price / Rent: High → Low</option>
                                <option value="price_asc">Price / Rent: Low → High</option>
                                <option value="code_asc">Code: A → Z</option>
                                <option value="expiry_asc">Expiry: Soonest First</option>
                            </select>
                        </div>

                        <button
                            type="button"
                            onClick={handleExportCsv}
                            title="Export current view to CSV"
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export
                        </button>

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={clearAllFilters}
                                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                            >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Reset
                            </button>
                        )}
                    </div>

                    {/* Bulk Actions Bar */}
                    {selectedIds.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--crm-accent)]/40 bg-[var(--crm-surface-muted)] px-3 py-2 text-[12.5px]">
                            <div className="flex items-center gap-2 font-semibold text-[var(--crm-text)]">
                                <span>
                                    {selectedIds.length}{' '}
                                    {selectedIds.length === 1 ? 'property' : 'properties'} selected
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setSelectedIds([])}
                                    className="text-[11.5px] font-normal text-[var(--crm-text-muted)] underline hover:text-[var(--crm-text)]"
                                >
                                    Clear selection
                                </button>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                {canMutate && (
                                    <>
                                        <div className="inline-flex items-center gap-1">
                                            <select
                                                value={bulkStatusTarget}
                                                onChange={(e) =>
                                                    setBulkStatusTarget(
                                                        e.target.value as BaseProperty['status'] | '',
                                                    )
                                                }
                                                className="rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[12px] text-[var(--crm-text)]"
                                            >
                                                <option value="">Set status...</option>
                                                <option value="available">Available</option>
                                                <option value="leased">Occupied</option>
                                                <option value="under_offer">Reserved</option>
                                                <option value="maintenance">Maintenance</option>
                                                <option value="sold">Sold</option>
                                            </select>
                                            <button
                                                type="button"
                                                disabled={!bulkStatusTarget}
                                                onClick={handleBulkStatusApply}
                                                className="rounded-md bg-[var(--crm-primary)] px-2.5 py-1 text-[12px] font-semibold text-[var(--crm-primary-fg)] disabled:opacity-50"
                                            >
                                                Apply
                                            </button>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleBulkArchive}
                                            className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Archive className="h-3.5 w-3.5" />
                                            {activeTab === 'archived' ? 'Unarchive' : 'Archive'}
                                        </button>
                                    </>
                                )}
                                <button
                                    type="button"
                                    onClick={handleExportCsv}
                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    Export Selected
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Content: Gallery View or List View Table */}
                {viewMode === 'grid' ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {filtered.length === 0 ? (
                            <div className="polaris-card col-span-full py-12 text-center text-[13.5px] text-[var(--crm-text-muted)]">
                                No properties match your current tab or filters.
                            </div>
                        ) : (
                            filtered.map((p) => {
                                const st = PROPERTY_STATUS_META[p.status] ?? {
                                    label: p.status,
                                    variant: 'neutral' as BadgeVariant,
                                };
                                const forSale = isPropertyForSale(p);
                                const forRent = isPropertyForRent(p);
                                const forLease = isPropertyForLease(p);
                                const occ = getOccupancyDetails(p);

                                return (
                                    <div
                                        key={p.id}
                                        className="polaris-card group flex flex-col overflow-hidden transition hover:border-[var(--crm-accent)]"
                                    >
                                        <div className="relative h-44 bg-[var(--crm-surface-muted)]">
                                            <Link
                                                href={`/properties/${p.id}`}
                                                className="block h-full w-full"
                                            >
                                                {p.photo_url ? (
                                                    <img
                                                        src={p.photo_url}
                                                        alt={p.name}
                                                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                                                    />
                                                ) : (
                                                    <div className="flex h-full w-full items-center justify-center text-[var(--crm-text-muted)]">
                                                        <Home className="h-10 w-10 opacity-40" />
                                                    </div>
                                                )}
                                            </Link>
                                            <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                                                <Badge variant={st.variant} dot>
                                                    {st.badgeLabel ?? st.label}
                                                </Badge>
                                                {forSale && (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10.5px] font-bold text-white shadow-sm">
                                                        <Tag className="h-2.5 w-2.5" />
                                                        For Sale
                                                    </span>
                                                )}
                                                {forRent && (
                                                    <span className="rounded-full bg-sky-600 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm">
                                                        For Rent
                                                    </span>
                                                )}
                                                {forLease && (
                                                    <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm">
                                                        For Lease
                                                    </span>
                                                )}
                                            </div>
                                            {canMutate && (
                                                <button
                                                    type="button"
                                                    onClick={() => openEditModal(p)}
                                                    title="Edit Property"
                                                    className="absolute right-3 top-3 rounded-lg bg-black/55 p-1.5 text-white opacity-0 backdrop-blur-sm transition hover:bg-black/75 group-hover:opacity-100"
                                                >
                                                    <Edit3 className="h-3.5 w-3.5" />
                                                </button>
                                            )}
                                        </div>

                                        <div className="flex flex-1 flex-col justify-between space-y-3 p-4">
                                            <div className="space-y-2">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div>
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                                                                {p.code}
                                                            </span>
                                                            <span className="text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                                                {PROPERTY_TYPE_LABELS[p.property_type]}
                                                            </span>
                                                        </div>
                                                        <Link
                                                            href={`/properties/${p.id}`}
                                                            className="mt-1 block text-[14.5px] font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                        >
                                                            {p.name}
                                                        </Link>
                                                    </div>
                                                </div>

                                                {(p.unit_number ||
                                                    p.building_name ||
                                                    p.address ||
                                                    p.area_community ||
                                                    p.city) && (
                                                    <div className="flex items-center gap-1 text-[12px] text-[var(--crm-text-muted)]">
                                                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                                                        <span className="truncate">
                                                            {[
                                                                p.unit_number,
                                                                p.building_name,
                                                                p.address,
                                                                p.area_community,
                                                                p.city,
                                                            ]
                                                                .filter(Boolean)
                                                                .join(' · ')}
                                                        </span>
                                                    </div>
                                                )}

                                                <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-[var(--crm-text-muted)]">
                                                    {p.bedrooms !== null && p.bedrooms !== undefined && (
                                                        <span className="inline-flex items-center gap-1">
                                                            <BedDouble className="h-3.5 w-3.5" />
                                                            {p.bedrooms} bd
                                                        </span>
                                                    )}
                                                    {p.bathrooms !== null && p.bathrooms !== undefined && (
                                                        <span className="inline-flex items-center gap-1">
                                                            <Bath className="h-3.5 w-3.5" />
                                                            {p.bathrooms} ba
                                                        </span>
                                                    )}
                                                    {p.area_sqft !== null && p.area_sqft !== undefined && (
                                                        <span className="inline-flex items-center gap-1">
                                                            <Maximize2 className="h-3.5 w-3.5" />
                                                            {Number(p.area_sqft).toLocaleString()} sqft
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Owner & Current Tenant/Occupancy summary on Gallery Card */}
                                                <div className="space-y-1 rounded-lg bg-[var(--crm-surface-muted)]/60 px-2.5 py-2 text-[11.5px]">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-[var(--crm-text-muted)]">
                                                            Owner:
                                                        </span>
                                                        {p.owner_company ? (
                                                            <Link
                                                                href={`/companies/${p.owner_company.id}`}
                                                                className="truncate font-medium text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                            >
                                                                {p.owner_company.name}
                                                            </Link>
                                                        ) : p.owner_contact ? (
                                                            <Link
                                                                href={`/contacts/${p.owner_contact.id}`}
                                                                className="truncate font-medium text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                            >
                                                                {p.owner_contact.name}
                                                            </Link>
                                                        ) : (
                                                            <span className="text-[var(--crm-text-muted)]">
                                                                —
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-[var(--crm-text-muted)]">
                                                            Occupancy:
                                                        </span>
                                                        {occ.tenant ? (
                                                            <Link
                                                                href={`/contacts/${occ.tenant.id}`}
                                                                className="inline-flex items-center gap-1 truncate font-medium text-emerald-700 hover:underline dark:text-emerald-300"
                                                            >
                                                                <UserCheck className="h-3 w-3 shrink-0" />
                                                                {occ.tenant.name}
                                                            </Link>
                                                        ) : p.buyer_contact ? (
                                                            <Link
                                                                href={`/contacts/${p.buyer_contact.id}`}
                                                                className="truncate font-medium text-amber-700 hover:underline dark:text-amber-300"
                                                            >
                                                                Buyer: {p.buyer_contact.name}
                                                            </Link>
                                                        ) : (
                                                            <span className="text-[var(--crm-text-muted)]">
                                                                Vacant
                                                            </span>
                                                        )}
                                                    </div>
                                                    {(occ.endDate || occ.daysRemaining !== null) && (
                                                        <div className="flex flex-wrap items-center justify-between gap-1 pt-1">
                                                            {occ.endDate && (
                                                                <span className="text-[10.5px] text-[var(--crm-text-muted)]">
                                                                    Ends {occ.endDate}
                                                                </span>
                                                            )}
                                                            {renderDaysRemainingPill(occ.daysRemaining)}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between border-t border-[var(--crm-border)] pt-2.5 text-[13px]">
                                                <div>{renderPriceAndRent(p)}</div>
                                                <span className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                    {p.deals_count ?? 0} deals
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                ) : (
                    <div className="polaris-card overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[13px]">
                                <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    <tr>
                                        <th className="w-9 px-3 py-3">
                                            <input
                                                type="checkbox"
                                                aria-label="Select all properties"
                                                checked={
                                                    filtered.length > 0 &&
                                                    selectedIds.length === filtered.length
                                                }
                                                onChange={toggleSelectAll}
                                                className="h-3.5 w-3.5 rounded accent-[var(--crm-primary)]"
                                            />
                                        </th>
                                        <th className="px-4 py-3">Property</th>
                                        <th className="px-4 py-3">Listing / Type</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3">Owner (Company / Contact)</th>
                                        <th className="px-4 py-3">Tenant / Buyer</th>
                                        <th className="px-4 py-3">Sale Price / Rent</th>
                                        <th className="px-4 py-3 text-right">Deals</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {filtered.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={8}
                                                className="px-4 py-10 text-center text-[var(--crm-text-muted)]"
                                            >
                                                No properties match your filters.
                                            </td>
                                        </tr>
                                    ) : (
                                        filtered.map((p) => {
                                            const st = PROPERTY_STATUS_META[p.status] ?? {
                                                label: p.status,
                                                variant: 'neutral' as BadgeVariant,
                                            };
                                            const forSale = isPropertyForSale(p);
                                            const forRent = isPropertyForRent(p);
                                            const forLease = isPropertyForLease(p);
                                            const occ = getOccupancyDetails(p);
                                            const isSelected = selectedIds.includes(p.id);

                                            return (
                                                <tr
                                                    key={p.id}
                                                    className={`transition hover:bg-[var(--crm-surface-muted)]/40 ${
                                                        isSelected
                                                            ? 'bg-[var(--crm-surface-muted)]/60'
                                                            : ''
                                                    }`}
                                                >
                                                    <td className="px-3 py-3 align-top">
                                                        <input
                                                            type="checkbox"
                                                            aria-label={`Select ${p.code}`}
                                                            checked={isSelected}
                                                            onChange={() => toggleSelectOne(p.id)}
                                                            className="mt-2 h-3.5 w-3.5 rounded accent-[var(--crm-primary)]"
                                                        />
                                                    </td>

                                                    {/* PROPERTY */}
                                                    <td className="px-4 py-3">
                                                        <div className="flex items-center gap-3">
                                                            {p.photo_url ? (
                                                                <img
                                                                    src={p.photo_url}
                                                                    alt={p.name}
                                                                    className="h-10 w-12 shrink-0 rounded-lg border border-[var(--crm-border)] object-cover"
                                                                />
                                                            ) : (
                                                                <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]">
                                                                    <Home className="h-4 w-4" />
                                                                </div>
                                                            )}
                                                            <div>
                                                                <Link
                                                                    href={`/properties/${p.id}`}
                                                                    className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                                >
                                                                    <span className="mr-1.5 inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[11.5px] font-bold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                                                                        {p.code}
                                                                    </span>
                                                                    {p.name}
                                                                </Link>
                                                                {(p.unit_number ||
                                                                    p.building_name ||
                                                                    p.address ||
                                                                    p.area_community ||
                                                                    p.city) && (
                                                                    <div className="mt-0.5 flex items-center gap-1 text-[11.5px] text-[var(--crm-text-muted)]">
                                                                        <MapPin className="h-3 w-3 shrink-0" />
                                                                        <span>
                                                                            {[
                                                                                p.unit_number,
                                                                                p.building_name,
                                                                                p.address,
                                                                                p.area_community,
                                                                                p.city,
                                                                            ]
                                                                                .filter(Boolean)
                                                                                .join(' · ')}
                                                                        </span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>

                                                    {/* LISTING / TYPE */}
                                                    <td className="px-4 py-3">
                                                        <div className="flex flex-wrap items-center gap-1">
                                                            {forSale && (
                                                                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                                                                    <Tag className="h-2.5 w-2.5" />
                                                                    For Sale
                                                                </span>
                                                            )}
                                                            {forRent && (
                                                                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10.5px] font-semibold text-sky-800 dark:bg-sky-500/20 dark:text-sky-300">
                                                                    For Rent
                                                                </span>
                                                            )}
                                                            {forLease && (
                                                                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10.5px] font-semibold text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-300">
                                                                    For Lease
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="mt-0.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                            {PROPERTY_TYPE_LABELS[p.property_type]}
                                                        </div>
                                                    </td>

                                                    {/* STATUS */}
                                                    <td className="px-4 py-3">
                                                        <div className="flex flex-col items-start gap-1">
                                                            <Badge variant={st.variant} dot>
                                                                {st.badgeLabel ?? st.label}
                                                            </Badge>
                                                            {p.archived_at && (
                                                                <Badge variant="neutral">
                                                                    Archived
                                                                </Badge>
                                                            )}
                                                        </div>
                                                    </td>

                                                    {/* OWNER (COMPANY / CONTACT) */}
                                                    <td className="px-4 py-3">
                                                        {p.owner_company && (
                                                            <Link
                                                                href={`/companies/${p.owner_company.id}`}
                                                                className="block font-medium text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                            >
                                                                {p.owner_company.name}
                                                            </Link>
                                                        )}
                                                        {p.owner_contact && (
                                                            <Link
                                                                href={`/contacts/${p.owner_contact.id}`}
                                                                className="block text-[11.5px] text-[var(--crm-text-muted)] hover:text-[var(--crm-accent)]"
                                                            >
                                                                {p.owner_contact.name}
                                                            </Link>
                                                        )}
                                                        {!p.owner_company &&
                                                            !p.owner_contact &&
                                                            p.owners &&
                                                            p.owners.length > 0 && (
                                                                <div>
                                                                    {p.owners[0].company && (
                                                                        <Link
                                                                            href={`/companies/${p.owners[0].company.id}`}
                                                                            className="block font-medium text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                                        >
                                                                            {p.owners[0].company.name}
                                                                        </Link>
                                                                    )}
                                                                    {p.owners[0].contact && (
                                                                        <Link
                                                                            href={`/contacts/${p.owners[0].contact.id}`}
                                                                            className="block text-[11.5px] text-[var(--crm-text-muted)] hover:text-[var(--crm-accent)]"
                                                                        >
                                                                            {p.owners[0].contact.name}
                                                                        </Link>
                                                                    )}
                                                                </div>
                                                            )}
                                                        {!p.owner_company &&
                                                            !p.owner_contact &&
                                                            (!p.owners || p.owners.length === 0) && (
                                                                <span className="text-[var(--crm-text-muted)]">
                                                                    —
                                                                </span>
                                                            )}
                                                    </td>

                                                    {/* TENANT / BUYER */}
                                                    <td className="px-4 py-3">
                                                        {occ.tenant ? (
                                                            <div className="space-y-1">
                                                                <Link
                                                                    href={`/contacts/${occ.tenant.id}`}
                                                                    className="inline-flex items-center gap-1 font-medium text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                                >
                                                                    <UserCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                                                    {occ.tenant.name}
                                                                </Link>
                                                                {(occ.startDate || occ.endDate) && (
                                                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                                        {occ.startDate ?? '—'} →{' '}
                                                                        {occ.endDate ?? '—'}
                                                                    </div>
                                                                )}
                                                                <div className="flex flex-wrap items-center gap-1.5">
                                                                    {occ.renewalDate && (
                                                                        <span className="text-[10.5px] text-[var(--crm-text-muted)]">
                                                                            Renew: {occ.renewalDate}
                                                                        </span>
                                                                    )}
                                                                    {renderDaysRemainingPill(
                                                                        occ.daysRemaining,
                                                                    )}
                                                                </div>
                                                            </div>
                                                        ) : p.buyer_contact ? (
                                                            <div className="space-y-0.5">
                                                                <Link
                                                                    href={`/contacts/${p.buyer_contact.id}`}
                                                                    className="inline-flex items-center gap-1 font-medium text-amber-700 hover:underline dark:text-amber-300"
                                                                >
                                                                    Buyer: {p.buyer_contact.name}
                                                                </Link>
                                                                {p.sold_at && (
                                                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                                        Sold {fmtDateShort(p.sold_at)}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <span className="text-[var(--crm-text-muted)]">
                                                                Vacant
                                                            </span>
                                                        )}
                                                    </td>

                                                    {/* SALE PRICE / RENT */}
                                                    <td className="px-4 py-3 tabular-nums">
                                                        {renderPriceAndRent(p)}
                                                    </td>

                                                    {/* DEALS & ROW ACTIONS */}
                                                    <td className="px-4 py-3 text-right">
                                                        <div className="inline-flex items-center justify-end gap-2">
                                                            <span className="font-mono text-[12.5px] text-[var(--crm-text-muted)]">
                                                                {p.deals_count ?? 0}
                                                            </span>
                                                            {canMutate && (
                                                                <div className="inline-flex items-center gap-1">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditModal(p)}
                                                                        title="Edit Property"
                                                                        className="rounded-md p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                    >
                                                                        <Edit3 className="h-3.5 w-3.5" />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            handleArchiveProperty(p)
                                                                        }
                                                                        title={
                                                                            p.archived_at
                                                                                ? 'Unarchive Property'
                                                                                : 'Archive Property'
                                                                        }
                                                                        className="rounded-md p-1 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                    >
                                                                        <Archive className="h-3.5 w-3.5" />
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* Multi-Tab New / Edit Property Modal */}
            <Modal
                open={modalOpen}
                onClose={() => {
                    setModalOpen(false);
                    setEditingProperty(null);
                }}
                title={editingProperty ? `Edit Property · ${editingProperty.code}` : 'New Property'}
                subtitle="Configure basic specs, location, CRM ownership links, and Sale / Rent / Lease listing terms."
                maxWidth="2xl"
            >
                <form onSubmit={handleSaveProperty} className="space-y-4">
                    {/* Modal Section Tabs */}
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-1.5 sm:grid-cols-4">
                        {MODAL_TABS.map((t) => {
                            const active = modalTab === t.key;
                            return (
                                <button
                                    key={t.key}
                                    type="button"
                                    onClick={() => setModalTab(t.key)}
                                    className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[12px] font-semibold transition ${
                                        active
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] shadow-sm'
                                            : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    <span
                                        className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                                            active
                                                ? 'bg-white/20 text-[var(--crm-primary-fg)]'
                                                : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)]'
                                        }`}
                                    >
                                        {t.step}
                                    </span>
                                    <span className="truncate">{t.label}</span>
                                </button>
                            );
                        })}
                    </div>

                    {/* TAB A: Basic Info & Specs */}
                    {modalTab === 'basic' && (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div className="sm:col-span-2">
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Property Name / Title *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="e.g. Marina Gate Tower 1 · Unit 1402"
                                    className={inputCls}
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Property Code
                                </label>
                                <input
                                    type="text"
                                    value={code}
                                    onChange={(e) => setCode(e.target.value)}
                                    placeholder="Auto-generated if blank"
                                    className={inputCls}
                                />
                            </div>

                            <div>
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Property Type
                                </label>
                                <select
                                    value={propertyType}
                                    onChange={(e) =>
                                        setPropertyType(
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

                            <div>
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Current Status
                                </label>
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
                                    <option value="maintenance">Maintenance</option>
                                </select>
                            </div>

                            <div>
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Condition
                                </label>
                                <select
                                    value={propertyCondition}
                                    onChange={(e) => setPropertyCondition(e.target.value)}
                                    className={inputCls}
                                >
                                    {Object.entries(PROPERTY_CONDITION_LABELS).map(([k, v]) => (
                                        <option key={k} value={k}>
                                            {v}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Furnished Status
                                </label>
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
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Building Name
                                </label>
                                <input
                                    type="text"
                                    value={buildingName}
                                    onChange={(e) => setBuildingName(e.target.value)}
                                    placeholder="e.g. Marina Gate Tower 1"
                                    className={inputCls}
                                />
                            </div>

                            <div>
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Floor # / Unit #
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                    <input
                                        type="text"
                                        value={floorNumber}
                                        onChange={(e) => setFloorNumber(e.target.value)}
                                        placeholder="Floor 14"
                                        className={inputCls}
                                    />
                                    <input
                                        type="text"
                                        value={unitNumber}
                                        onChange={(e) => setUnitNumber(e.target.value)}
                                        placeholder="Unit 1402"
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            <div className="sm:col-span-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <div>
                                    <label className="mb-1 block text-[12px] text-[var(--crm-text-muted)]">
                                        Bedrooms
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={bedrooms}
                                        onChange={(e) => setBedrooms(e.target.value)}
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-[12px] text-[var(--crm-text-muted)]">
                                        Bathrooms
                                    </label>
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
                                    <label className="mb-1 block text-[12px] text-[var(--crm-text-muted)]">
                                        Size (sq ft)
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={areaSqft}
                                        onChange={(e) => setAreaSqft(e.target.value)}
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-[12px] text-[var(--crm-text-muted)]">
                                        Parking Spaces
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={parkingSpaces}
                                        onChange={(e) => setParkingSpaces(e.target.value)}
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Year Built
                                </label>
                                <input
                                    type="number"
                                    min="1800"
                                    max="2100"
                                    value={yearBuilt}
                                    onChange={(e) => setYearBuilt(e.target.value)}
                                    placeholder="e.g. 2022"
                                    className={inputCls}
                                />
                            </div>

                            <div className="sm:col-span-2">
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Permit / Title Deed #{requirePermitNumber ? ' *' : ''}
                                </label>
                                <input
                                    type="text"
                                    required={requirePermitNumber}
                                    value={permitNumber}
                                    onChange={(e) => setPermitNumber(e.target.value)}
                                    placeholder="e.g. DLD-7123491"
                                    className={inputCls}
                                />
                            </div>

                            {enablePhotoGallery && (
                                <div className="sm:col-span-3">
                                    <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                        Cover Photo (Optional)
                                    </label>
                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        onChange={(e) =>
                                            setPhotoFile(e.target.files?.[0] ?? null)
                                        }
                                        className={inputCls}
                                    />
                                </div>
                            )}

                            <div className="sm:col-span-3">
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Property Description
                                </label>
                                <textarea
                                    rows={3}
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    placeholder="Describe key features, views, layout, or property highlights..."
                                    className={inputCls}
                                />
                            </div>
                        </div>
                    )}

                    {/* TAB B: Location */}
                    {modalTab === 'location' && (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Country
                                </label>
                                <input
                                    type="text"
                                    value={country}
                                    onChange={(e) => setCountry(e.target.value)}
                                    placeholder="e.g. United Arab Emirates"
                                    className={inputCls}
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    State / Emirate / Province
                                </label>
                                <input
                                    type="text"
                                    value={stateRegion}
                                    onChange={(e) => setStateRegion(e.target.value)}
                                    placeholder="e.g. Dubai"
                                    className={inputCls}
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    City
                                </label>
                                <input
                                    type="text"
                                    value={city}
                                    onChange={(e) => setCity(e.target.value)}
                                    placeholder="e.g. Dubai"
                                    className={inputCls}
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Area / Community
                                </label>
                                <input
                                    type="text"
                                    value={areaCommunity}
                                    onChange={(e) => setAreaCommunity(e.target.value)}
                                    placeholder="e.g. Dubai Marina"
                                    className={inputCls}
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Street
                                </label>
                                <input
                                    type="text"
                                    value={street}
                                    onChange={(e) => setStreet(e.target.value)}
                                    placeholder="e.g. Al Marsa Street"
                                    className={inputCls}
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Postal / ZIP Code
                                </label>
                                <input
                                    type="text"
                                    value={postalCode}
                                    onChange={(e) => setPostalCode(e.target.value)}
                                    placeholder="e.g. 00000"
                                    className={inputCls}
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Full Street Address
                                </label>
                                <input
                                    type="text"
                                    value={address}
                                    onChange={(e) => setAddress(e.target.value)}
                                    placeholder="e.g. Plot 392, Al Marsa Street, Dubai Marina"
                                    className={inputCls}
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                    Google Maps Link
                                </label>
                                <input
                                    type="url"
                                    value={googleMapsUrl}
                                    onChange={(e) => setGoogleMapsUrl(e.target.value)}
                                    placeholder="https://maps.google.com/?q=..."
                                    className={inputCls}
                                />
                            </div>
                        </div>
                    )}

                    {/* TAB C: Ownership */}
                    {modalTab === 'ownership' && (
                        <div className="space-y-4">
                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3.5 py-2.5 text-[12.5px] text-[var(--crm-text-muted)]">
                                Link this property directly to existing CRM Companies and Contacts so
                                landlord portfolios, tenant histories, deals, and invoices stay
                                unified without duplicate records.
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                        Owner / Landlord Company
                                    </label>
                                    <select
                                        value={ownerCompanyId}
                                        onChange={(e) => setOwnerCompanyId(e.target.value)}
                                        className={inputCls}
                                    >
                                        <option value="">None (Individual Ownership)</option>
                                        {companies.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                        Owner / Landlord Contact
                                    </label>
                                    <SearchableContactSelect
                                        contacts={contacts}
                                        value={ownerContactId}
                                        onChange={setOwnerContactId}
                                        placeholder="Search owner / landlord contact..."
                                        emptyOptionLabel="None"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                        Current Tenant Contact (Optional)
                                    </label>
                                    <SearchableContactSelect
                                        contacts={contacts}
                                        value={tenantContactId}
                                        onChange={setTenantContactId}
                                        placeholder="Search tenant contact..."
                                        emptyOptionLabel="Vacant / Manage via Agreements"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                        Assigned Property Manager / Agent
                                    </label>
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

                                <div className="sm:col-span-2">
                                    <label className="mb-1 block text-[12.5px] font-medium text-[var(--crm-text)]">
                                        Ownership &amp; Management Notes
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={notes}
                                        onChange={(e) => setNotes(e.target.value)}
                                        placeholder="Notes on title deed, power of attorney, co-ownership share, or landlord preferences..."
                                        className={inputCls}
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* TAB D: Listing Details */}
                    {modalTab === 'listing' && (
                        <div className="space-y-4">
                            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-4 py-3">
                                {enableForSale && (
                                    <label className="flex items-center gap-2 text-[13px] font-semibold text-[var(--crm-text)]">
                                        <input
                                            type="checkbox"
                                            checked={isForSale}
                                            onChange={(e) => setIsForSale(e.target.checked)}
                                            className="h-4 w-4 rounded accent-amber-600"
                                        />
                                        For Sale
                                    </label>
                                )}
                                {enableForRent && (
                                    <label className="flex items-center gap-2 text-[13px] font-semibold text-[var(--crm-text)]">
                                        <input
                                            type="checkbox"
                                            checked={isForRent}
                                            onChange={(e) => setIsForRent(e.target.checked)}
                                            className="h-4 w-4 rounded accent-sky-600"
                                        />
                                        For Rent
                                    </label>
                                )}
                                {enableForLease && (
                                    <label className="flex items-center gap-2 text-[13px] font-semibold text-[var(--crm-text)]">
                                        <input
                                            type="checkbox"
                                            checked={isForLease}
                                            onChange={(e) => setIsForLease(e.target.checked)}
                                            className="h-4 w-4 rounded accent-indigo-600"
                                        />
                                        For Lease (Long-term / Commercial)
                                    </label>
                                )}
                                <div className="ml-auto flex items-center gap-2">
                                    <span className="text-[12px] text-[var(--crm-text-muted)]">
                                        Currency:
                                    </span>
                                    <input
                                        type="text"
                                        maxLength={6}
                                        value={currency}
                                        onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                                        className="w-20 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12.5px] font-semibold uppercase text-[var(--crm-text)]"
                                    />
                                </div>
                            </div>

                            {/* 1. For Sale Section */}
                            {enableForSale && isForSale && (
                                <div className="space-y-3 rounded-xl border border-amber-300/70 bg-amber-50/40 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/5">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-[13px] font-semibold text-amber-900 dark:text-amber-200">
                                            For Sale Details
                                        </h4>
                                        <select
                                            value={saleStatus}
                                            onChange={(e) => setSaleStatus(e.target.value)}
                                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] text-[var(--crm-text)]"
                                        >
                                            {Object.entries(SALE_STATUS_LABELS).map(([k, v]) => (
                                                <option key={k} value={k}>
                                                    {v}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                        <div>
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Asking Price ({currency})
                                            </label>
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
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Commission (%)
                                            </label>
                                            <input
                                                type="number"
                                                min="0"
                                                max="100"
                                                step="0.25"
                                                value={commissionRate}
                                                onChange={(e) => setCommissionRate(e.target.value)}
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Listing Agent
                                            </label>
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
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Listed Date
                                            </label>
                                            <input
                                                type="date"
                                                value={listedAt}
                                                onChange={(e) => setListedAt(e.target.value)}
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Listing Expiry Date
                                            </label>
                                            <input
                                                type="date"
                                                value={listingExpiryDate}
                                                onChange={(e) =>
                                                    setListingExpiryDate(e.target.value)
                                                }
                                                className={inputCls}
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* 2. For Rent Section */}
                            {enableForRent && isForRent && (
                                <div className="space-y-3 rounded-xl border border-sky-300/70 bg-sky-50/40 p-3.5 dark:border-sky-500/30 dark:bg-sky-500/5">
                                    <h4 className="text-[13px] font-semibold text-sky-900 dark:text-sky-200">
                                        For Rent Details
                                    </h4>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                        <div>
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Rent Amount ({currency})
                                            </label>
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
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Rental Frequency
                                            </label>
                                            <select
                                                value={rentalFrequency}
                                                onChange={(e) =>
                                                    setRentalFrequency(
                                                        e.target.value as
                                                            | 'monthly'
                                                            | 'quarterly'
                                                            | 'yearly',
                                                    )
                                                }
                                                className={inputCls}
                                            >
                                                <option value="monthly">Monthly (/mo)</option>
                                                <option value="quarterly">Quarterly (/qtr)</option>
                                                <option value="yearly">Yearly (/yr)</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Security Deposit ({currency})
                                            </label>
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
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Minimum Rental Period
                                            </label>
                                            <input
                                                type="text"
                                                value={minimumRentalPeriod}
                                                onChange={(e) =>
                                                    setMinimumRentalPeriod(e.target.value)
                                                }
                                                placeholder="e.g. 12 months"
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Available From
                                            </label>
                                            <input
                                                type="date"
                                                value={availableFrom}
                                                onChange={(e) => setAvailableFrom(e.target.value)}
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Annual Service Charge
                                            </label>
                                            <input
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                value={serviceChargeAnnual}
                                                onChange={(e) =>
                                                    setServiceChargeAnnual(e.target.value)
                                                }
                                                className={inputCls}
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* 3. For Lease Section */}
                            {enableForLease && isForLease && (
                                <div className="space-y-3 rounded-xl border border-indigo-300/70 bg-indigo-50/40 p-3.5 dark:border-indigo-500/30 dark:bg-indigo-500/5">
                                    <h4 className="text-[13px] font-semibold text-indigo-900 dark:text-indigo-200">
                                        For Lease Details
                                    </h4>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                        <div>
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Lease Amount ({currency})
                                            </label>
                                            <input
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                value={leaseAmount}
                                                onChange={(e) => setLeaseAmount(e.target.value)}
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Lease Frequency
                                            </label>
                                            <select
                                                value={leaseFrequency}
                                                onChange={(e) =>
                                                    setLeaseFrequency(
                                                        e.target.value as
                                                            | 'monthly'
                                                            | 'quarterly'
                                                            | 'yearly',
                                                    )
                                                }
                                                className={inputCls}
                                            >
                                                <option value="yearly">Yearly (/yr)</option>
                                                <option value="quarterly">Quarterly (/qtr)</option>
                                                <option value="monthly">Monthly (/mo)</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Lease Duration (Months)
                                            </label>
                                            <input
                                                type="number"
                                                min="1"
                                                value={leaseDurationMonths}
                                                onChange={(e) =>
                                                    setLeaseDurationMonths(e.target.value)
                                                }
                                                placeholder="e.g. 36"
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Lease Start Date
                                            </label>
                                            <input
                                                type="date"
                                                value={leaseStartDate}
                                                onChange={(e) => setLeaseStartDate(e.target.value)}
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Lease End Date
                                            </label>
                                            <input
                                                type="date"
                                                value={leaseEndDate}
                                                onChange={(e) => setLeaseEndDate(e.target.value)}
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text)]">
                                                Renewal Options
                                            </label>
                                            <input
                                                type="text"
                                                value={renewalOptions}
                                                onChange={(e) => setRenewalOptions(e.target.value)}
                                                placeholder="e.g. 2x 1-year auto-renew"
                                                className={inputCls}
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Modal Footer with Tab Navigation + Submit */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--crm-border)] pt-3.5">
                        <div className="flex items-center gap-1.5">
                            {modalTab !== 'basic' && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const idx = MODAL_TABS.findIndex((t) => t.key === modalTab);
                                        if (idx > 0) setModalTab(MODAL_TABS[idx - 1].key);
                                    }}
                                    className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    ← Previous
                                </button>
                            )}
                            {modalTab !== 'listing' && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const idx = MODAL_TABS.findIndex((t) => t.key === modalTab);
                                        if (idx < MODAL_TABS.length - 1) {
                                            setModalTab(MODAL_TABS[idx + 1].key);
                                        }
                                    }}
                                    className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    Next →
                                </button>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setModalOpen(false);
                                    setEditingProperty(null);
                                }}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)]"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={submitting}
                                className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] disabled:opacity-50"
                            >
                                {submitting
                                    ? 'Saving...'
                                    : editingProperty
                                      ? 'Save Changes'
                                      : 'Create Property'}
                            </button>
                        </div>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
