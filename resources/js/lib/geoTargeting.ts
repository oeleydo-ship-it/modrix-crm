export interface GeoCountry {
    code: string;
    name: string;
    region:
        | 'North America'
        | 'Europe'
        | 'Middle East'
        | 'Asia Pacific'
        | 'Latin America'
        | 'Africa';
}

export interface GeoCityTarget {
    name: string;
    country_code: string;
    radius_km: number;
}

export type GeoPresenceType =
    | 'living_or_recently_in'
    | 'living_in'
    | 'recently_in'
    | 'traveling_in';

export type AudienceFunnelStage =
    | 'prospecting'
    | 'retargeting'
    | 'lookalike'
    | 'retention';

export const GEO_PRESENCE_OPTIONS: Array<{
    value: GeoPresenceType;
    label: string;
    hint: string;
}> = [
    {
        value: 'living_or_recently_in',
        label: 'People living in or recently in location',
        hint: 'Recommended for widest qualified local reach',
    },
    {
        value: 'living_in',
        label: 'People living in this location',
        hint: 'Permanent residents only (excludes travelers)',
    },
    {
        value: 'recently_in',
        label: 'People recently in this location',
        hint: 'Recent visitors within the last 14 days',
    },
    {
        value: 'traveling_in',
        label: 'People traveling in this location',
        hint: 'Tourists & business travelers (>125 mi from home)',
    },
];

export const CITY_RADIUS_OPTIONS: Array<{ value: number; label: string }> = [
    { value: 0, label: 'Current city only (0 km)' },
    { value: 10, label: '+10 km (~6 mi)' },
    { value: 25, label: '+25 km (~15 mi)' },
    { value: 40, label: '+40 km (~25 mi)' },
    { value: 80, label: '+80 km (~50 mi)' },
];

export const ISO_COUNTRIES: GeoCountry[] = [
    { code: 'AF', name: 'Afghanistan', region: 'Asia Pacific' },
    { code: 'AL', name: 'Albania', region: 'Europe' },
    { code: 'DZ', name: 'Algeria', region: 'Africa' },
    { code: 'AD', name: 'Andorra', region: 'Europe' },
    { code: 'AO', name: 'Angola', region: 'Africa' },
    { code: 'AR', name: 'Argentina', region: 'Latin America' },
    { code: 'AM', name: 'Armenia', region: 'Europe' },
    { code: 'AU', name: 'Australia', region: 'Asia Pacific' },
    { code: 'AT', name: 'Austria', region: 'Europe' },
    { code: 'AZ', name: 'Azerbaijan', region: 'Europe' },
    { code: 'BS', name: 'Bahamas', region: 'Latin America' },
    { code: 'BH', name: 'Bahrain', region: 'Middle East' },
    { code: 'BD', name: 'Bangladesh', region: 'Asia Pacific' },
    { code: 'BB', name: 'Barbados', region: 'Latin America' },
    { code: 'BY', name: 'Belarus', region: 'Europe' },
    { code: 'BE', name: 'Belgium', region: 'Europe' },
    { code: 'BZ', name: 'Belize', region: 'Latin America' },
    { code: 'BJ', name: 'Benin', region: 'Africa' },
    { code: 'BT', name: 'Bhutan', region: 'Asia Pacific' },
    { code: 'BO', name: 'Bolivia', region: 'Latin America' },
    { code: 'BA', name: 'Bosnia and Herzegovina', region: 'Europe' },
    { code: 'BW', name: 'Botswana', region: 'Africa' },
    { code: 'BR', name: 'Brazil', region: 'Latin America' },
    { code: 'BN', name: 'Brunei', region: 'Asia Pacific' },
    { code: 'BG', name: 'Bulgaria', region: 'Europe' },
    { code: 'KH', name: 'Cambodia', region: 'Asia Pacific' },
    { code: 'CM', name: 'Cameroon', region: 'Africa' },
    { code: 'CA', name: 'Canada', region: 'North America' },
    { code: 'CL', name: 'Chile', region: 'Latin America' },
    { code: 'CN', name: 'China', region: 'Asia Pacific' },
    { code: 'CO', name: 'Colombia', region: 'Latin America' },
    { code: 'CR', name: 'Costa Rica', region: 'Latin America' },
    { code: 'HR', name: 'Croatia', region: 'Europe' },
    { code: 'CY', name: 'Cyprus', region: 'Europe' },
    { code: 'CZ', name: 'Czech Republic', region: 'Europe' },
    { code: 'DK', name: 'Denmark', region: 'Europe' },
    { code: 'DO', name: 'Dominican Republic', region: 'Latin America' },
    { code: 'EC', name: 'Ecuador', region: 'Latin America' },
    { code: 'EG', name: 'Egypt', region: 'Middle East' },
    { code: 'SV', name: 'El Salvador', region: 'Latin America' },
    { code: 'EE', name: 'Estonia', region: 'Europe' },
    { code: 'ET', name: 'Ethiopia', region: 'Africa' },
    { code: 'FJ', name: 'Fiji', region: 'Asia Pacific' },
    { code: 'FI', name: 'Finland', region: 'Europe' },
    { code: 'FR', name: 'France', region: 'Europe' },
    { code: 'GE', name: 'Georgia', region: 'Europe' },
    { code: 'DE', name: 'Germany', region: 'Europe' },
    { code: 'GH', name: 'Ghana', region: 'Africa' },
    { code: 'GR', name: 'Greece', region: 'Europe' },
    { code: 'GT', name: 'Guatemala', region: 'Latin America' },
    { code: 'HN', name: 'Honduras', region: 'Latin America' },
    { code: 'HK', name: 'Hong Kong', region: 'Asia Pacific' },
    { code: 'HU', name: 'Hungary', region: 'Europe' },
    { code: 'IS', name: 'Iceland', region: 'Europe' },
    { code: 'IN', name: 'India', region: 'Asia Pacific' },
    { code: 'ID', name: 'Indonesia', region: 'Asia Pacific' },
    { code: 'IE', name: 'Ireland', region: 'Europe' },
    { code: 'IL', name: 'Israel', region: 'Middle East' },
    { code: 'IT', name: 'Italy', region: 'Europe' },
    { code: 'JM', name: 'Jamaica', region: 'Latin America' },
    { code: 'JP', name: 'Japan', region: 'Asia Pacific' },
    { code: 'JO', name: 'Jordan', region: 'Middle East' },
    { code: 'KZ', name: 'Kazakhstan', region: 'Asia Pacific' },
    { code: 'KE', name: 'Kenya', region: 'Africa' },
    { code: 'KR', name: 'South Korea', region: 'Asia Pacific' },
    { code: 'KW', name: 'Kuwait', region: 'Middle East' },
    { code: 'KG', name: 'Kyrgyzstan', region: 'Asia Pacific' },
    { code: 'LA', name: 'Laos', region: 'Asia Pacific' },
    { code: 'LV', name: 'Latvia', region: 'Europe' },
    { code: 'LB', name: 'Lebanon', region: 'Middle East' },
    { code: 'LI', name: 'Liechtenstein', region: 'Europe' },
    { code: 'LT', name: 'Lithuania', region: 'Europe' },
    { code: 'LU', name: 'Luxembourg', region: 'Europe' },
    { code: 'MO', name: 'Macau', region: 'Asia Pacific' },
    { code: 'MY', name: 'Malaysia', region: 'Asia Pacific' },
    { code: 'MV', name: 'Maldives', region: 'Asia Pacific' },
    { code: 'MT', name: 'Malta', region: 'Europe' },
    { code: 'MU', name: 'Mauritius', region: 'Africa' },
    { code: 'MX', name: 'Mexico', region: 'Latin America' },
    { code: 'MD', name: 'Moldova', region: 'Europe' },
    { code: 'MC', name: 'Monaco', region: 'Europe' },
    { code: 'MN', name: 'Mongolia', region: 'Asia Pacific' },
    { code: 'ME', name: 'Montenegro', region: 'Europe' },
    { code: 'MA', name: 'Morocco', region: 'Africa' },
    { code: 'MM', name: 'Myanmar', region: 'Asia Pacific' },
    { code: 'NA', name: 'Namibia', region: 'Africa' },
    { code: 'NP', name: 'Nepal', region: 'Asia Pacific' },
    { code: 'NL', name: 'Netherlands', region: 'Europe' },
    { code: 'NZ', name: 'New Zealand', region: 'Asia Pacific' },
    { code: 'NI', name: 'Nicaragua', region: 'Latin America' },
    { code: 'NG', name: 'Nigeria', region: 'Africa' },
    { code: 'MK', name: 'North Macedonia', region: 'Europe' },
    { code: 'NO', name: 'Norway', region: 'Europe' },
    { code: 'OM', name: 'Oman', region: 'Middle East' },
    { code: 'PK', name: 'Pakistan', region: 'Asia Pacific' },
    { code: 'PA', name: 'Panama', region: 'Latin America' },
    { code: 'PY', name: 'Paraguay', region: 'Latin America' },
    { code: 'PE', name: 'Peru', region: 'Latin America' },
    { code: 'PH', name: 'Philippines', region: 'Asia Pacific' },
    { code: 'PL', name: 'Poland', region: 'Europe' },
    { code: 'PT', name: 'Portugal', region: 'Europe' },
    { code: 'PR', name: 'Puerto Rico', region: 'Latin America' },
    { code: 'QA', name: 'Qatar', region: 'Middle East' },
    { code: 'RO', name: 'Romania', region: 'Europe' },
    { code: 'RW', name: 'Rwanda', region: 'Africa' },
    { code: 'SA', name: 'Saudi Arabia', region: 'Middle East' },
    { code: 'SN', name: 'Senegal', region: 'Africa' },
    { code: 'RS', name: 'Serbia', region: 'Europe' },
    { code: 'SG', name: 'Singapore', region: 'Asia Pacific' },
    { code: 'SK', name: 'Slovakia', region: 'Europe' },
    { code: 'SI', name: 'Slovenia', region: 'Europe' },
    { code: 'ZA', name: 'South Africa', region: 'Africa' },
    { code: 'ES', name: 'Spain', region: 'Europe' },
    { code: 'LK', name: 'Sri Lanka', region: 'Asia Pacific' },
    { code: 'SE', name: 'Sweden', region: 'Europe' },
    { code: 'CH', name: 'Switzerland', region: 'Europe' },
    { code: 'TW', name: 'Taiwan', region: 'Asia Pacific' },
    { code: 'TZ', name: 'Tanzania', region: 'Africa' },
    { code: 'TH', name: 'Thailand', region: 'Asia Pacific' },
    { code: 'TT', name: 'Trinidad and Tobago', region: 'Latin America' },
    { code: 'TN', name: 'Tunisia', region: 'Africa' },
    { code: 'TR', name: 'Turkey', region: 'Europe' },
    { code: 'UG', name: 'Uganda', region: 'Africa' },
    { code: 'UA', name: 'Ukraine', region: 'Europe' },
    { code: 'AE', name: 'United Arab Emirates', region: 'Middle East' },
    { code: 'GB', name: 'United Kingdom', region: 'Europe' },
    { code: 'US', name: 'United States', region: 'North America' },
    { code: 'UY', name: 'Uruguay', region: 'Latin America' },
    { code: 'UZ', name: 'Uzbekistan', region: 'Asia Pacific' },
    { code: 'VN', name: 'Vietnam', region: 'Asia Pacific' },
    { code: 'ZM', name: 'Zambia', region: 'Africa' },
    { code: 'ZW', name: 'Zimbabwe', region: 'Africa' },
];

export const MAJOR_CITIES_BY_COUNTRY: Record<string, string[]> = {
    AE: ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Ras Al Khaimah', 'Al Ain'],
    US: [
        'New York',
        'Los Angeles',
        'Chicago',
        'Houston',
        'Miami',
        'San Francisco',
        'Austin',
        'Seattle',
        'Boston',
        'Dallas',
        'Atlanta',
        'Denver',
    ],
    CA: ['Toronto', 'Vancouver', 'Montreal', 'Calgary', 'Ottawa', 'Edmonton'],
    GB: ['London', 'Manchester', 'Birmingham', 'Edinburgh', 'Bristol', 'Leeds'],
    PH: ['Manila', 'Makati', 'Quezon City', 'Taguig (BGC)', 'Cebu City', 'Davao City'],
    SA: ['Riyadh', 'Jeddah', 'Dammam', 'Khobar', 'Mecca', 'Medina'],
    AU: ['Sydney', 'Melbourne', 'Brisbane', 'Perth', 'Adelaide'],
    SG: ['Singapore'],
    IN: ['Mumbai', 'Bengaluru', 'New Delhi', 'Hyderabad', 'Pune', 'Chennai'],
    DE: ['Berlin', 'Munich', 'Frankfurt', 'Hamburg', 'Cologne'],
    FR: ['Paris', 'Lyon', 'Marseille', 'Nice', 'Toulouse'],
    ES: ['Madrid', 'Barcelona', 'Valencia', 'Malaga'],
    IT: ['Milan', 'Rome', 'Turin', 'Florence'],
    NL: ['Amsterdam', 'Rotterdam', 'Utrecht', 'The Hague'],
    QA: ['Doha', 'Al Wakrah', 'Lusail'],
    KW: ['Kuwait City', 'Hawalli', 'Salmiya'],
    BH: ['Manama', 'Riffa', 'Muharraq'],
    OM: ['Muscat', 'Salalah', 'Sohar'],
    MY: ['Kuala Lumpur', 'Penang', 'Johor Bahru'],
    ID: ['Jakarta', 'Bali (Denpasar)', 'Surabaya', 'Bandung'],
    TH: ['Bangkok', 'Phuket', 'Chiang Mai'],
    JP: ['Tokyo', 'Osaka', 'Yokohama', 'Kyoto'],
    KR: ['Seoul', 'Busan', 'Incheon'],
    BR: ['Sao Paulo', 'Rio de Janeiro', 'Brasilia'],
    MX: ['Mexico City', 'Monterrey', 'Guadalajara', 'Cancun'],
    ZA: ['Johannesburg', 'Cape Town', 'Durban'],
    EG: ['Cairo', 'Alexandria', 'Giza'],
    TR: ['Istanbul', 'Ankara', 'Izmir'],
    CH: ['Zurich', 'Geneva', 'Basel'],
    NZ: ['Auckland', 'Wellington', 'Christchurch'],
    IE: ['Dublin', 'Cork', 'Galway'],
};

export const GEO_REGION_PRESETS: Array<{
    key: string;
    label: string;
    countries: string[];
}> = [
    { key: 'na', label: 'North America', countries: ['US', 'CA'] },
    { key: 'gcc', label: 'GCC / Middle East', countries: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'] },
    { key: 'eu5', label: 'UK & EU Core', countries: ['GB', 'DE', 'FR', 'NL', 'ES'] },
    { key: 'sea', label: 'Southeast Asia', countries: ['SG', 'PH', 'MY', 'ID', 'TH'] },
    { key: 'anz', label: 'Australia & NZ', countries: ['AU', 'NZ'] },
];

export const AD_LANGUAGES = [
    'English',
    'Arabic',
    'Spanish',
    'French',
    'German',
    'Portuguese',
    'Tagalog',
    'Hindi',
    'Chinese (Simplified)',
    'Chinese (Traditional)',
    'Japanese',
    'Korean',
    'Italian',
    'Dutch',
    'Turkish',
];

export const AUDIENCE_FUNNEL_STAGES: Array<{
    value: AudienceFunnelStage;
    label: string;
    description: string;
}> = [
    {
        value: 'prospecting',
        label: 'Cold Prospecting (New Reach)',
        description: 'Target net-new audiences via geo, demographics & interests',
    },
    {
        value: 'retargeting',
        label: 'Warm Retargeting (CRM / Pixel)',
        description: 'Re-engage website visitors & synced CRM contact lists',
    },
    {
        value: 'lookalike',
        label: 'Lookalike / Similar Expansion',
        description: 'Find new prospects mirroring highest-LTV CRM leads',
    },
    {
        value: 'retention',
        label: 'Customer Retention & Upsell',
        description: 'Cross-sell or renew existing accounts & subscribers',
    },
];

export interface AudiencePreset {
    id: string;
    label: string;
    category: string;
    interests: string[];
    segments: string[];
}

export const AUDIENCE_PRESETS: AudiencePreset[] = [
    {
        id: 'b2b_saas',
        label: 'B2B SaaS & Tech Decision Makers',
        category: 'B2B',
        interests: ['SaaS Founders', 'Revenue Operations', 'Cloud Software', 'CRM Software'],
        segments: ['Decision Makers', 'Company Page Admins'],
    },
    {
        id: 'smb_owners',
        label: 'Small & Medium Business Owners',
        category: 'B2B',
        interests: ['Small Business', 'Entrepreneurship', 'Business Operations', 'B2B Services'],
        segments: ['Small Business Owners', 'Company Page Admins'],
    },
    {
        id: 'real_estate',
        label: 'Real Estate & Property Investors',
        category: 'Property',
        interests: ['Real Estate Investing', 'Luxury Property', 'Commercial Real Estate', 'Mortgage Financing'],
        segments: ['High-Income Households', 'Frequent Travelers'],
    },
    {
        id: 'ecommerce_buyers',
        label: 'E-Commerce & Online Shoppers',
        category: 'Retail',
        interests: ['Online Shopping', 'Direct-to-Consumer Brands', 'Retail & Fashion'],
        segments: ['Engaged Shoppers', 'Recent Website Converters'],
    },
    {
        id: 'agencies_marketing',
        label: 'Marketing Agencies & Growth Teams',
        category: 'Marketing',
        interests: ['Performance Marketing', 'Digital Advertising', 'Lead Generation', 'Analytics'],
        segments: ['Decision Makers', 'High-Intent Searchers'],
    },
    {
        id: 'finance_exec',
        label: 'Finance, Accounting & Enterprise CFOs',
        category: 'Finance',
        interests: ['Corporate Finance', 'FinTech', 'Enterprise ERP', 'Wealth Management'],
        segments: ['Decision Makers', 'High-Income Households'],
    },
    {
        id: 'healthcare_clinics',
        label: 'Healthcare Clinics & Medical Practices',
        category: 'Healthcare',
        interests: ['Healthcare Management', 'Private Clinics', 'Telemedicine'],
        segments: ['Decision Makers', 'Local Service Seekers'],
    },
];

export const BEHAVIOR_SEGMENT_OPTIONS = [
    'Decision Makers',
    'Company Page Admins',
    'Small Business Owners',
    'Engaged Shoppers',
    'High-Income Households',
    'Frequent Travelers',
    'Recent Website Converters',
    'High-Intent Searchers',
    'Local Service Seekers',
];

const COUNTRY_ALIASES: Record<string, string> = {
    usa: 'US',
    'u.s.': 'US',
    'u.s.a.': 'US',
    america: 'US',
    uk: 'GB',
    'u.k.': 'GB',
    britain: 'GB',
    'great britain': 'GB',
    england: 'GB',
    uae: 'AE',
    'u.a.e.': 'AE',
    dubai: 'AE',
    ksa: 'SA',
    korea: 'KR',
};

export function findCountryByCodeOrName(raw: string): GeoCountry | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const upper = trimmed.toUpperCase();
    const byCode = ISO_COUNTRIES.find((c) => c.code === upper);
    if (byCode) return byCode;

    const lower = trimmed.toLowerCase();
    if (COUNTRY_ALIASES[lower]) {
        return ISO_COUNTRIES.find((c) => c.code === COUNTRY_ALIASES[lower]) ?? null;
    }

    return (
        ISO_COUNTRIES.find((c) => c.name.toLowerCase() === lower) ??
        ISO_COUNTRIES.find((c) => c.name.toLowerCase().includes(lower)) ??
        null
    );
}

export function getCountryName(code: string): string {
    return ISO_COUNTRIES.find((c) => c.code === code.toUpperCase())?.name ?? code.toUpperCase();
}

export function formatGeoLocationsSummary(
    countries: string[],
    cities: GeoCityTarget[],
    excludedCountries: string[] = [],
    excludedCities: GeoCityTarget[] = [],
): string {
    const parts: string[] = [
        ...countries.map((code) => getCountryName(code)),
        ...cities.map((c) =>
            c.radius_km > 0
                ? `${c.name}, ${c.country_code} (+${c.radius_km} km)`
                : `${c.name}, ${c.country_code}`,
        ),
    ];

    const exclParts: string[] = [
        ...excludedCountries.map((code) => getCountryName(code)),
        ...excludedCities.map((c) => `${c.name}, ${c.country_code}`),
    ];

    const base = parts.join(', ');
    if (exclParts.length > 0) {
        return base ? `${base} (Excl: ${exclParts.join(', ')})` : `Excl: ${exclParts.join(', ')}`;
    }

    return base;
}
