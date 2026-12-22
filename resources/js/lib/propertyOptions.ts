import type { Property } from '@/types';

export const SALE_STATUS_LABELS: Record<string, string> = {
    not_listed: 'Not Listed',
    active: 'Active For Sale',
    under_offer: 'Under Offer',
    under_contract: 'Under Contract',
    sold: 'Sold',
    off_market: 'Off Market',
};

export const PROPERTY_TYPE_LABELS: Record<Property['property_type'], string> = {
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

export const AMENITY_PRESETS = [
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
