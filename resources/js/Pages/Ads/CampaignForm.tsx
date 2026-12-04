import React, { useMemo, useRef, useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft,
    Ban,
    Calendar,
    Check,
    CheckCircle2,
    Copy,
    Eye,
    Globe,
    Layers,
    MapPin,
    Megaphone,
    MousePointerClick,
    Plus,
    Rocket,
    Save,
    Settings2,
    Sliders,
    Sparkles,
    Target,
    Upload,
    Users,
    X,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import {
    AD_LANGUAGES,
    AUDIENCE_FUNNEL_STAGES,
    AUDIENCE_PRESETS,
    BEHAVIOR_SEGMENT_OPTIONS,
    CITY_RADIUS_OPTIONS,
    GEO_PRESENCE_OPTIONS,
    GEO_REGION_PRESETS,
    ISO_COUNTRIES,
    MAJOR_CITIES_BY_COUNTRY,
    findCountryByCodeOrName,
    formatGeoLocationsSummary,
    getCountryName,
    type AudienceFunnelStage,
    type GeoCityTarget,
    type GeoPresenceType,
} from '@/lib/geoTargeting';
import type {
    AdCampaignFormPageProps,
    AdCampaignObjective,
    AdCampaignStatus,
    AdCopyVariant,
    AdPlatform,
    AdTargetingSummary,
} from '@/types/ads';

const inputCls =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelCls = 'mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]';

const META_PLACEMENTS = [
    { key: 'facebook_feed', label: 'Facebook Feed' },
    { key: 'instagram_feed', label: 'Instagram Feed' },
    { key: 'instagram_reels', label: 'Instagram Reels' },
    { key: 'stories', label: 'FB & IG Stories' },
    { key: 'messenger', label: 'Messenger Inbox' },
    { key: 'audience_network', label: 'Audience Network' },
];

const GOOGLE_PLACEMENTS = [
    { key: 'google_search', label: 'Google Search' },
    { key: 'search_partners', label: 'Search Partners' },
    { key: 'google_display', label: 'Display Network' },
    { key: 'youtube', label: 'YouTube Ads' },
    { key: 'discover', label: 'Discover & Gmail' },
];

const formatCurrency = (val: number | string, currency = 'USD') => {
    const num = Number(val || 0);
    try {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: currency || 'USD',
            maximumFractionDigits: 2,
        }).format(Number.isNaN(num) ? 0 : num);
    } catch {
        return `$${num.toFixed(2)}`;
    }
};

export default function CampaignForm({
    campaign,
    defaultPlatform,
    orgName,
    websites,
    accounts,
    contactLists,
    platformAds,
}: AdCampaignFormPageProps) {
    const isEdit = Boolean(campaign);
    const ts: AdTargetingSummary = (campaign?.targeting_summary ?? {}) as AdTargetingSummary;

    // Channel, Account & Website
    const [platform, setPlatform] = useState<AdPlatform>(
        campaign?.platform ?? defaultPlatform ?? 'meta',
    );
    const [accountId, setAccountId] = useState<string>(
        campaign?.ad_account_id
            ? String(campaign.ad_account_id)
            : accounts.find((a) => a.platform === (campaign?.platform ?? defaultPlatform))
                ? String(accounts.find((a) => a.platform === (campaign?.platform ?? defaultPlatform))!.id)
                : '',
    );
    const [websiteId, setWebsiteId] = useState<string>(
        campaign?.ad_website_id
            ? String(campaign.ad_website_id)
            : websites[0]
              ? String(websites[0].id)
              : '',
    );

    // Core Campaign Settings
    const [name, setName] = useState(campaign?.name ?? '');
    const [objective, setObjective] = useState<AdCampaignObjective>(
        campaign?.objective ?? 'leads',
    );
    const [status, setStatus] = useState<AdCampaignStatus>(campaign?.status ?? 'draft');
    const [budgetType, setBudgetType] = useState<'daily' | 'lifetime'>(
        campaign?.budget_type ?? 'daily',
    );
    const [budgetAmount, setBudgetAmount] = useState(
        String(campaign?.budget_amount ?? 50),
    );
    const [currency, setCurrency] = useState(campaign?.currency ?? 'USD');
    const [dailySpendCap, setDailySpendCap] = useState(
        ts.daily_spend_cap ? String(ts.daily_spend_cap) : '',
    );

    // Bidding & Delivery
    const [bidStrategy, setBidStrategy] = useState<NonNullable<AdTargetingSummary['bid_strategy']>>(
        ts.bid_strategy ?? 'lowest_cost',
    );
    const [bidAmount, setBidAmount] = useState(ts.bid_amount ? String(ts.bid_amount) : '');
    const [conversionEvent, setConversionEvent] = useState(ts.conversion_event ?? 'Lead');
    const [attributionWindow, setAttributionWindow] = useState(
        ts.attribution_window ?? '7d_click_1d_view',
    );
    const [frequencyCap, setFrequencyCap] = useState(ts.frequency_cap ?? '3 per 7 days');
    const [startDate, setStartDate] = useState(
        campaign?.start_date ? String(campaign.start_date).slice(0, 10) : '',
    );
    const [endDate, setEndDate] = useState(
        campaign?.end_date ? String(campaign.end_date).slice(0, 10) : '',
    );
    const [devices, setDevices] = useState<'all' | 'mobile' | 'desktop'>(ts.devices ?? 'all');
    const [adScheduling, setAdScheduling] = useState<'always' | 'business_hours'>(
        ts.ad_scheduling ?? 'always',
    );

    // Targeting & CRM Audiences (Structured Geo, Languages & Audience Builder)
    const initialGeoCountries = useMemo<string[]>(() => {
        if (Array.isArray(ts.geo_countries) && ts.geo_countries.length > 0) {
            return ts.geo_countries.map((c) => c.toUpperCase());
        }
        if (ts.locations) {
            const matched = ts.locations
                .split(',')
                .map((part) => findCountryByCodeOrName(part))
                .filter((c): c is NonNullable<typeof c> => Boolean(c))
                .map((c) => c.code);
            if (matched.length > 0) return Array.from(new Set(matched));
        }
        return ['US', 'CA'];
    }, []);

    const [geoCountries, setGeoCountries] = useState<string[]>(initialGeoCountries);
    const [geoCities, setGeoCities] = useState<GeoCityTarget[]>(
        Array.isArray(ts.geo_cities) ? ts.geo_cities : [],
    );
    const [geoExcludedCountries, setGeoExcludedCountries] = useState<string[]>(
        Array.isArray(ts.geo_excluded_countries)
            ? ts.geo_excluded_countries.map((c) => c.toUpperCase())
            : [],
    );
    const [geoExcludedCities, setGeoExcludedCities] = useState<GeoCityTarget[]>(
        Array.isArray(ts.geo_excluded_cities) ? ts.geo_excluded_cities : [],
    );
    const [geoPresenceType, setGeoPresenceType] = useState<GeoPresenceType>(
        ts.geo_presence_type ?? 'living_or_recently_in',
    );
    const [geoActionMode, setGeoActionMode] = useState<'include' | 'exclude'>('include');
    const [pickerCountryCode, setPickerCountryCode] = useState<string>('US');
    const [cityCountryCode, setCityCountryCode] = useState<string>(
        initialGeoCountries[0] ?? 'US',
    );
    const [citySelectValue, setCitySelectValue] = useState<string>(
        (MAJOR_CITIES_BY_COUNTRY[initialGeoCountries[0] ?? 'US'] ?? [])[0] ?? '__custom__',
    );
    const [customCityName, setCustomCityName] = useState<string>('');
    const [cityRadiusKm, setCityRadiusKm] = useState<number>(25);

    const [selectedLanguages, setSelectedLanguages] = useState<string[]>(() => {
        if (ts.languages) {
            const parsed = ts.languages
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
            if (parsed.length > 0) return parsed;
        }
        return ['English'];
    });
    const [languagePicker, setLanguagePicker] = useState<string>('Arabic');
    const [audienceFunnelStage, setAudienceFunnelStage] = useState<AudienceFunnelStage>(
        ts.audience_funnel_stage ?? 'prospecting',
    );
    const [audienceSegments, setAudienceSegments] = useState<string[]>(
        Array.isArray(ts.audience_segments) ? ts.audience_segments : [],
    );
    const [selectedAudiencePreset, setSelectedAudiencePreset] = useState<string>('');

    const locations = useMemo(
        () =>
            formatGeoLocationsSummary(
                geoCountries,
                geoCities,
                geoExcludedCountries,
                geoExcludedCities,
            ),
        [geoCountries, geoCities, geoExcludedCountries, geoExcludedCities],
    );
    const languages = useMemo(() => selectedLanguages.join(', '), [selectedLanguages]);

    const handleAddCountry = (code: string) => {
        const normalized = code.trim().toUpperCase();
        if (!normalized || !ISO_COUNTRIES.some((c) => c.code === normalized)) return;

        if (geoActionMode === 'include') {
            setGeoCountries((prev) => (prev.includes(normalized) ? prev : [...prev, normalized]));
            setGeoExcludedCountries((prev) => prev.filter((c) => c !== normalized));
            setCityCountryCode(normalized);
            const firstCity = MAJOR_CITIES_BY_COUNTRY[normalized]?.[0] ?? '__custom__';
            setCitySelectValue(firstCity);
        } else {
            setGeoExcludedCountries((prev) =>
                prev.includes(normalized) ? prev : [...prev, normalized],
            );
            setGeoCountries((prev) => prev.filter((c) => c !== normalized));
        }
    };

    const handleAddRegionPreset = (codes: string[]) => {
        setGeoCountries((prev) => Array.from(new Set([...prev, ...codes])));
    };

    const handleCityCountryChange = (code: string) => {
        setCityCountryCode(code);
        const cities = MAJOR_CITIES_BY_COUNTRY[code] ?? [];
        setCitySelectValue(cities[0] ?? '__custom__');
        setCustomCityName('');
    };

    const handleAddCity = () => {
        const validCountry = ISO_COUNTRIES.find((c) => c.code === cityCountryCode);
        if (!validCountry) return;

        const cityName =
            citySelectValue === '__custom__' ? customCityName.trim() : citySelectValue.trim();
        if (!cityName) return;

        const entry: GeoCityTarget = {
            name: cityName,
            country_code: validCountry.code,
            radius_km: Number(cityRadiusKm) || 0,
        };

        const matchesSame = (c: GeoCityTarget) =>
            c.name.toLowerCase() === entry.name.toLowerCase() &&
            c.country_code === entry.country_code;

        if (geoActionMode === 'include') {
            setGeoCities((prev) => (prev.some(matchesSame) ? prev : [...prev, entry]));
        } else {
            setGeoExcludedCities((prev) => (prev.some(matchesSame) ? prev : [...prev, entry]));
        }

        if (citySelectValue === '__custom__') setCustomCityName('');
    };

    const handleAddLanguage = (lang: string) => {
        if (!lang || selectedLanguages.includes(lang)) return;
        setSelectedLanguages((prev) => [...prev, lang]);
    };

    const handleApplyAudiencePreset = (presetId: string) => {
        setSelectedAudiencePreset(presetId);
        const preset = AUDIENCE_PRESETS.find((p) => p.id === presetId);
        if (!preset) return;

        const existing = interestsOrKeywords
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
        const mergedInterests = Array.from(new Set([...existing, ...preset.interests]));
        setInterestsOrKeywords(mergedInterests.join(', '));
        setAudienceSegments((prev) => Array.from(new Set([...prev, ...preset.segments])));
    };

    const toggleBehaviorSegment = (seg: string) => {
        setAudienceSegments((prev) =>
            prev.includes(seg) ? prev.filter((item) => item !== seg) : [...prev, seg],
        );
    };
    const [ageMin, setAgeMin] = useState(String(ts.age_min ?? 21));
    const [ageMax, setAgeMax] = useState(String(ts.age_max ?? 65));
    const [gender, setGender] = useState<'all' | 'male' | 'female'>(ts.gender ?? 'all');
    const [interestsOrKeywords, setInterestsOrKeywords] = useState(
        (campaign?.platform ?? defaultPlatform) === 'google'
            ? ts.keywords ?? ''
            : ts.audience_interests ?? '',
    );
    const [matchType, setMatchType] = useState<'broad' | 'phrase' | 'exact'>(
        ts.match_type ?? 'phrase',
    );
    const [negativeKeywords, setNegativeKeywords] = useState(ts.negative_keywords ?? '');
    const [lookalikePct, setLookalikePct] = useState(
        ts.lookalike_pct ? String(ts.lookalike_pct) : '',
    );
    const [retargetingListId, setRetargetingListId] = useState(
        ts.retargeting_list_id ? String(ts.retargeting_list_id) : '',
    );
    const [excludedListId, setExcludedListId] = useState(
        ts.excluded_list_id ? String(ts.excluded_list_id) : '',
    );
    const [placements, setPlacements] = useState<string[]>(
        Array.isArray(ts.placements) && ts.placements.length > 0
            ? ts.placements
            : (campaign?.platform ?? defaultPlatform) === 'google'
              ? ['google_search', 'search_partners']
              : ['facebook_feed', 'instagram_feed', 'instagram_reels'],
    );

    // Creative & AI Copy
    const [creativeFormat, setCreativeFormat] = useState<
        'single_image' | 'video' | 'carousel' | 'responsive_search'
    >(
        ts.creative_format ??
            ((campaign?.platform ?? defaultPlatform) === 'google'
                ? 'responsive_search'
                : 'single_image'),
    );
    const [headline, setHeadline] = useState(campaign?.ad_headline ?? '');
    const [secondaryHeadline, setSecondaryHeadline] = useState(ts.secondary_headline ?? '');
    const [primaryText, setPrimaryText] = useState(campaign?.ad_primary_text ?? '');
    const [descriptionLine2, setDescriptionLine2] = useState(ts.description_line_2 ?? '');
    const [cta, setCta] = useState(campaign?.call_to_action ?? 'LEARN_MORE');
    const [mediaUrl, setMediaUrl] = useState(ts.media_url ?? '');
    const [uploadingMedia, setUploadingMedia] = useState(false);
    const [mediaUploadError, setMediaUploadError] = useState<string | null>(null);
    const mediaInputRef = useRef<HTMLInputElement | null>(null);
    const [displayPath, setDisplayPath] = useState(ts.display_path ?? '');
    const isVideoMedia = /\.(mp4|mov|webm)(\?.*)?$/i.test(mediaUrl.trim());

    const handleCreativeFileUpload = async (file: File | null) => {
        if (!file) return;
        setUploadingMedia(true);
        setMediaUploadError(null);
        const formData = new FormData();
        formData.append('file', file);
        try {
            const res = await axios.post<{ ok: boolean; url: string }>(
                '/ads/creatives/upload',
                formData,
                { headers: { 'Content-Type': 'multipart/form-data' } },
            );
            if (res.data?.url) {
                setMediaUrl(res.data.url);
            }
        } catch (err: unknown) {
            const msg =
                axios.isAxiosError(err) && err.response?.data?.message
                    ? String(err.response.data.message)
                    : 'Unable to upload creative file (max 10 MB, PNG/JPG/WEBP/GIF/MP4/WEBM).';
            setMediaUploadError(msg);
        } finally {
            setUploadingMedia(false);
            if (mediaInputRef.current) {
                mediaInputRef.current.value = '';
            }
        }
    };

    // Landing URL & UTMs
    const [targetUrl, setTargetUrl] = useState(
        campaign?.target_url ?? websites[0]?.website_url ?? '',
    );
    const [utmSource, setUtmSource] = useState(
        campaign?.utm_source ?? ((campaign?.platform ?? defaultPlatform) === 'google' ? 'google' : 'facebook'),
    );
    const [utmMedium, setUtmMedium] = useState(
        campaign?.utm_medium ?? ((campaign?.platform ?? defaultPlatform) === 'google' ? 'cpc' : 'paid_social'),
    );
    const [utmCampaign, setUtmCampaign] = useState(campaign?.utm_campaign ?? '');
    const [utmContent, setUtmContent] = useState(campaign?.utm_content ?? '');
    const [utmTerm, setUtmTerm] = useState(ts.utm_term ?? '');

    // Recorded Performance (Edit mode)
    const [spend, setSpend] = useState(String(campaign?.spend ?? 0));
    const [impressions, setImpressions] = useState(String(campaign?.impressions ?? 0));
    const [clicks, setClicks] = useState(String(campaign?.clicks ?? 0));
    const [conversions, setConversions] = useState(String(campaign?.conversions ?? 0));
    const [leadsCount, setLeadsCount] = useState(String(campaign?.leads_count ?? 0));
    const [revenueAttributed, setRevenueAttributed] = useState(
        String(campaign?.revenue_attributed ?? 0),
    );

    // UI States
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [aiGenerating, setAiGenerating] = useState(false);
    const [aiVariants, setAiVariants] = useState<AdCopyVariant[]>([]);
    const [aiProvider, setAiProvider] = useState<string | null>(null);
    const [copiedUrl, setCopiedUrl] = useState(false);

    const selectedWebsite = websites.find((w) => String(w.id) === websiteId) ?? null;
    const platformAccounts = accounts.filter((a) => a.platform === platform);
    const placementOptions = platform === 'google' ? GOOGLE_PLACEMENTS : META_PLACEMENTS;

    const switchPlatform = (next: AdPlatform) => {
        setPlatform(next);
        setUtmSource(next === 'google' ? 'google' : 'facebook');
        setUtmMedium(next === 'google' ? 'cpc' : 'paid_social');
        const matchingAcc = accounts.find((a) => a.platform === next);
        setAccountId(matchingAcc ? String(matchingAcc.id) : '');
        setPlacements(
            next === 'google'
                ? ['google_search', 'search_partners']
                : ['facebook_feed', 'instagram_feed', 'instagram_reels'],
        );
        if (next === 'google' && creativeFormat === 'single_image') {
            setCreativeFormat('responsive_search');
        } else if (next === 'meta' && creativeFormat === 'responsive_search') {
            setCreativeFormat('single_image');
        }
    };

    const togglePlacement = (key: string) => {
        setPlacements((prev) =>
            prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key],
        );
    };

    const finalTaggedUrl = useMemo(() => {
        const base = targetUrl.trim() || selectedWebsite?.website_url || 'https://example.com';
        const sep = base.includes('?') ? '&' : '?';
        const params = new URLSearchParams();
        if (utmSource.trim()) params.set('utm_source', utmSource.trim());
        if (utmMedium.trim()) params.set('utm_medium', utmMedium.trim());
        const slugName = name
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '');
        if (utmCampaign.trim() || slugName) {
            params.set('utm_campaign', utmCampaign.trim() || slugName);
        }
        if (utmContent.trim()) params.set('utm_content', utmContent.trim());
        if (utmTerm.trim()) params.set('utm_term', utmTerm.trim());
        const q = params.toString();
        return q ? `${base}${sep}${q}` : base;
    }, [targetUrl, selectedWebsite, utmSource, utmMedium, utmCampaign, name, utmContent, utmTerm]);

    const handleAiGenerateCopy = async () => {
        setAiGenerating(true);
        try {
            const res = await axios.post<{
                headline: string;
                primary_text: string;
                call_to_action: string;
                provider?: string;
                variants?: AdCopyVariant[];
            }>('/ads/generate-copy', {
                platform,
                offer: name.trim() || `${orgName} Growth Offer`,
                objective,
                website_url: targetUrl.trim() || selectedWebsite?.website_url || '',
            });
            setHeadline(res.data.headline);
            setPrimaryText(res.data.primary_text);
            if (res.data.call_to_action) setCta(res.data.call_to_action);
            setAiVariants(res.data.variants ?? []);
            setAiProvider(res.data.provider ?? null);
        } catch {
            // Keep existing form inputs intact
        } finally {
            setAiGenerating(false);
        }
    };

    const submitCampaignForm = (launchNow: boolean) => {
        if (!name.trim()) {
            setError('Campaign name is required.');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
        }
        setSaving(true);
        setError(null);

        const targetingSummary: AdTargetingSummary = {
            locations: locations.trim(),
            geo_countries: geoCountries,
            geo_cities: geoCities,
            geo_excluded_countries: geoExcludedCountries,
            geo_excluded_cities: geoExcludedCities,
            geo_presence_type: geoPresenceType,
            languages: languages.trim(),
            age_min: Number(ageMin || 18),
            age_max: Number(ageMax || 65),
            age_range: `${ageMin || 18}-${ageMax || 65}`,
            gender,
            audience_funnel_stage: audienceFunnelStage,
            audience_segments: audienceSegments,
            audience_interests: platform === 'meta' ? interestsOrKeywords.trim() : undefined,
            keywords: platform === 'google' ? interestsOrKeywords.trim() : undefined,
            match_type: platform === 'google' ? matchType : undefined,
            negative_keywords: platform === 'google' ? negativeKeywords.trim() : undefined,
            lookalike_pct: platform === 'meta' && lookalikePct ? Number(lookalikePct) : null,
            retargeting_list_id: retargetingListId ? Number(retargetingListId) : null,
            excluded_list_id: excludedListId ? Number(excludedListId) : null,
            placements,
            devices,
            ad_scheduling: adScheduling,
            bid_strategy: bidStrategy,
            bid_amount: bidAmount ? Number(bidAmount) : null,
            daily_spend_cap: dailySpendCap ? Number(dailySpendCap) : null,
            conversion_event: conversionEvent,
            attribution_window: attributionWindow,
            frequency_cap: frequencyCap.trim(),
            creative_format: creativeFormat,
            media_url: mediaUrl.trim() || undefined,
            display_path: displayPath.trim() || undefined,
            secondary_headline: secondaryHeadline.trim() || undefined,
            description_line_2: descriptionLine2.trim() || undefined,
            utm_term: utmTerm.trim() || undefined,
        };

        const payload = {
            platform,
            ad_account_id: accountId ? Number(accountId) : null,
            ad_website_id: websiteId ? Number(websiteId) : null,
            name: name.trim(),
            objective,
            status: launchNow ? 'active' : status,
            launch_now: launchNow,
            budget_type: budgetType,
            budget_amount: Number(budgetAmount || 0),
            currency: currency.toUpperCase(),
            target_url: targetUrl.trim() || null,
            utm_source: utmSource.trim() || null,
            utm_medium: utmMedium.trim() || null,
            utm_campaign: utmCampaign.trim() || null,
            utm_content: utmContent.trim() || null,
            ad_headline: headline.trim() || null,
            ad_primary_text: primaryText.trim() || null,
            call_to_action: cta,
            targeting_summary: targetingSummary,
            start_date: startDate || null,
            end_date: endDate || null,
            ...(isEdit
                ? {
                      spend: Number(spend || 0),
                      impressions: Number(impressions || 0),
                      clicks: Number(clicks || 0),
                      conversions: Number(conversions || 0),
                      leads_count: Number(leadsCount || 0),
                      revenue_attributed: Number(revenueAttributed || 0),
                  }
                : {}),
        };

        const opts = {
            onError: (errs: Record<string, string>) => {
                setError(Object.values(errs)[0] || 'Unable to save campaign.');
            },
            onFinish: () => setSaving(false),
        };

        if (isEdit && campaign) {
            router.put(
                `/ads/campaigns/${campaign.id}`,
                payload as unknown as Record<string, any>,
                opts,
            );
        } else {
            router.post(
                '/ads/campaigns',
                payload as unknown as Record<string, any>,
                opts,
            );
        }
    };

    const previewDomain = useMemo(() => {
        try {
            const urlObj = new URL(targetUrl || selectedWebsite?.website_url || 'https://example.com');
            return urlObj.hostname.replace(/^www\./, '');
        } catch {
            return selectedWebsite?.domain || 'yoursite.com';
        }
    }, [targetUrl, selectedWebsite]);

    const readinessChecks = [
        { label: 'Campaign Name', ok: name.trim().length > 0 },
        { label: 'Budget Configured', ok: Number(budgetAmount) > 0 },
        { label: 'Website & Tracking Selected', ok: Boolean(selectedWebsite || targetUrl.trim()) },
        { label: 'Ad Headline & Copy', ok: headline.trim().length > 0 && primaryText.trim().length > 0 },
        { label: 'Connected Ad Account', ok: Boolean(accountId) },
    ];

    return (
        <AppLayout
            title={isEdit ? `Edit Campaign: ${campaign?.name}` : 'Create Ad Campaign Studio'}
            subtitle="Full-page campaign builder for Facebook/Meta Ads & Google Ads with bidding, placements, CRM retargeting, and live creative preview."
            headerIcon={<MousePointerClick className="h-5 w-5 text-[var(--crm-primary)]" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href="/ads"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back to Ads Manager
                    </Link>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={() => submitCampaignForm(false)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                    >
                        <Save className="h-4 w-4" />
                        {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Save Draft'}
                    </button>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={() => submitCampaignForm(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-95 disabled:opacity-50"
                    >
                        <Rocket className="h-4 w-4" />
                        {isEdit ? 'Save & Activate' : 'Create & Launch Campaign'}
                    </button>
                </div>
            }
        >
            <Head title={isEdit ? `Edit ${campaign?.name} — Ads` : 'Create Ad Campaign'} />

            <div className="space-y-4">
                {error && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">
                        {error}
                    </div>
                )}

                <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                    {/* LEFT: Structured Multi-Section Builder */}
                    <div className="space-y-5 xl:col-span-8">
                        {/* 1. Channel, Ad Account & Website */}
                        <section className="polaris-card p-5 space-y-4">
                            <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
                                <div className="flex items-center gap-2">
                                    <Megaphone className="h-4 w-4 text-[var(--crm-accent)]" />
                                    <h2 className="text-[14.5px] font-semibold text-[var(--crm-text)]">
                                        1. Advertising Channel, Account &amp; Tracking Pixel
                                    </h2>
                                </div>
                                <Badge variant={platform === 'meta' ? 'indigo' : 'amber'}>
                                    {platform === 'meta' ? 'Meta / Facebook Ads' : 'Google Ads'}
                                </Badge>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                {(['meta', 'google'] as const).map((plat) => {
                                    const active = platform === plat;
                                    const ready =
                                        plat === 'meta'
                                            ? platformAds.meta_oauth_ready || platformAds.meta_configured
                                            : platformAds.google_oauth_ready || platformAds.google_configured;
                                    return (
                                        <button
                                            key={plat}
                                            type="button"
                                            onClick={() => switchPlatform(plat)}
                                            className={`flex items-start justify-between rounded-xl border p-3.5 text-left transition ${
                                                active
                                                    ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)]/60 ring-1 ring-[var(--crm-accent)]'
                                                    : 'border-[var(--crm-border)] bg-[var(--crm-surface)] hover:border-[var(--crm-border-strong)]'
                                            }`}
                                        >
                                            <div>
                                                <div className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                                                    {plat === 'meta' ? 'Facebook / Meta Ads' : 'Google Ads'}
                                                </div>
                                                <div className="mt-0.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                    {plat === 'meta'
                                                        ? 'Feed, Reels, Stories, Messenger + Meta CAPI'
                                                        : 'Google Search, Display, YouTube + Lead Forms'}
                                                </div>
                                            </div>
                                            <span
                                                className={`mt-0.5 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                                    ready
                                                        ? 'bg-emerald-50 text-emerald-700'
                                                        : 'bg-slate-100 text-slate-600'
                                                }`}
                                            >
                                                {ready ? 'Auth Ready' : 'Manual / Local'}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label className={labelCls}>Connected Ad Account</label>
                                    <select
                                        value={accountId}
                                        onChange={(e) => setAccountId(e.target.value)}
                                        className={inputCls}
                                    >
                                        <option value="">Local / Manual Attribution Only</option>
                                        {platformAccounts.map((acc) => (
                                            <option key={acc.id} value={acc.id}>
                                                {acc.name} ({acc.external_account_id})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>Target Website &amp; Conversion Pixel</label>
                                    <select
                                        value={websiteId}
                                        onChange={(e) => {
                                            setWebsiteId(e.target.value);
                                            const site = websites.find((w) => String(w.id) === e.target.value);
                                            if (site && !targetUrl) setTargetUrl(site.website_url);
                                        }}
                                        className={inputCls}
                                    >
                                        <option value="">None / External Landing Page</option>
                                        {websites.map((w) => (
                                            <option key={w.id} value={w.id}>
                                                {w.name} ({w.domain})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {selectedWebsite && (
                                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2 text-[12px]">
                                    <Globe className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                    <span>
                                        Pixel: <strong>{selectedWebsite.meta_pixel_id || '—'}</strong>
                                    </span>
                                    <span>
                                        CAPI:{' '}
                                        <strong className={selectedWebsite.meta_capi_enabled ? 'text-emerald-700' : ''}>
                                            {selectedWebsite.meta_capi_enabled ? 'Enabled' : 'Off'}
                                        </strong>
                                    </span>
                                    <span>
                                        Google Tag: <strong>{selectedWebsite.google_tag_id || '—'}</strong>
                                    </span>
                                </div>
                            )}
                        </section>

                        {/* 2. Budget, Bidding & Schedule */}
                        <section className="polaris-card p-5 space-y-4">
                            <div className="flex items-center gap-2 border-b border-[var(--crm-border)] pb-3">
                                <Sliders className="h-4 w-4 text-[var(--crm-accent)]" />
                                <h2 className="text-[14.5px] font-semibold text-[var(--crm-text)]">
                                    2. Campaign Identity, Budget, Bidding &amp; Schedule
                                </h2>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <div className="sm:col-span-2">
                                    <label className={labelCls}>Campaign Name *</label>
                                    <input
                                        type="text"
                                        required
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder="e.g. Q4 Enterprise Demo Lead Gen"
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>Objective *</label>
                                    <select
                                        value={objective}
                                        onChange={(e) => setObjective(e.target.value as AdCampaignObjective)}
                                        className={inputCls}
                                    >
                                        <option value="leads">Lead Generation</option>
                                        <option value="conversions">Website Conversions</option>
                                        <option value="sales">Sales &amp; Purchases</option>
                                        <option value="traffic">Website Traffic</option>
                                        <option value="awareness">Brand Awareness</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <div>
                                    <label className={labelCls}>Budget Type</label>
                                    <select
                                        value={budgetType}
                                        onChange={(e) => setBudgetType(e.target.value as 'daily' | 'lifetime')}
                                        className={inputCls}
                                    >
                                        <option value="daily">Daily Budget</option>
                                        <option value="lifetime">Lifetime Budget</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>Budget Amount</label>
                                    <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        value={budgetAmount}
                                        onChange={(e) => setBudgetAmount(e.target.value)}
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>Currency</label>
                                    <select
                                        value={currency}
                                        onChange={(e) => setCurrency(e.target.value)}
                                        className={inputCls}
                                    >
                                        {['USD', 'EUR', 'GBP', 'AED', 'CAD', 'AUD'].map((cur) => (
                                            <option key={cur} value={cur}>
                                                {cur}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>Status</label>
                                    <select
                                        value={status}
                                        onChange={(e) => setStatus(e.target.value as AdCampaignStatus)}
                                        className={inputCls}
                                    >
                                        <option value="draft">Draft</option>
                                        <option value="active">Active</option>
                                        <option value="paused">Paused</option>
                                        <option value="completed">Completed</option>
                                        <option value="archived">Archived</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3.5 sm:grid-cols-4">
                                <div>
                                    <label className={labelCls}>Bidding Strategy</label>
                                    <select
                                        value={bidStrategy}
                                        onChange={(e) =>
                                            setBidStrategy(
                                                e.target.value as NonNullable<AdTargetingSummary['bid_strategy']>,
                                            )
                                        }
                                        className={inputCls}
                                    >
                                        <option value="lowest_cost">Lowest Cost / Auto</option>
                                        <option value="target_cpa">Target CPA</option>
                                        <option value="cost_cap">Cost Per Result Cap</option>
                                        <option value="bid_cap">Manual Bid Cap</option>
                                        <option value="maximize_conversions">Maximize Conversions</option>
                                        <option value="target_roas">Target ROAS</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>Target Bid / CPA ({currency})</label>
                                    <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        value={bidAmount}
                                        onChange={(e) => setBidAmount(e.target.value)}
                                        placeholder="Optional"
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>Conversion Event</label>
                                    <select
                                        value={conversionEvent}
                                        onChange={(e) => setConversionEvent(e.target.value)}
                                        className={inputCls}
                                    >
                                        <option value="Lead">Lead Submitted</option>
                                        <option value="Purchase">Purchase / Deal Won</option>
                                        <option value="CompleteRegistration">Sign Up / Registration</option>
                                        <option value="Schedule">Book Demo / Call</option>
                                        <option value="PageView">Landing Page View</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>Attribution Window</label>
                                    <select
                                        value={attributionWindow}
                                        onChange={(e) => setAttributionWindow(e.target.value)}
                                        className={inputCls}
                                    >
                                        <option value="7d_click_1d_view">7-day click, 1-day view</option>
                                        <option value="1d_click">1-day click</option>
                                        <option value="30d_click">30-day click</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                                <div>
                                    <label className={labelCls}>Start Date</label>
                                    <input
                                        type="date"
                                        value={startDate}
                                        onChange={(e) => setStartDate(e.target.value)}
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>End Date</label>
                                    <input
                                        type="date"
                                        value={endDate}
                                        onChange={(e) => setEndDate(e.target.value)}
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>Delivery Schedule</label>
                                    <select
                                        value={adScheduling}
                                        onChange={(e) =>
                                            setAdScheduling(e.target.value as 'always' | 'business_hours')
                                        }
                                        className={inputCls}
                                    >
                                        <option value="always">Run All Day (24/7)</option>
                                        <option value="business_hours">Business Hours (9–6)</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>Devices</label>
                                    <select
                                        value={devices}
                                        onChange={(e) =>
                                            setDevices(e.target.value as 'all' | 'mobile' | 'desktop')
                                        }
                                        className={inputCls}
                                    >
                                        <option value="all">All Devices</option>
                                        <option value="mobile">Mobile Only</option>
                                        <option value="desktop">Desktop Only</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>Daily Spend Cap</label>
                                    <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        value={dailySpendCap}
                                        onChange={(e) => setDailySpendCap(e.target.value)}
                                        placeholder="Optional"
                                        className={inputCls}
                                    />
                                </div>
                            </div>
                        </section>

                        {/* 3. Audience Targeting, Placements & CRM Lists */}
                        <section className="polaris-card p-5 space-y-5">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] pb-3">
                                <div className="flex items-center gap-2">
                                    <Target className="h-4 w-4 text-[var(--crm-accent)]" />
                                    <h2 className="text-[14.5px] font-semibold text-[var(--crm-text)]">
                                        3. Audience Targeting, Geo Locations &amp; CRM Lists
                                    </h2>
                                </div>
                                <span className="text-[11.5px] font-medium text-[var(--crm-text-muted)]">
                                    {geoCountries.length} {geoCountries.length === 1 ? 'country' : 'countries'} ·{' '}
                                    {geoCities.length} {geoCities.length === 1 ? 'city' : 'cities'}
                                    {geoExcludedCountries.length + geoExcludedCities.length > 0
                                        ? ` · ${geoExcludedCountries.length + geoExcludedCities.length} excluded`
                                        : ''}
                                </span>
                            </div>

                            {/* Structured Geo-Location Builder */}
                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 p-4 space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--crm-text)]">
                                            <Globe className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                            Geo-Location Targeting (Countries &amp; Cities)
                                        </div>
                                        <p className="text-[11.5px] text-[var(--crm-text-muted)]">
                                            Select verified countries from the dropdown, add cities with radius targeting, or exclude specific regions.
                                        </p>
                                    </div>

                                    <div className="inline-flex rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-0.5 text-[12px]">
                                        <button
                                            type="button"
                                            onClick={() => setGeoActionMode('include')}
                                            className={`rounded-md px-2.5 py-1 font-medium transition ${
                                                geoActionMode === 'include'
                                                    ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                            }`}
                                        >
                                            + Include
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setGeoActionMode('exclude')}
                                            className={`rounded-md px-2.5 py-1 font-medium transition ${
                                                geoActionMode === 'exclude'
                                                    ? 'bg-rose-600 text-white'
                                                    : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                            }`}
                                        >
                                            − Exclude
                                        </button>
                                    </div>
                                </div>

                                {/* Location Presence Type + Country Dropdown */}
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                                    <div className="sm:col-span-5">
                                        <label className={labelCls}>Location Presence Option</label>
                                        <select
                                            value={geoPresenceType}
                                            onChange={(e) =>
                                                setGeoPresenceType(e.target.value as GeoPresenceType)
                                            }
                                            className={inputCls}
                                        >
                                            {GEO_PRESENCE_OPTIONS.map((opt) => (
                                                <option key={opt.value} value={opt.value}>
                                                    {opt.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="sm:col-span-7">
                                        <label className={labelCls}>
                                            {geoActionMode === 'include'
                                                ? 'Select Country to Include *'
                                                : 'Select Country to Exclude *'}
                                        </label>
                                        <div className="flex gap-2">
                                            <select
                                                aria-label="Select Country"
                                                value={pickerCountryCode}
                                                onChange={(e) => setPickerCountryCode(e.target.value)}
                                                className={inputCls}
                                            >
                                                {ISO_COUNTRIES.map((country) => (
                                                    <option key={country.code} value={country.code}>
                                                        {country.name} ({country.code}) — {country.region}
                                                    </option>
                                                ))}
                                            </select>
                                            <button
                                                type="button"
                                                onClick={() => handleAddCountry(pickerCountryCode)}
                                                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-2 text-[12.5px] font-semibold transition ${
                                                    geoActionMode === 'include'
                                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)] hover:opacity-90'
                                                        : 'bg-rose-600 text-white hover:bg-rose-700'
                                                }`}
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                {geoActionMode === 'include' ? 'Add Country' : 'Exclude'}
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {/* City + Radius Builder scoped to verified Country Dropdown */}
                                <div className="grid grid-cols-1 gap-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3 sm:grid-cols-12">
                                    <div className="sm:col-span-4">
                                        <label className={labelCls}>City Country (Dropdown)</label>
                                        <select
                                            aria-label="City Country"
                                            value={cityCountryCode}
                                            onChange={(e) => handleCityCountryChange(e.target.value)}
                                            className={inputCls}
                                        >
                                            {ISO_COUNTRIES.map((country) => (
                                                <option key={country.code} value={country.code}>
                                                    {country.name} ({country.code})
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="sm:col-span-4">
                                        <label className={labelCls}>City Selection</label>
                                        <select
                                            aria-label="Select City"
                                            value={citySelectValue}
                                            onChange={(e) => setCitySelectValue(e.target.value)}
                                            className={inputCls}
                                        >
                                            {(MAJOR_CITIES_BY_COUNTRY[cityCountryCode] ?? []).map((city) => (
                                                <option key={city} value={city}>
                                                    {city}
                                                </option>
                                            ))}
                                            <option value="__custom__">Other / Custom City...</option>
                                        </select>
                                        {citySelectValue === '__custom__' && (
                                            <input
                                                type="text"
                                                value={customCityName}
                                                onChange={(e) => setCustomCityName(e.target.value)}
                                                placeholder={`Enter city in ${getCountryName(cityCountryCode)}`}
                                                className={`${inputCls} mt-2`}
                                            />
                                        )}
                                    </div>

                                    <div className="sm:col-span-2">
                                        <label className={labelCls}>Radius</label>
                                        <select
                                            aria-label="City Radius"
                                            value={cityRadiusKm}
                                            onChange={(e) => setCityRadiusKm(Number(e.target.value))}
                                            className={inputCls}
                                        >
                                            {CITY_RADIUS_OPTIONS.map((r) => (
                                                <option key={r.value} value={r.value}>
                                                    {r.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="flex items-end sm:col-span-2">
                                        <button
                                            type="button"
                                            onClick={handleAddCity}
                                            className="inline-flex h-[38px] w-full items-center justify-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] px-3 text-[12.5px] font-semibold text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:text-[var(--crm-accent)]"
                                        >
                                            <MapPin className="h-3.5 w-3.5" />
                                            Add City
                                        </button>
                                    </div>
                                </div>

                                {/* Regional Quick Packs */}
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        Region Presets:
                                    </span>
                                    {GEO_REGION_PRESETS.map((preset) => (
                                        <button
                                            key={preset.key}
                                            type="button"
                                            onClick={() => handleAddRegionPreset(preset.countries)}
                                            className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:text-[var(--crm-accent)]"
                                        >
                                            + {preset.label}
                                        </button>
                                    ))}
                                </div>

                                {/* Active Selected Geo Location Chips */}
                                <div className="space-y-2 border-t border-[var(--crm-border)] pt-3">
                                    <div className="flex flex-wrap gap-1.5">
                                        {geoCountries.map((code) => (
                                            <span
                                                key={code}
                                                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11.5px] font-medium text-emerald-700 dark:text-emerald-300"
                                            >
                                                <Globe className="h-3 w-3" />
                                                <span>
                                                    {getCountryName(code)} ({code})
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setGeoCountries((prev) =>
                                                            prev.filter((c) => c !== code),
                                                        )
                                                    }
                                                    className="rounded-full p-0.5 hover:bg-emerald-500/20"
                                                    aria-label={`Remove ${getCountryName(code)}`}
                                                >
                                                    <X className="h-3 w-3" />
                                                </button>
                                            </span>
                                        ))}

                                        {geoCities.map((city) => (
                                            <span
                                                key={`${city.country_code}-${city.name}`}
                                                className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[11.5px] font-medium text-indigo-700 dark:text-indigo-300"
                                            >
                                                <MapPin className="h-3 w-3" />
                                                <span>
                                                    {city.name}, {city.country_code}
                                                    {city.radius_km > 0 ? ` (+${city.radius_km} km)` : ''}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setGeoCities((prev) =>
                                                            prev.filter(
                                                                (c) =>
                                                                    !(
                                                                        c.name === city.name &&
                                                                        c.country_code === city.country_code
                                                                    ),
                                                            ),
                                                        )
                                                    }
                                                    className="rounded-full p-0.5 hover:bg-indigo-500/20"
                                                    aria-label={`Remove ${city.name}`}
                                                >
                                                    <X className="h-3 w-3" />
                                                </button>
                                            </span>
                                        ))}

                                        {geoExcludedCountries.map((code) => (
                                            <span
                                                key={`excl-${code}`}
                                                className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11.5px] font-medium text-rose-700 dark:text-rose-300"
                                            >
                                                <Ban className="h-3 w-3" />
                                                <span>
                                                    Exclude: {getCountryName(code)} ({code})
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setGeoExcludedCountries((prev) =>
                                                            prev.filter((c) => c !== code),
                                                        )
                                                    }
                                                    className="rounded-full p-0.5 hover:bg-rose-500/20"
                                                >
                                                    <X className="h-3 w-3" />
                                                </button>
                                            </span>
                                        ))}

                                        {geoExcludedCities.map((city) => (
                                            <span
                                                key={`excl-${city.country_code}-${city.name}`}
                                                className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11.5px] font-medium text-rose-700 dark:text-rose-300"
                                            >
                                                <Ban className="h-3 w-3" />
                                                <span>
                                                    Exclude: {city.name}, {city.country_code}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setGeoExcludedCities((prev) =>
                                                            prev.filter(
                                                                (c) =>
                                                                    !(
                                                                        c.name === city.name &&
                                                                        c.country_code === city.country_code
                                                                    ),
                                                            ),
                                                        )
                                                    }
                                                    className="rounded-full p-0.5 hover:bg-rose-500/20"
                                                >
                                                    <X className="h-3 w-3" />
                                                </button>
                                            </span>
                                        ))}

                                        {geoCountries.length === 0 &&
                                            geoCities.length === 0 && (
                                                <span className="text-[12px] text-amber-600 dark:text-amber-400">
                                                    Select at least one country or city from the dropdowns above.
                                                </span>
                                            )}
                                    </div>
                                </div>
                            </div>

                            {/* Languages, Demographics & Frequency */}
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                                <div className="sm:col-span-2">
                                    <label className={labelCls}>Target Languages (Dropdown)</label>
                                    <div className="flex gap-2">
                                        <select
                                            value={languagePicker}
                                            onChange={(e) => setLanguagePicker(e.target.value)}
                                            className={inputCls}
                                        >
                                            {AD_LANGUAGES.map((lang) => (
                                                <option key={lang} value={lang}>
                                                    {lang}
                                                </option>
                                            ))}
                                        </select>
                                        <button
                                            type="button"
                                            onClick={() => handleAddLanguage(languagePicker)}
                                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] px-3 text-[12px] font-semibold text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                            Add
                                        </button>
                                    </div>
                                    <div className="mt-2 flex flex-wrap gap-1.5">
                                        {selectedLanguages.map((lang) => (
                                            <span
                                                key={lang}
                                                className="inline-flex items-center gap-1 rounded-full border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--crm-text)]"
                                            >
                                                {lang}
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setSelectedLanguages((prev) =>
                                                            prev.filter((l) => l !== lang),
                                                        )
                                                    }
                                                    className="text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                >
                                                    <X className="h-3 w-3" />
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                </div>
                                <div>
                                    <label className={labelCls}>Gender</label>
                                    <select
                                        value={gender}
                                        onChange={(e) => setGender(e.target.value as 'all' | 'male' | 'female')}
                                        className={inputCls}
                                    >
                                        <option value="all">All Genders</option>
                                        <option value="male">Male</option>
                                        <option value="female">Female</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>Audience Funnel Strategy</label>
                                    <select
                                        value={audienceFunnelStage}
                                        onChange={(e) =>
                                            setAudienceFunnelStage(e.target.value as AudienceFunnelStage)
                                        }
                                        className={inputCls}
                                    >
                                        {AUDIENCE_FUNNEL_STAGES.map((stage) => (
                                            <option key={stage.value} value={stage.value}>
                                                {stage.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                                <div>
                                    <label className={labelCls}>Min Age</label>
                                    <input
                                        type="number"
                                        min={18}
                                        max={65}
                                        value={ageMin}
                                        onChange={(e) => setAgeMin(e.target.value)}
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>Max Age</label>
                                    <input
                                        type="number"
                                        min={18}
                                        max={65}
                                        value={ageMax}
                                        onChange={(e) => setAgeMax(e.target.value)}
                                        className={inputCls}
                                    />
                                </div>
                                <div className="sm:col-span-2">
                                    <label className={labelCls}>Frequency Cap</label>
                                    <input
                                        type="text"
                                        value={frequencyCap}
                                        onChange={(e) => setFrequencyCap(e.target.value)}
                                        placeholder="3 impressions per 7 days"
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            {/* Audience Presets & Behavioral Intent Segments */}
                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/30 p-4 space-y-3">
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <div>
                                        <label className={labelCls}>
                                            Quick Audience Preset Library
                                        </label>
                                        <select
                                            value={selectedAudiencePreset}
                                            onChange={(e) => handleApplyAudiencePreset(e.target.value)}
                                            className={inputCls}
                                        >
                                            <option value="">Choose a curated audience pack...</option>
                                            {AUDIENCE_PRESETS.map((preset) => (
                                                <option key={preset.id} value={preset.id}>
                                                    [{preset.category}] {preset.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className={labelCls}>
                                            High-Intent Behavioral Segments
                                        </label>
                                        <div className="flex flex-wrap gap-1.5">
                                            {BEHAVIOR_SEGMENT_OPTIONS.map((seg) => {
                                                const active = audienceSegments.includes(seg);
                                                return (
                                                    <button
                                                        key={seg}
                                                        type="button"
                                                        onClick={() => toggleBehaviorSegment(seg)}
                                                        className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                                                            active
                                                                ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/12 text-[var(--crm-accent)]'
                                                                : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                                        }`}
                                                    >
                                                        {active ? '✓ ' : '+ '}
                                                        {seg}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {platform === 'google' ? (
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                    <div className="sm:col-span-2">
                                        <label className={labelCls}>Search Keywords (comma separated)</label>
                                        <input
                                            type="text"
                                            value={interestsOrKeywords}
                                            onChange={(e) => setInterestsOrKeywords(e.target.value)}
                                            placeholder="b2b crm software, sales pipeline platform"
                                            className={inputCls}
                                        />
                                    </div>
                                    <div>
                                        <label className={labelCls}>Keyword Match Type</label>
                                        <select
                                            value={matchType}
                                            onChange={(e) =>
                                                setMatchType(e.target.value as 'broad' | 'phrase' | 'exact')
                                            }
                                            className={inputCls}
                                        >
                                            <option value="phrase">Phrase Match (&quot;keyword&quot;)</option>
                                            <option value="exact">Exact Match ([keyword])</option>
                                            <option value="broad">Broad Match</option>
                                        </select>
                                    </div>
                                    <div className="sm:col-span-3">
                                        <label className={labelCls}>Negative Keywords (exclude searches)</label>
                                        <input
                                            type="text"
                                            value={negativeKeywords}
                                            onChange={(e) => setNegativeKeywords(e.target.value)}
                                            placeholder="free, open source, jobs, internship"
                                            className={inputCls}
                                        />
                                    </div>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                    <div className="sm:col-span-2">
                                        <label className={labelCls}>Detailed Interests / Behaviors</label>
                                        <input
                                            type="text"
                                            value={interestsOrKeywords}
                                            onChange={(e) => setInterestsOrKeywords(e.target.value)}
                                            placeholder="SaaS Founders, Revenue Operations, B2B Marketing"
                                            className={inputCls}
                                        />
                                    </div>
                                    <div>
                                        <label className={labelCls}>Lookalike Expansion %</label>
                                        <select
                                            value={lookalikePct}
                                            onChange={(e) => setLookalikePct(e.target.value)}
                                            className={inputCls}
                                        >
                                            <option value="">None (Exact Targeting)</option>
                                            <option value="1">1% Lookalike (Tightest)</option>
                                            <option value="2">2% Lookalike (Balanced)</option>
                                            <option value="5">5% Lookalike (Broad Reach)</option>
                                            <option value="10">10% Lookalike (Scale)</option>
                                        </select>
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label className={labelCls}>
                                        Include CRM Custom / Retargeting List
                                    </label>
                                    <select
                                        value={retargetingListId}
                                        onChange={(e) => setRetargetingListId(e.target.value)}
                                        className={inputCls}
                                    >
                                        <option value="">All Prospects (No list filter)</option>
                                        {contactLists.map((l) => (
                                            <option key={l.id} value={l.id}>
                                                {l.name} ({l.contacts_count ?? 0} contacts)
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>
                                        Exclude CRM List (e.g. Existing Customers)
                                    </label>
                                    <select
                                        value={excludedListId}
                                        onChange={(e) => setExcludedListId(e.target.value)}
                                        className={inputCls}
                                    >
                                        <option value="">No Exclusions</option>
                                        {contactLists.map((l) => (
                                            <option key={l.id} value={l.id}>
                                                {l.name} ({l.contacts_count ?? 0} contacts)
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className={labelCls}>Ad Placements</label>
                                <div className="flex flex-wrap gap-2">
                                    {placementOptions.map((pl) => {
                                        const selected = placements.includes(pl.key);
                                        return (
                                            <button
                                                key={pl.key}
                                                type="button"
                                                onClick={() => togglePlacement(pl.key)}
                                                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition ${
                                                    selected
                                                        ? 'border-[var(--crm-accent)] bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                        : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                                }`}
                                            >
                                                {selected && <Check className="h-3.5 w-3.5" />}
                                                {pl.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </section>

                        {/* 4. Ad Creative & 3-Variant AI Copy Studio */}
                        <section className="polaris-card p-5 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] pb-3">
                                <div className="flex items-center gap-2">
                                    <Layers className="h-4 w-4 text-[var(--crm-accent)]" />
                                    <h2 className="text-[14.5px] font-semibold text-[var(--crm-text)]">
                                        4. Ad Creative Studio &amp; AI Copy Generator
                                        {aiProvider ? ` (${aiProvider})` : ''}
                                    </h2>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleAiGenerateCopy}
                                    disabled={aiGenerating}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-accent)] hover:border-[var(--crm-accent)]"
                                >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    {aiGenerating ? 'Generating 3 Variants...' : 'AI Generate 3 A/B Variants'}
                                </button>
                            </div>

                            {aiVariants.length > 0 && (
                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                                    {aiVariants.map((variant, idx) => {
                                        const selected =
                                            headline === variant.headline &&
                                            primaryText === variant.primary_text;
                                        return (
                                            <button
                                                key={`${variant.angle}-${idx}`}
                                                type="button"
                                                onClick={() => {
                                                    setHeadline(variant.headline);
                                                    setPrimaryText(variant.primary_text);
                                                    setCta(variant.call_to_action || 'LEARN_MORE');
                                                }}
                                                className={`rounded-lg border p-3 text-left transition ${
                                                    selected
                                                        ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-muted)]/60 ring-1 ring-[var(--crm-accent)]'
                                                        : 'border-[var(--crm-border)] bg-[var(--crm-surface)] hover:border-[var(--crm-border-strong)]'
                                                }`}
                                            >
                                                <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--crm-accent)]">
                                                    {variant.angle}
                                                </div>
                                                <div className="mt-0.5 line-clamp-1 text-[12.5px] font-semibold text-[var(--crm-text)]">
                                                    {variant.headline}
                                                </div>
                                                <div className="mt-1 line-clamp-2 text-[11px] text-[var(--crm-text-muted)]">
                                                    {variant.primary_text}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <div>
                                    <label className={labelCls}>Creative Format</label>
                                    <select
                                        value={creativeFormat}
                                        onChange={(e) =>
                                            setCreativeFormat(
                                                e.target.value as
                                                    | 'single_image'
                                                    | 'video'
                                                    | 'carousel'
                                                    | 'responsive_search',
                                            )
                                        }
                                        className={inputCls}
                                    >
                                        <option value="single_image">Single Image Ad</option>
                                        <option value="video">Video Ad</option>
                                        <option value="carousel">Carousel Multi-Card</option>
                                        <option value="responsive_search">Responsive Search Ad</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>Call To Action Button</label>
                                    <select
                                        value={cta}
                                        onChange={(e) => setCta(e.target.value)}
                                        className={inputCls}
                                    >
                                        <option value="LEARN_MORE">Learn More</option>
                                        <option value="SIGN_UP">Sign Up</option>
                                        <option value="GET_QUOTE">Get Quote</option>
                                        <option value="BOOK_NOW">Book Now</option>
                                        <option value="CONTACT_US">Contact Us</option>
                                        <option value="APPLY_NOW">Apply Now</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelCls}>Display Path / Vanity Slug</label>
                                    <input
                                        type="text"
                                        value={displayPath}
                                        onChange={(e) => setDisplayPath(e.target.value)}
                                        placeholder="demo / enterprise"
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label className={labelCls}>Primary Headline</label>
                                    <input
                                        type="text"
                                        value={headline}
                                        onChange={(e) => setHeadline(e.target.value)}
                                        placeholder="Close Enterprise Deals 2x Faster"
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>Secondary Headline (A/B or Search H2)</label>
                                    <input
                                        type="text"
                                        value={secondaryHeadline}
                                        onChange={(e) => setSecondaryHeadline(e.target.value)}
                                        placeholder="Book a 15-Minute Live Demo"
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className={labelCls}>Primary Ad Copy / Body Text</label>
                                <textarea
                                    rows={3}
                                    value={primaryText}
                                    onChange={(e) => setPrimaryText(e.target.value)}
                                    placeholder="Write compelling ad copy highlighting outcomes, social proof, and your CTA..."
                                    className={inputCls}
                                />
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label className={labelCls}>Description Line 2 / Newsfeed Link Desc.</label>
                                    <input
                                        type="text"
                                        value={descriptionLine2}
                                        onChange={(e) => setDescriptionLine2(e.target.value)}
                                        placeholder="Trusted by 500+ B2B revenue teams. Start free."
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>Creative Image / Video URL (optional)</label>
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            value={mediaUrl}
                                            onChange={(e) => {
                                                setMediaUrl(e.target.value);
                                                if (mediaUploadError) setMediaUploadError(null);
                                            }}
                                            placeholder="https://cdn.yoursite.com/ads/hero-banner.jpg"
                                            className={inputCls}
                                        />
                                        <input
                                            ref={mediaInputRef}
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/quicktime,video/webm"
                                            onChange={(e) =>
                                                handleCreativeFileUpload(e.target.files?.[0] ?? null)
                                            }
                                            className="hidden"
                                        />
                                        <button
                                            type="button"
                                            disabled={uploadingMedia}
                                            onClick={() => mediaInputRef.current?.click()}
                                            className="inline-flex h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[12.5px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                        >
                                            <Upload className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                            {uploadingMedia ? 'Uploading...' : 'Upload'}
                                        </button>
                                    </div>
                                    {mediaUploadError && (
                                        <p className="mt-1 text-[11.5px] text-rose-600 dark:text-rose-400">
                                            {mediaUploadError}
                                        </p>
                                    )}
                                    {mediaUrl.trim() && (
                                        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-2.5 py-1.5">
                                            <div className="flex min-w-0 items-center gap-2">
                                                {isVideoMedia ? (
                                                    <video
                                                        src={mediaUrl}
                                                        className="h-8 w-8 shrink-0 rounded object-cover"
                                                    />
                                                ) : (
                                                    <img
                                                        src={mediaUrl}
                                                        alt="Uploaded creative thumbnail"
                                                        className="h-8 w-8 shrink-0 rounded object-cover"
                                                    />
                                                )}
                                                <span className="truncate text-[11.5px] text-[var(--crm-text-muted)]">
                                                    Creative media attached
                                                </span>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setMediaUrl('')}
                                                className="rounded p-0.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] hover:text-[var(--crm-text)]"
                                                aria-label="Clear creative media"
                                            >
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </section>

                        {/* 5. Destination URL & Full UTM Attribution */}
                        <section className="polaris-card p-5 space-y-4">
                            <div className="flex items-center gap-2 border-b border-[var(--crm-border)] pb-3">
                                <Settings2 className="h-4 w-4 text-[var(--crm-accent)]" />
                                <h2 className="text-[14.5px] font-semibold text-[var(--crm-text)]">
                                    5. Landing Page URL &amp; UTM Attribution Tagging
                                </h2>
                            </div>

                            <div>
                                <label className={labelCls}>Destination Landing Page URL</label>
                                <input
                                    type="text"
                                    value={targetUrl}
                                    onChange={(e) => setTargetUrl(e.target.value)}
                                    placeholder="https://yourwebsite.com/demo"
                                    className={inputCls}
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                                <div>
                                    <label className={labelCls}>utm_source</label>
                                    <input
                                        type="text"
                                        value={utmSource}
                                        onChange={(e) => setUtmSource(e.target.value)}
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>utm_medium</label>
                                    <input
                                        type="text"
                                        value={utmMedium}
                                        onChange={(e) => setUtmMedium(e.target.value)}
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>utm_campaign</label>
                                    <input
                                        type="text"
                                        value={utmCampaign}
                                        onChange={(e) => setUtmCampaign(e.target.value)}
                                        placeholder="auto-slug"
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>utm_content</label>
                                    <input
                                        type="text"
                                        value={utmContent}
                                        onChange={(e) => setUtmContent(e.target.value)}
                                        placeholder="variant-a"
                                        className={inputCls}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>utm_term</label>
                                    <input
                                        type="text"
                                        value={utmTerm}
                                        onChange={(e) => setUtmTerm(e.target.value)}
                                        placeholder="keyword"
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3">
                                <div className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                    Final Tracked Ad URL
                                </div>
                                <div className="mt-1 flex items-center gap-2">
                                    <code className="flex-1 break-all rounded bg-[var(--crm-surface)] p-2 font-mono text-[11.5px]">
                                        {finalTaggedUrl}
                                    </code>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            navigator.clipboard?.writeText(finalTaggedUrl);
                                            setCopiedUrl(true);
                                            setTimeout(() => setCopiedUrl(false), 1800);
                                        }}
                                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-3 py-2 text-[12px] font-semibold text-[var(--crm-primary-fg)]"
                                    >
                                        {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                        {copiedUrl ? 'Copied' : 'Copy'}
                                    </button>
                                </div>
                            </div>
                        </section>

                        {/* 6. Recorded Metrics (Edit Mode) */}
                        {isEdit && (
                            <section className="polaris-card p-5 space-y-3">
                                <div className="flex items-center gap-2 border-b border-[var(--crm-border)] pb-3">
                                    <Calendar className="h-4 w-4 text-[var(--crm-accent)]" />
                                    <h2 className="text-[14.5px] font-semibold text-[var(--crm-text)]">
                                        6. Recorded Campaign Performance Metrics
                                    </h2>
                                </div>
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
                                    <div>
                                        <label className={labelCls}>Spend ({currency})</label>
                                        <input
                                            type="number"
                                            min={0}
                                            step="0.01"
                                            value={spend}
                                            onChange={(e) => setSpend(e.target.value)}
                                            className={inputCls}
                                        />
                                    </div>
                                    <div>
                                        <label className={labelCls}>Impressions</label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={impressions}
                                            onChange={(e) => setImpressions(e.target.value)}
                                            className={inputCls}
                                        />
                                    </div>
                                    <div>
                                        <label className={labelCls}>Clicks</label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={clicks}
                                            onChange={(e) => setClicks(e.target.value)}
                                            className={inputCls}
                                        />
                                    </div>
                                    <div>
                                        <label className={labelCls}>Leads</label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={leadsCount}
                                            onChange={(e) => setLeadsCount(e.target.value)}
                                            className={inputCls}
                                        />
                                    </div>
                                    <div>
                                        <label className={labelCls}>Conversions</label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={conversions}
                                            onChange={(e) => setConversions(e.target.value)}
                                            className={inputCls}
                                        />
                                    </div>
                                    <div>
                                        <label className={labelCls}>Revenue ({currency})</label>
                                        <input
                                            type="number"
                                            min={0}
                                            step="0.01"
                                            value={revenueAttributed}
                                            onChange={(e) => setRevenueAttributed(e.target.value)}
                                            className={inputCls}
                                        />
                                    </div>
                                </div>
                            </section>
                        )}
                    </div>

                    {/* RIGHT: Sticky Live Ad Preview & Launch Readiness */}
                    <div className="space-y-4 xl:col-span-4">
                        <div className="xl:sticky xl:top-6 space-y-4">
                            {/* Live Ad Preview Card */}
                            <div className="polaris-card p-4 space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--crm-text)]">
                                        <Eye className="h-4 w-4 text-[var(--crm-accent)]" />
                                        Live {platform === 'meta' ? 'Meta Feed' : 'Google Search'} Ad Preview
                                    </span>
                                    <span className="text-[11px] capitalize text-[var(--crm-text-muted)]">
                                        {creativeFormat.replace(/_/g, ' ')}
                                    </span>
                                </div>

                                {platform === 'meta' ? (
                                    <div className="overflow-hidden rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-xs">
                                        <div className="flex items-center gap-2.5 p-3">
                                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-[13px] font-bold text-white">
                                                {orgName.slice(0, 2).toUpperCase()}
                                            </div>
                                            <div>
                                                <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                    {orgName}
                                                </div>
                                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                    Sponsored · 🌐
                                                </div>
                                            </div>
                                        </div>
                                        <div className="px-3 pb-2.5 text-[12.5px] leading-relaxed text-[var(--crm-text)]">
                                            {primaryText.trim() ||
                                                'Your persuasive Meta primary text will appear above the creative image or video.'}
                                        </div>
                                        {mediaUrl.trim() ? (
                                            isVideoMedia ? (
                                                <video
                                                    src={mediaUrl}
                                                    controls
                                                    className="h-44 w-full bg-black object-cover"
                                                />
                                            ) : (
                                                <img
                                                    src={mediaUrl}
                                                    alt="Ad Creative"
                                                    className="h-44 w-full object-cover"
                                                />
                                            )
                                        ) : (
                                            <div className="flex h-40 items-center justify-center bg-gradient-to-br from-emerald-600/15 via-blue-600/10 to-slate-500/10 px-4 text-center text-[12px] text-[var(--crm-text-muted)]">
                                                Creative Asset Preview ({creativeFormat.replace(/_/g, ' ')})
                                            </div>
                                        )}
                                        <div className="flex items-center justify-between gap-2 border-t border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3">
                                            <div className="min-w-0">
                                                <div className="truncate text-[10.5px] uppercase tracking-wide text-[var(--crm-text-muted)]">
                                                    {previewDomain}
                                                </div>
                                                <div className="truncate text-[13px] font-semibold text-[var(--crm-text)]">
                                                    {headline.trim() || 'Book a 15-Minute Demo Today'}
                                                </div>
                                                {descriptionLine2.trim() && (
                                                    <div className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                                        {descriptionLine2}
                                                    </div>
                                                )}
                                            </div>
                                            <span className="shrink-0 rounded-md bg-[var(--crm-border-strong)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--crm-text)]">
                                                {cta.replace(/_/g, ' ')}
                                            </span>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="rounded-xl border border-[var(--crm-border)] bg-white p-4 text-left text-[#202124] shadow-xs">
                                        <div className="text-[11px] font-bold text-[#202124]">
                                            Sponsored
                                        </div>
                                        <div className="mt-1 flex items-center gap-2 text-[12px]">
                                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-700 text-[10px] font-bold text-white">
                                                {orgName.slice(0, 1).toUpperCase()}
                                            </span>
                                            <div>
                                                <div className="font-medium leading-tight">{orgName}</div>
                                                <div className="text-[11px] text-[#4d5156]">
                                                    https://{previewDomain}
                                                    {displayPath ? `/${displayPath.replace(/^\//, '')}` : ''}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="mt-2 text-[15px] font-medium leading-snug text-[#1a0dab]">
                                            {headline.trim() || 'Transform Your Sales Pipeline'}{' '}
                                            {secondaryHeadline.trim() ? `| ${secondaryHeadline.trim()}` : ''}
                                        </div>
                                        <p className="mt-1 text-[12.5px] leading-relaxed text-[#4d5156]">
                                            {primaryText.trim() ||
                                                'Streamline leads, automate follow-ups, and close revenue faster with ModrixCRM.'}{' '}
                                            {descriptionLine2.trim()}
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* Budget & Setup Summary Card */}
                            <div className="polaris-card p-4 space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                                        Campaign Summary &amp; Readiness
                                    </span>
                                    <Users className="h-4 w-4 text-[var(--crm-text-muted)]" />
                                </div>

                                <div className="space-y-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3 text-[12.5px]">
                                    <div className="flex justify-between">
                                        <span className="text-[var(--crm-text-muted)]">Budget</span>
                                        <span className="font-semibold">
                                            {formatCurrency(budgetAmount, currency)} / {budgetType}
                                        </span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-[var(--crm-text-muted)]">Bid Strategy</span>
                                        <span className="font-medium capitalize">
                                            {bidStrategy.replace(/_/g, ' ')}
                                        </span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-[var(--crm-text-muted)]">Placements</span>
                                        <span className="font-medium">{placements.length} selected</span>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <span className="text-[var(--crm-text-muted)] shrink-0">Geo Targets</span>
                                        <span className="truncate text-right font-medium">
                                            {geoCountries.length} {geoCountries.length === 1 ? 'country' : 'countries'}
                                            {geoCities.length > 0 ? `, ${geoCities.length} ${geoCities.length === 1 ? 'city' : 'cities'}` : ''}
                                            {geoExcludedCountries.length + geoExcludedCities.length > 0
                                                ? ` (${geoExcludedCountries.length + geoExcludedCities.length} excl.)`
                                                : ''}
                                        </span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-[var(--crm-text-muted)]">Audience</span>
                                        <span className="font-medium">
                                            Ages {ageMin}–{ageMax} · {gender === 'all' ? 'All' : gender}
                                        </span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-[var(--crm-text-muted)]">Strategy</span>
                                        <span className="font-medium capitalize">
                                            {audienceFunnelStage}
                                            {audienceSegments.length > 0 ? ` · ${audienceSegments.length} segments` : ''}
                                        </span>
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    {readinessChecks.map((chk) => (
                                        <div
                                            key={chk.label}
                                            className="flex items-center gap-2 text-[12px]"
                                        >
                                            <CheckCircle2
                                                className={`h-3.5 w-3.5 shrink-0 ${
                                                    chk.ok
                                                        ? 'text-emerald-600'
                                                        : 'text-[var(--crm-text-muted)] opacity-40'
                                                }`}
                                            />
                                            <span
                                                className={
                                                    chk.ok
                                                        ? 'text-[var(--crm-text)]'
                                                        : 'text-[var(--crm-text-muted)]'
                                                }
                                            >
                                                {chk.label}
                                            </span>
                                        </div>
                                    ))}
                                </div>

                                <div className="flex flex-col gap-2 border-t border-[var(--crm-border)] pt-3">
                                    <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => submitCampaignForm(true)}
                                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-95 disabled:opacity-50"
                                    >
                                        <Rocket className="h-4 w-4" />
                                        {isEdit ? 'Save & Activate Campaign' : 'Create & Launch Campaign'}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => submitCampaignForm(false)}
                                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                    >
                                        <Save className="h-4 w-4" />
                                        {isEdit ? 'Save Changes' : 'Save as Draft'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
