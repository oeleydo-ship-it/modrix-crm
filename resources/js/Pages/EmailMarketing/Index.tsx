import React, { useMemo, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    CalendarClock,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Copy,
    Edit3,
    Eye,
    Filter,
    FolderPlus,
    Loader2,
    Mail,
    Megaphone,
    Plus,
    Search,
    Send,
    Settings2,
    Sparkles,
    Tag,
    Trash2,
    UserMinus,
    Users,
    XCircle,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Modal from '@/Components/Modal';
import AiCampaignGenerator from '@/Components/EmailMarketing/AiCampaignGenerator';
import {
    AssignContactGroupModal,
    SendMarketingEmailModal,
    type EmailTemplateOption,
} from '@/Components/EmailMarketing/BulkMarketingModals';
import type { PageProps } from '@/types';
import type {
    ContactListAudienceType,
    ContactListRecord,
    EmailCampaignAudienceFilter,
    EmailCampaignRecord,
    EmailConnectionOption,
} from '@/types/emailMarketing';

interface AudienceContact {
    id: number;
    org_id: number;
    company_id: number | null;
    company_name: string | null;
    name: string;
    email: string | null;
    is_lead: boolean;
    lead_status: string | null;
    email_unsubscribed: boolean;
    last_contacted_at: string | null;
    company?: { id: number; name: string } | null;
    contact_lists?: Array<{ id: number; name: string; color: string }>;
}

interface SegmentOption {
    id: number;
    name: string;
    cached_count: number;
}

interface EmailMarketingPageProps {
    campaigns: EmailCampaignRecord[];
    lists: ContactListRecord[];
    audienceContacts: AudienceContact[];
    templates: EmailTemplateOption[];
    segments: SegmentOption[];
    emailConnections?: EmailConnectionOption[];
    initialTab: 'campaigns' | 'lists' | 'audience';
    kpis: {
        totalCampaigns: number;
        emailsSent: number;
        openRate: number;
        listsCount: number;
        subscribedAudience: number;
    };
}

function toDatetimeLocalValue(value?: string | null): string {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatScheduledAt(value?: string | null): string {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

const inputCls =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelCls = 'mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]';

const COLOR_PRESETS = [
    '#008060',
    '#2563EB',
    '#7C3AED',
    '#DB2777',
    '#EA580C',
    '#0F766E',
    '#475569',
];

const MERGE_TAGS = [
    { label: 'Contact Name', tag: '{{contact.name}}' },
    { label: 'Company Name', tag: '{{company.name}}' },
    { label: 'Sender Name', tag: '{{user.name}}' },
    { label: 'Workspace Name', tag: '{{organization.name}}' },
];

const AUDIENCE_FILTER_LABELS: Record<EmailCampaignAudienceFilter, string> = {
    list: 'Contact Group / List',
    segment: 'Dynamic Segment',
    all_contacts: 'All Subscribed Contacts',
    all_leads: 'All Subscribed Leads',
    all_contacts_and_leads: 'All Contacts & Leads',
    manual: 'Hand-Picked Recipients',
};

const CAMPAIGN_STATUS_BADGES: Record<string, string> = {
    draft: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    scheduled: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    sending: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
    sent: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
    failed: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800',
};

export default function EmailMarketingIndex({
    campaigns,
    lists,
    audienceContacts,
    templates,
    segments,
    emailConnections = [],
    initialTab,
    kpis,
}: EmailMarketingPageProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [activeTab, setActiveTab] = useState<'campaigns' | 'lists' | 'audience'>(
        initialTab || 'campaigns',
    );

    // Campaign modal state
    const [campaignModalOpen, setCampaignModalOpen] = useState(false);
    const [editingCampaign, setEditingCampaign] = useState<EmailCampaignRecord | null>(null);
    const [cName, setCName] = useState('');
    const [cSubject, setCSubject] = useState('');
    const [cPreviewText, setCPreviewText] = useState('');
    const [cBody, setCBody] = useState('');
    const [cFromName, setCFromName] = useState('');
    const [cFromEmail, setCFromEmail] = useState('');
    const [cReplyTo, setCReplyTo] = useState('');
    const [cEmailConnectionId, setCEmailConnectionId] = useState('');
    const [cTemplateId, setCTemplateId] = useState('');
    const [cAudienceFilter, setCAudienceFilter] = useState<EmailCampaignAudienceFilter>('list');
    const [cListId, setCListId] = useState('');
    const [cSegmentId, setCSegmentId] = useState('');
    const [cManualIds, setCManualIds] = useState<number[]>([]);
    const [cManualSearch, setCManualSearch] = useState('');
    const [cAction, setCAction] = useState<'draft' | 'send' | 'schedule'>('draft');
    const [cScheduledAt, setCScheduledAt] = useState('');
    const [cTrackOpens, setCTrackOpens] = useState(true);
    const [cTrackClicks, setCTrackClicks] = useState(true);
    const [cIncludeUnsubscribe, setCIncludeUnsubscribe] = useState(true);
    const [cSendAsHtml, setCSendAsHtml] = useState(false);
    const [cUtmSource, setCUtmSource] = useState('');
    const [cUtmMedium, setCUtmMedium] = useState('');
    const [cUtmCampaign, setCUtmCampaign] = useState('');
    const [cAiMessageType, setCAiMessageType] = useState('Newsletter / Digest');
    const [cAiTone, setCAiTone] = useState('Professional');
    const [cAiPrompt, setCAiPrompt] = useState('');
    const [moreSettingsOpen, setMoreSettingsOpen] = useState(false);
    const [testEmail, setTestEmail] = useState('');
    const [testSending, setTestSending] = useState(false);
    const [testFeedback, setTestFeedback] = useState<{
        type: 'success' | 'error';
        message: string;
    } | null>(null);
    const [cSaving, setCSaving] = useState(false);
    const [cError, setCError] = useState<string | null>(null);

    // Campaign detail / delivery log modal
    const [inspectCampaign, setInspectCampaign] = useState<EmailCampaignRecord | null>(null);
    const [inspectLoading, setInspectLoading] = useState(false);

    // List CRUD modal state
    const [listModalOpen, setListModalOpen] = useState(false);
    const [editingList, setEditingList] = useState<ContactListRecord | null>(null);
    const [lName, setLName] = useState('');
    const [lDescription, setLDescription] = useState('');
    const [lColor, setLColor] = useState(COLOR_PRESETS[0]);
    const [lAudienceType, setLAudienceType] = useState<ContactListAudienceType>('all');
    const [lInitialMemberIds, setLInitialMemberIds] = useState<number[]>([]);
    const [lMemberSearch, setLMemberSearch] = useState('');
    const [lSaving, setLSaving] = useState(false);
    const [lError, setLError] = useState<string | null>(null);

    // Manage members modal
    const [managingListId, setManagingListId] = useState<number | null>(null);
    const [addMembersIds, setAddMembersIds] = useState<number[]>([]);
    const [addMembersSearch, setAddMembersSearch] = useState('');
    const [membersBusy, setMembersBusy] = useState(false);

    // Audience tab filters & bulk actions
    const [audSearch, setAudSearch] = useState('');
    const [audType, setAudType] = useState<'all' | 'contacts' | 'leads'>('all');
    const [audSubFilter, setAudSubFilter] = useState<'all' | 'subscribed' | 'unsubscribed'>('all');
    const [audListFilter, setAudListFilter] = useState<string>('');
    const [selectedAudienceIds, setSelectedAudienceIds] = useState<number[]>([]);
    const [quickEmailOpen, setQuickEmailOpen] = useState(false);
    const [quickGroupOpen, setQuickGroupOpen] = useState(false);

    const managingList = useMemo(
        () => lists.find((l) => l.id === managingListId) ?? null,
        [lists, managingListId],
    );

    const filteredAudience = useMemo(() => {
        return audienceContacts.filter((c) => {
            if (audType === 'contacts' && c.is_lead) return false;
            if (audType === 'leads' && !c.is_lead) return false;
            if (audSubFilter === 'subscribed' && c.email_unsubscribed) return false;
            if (audSubFilter === 'unsubscribed' && !c.email_unsubscribed) return false;
            if (audListFilter) {
                const lid = Number(audListFilter);
                const hasList = (c.contact_lists ?? []).some((l) => l.id === lid);
                if (!hasList) return false;
            }
            if (audSearch.trim()) {
                const q = audSearch.toLowerCase();
                const hay = [c.name, c.email, c.company?.name, c.company_name]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [audienceContacts, audType, audSubFilter, audListFilter, audSearch]);

    const openCreateCampaign = (preselectListId?: number) => {
        router.visit(
            preselectListId
                ? `/email-marketing/campaigns/create?list_id=${preselectListId}`
                : '/email-marketing/campaigns/create',
        );
    };

    const openEditCampaign = (campaign: EmailCampaignRecord) => {
        router.visit(`/email-marketing/campaigns/${campaign.id}/edit`);
    };

    const _unusedLegacyOpenCreateCampaign = (preselectListId?: number) => {
        setEditingCampaign(null);
        setCName('');
        setCSubject('');
        setCPreviewText('');
        setCBody('');
        setCFromName('');
        setCFromEmail('');
        setCReplyTo('');
        setCEmailConnectionId('');
        setCTemplateId('');
        if (preselectListId) {
            setCAudienceFilter('list');
            setCListId(String(preselectListId));
        } else {
            setCAudienceFilter(lists.length > 0 ? 'list' : 'all_contacts_and_leads');
            setCListId(lists[0] ? String(lists[0].id) : '');
        }
        setCSegmentId(segments[0] ? String(segments[0].id) : '');
        setCManualIds([]);
        setCManualSearch('');
        setCAction('draft');
        setCScheduledAt('');
        setCTrackOpens(true);
        setCTrackClicks(true);
        setCIncludeUnsubscribe(true);
        setCSendAsHtml(false);
        setCUtmSource('');
        setCUtmMedium('');
        setCUtmCampaign('');
        setCAiMessageType('Newsletter / Digest');
        setCAiTone('Professional');
        setCAiPrompt('');
        setMoreSettingsOpen(false);
        setTestEmail('');
        setTestFeedback(null);
        setCError(null);
        setCampaignModalOpen(true);
    };

    const _unusedLegacyOpenEditCampaign = (campaign: EmailCampaignRecord) => {
        setEditingCampaign(campaign);
        setCName(campaign.name);
        setCSubject(campaign.subject);
        setCPreviewText(campaign.preview_text ?? '');
        setCBody(campaign.body);
        setCFromName(campaign.from_name ?? '');
        setCFromEmail(campaign.from_email ?? '');
        setCReplyTo(campaign.reply_to ?? '');
        setCEmailConnectionId(
            campaign.email_connection_id ? String(campaign.email_connection_id) : '',
        );
        setCTemplateId(campaign.email_template_id ? String(campaign.email_template_id) : '');
        setCAudienceFilter(campaign.audience_filter);
        setCListId(campaign.contact_list_id ? String(campaign.contact_list_id) : '');
        setCSegmentId(campaign.segment_id ? String(campaign.segment_id) : '');
        setCManualIds([]);
        setCManualSearch('');
        setCAction(campaign.status === 'scheduled' ? 'schedule' : 'draft');
        setCScheduledAt(toDatetimeLocalValue(campaign.scheduled_at));
        setCTrackOpens(campaign.track_opens ?? true);
        setCTrackClicks(campaign.track_clicks ?? true);
        setCIncludeUnsubscribe(campaign.include_unsubscribe ?? true);
        setCSendAsHtml(campaign.send_as_html ?? false);
        setCUtmSource(campaign.utm_source ?? '');
        setCUtmMedium(campaign.utm_medium ?? '');
        setCUtmCampaign(campaign.utm_campaign ?? '');
        setCAiMessageType(campaign.ai_message_type ?? 'Newsletter / Digest');
        setCAiTone(campaign.ai_tone ?? 'Professional');
        setCAiPrompt(campaign.ai_prompt ?? '');
        setMoreSettingsOpen(campaign.status === 'scheduled');
        setTestEmail('');
        setTestFeedback(null);
        setCError(null);
        setCampaignModalOpen(true);
    };

    const handleTemplateSelect = (id: string) => {
        setCTemplateId(id);
        const tpl = templates.find((t) => String(t.id) === id);
        if (tpl) {
            setCSubject(tpl.subject);
            setCBody(tpl.body);
            if (!cName) setCName(tpl.name);
        }
    };

    const campaignAudienceSummary = useMemo(() => {
        if (cAudienceFilter === 'list') {
            const list = lists.find((l) => String(l.id) === cListId);
            return list ? `Contact list "${list.name}"` : 'Contact list';
        }
        if (cAudienceFilter === 'segment') {
            const seg = segments.find((s) => String(s.id) === cSegmentId);
            return seg ? `Dynamic segment "${seg.name}"` : 'Dynamic segment';
        }
        if (cAudienceFilter === 'manual') {
            return `${cManualIds.length} hand-picked recipient(s)`;
        }
        return AUDIENCE_FILTER_LABELS[cAudienceFilter];
    }, [cAudienceFilter, cListId, cSegmentId, cManualIds.length, lists, segments]);

    const handleSendTestEmail = async () => {
        if (!testEmail.trim()) {
            setTestFeedback({ type: 'error', message: 'Enter a test email address.' });
            return;
        }
        if (!cSubject.trim() || !cBody.trim()) {
            setTestFeedback({
                type: 'error',
                message: 'Subject and message body are required to send a test email.',
            });
            return;
        }

        setTestSending(true);
        setTestFeedback(null);
        try {
            const res = await axios.post('/email-marketing/campaigns/test-send', {
                test_email: testEmail.trim(),
                subject: cSubject.trim(),
                preview_text: cPreviewText.trim() || null,
                body: cBody.trim(),
                from_name: cFromName.trim() || null,
                from_email: cFromEmail.trim() || null,
                reply_to: cReplyTo.trim() || null,
                email_connection_id: cEmailConnectionId ? Number(cEmailConnectionId) : null,
                send_as_html: cSendAsHtml,
                include_unsubscribe: cIncludeUnsubscribe,
                utm_source: cUtmSource.trim() || null,
                utm_medium: cUtmMedium.trim() || null,
                utm_campaign: cUtmCampaign.trim() || null,
            });
            setTestFeedback({
                type: 'success',
                message: res.data?.message || `Test email sent to ${testEmail.trim()}.`,
            });
        } catch (err: unknown) {
            const axiosErr = err as { response?: { data?: { message?: string } } };
            setTestFeedback({
                type: 'error',
                message:
                    axiosErr?.response?.data?.message || 'Unable to send test email.',
            });
        } finally {
            setTestSending(false);
        }
    };

    const submitCampaign = (action: 'draft' | 'send' | 'schedule') => {
        if (!cName.trim() || !cSubject.trim() || !cBody.trim()) {
            setCError('Campaign name, subject, and body are required.');
            return;
        }
        if (cAudienceFilter === 'list' && !cListId) {
            setCError('Please choose a Contact Group / List.');
            return;
        }
        if (cAudienceFilter === 'segment' && !cSegmentId) {
            setCError('Please choose a Dynamic Segment.');
            return;
        }
        if (cAudienceFilter === 'manual' && cManualIds.length === 0) {
            setCError('Please select at least one recipient.');
            return;
        }
        if (action === 'schedule' && !cScheduledAt) {
            setCError('Please choose a scheduled date and time.');
            setMoreSettingsOpen(true);
            return;
        }

        setCSaving(true);
        setCError(null);

        const payload = {
            name: cName.trim(),
            subject: cSubject.trim(),
            preview_text: cPreviewText.trim() || null,
            body: cBody.trim(),
            from_name: cFromName.trim() || null,
            from_email: cFromEmail.trim() || null,
            reply_to: cReplyTo.trim() || null,
            email_connection_id: cEmailConnectionId ? Number(cEmailConnectionId) : null,
            email_template_id: cTemplateId ? Number(cTemplateId) : null,
            contact_list_id: cAudienceFilter === 'list' && cListId ? Number(cListId) : null,
            segment_id: cAudienceFilter === 'segment' && cSegmentId ? Number(cSegmentId) : null,
            audience_filter: cAudienceFilter,
            manual_contact_ids: cAudienceFilter === 'manual' ? cManualIds : [],
            action,
            send_now: action === 'send',
            scheduled_at: action === 'schedule' ? cScheduledAt : null,
            track_opens: cTrackOpens,
            track_clicks: cTrackClicks,
            include_unsubscribe: cIncludeUnsubscribe,
            send_as_html: cSendAsHtml,
            utm_source: cUtmSource.trim() || null,
            utm_medium: cUtmMedium.trim() || null,
            utm_campaign: cUtmCampaign.trim() || null,
            ai_message_type: cAiMessageType || null,
            ai_tone: cAiTone || null,
            ai_prompt: cAiPrompt.trim() || null,
        };

        const options = {
            preserveScroll: true,
            onSuccess: () => setCampaignModalOpen(false),
            onError: (errs: Record<string, string>) => {
                const first = Object.values(errs)[0];
                setCError(first || 'Unable to save campaign.');
            },
            onFinish: () => setCSaving(false),
        };

        if (editingCampaign) {
            router.put(`/email-marketing/campaigns/${editingCampaign.id}`, payload, options);
        } else {
            router.post('/email-marketing/campaigns', payload, options);
        }
    };

    const handleInspectCampaign = async (campaign: EmailCampaignRecord) => {
        setInspectCampaign(campaign);
        setInspectLoading(true);
        try {
            const res = await axios.get(`/email-marketing/campaigns/${campaign.id}`);
            if (res.data?.campaign) {
                setInspectCampaign(res.data.campaign);
            }
        } catch {
            // Keep summary view if detail fetch fails
        } finally {
            setInspectLoading(false);
        }
    };

    const handleSendNow = (campaign: EmailCampaignRecord) => {
        if (!window.confirm(`Send campaign "${campaign.name}" now?`)) return;
        router.post(`/email-marketing/campaigns/${campaign.id}/send`, {}, { preserveScroll: true });
    };

    const handleDuplicateCampaign = (campaign: EmailCampaignRecord) => {
        router.post(`/email-marketing/campaigns/${campaign.id}/duplicate`, {}, { preserveScroll: true });
    };

    const handleDeleteCampaign = (campaign: EmailCampaignRecord) => {
        if (!window.confirm(`Delete campaign "${campaign.name}"?`)) return;
        router.delete(`/email-marketing/campaigns/${campaign.id}`, { preserveScroll: true });
    };

    const openCreateList = () => {
        setEditingList(null);
        setLName('');
        setLDescription('');
        setLColor(COLOR_PRESETS[0]);
        setLAudienceType('all');
        setLInitialMemberIds([]);
        setLMemberSearch('');
        setLError(null);
        setListModalOpen(true);
    };

    const openEditList = (list: ContactListRecord) => {
        setEditingList(list);
        setLName(list.name);
        setLDescription(list.description ?? '');
        setLColor(list.color || COLOR_PRESETS[0]);
        setLAudienceType(list.audience_type);
        setLInitialMemberIds([]);
        setLError(null);
        setListModalOpen(true);
    };

    const submitList = (e: React.FormEvent) => {
        e.preventDefault();
        if (!lName.trim()) {
            setLError('Group / List name is required.');
            return;
        }
        setLSaving(true);
        setLError(null);

        const options = {
            preserveScroll: true,
            onSuccess: () => setListModalOpen(false),
            onError: (errs: Record<string, string>) => {
                const first = Object.values(errs)[0];
                setLError(first || 'Unable to save group.');
            },
            onFinish: () => setLSaving(false),
        };

        if (editingList) {
            router.put(
                `/contact-lists/${editingList.id}`,
                {
                    name: lName.trim(),
                    description: lDescription.trim() || null,
                    color: lColor,
                    audience_type: lAudienceType,
                },
                options,
            );
        } else {
            router.post(
                '/contact-lists',
                {
                    name: lName.trim(),
                    description: lDescription.trim() || null,
                    color: lColor,
                    audience_type: lAudienceType,
                    contact_ids: lInitialMemberIds,
                },
                options,
            );
        }
    };

    const handleDeleteList = (list: ContactListRecord) => {
        if (!window.confirm(`Delete contact group "${list.name}"? Contacts themselves will not be deleted.`)) {
            return;
        }
        router.delete(`/contact-lists/${list.id}`, { preserveScroll: true });
    };

    const availableContactsForManagingList = useMemo(() => {
        if (!managingList) return [];
        const existingIds = new Set((managingList.contacts ?? []).map((c) => c.id));
        const q = addMembersSearch.trim().toLowerCase();
        return audienceContacts.filter((c) => {
            if (existingIds.has(c.id)) return false;
            if (managingList.audience_type === 'contacts' && c.is_lead) return false;
            if (managingList.audience_type === 'leads' && !c.is_lead) return false;
            if (!q) return true;
            return [c.name, c.email, c.company?.name, c.company_name]
                .filter(Boolean)
                .join(' ')
                .toLowerCase()
                .includes(q);
        });
    }, [managingList, audienceContacts, addMembersSearch]);

    const handleAddMembersToManagedList = () => {
        if (!managingList || addMembersIds.length === 0) return;
        setMembersBusy(true);
        router.post(
            `/contact-lists/${managingList.id}/members`,
            { contact_ids: addMembersIds },
            {
                preserveScroll: true,
                onSuccess: () => setAddMembersIds([]),
                onFinish: () => setMembersBusy(false),
            },
        );
    };

    const handleRemoveMember = (listId: number, contactId: number) => {
        router.delete(`/contact-lists/${listId}/members/${contactId}`, { preserveScroll: true });
    };

    const handleToggleMemberSubscription = (listId: number, contactId: number) => {
        router.patch(
            `/contact-lists/${listId}/members/${contactId}/toggle`,
            {},
            { preserveScroll: true },
        );
    };

    const toggleAudienceSelection = (id: number) => {
        setSelectedAudienceIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
        );
    };

    const toggleSelectAllFiltered = () => {
        const visibleIds = filteredAudience.map((c) => c.id);
        const allSelected =
            visibleIds.length > 0 && visibleIds.every((id) => selectedAudienceIds.includes(id));
        if (allSelected) {
            setSelectedAudienceIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
        } else {
            setSelectedAudienceIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
        }
    };

    const selectedAudiencePreview = useMemo(
        () =>
            audienceContacts
                .filter((c) => selectedAudienceIds.includes(c.id))
                .map((c) => ({ id: c.id, name: c.name, email: c.email })),
        [audienceContacts, selectedAudienceIds],
    );

    const eligibleManualContacts = useMemo(() => {
        const q = cManualSearch.trim().toLowerCase();
        return audienceContacts.filter((c) => {
            if (!c.email || c.email_unsubscribed) return false;
            if (!q) return true;
            return [c.name, c.email, c.company?.name, c.company_name]
                .filter(Boolean)
                .join(' ')
                .toLowerCase()
                .includes(q);
        });
    }, [audienceContacts, cManualSearch]);

    const [onboardingDismissed, setOnboardingDismissed] = useState(false);
    const totalUniqueOpens = useMemo(
        () =>
            campaigns.reduce(
                (acc, c) => acc + Number((c as any).opened_count ?? 0),
                0,
            ),
        [campaigns],
    );

    return (
        <AppLayout
            title="Marketing Workspace"
            subtitle="Track engagement trends, manage contact groups, and launch targeted email campaigns."
            headerIcon={<Megaphone className="h-4 w-4 text-white" />}
            headerActions={
                canMutate ? (
                    <div className="flex flex-wrap items-center">
                        <button
                            type="button"
                            onClick={openCreateList}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-semibold text-[#102D84] transition hover:bg-[#EEF4FF]"
                        >
                            <FolderPlus className="h-3.5 w-3.5" />
                            New Group / List
                        </button>
                        <button
                            type="button"
                            onClick={() => openCreateCampaign()}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-semibold text-[#102D84] transition hover:bg-[#EEF4FF]"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            New Campaign
                        </button>
                    </div>
                ) : undefined
            }
        >
            <Head title="Marketing" />

            <div className="space-y-4">
                {/* Top Onboarding Banner */}
                {!onboardingDismissed && (
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#DD7A01] bg-white px-5 py-3.5 shadow-2xs">
                        <div className="flex items-center gap-3.5">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FCE7C6] text-[#DD7A01]">
                                <Megaphone className="h-5 w-5" />
                            </span>
                            <div>
                                <h2 className="text-[14.5px] font-bold text-[#181818]">
                                    Configure your outbound marketing engine
                                </h2>
                                <p className="text-[12.5px] text-[#444444]">
                                    Complete these 3 setup milestones to organize your audience, verify sender identity, and launch broadcasts.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <Link
                                href="/import"
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#747474] bg-white px-4 py-1.5 text-[12.5px] font-semibold text-[#102D84] transition hover:bg-[#EEF4FF]"
                            >
                                <CheckCircle2 className="h-4 w-4 text-[#06A59A]" />
                                Upload Audience CSV
                            </Link>
                            <span className="hidden h-5 w-px bg-[#D8DDE6] sm:inline-block" />
                            <button
                                type="button"
                                onClick={() => setActiveTab('audience')}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#747474] bg-white px-4 py-1.5 text-[12.5px] font-semibold text-[#102D84] transition hover:bg-[#EEF4FF]"
                            >
                                Manage Opt-In Status
                            </button>
                            <span className="hidden h-5 w-px bg-[#D8DDE6] sm:inline-block" />
                            <Link
                                href="/settings"
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#747474] bg-white px-4 py-1.5 text-[12.5px] font-semibold text-[#102D84] transition hover:bg-[#EEF4FF]"
                            >
                                Sender &amp; Branding
                            </Link>
                            <button
                                type="button"
                                onClick={() => setOnboardingDismissed(true)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#747474] bg-white text-[#444444] transition hover:bg-[#F3F3F3]"
                                aria-label="Dismiss onboarding banner"
                            >
                                <XCircle className="h-4 w-4" />
                            </button>
                        </div>
                    </div>
                )}

                {/* Upper 2-Column Grid: Campaign Delivery & Engagement (7 cols) + Growth Shortcuts (5 cols) */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    {/* Left Card: Campaign Delivery & Engagement */}
                    <div className="rounded-2xl border border-[#D8DDE6] bg-white p-6 shadow-2xs lg:col-span-7">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <h2 className="text-[22px] font-normal tracking-tight text-[#032D60]">
                                    Campaign Telemetry
                                </h2>
                                <p className="mt-0.5 text-[12.5px] text-[#444444]">
                                    Real-time delivery, open rates, and recipient engagement across your workspace broadcasts.
                                </p>
                            </div>
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#747474] bg-white px-3.5 py-1 text-[12px] font-semibold text-[#102D84]">
                                Rolling 7 Days
                                <ChevronDown className="h-3.5 w-3.5" />
                            </span>
                        </div>

                        <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-12">
                            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:col-span-7">
                                <div className="border-r border-[#E5E7EB] pr-3">
                                    <div className="text-[11.5px] text-[#444444]">
                                        Open Rate
                                    </div>
                                    <div className="mt-2 text-[22px] font-normal text-[#181818] tabular-nums">
                                        {Number(kpis.openRate || 0).toFixed(1)}%
                                    </div>
                                </div>
                                <div className="border-r border-[#E5E7EB] pr-3">
                                    <div className="text-[11.5px] text-[#444444]">
                                        Click-Through
                                    </div>
                                    <div className="mt-2 text-[22px] font-normal text-[#181818] tabular-nums">
                                        0.0%
                                    </div>
                                </div>
                                <div className="border-r border-[#E5E7EB] pr-3">
                                    <div className="text-[11.5px] text-[#444444]">
                                        Verified Opens
                                    </div>
                                    <div className="mt-2 text-[22px] font-normal text-[#181818] tabular-nums">
                                        {totalUniqueOpens}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11.5px] text-[#444444]">
                                        Dispatched
                                    </div>
                                    <div className="mt-2 text-[22px] font-normal text-[#181818] tabular-nums">
                                        {kpis.emailsSent > 0 ? kpis.emailsSent : '--'}
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-col justify-between rounded-xl border border-[#D8DDE6] bg-[#FAFAFB] p-4 xl:col-span-5">
                                <p className="text-[12px] leading-relaxed text-[#444444]">
                                    {kpis.emailsSent > 0
                                        ? `${kpis.totalCampaigns} broadcasts across ${kpis.listsCount} audience groups (${kpis.subscribedAudience} opted-in recipients).`
                                        : 'Dispatch your first broadcast to start tracking open velocity and click attribution.'}
                                </p>
                                {canMutate && (
                                    <div className="mt-3">
                                        <button
                                            type="button"
                                            onClick={() => openCreateCampaign()}
                                            className="inline-flex items-center gap-1.5 rounded-full bg-[#102D84] px-4 py-1.5 text-[12px] font-semibold text-white transition hover:bg-[#014486]"
                                        >
                                            <span>Compose Broadcast</span>
                                            <span>→</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Right Card: Growth Shortcuts */}
                    <div className="rounded-2xl border border-[#D8DDE6] bg-white p-6 shadow-2xs lg:col-span-5">
                        <h2 className="text-[22px] font-normal tracking-tight text-[#032D60]">
                            Growth Shortcuts
                        </h2>
                        <p className="mt-0.5 text-[12.5px] text-[#444444]">
                            Launch targeted outreach, capture inbound leads, and inspect conversion attribution.
                        </p>

                        <div className="mt-5 space-y-4">
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-start gap-3">
                                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FE5C4C] text-white">
                                        <Mail className="h-4 w-4" />
                                    </span>
                                    <div>
                                        <div className="text-[14px] font-medium text-[#032D60]">
                                            Launch Email Broadcast
                                        </div>
                                        <p className="text-[11.5px] text-[#444444]">
                                            Draft or AI-generate a campaign targeting any contact group or dynamic segment.
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => openCreateCampaign()}
                                    className="shrink-0 rounded-full border border-[#747474] bg-white px-3.5 py-1 text-[12px] font-semibold text-[#102D84] transition hover:bg-[#EEF4FF]"
                                >
                                    Compose
                                </button>
                            </div>

                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-start gap-3">
                                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#3A49DA] text-white">
                                        <Tag className="h-4 w-4" />
                                    </span>
                                    <div>
                                        <div className="text-[14px] font-medium text-[#032D60]">
                                            Publish Lead Capture Form
                                        </div>
                                        <p className="text-[11.5px] text-[#444444]">
                                            Embed a custom web form that routes new prospects directly into your Leads pipeline.
                                        </p>
                                    </div>
                                </div>
                                <Link
                                    href="/lead-forms"
                                    className="shrink-0 rounded-full border border-[#747474] bg-white px-3.5 py-1 text-[12px] font-semibold text-[#102D84] transition hover:bg-[#EEF4FF]"
                                >
                                    Build
                                </Link>
                            </div>

                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-start gap-3">
                                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#A035F0] text-white">
                                        <Eye className="h-4 w-4" />
                                    </span>
                                    <div>
                                        <div className="text-[14px] font-medium text-[#032D60]">
                                            Inspect Funnel Attribution
                                        </div>
                                        <p className="text-[11.5px] text-[#444444]">
                                            Analyze campaign ROI, audience growth, and pipeline conversion metrics.
                                        </p>
                                    </div>
                                </div>
                                <Link
                                    href="/reports"
                                    className="shrink-0 rounded-full border border-[#747474] bg-white px-3.5 py-1 text-[12px] font-semibold text-[#102D84] transition hover:bg-[#EEF4FF]"
                                >
                                    Open
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Lower Section: Broadcast & Audience Manager */}
                <div className="rounded-2xl border border-[#D8DDE6] bg-white p-6 shadow-2xs">
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-4">
                        <div>
                            <h2 className="text-[22px] font-normal tracking-tight text-[#032D60]">
                                Broadcasts &amp; Audience Lists
                            </h2>
                            <p className="mt-0.5 text-[12.5px] text-[#444444]">
                                Manage scheduled and sent campaigns, segmented contact groups, and subscriber opt-in status.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="inline-flex items-center divide-x divide-[#D8DDE6] overflow-hidden rounded-full border border-[#D8DDE6] bg-[#F3F3F3] p-0.5">
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('campaigns')}
                                    className={`rounded-full px-3.5 py-1 text-[12px] font-semibold transition ${
                                        activeTab === 'campaigns'
                                            ? 'bg-[#102D84] text-white shadow-2xs'
                                            : 'text-[#444444] hover:text-[#181818]'
                                    }`}
                                >
                                    Campaigns ({campaigns.length})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('lists')}
                                    className={`rounded-full px-3.5 py-1 text-[12px] font-semibold transition ${
                                        activeTab === 'lists'
                                            ? 'bg-[#102D84] text-white shadow-2xs'
                                            : 'text-[#444444] hover:text-[#181818]'
                                    }`}
                                >
                                    Contact Groups ({lists.length})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('audience')}
                                    className={`rounded-full px-3.5 py-1 text-[12px] font-semibold transition ${
                                        activeTab === 'audience'
                                            ? 'bg-[#102D84] text-white shadow-2xs'
                                            : 'text-[#444444] hover:text-[#181818]'
                                    }`}
                                >
                                    Audience ({audienceContacts.length})
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={() => setActiveTab('campaigns')}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#D8DDE6] bg-[#F3F3F3] px-3.5 py-1 text-[12px] font-semibold text-[#444444] transition hover:border-[#747474] hover:text-[#181818]"
                            >
                                <span>All Broadcasts</span>
                                <span>→</span>
                            </button>
                        </div>
                    </div>

                {/* TAB 1: CAMPAIGNS */}
                {activeTab === 'campaigns' && (
                    <div className="overflow-hidden rounded-xl border border-[#E5E7EB]">
                        {campaigns.length === 0 ? (
                            <div className="px-6 py-12 text-center">
                                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF4FF] text-[#102D84]">
                                    <Mail className="h-5 w-5" />
                                </div>
                                <h3 className="mt-3 text-[16px] font-normal text-[#444444]">
                                    No outbound broadcasts dispatched yet
                                </h3>
                                <p className="mt-1 text-[12.5px] text-[#444444]">
                                    Select an audience list or segment and compose your first campaign to see delivery metrics here.
                                </p>
                                {canMutate && (
                                    <button
                                        type="button"
                                        onClick={() => openCreateCampaign()}
                                        className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#102D84] px-5 py-2 text-[12.5px] font-semibold text-white transition hover:bg-[#014486]"
                                    >
                                        <span>Compose First Campaign</span>
                                        <span>→</span>
                                    </button>
                                )}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-[13px]">
                                    <thead>
                                        <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-medium text-[var(--crm-text-muted)]">
                                            <th className="px-4 py-2.5">Campaign & Subject</th>
                                            <th className="px-3 py-2.5">Audience</th>
                                            <th className="px-3 py-2.5">Status</th>
                                            <th className="px-3 py-2.5">Delivered</th>
                                            <th className="px-3 py-2.5">Opens</th>
                                            <th className="px-4 py-2.5 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {campaigns.map((camp) => {
                                            const openPct =
                                                camp.sent_count > 0
                                                    ? Math.round((camp.opened_count / camp.sent_count) * 100)
                                                    : 0;
                                            return (
                                                <tr
                                                    key={camp.id}
                                                    className="hover:bg-[var(--crm-surface-muted)]/60"
                                                >
                                                    <td className="px-4 py-3">
                                                        <div className="font-semibold text-[var(--crm-text)]">
                                                            {camp.name}
                                                        </div>
                                                        <div className="text-[12px] text-[var(--crm-text-muted)] line-clamp-1">
                                                            Subject: {camp.subject}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        {camp.contact_list ? (
                                                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-0.5 text-[12px] font-medium text-[var(--crm-text)]">
                                                                <span
                                                                    className="h-2 w-2 rounded-full"
                                                                    style={{
                                                                        backgroundColor:
                                                                            camp.contact_list.color || '#008060',
                                                                    }}
                                                                />
                                                                {camp.contact_list.name}
                                                            </span>
                                                        ) : camp.segment ? (
                                                            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--crm-border)] px-2.5 py-0.5 text-[12px]">
                                                                <Filter className="h-3 w-3" />
                                                                {camp.segment.name}
                                                            </span>
                                                        ) : (
                                                            <span className="text-[12px] text-[var(--crm-text-muted)]">
                                                                {AUDIENCE_FILTER_LABELS[camp.audience_filter]}
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <div className="flex flex-col items-start gap-1">
                                                            <span
                                                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize ${
                                                                    CAMPAIGN_STATUS_BADGES[camp.status] ||
                                                                    CAMPAIGN_STATUS_BADGES.draft
                                                                }`}
                                                            >
                                                                {camp.status === 'scheduled' && (
                                                                    <CalendarClock className="h-3 w-3" />
                                                                )}
                                                                {camp.status}
                                                            </span>
                                                            {camp.status === 'scheduled' && camp.scheduled_at && (
                                                                <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                                    {formatScheduledAt(camp.scheduled_at)}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-3 tabular-nums text-[var(--crm-text)]">
                                                        {camp.sent_count} / {camp.total_recipients}
                                                        {camp.failed_count > 0 && (
                                                            <span className="ml-1 text-[11px] text-red-600">
                                                                ({camp.failed_count} failed)
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3 tabular-nums text-[var(--crm-text)]">
                                                        {camp.opened_count}{' '}
                                                        <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                            ({openPct}%)
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        <div className="inline-flex items-center justify-end gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleInspectCampaign(camp)}
                                                                title="View delivery log"
                                                                className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                            >
                                                                <Eye className="h-3.5 w-3.5" />
                                                            </button>
                                                            {canMutate && camp.status !== 'sent' && (
                                                                <>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleSendNow(camp)}
                                                                        title="Send campaign now"
                                                                        className="inline-flex items-center gap-1 rounded-md bg-[var(--crm-primary)] px-2 py-1 text-[11px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-95"
                                                                    >
                                                                        <Send className="h-3 w-3" />
                                                                        Send
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditCampaign(camp)}
                                                                        title="Edit campaign"
                                                                        className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                                    >
                                                                        <Edit3 className="h-3.5 w-3.5" />
                                                                    </button>
                                                                </>
                                                            )}
                                                            {canMutate && (
                                                                <>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleDuplicateCampaign(camp)}
                                                                        title="Duplicate campaign"
                                                                        className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                                    >
                                                                        <Copy className="h-3.5 w-3.5" />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleDeleteCampaign(camp)}
                                                                        title="Delete campaign"
                                                                        className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                                                    >
                                                                        <Trash2 className="h-3.5 w-3.5" />
                                                                    </button>
                                                                </>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 2: CONTACT GROUPS & LISTS */}
                {activeTab === 'lists' && (
                    <div className="space-y-3">
                        {lists.length === 0 ? (
                            <div className="polaris-card px-6 py-12 text-center">
                                <Tag className="mx-auto h-9 w-9 text-[var(--crm-text-muted)] opacity-60" />
                                <h3 className="mt-2 text-[15px] font-semibold text-[var(--crm-text)]">
                                    No contact groups or lists yet
                                </h3>
                                <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                    Group contacts and leads into reusable mailing lists such as Newsletter Subscribers, VIP Clients, or Event Leads.
                                </p>
                                {canMutate && (
                                    <button
                                        type="button"
                                        onClick={openCreateList}
                                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)]"
                                    >
                                        <FolderPlus className="h-4 w-4" />
                                        Create First Group / List
                                    </button>
                                )}
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                                {lists.map((list) => (
                                    <div
                                        key={list.id}
                                        className="polaris-card flex flex-col justify-between p-4"
                                    >
                                        <div>
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex items-center gap-2">
                                                    <span
                                                        className="h-3 w-3 rounded-full shrink-0"
                                                        style={{ backgroundColor: list.color || '#008060' }}
                                                    />
                                                    <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                                        {list.name}
                                                    </h3>
                                                </div>
                                                <span className="rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-medium capitalize text-[var(--crm-text-muted)]">
                                                    {list.audience_type === 'all'
                                                        ? 'Contacts & Leads'
                                                        : list.audience_type}
                                                </span>
                                            </div>
                                            {list.description && (
                                                <p className="mt-1.5 text-[12px] text-[var(--crm-text-muted)] line-clamp-2">
                                                    {list.description}
                                                </p>
                                            )}

                                            <div className="mt-3 flex items-center gap-3 text-[12px]">
                                                <span className="font-semibold text-[var(--crm-text)] tabular-nums">
                                                    {list.contacts_count ?? 0} members
                                                </span>
                                                <span className="text-[var(--crm-text-muted)] tabular-nums">
                                                    {list.subscribed_contacts_count ?? list.contacts_count ?? 0}{' '}
                                                    subscribed
                                                </span>
                                            </div>

                                            {(list.contacts ?? []).length > 0 && (
                                                <div className="mt-2.5 flex flex-wrap gap-1">
                                                    {(list.contacts ?? []).slice(0, 4).map((member) => (
                                                        <span
                                                            key={member.id}
                                                            className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[11px] text-[var(--crm-text)]"
                                                        >
                                                            {member.name}
                                                        </span>
                                                    ))}
                                                    {(list.contacts_count ?? 0) > 4 && (
                                                        <span className="px-1 py-0.5 text-[11px] text-[var(--crm-text-muted)]">
                                                            +{(list.contacts_count ?? 0) - 4} more
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--crm-border)] pt-3">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setManagingListId(list.id);
                                                    setAddMembersIds([]);
                                                    setAddMembersSearch('');
                                                }}
                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <Users className="h-3.5 w-3.5" />
                                                Manage Members
                                            </button>

                                            {canMutate && (
                                                <div className="flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => openCreateCampaign(list.id)}
                                                        title="Create campaign for this group"
                                                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-2.5 py-1 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-95"
                                                    >
                                                        <Send className="h-3 w-3" />
                                                        Email Group
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditList(list)}
                                                        title="Edit group"
                                                        className="rounded-lg border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                    >
                                                        <Edit3 className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteList(list)}
                                                        title="Delete group"
                                                        className="rounded-lg border border-[var(--crm-border)] p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 3: AUDIENCE DIRECTORY */}
                {activeTab === 'audience' && (
                    <div className="polaris-card overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--crm-border)] px-3 py-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <select
                                    value={audType}
                                    onChange={(e) =>
                                        setAudType(e.target.value as 'all' | 'contacts' | 'leads')
                                    }
                                    className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)]"
                                >
                                    <option value="all">All Types</option>
                                    <option value="contacts">Contacts Only</option>
                                    <option value="leads">Leads Only</option>
                                </select>
                                <select
                                    value={audSubFilter}
                                    onChange={(e) =>
                                        setAudSubFilter(
                                            e.target.value as 'all' | 'subscribed' | 'unsubscribed',
                                        )
                                    }
                                    className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)]"
                                >
                                    <option value="all">All Subscriptions</option>
                                    <option value="subscribed">Subscribed</option>
                                    <option value="unsubscribed">Unsubscribed</option>
                                </select>
                                <select
                                    value={audListFilter}
                                    onChange={(e) => setAudListFilter(e.target.value)}
                                    className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)]"
                                >
                                    <option value="">All Groups / Lists</option>
                                    {lists.map((l) => (
                                        <option key={l.id} value={l.id}>
                                            {l.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="relative w-full min-w-[220px] sm:w-64">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    type="text"
                                    value={audSearch}
                                    onChange={(e) => setAudSearch(e.target.value)}
                                    placeholder="Search audience..."
                                    className="h-8 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-8 pr-3 text-[13px] text-[var(--crm-text)]"
                                />
                            </div>
                        </div>

                        {canMutate && selectedAudienceIds.length > 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-4 py-2">
                                <span className="text-[13px] font-medium text-[var(--crm-text)]">
                                    {selectedAudienceIds.length} selected
                                </span>
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setQuickGroupOpen(true)}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)]"
                                    >
                                        <FolderPlus className="h-3.5 w-3.5" />
                                        Add to Group / List
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setQuickEmailOpen(true)}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)]"
                                    >
                                        <Send className="h-3.5 w-3.5" />
                                        Send Marketing Email
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedAudienceIds([])}
                                        className="text-[12px] text-[var(--crm-text-muted)] hover:underline"
                                    >
                                        Clear
                                    </button>
                                </div>
                            </div>
                        )}

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-[13px]">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-medium text-[var(--crm-text-muted)]">
                                        {canMutate && (
                                            <th className="w-10 px-3 py-2.5 pl-4">
                                                <input
                                                    type="checkbox"
                                                    checked={
                                                        filteredAudience.length > 0 &&
                                                        filteredAudience.every((c) =>
                                                            selectedAudienceIds.includes(c.id),
                                                        )
                                                    }
                                                    onChange={toggleSelectAllFiltered}
                                                    aria-label="Select all audience members"
                                                />
                                            </th>
                                        )}
                                        <th className="px-3 py-2.5">Name & Email</th>
                                        <th className="px-3 py-2.5">Type</th>
                                        <th className="px-3 py-2.5">Company</th>
                                        <th className="px-3 py-2.5">Groups / Lists</th>
                                        <th className="px-3 py-2.5">Subscription</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {filteredAudience.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={canMutate ? 6 : 5}
                                                className="px-4 py-10 text-center text-[13px] text-[var(--crm-text-muted)]"
                                            >
                                                No contacts or leads match your filter.
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredAudience.map((person) => (
                                            <tr
                                                key={person.id}
                                                className="hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                {canMutate && (
                                                    <td className="px-3 py-2.5 pl-4">
                                                        <input
                                                            type="checkbox"
                                                            checked={selectedAudienceIds.includes(
                                                                person.id,
                                                            )}
                                                            onChange={() =>
                                                                toggleAudienceSelection(person.id)
                                                            }
                                                            aria-label={`Select ${person.name}`}
                                                        />
                                                    </td>
                                                )}
                                                <td className="px-3 py-2.5">
                                                    <Link
                                                        href={`/contacts/${person.id}`}
                                                        className="font-semibold text-[var(--crm-text)] hover:underline"
                                                    >
                                                        {person.name}
                                                    </Link>
                                                    <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                        {person.email || 'No email on file'}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <span
                                                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                                                            person.is_lead
                                                                ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300'
                                                                : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                                                        }`}
                                                    >
                                                        {person.is_lead ? 'Lead' : 'Contact'}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-2.5 text-[var(--crm-text-muted)]">
                                                    {person.company?.name || person.company_name || '—'}
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <div className="flex flex-wrap gap-1">
                                                        {(person.contact_lists ?? []).length === 0 ? (
                                                            <span className="text-[12px] text-[var(--crm-text-muted)]">
                                                                —
                                                            </span>
                                                        ) : (
                                                            (person.contact_lists ?? []).map((l) => (
                                                                <span
                                                                    key={l.id}
                                                                    className="inline-flex items-center gap-1 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] font-medium"
                                                                >
                                                                    <span
                                                                        className="h-1.5 w-1.5 rounded-full"
                                                                        style={{
                                                                            backgroundColor:
                                                                                l.color || '#008060',
                                                                        }}
                                                                    />
                                                                    {l.name}
                                                                </span>
                                                            ))
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    {person.email_unsubscribed ? (
                                                        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-red-600">
                                                            <XCircle className="h-3.5 w-3.5" />
                                                            Unsubscribed
                                                        </span>
                                                    ) : person.email ? (
                                                        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-emerald-700 dark:text-emerald-400">
                                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                                            Subscribed
                                                        </span>
                                                    ) : (
                                                        <span className="text-[12px] text-[var(--crm-text-muted)]">
                                                            Missing email
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
                </div>
            </div>

            {/* CREATE / EDIT CAMPAIGN MODAL */}
            <Modal
                open={campaignModalOpen}
                onClose={() => setCampaignModalOpen(false)}
                title={editingCampaign ? `Edit Campaign: ${editingCampaign.name}` : 'Create Email Campaign'}
                subtitle="Compose your marketing email and choose a contact group, segment, or audience."
                maxWidth="2xl"
                footer={
                    <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setCampaignModalOpen(false)}
                            disabled={cSaving}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-2 text-[13px] font-medium text-[var(--crm-text)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={() => submitCampaign('draft')}
                            disabled={cSaving}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-2 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            {cSaving ? 'Saving...' : 'Save Draft'}
                        </button>
                        {cAction === 'schedule' ? (
                            <button
                                type="button"
                                onClick={() => submitCampaign('schedule')}
                                disabled={cSaving}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-95"
                            >
                                <CalendarClock className="h-3.5 w-3.5" />
                                {cSaving ? 'Scheduling...' : 'Schedule Campaign'}
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => submitCampaign('send')}
                                disabled={cSaving}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-95"
                            >
                                <Send className="h-3.5 w-3.5" />
                                {cSaving ? 'Sending...' : 'Save & Send Now'}
                            </button>
                        )}
                    </div>
                }
            >
                <div className="space-y-4">
                    {cError && (
                        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
                            {cError}
                        </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelCls}><span className="mr-0.5 text-[#BA0517] dark:text-[#FDA29B]">*</span>Campaign Name</label>
                            <input
                                type="text"
                                value={cName}
                                onChange={(e) => setCName(e.target.value)}
                                placeholder="e.g. Monthly Customer Digest"
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Template (optional)</label>
                            <select
                                value={cTemplateId}
                                onChange={(e) => handleTemplateSelect(e.target.value)}
                                className={inputCls}
                            >
                                <option value="">Blank message...</option>
                                {templates.map((tpl) => (
                                    <option key={tpl.id} value={tpl.id}>
                                        {tpl.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3 space-y-3">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label className={labelCls}><span className="mr-0.5 text-[#BA0517] dark:text-[#FDA29B]">*</span>Audience Source</label>
                                <select
                                    value={cAudienceFilter}
                                    onChange={(e) =>
                                        setCAudienceFilter(
                                            e.target.value as EmailCampaignAudienceFilter,
                                        )
                                    }
                                    className={inputCls}
                                >
                                    <option value="list">Contact Group / List</option>
                                    <option value="segment">Dynamic Segment</option>
                                    <option value="all_contacts">All Subscribed Contacts</option>
                                    <option value="all_leads">All Subscribed Leads</option>
                                    <option value="all_contacts_and_leads">
                                        All Contacts & Leads
                                    </option>
                                    <option value="manual">Hand-Picked Contacts / Leads</option>
                                </select>
                            </div>

                            {cAudienceFilter === 'list' && (
                                <div>
                                    <label className={labelCls}><span className="mr-0.5 text-[#BA0517] dark:text-[#FDA29B]">*</span>Select Group / List</label>
                                    <select
                                        value={cListId}
                                        onChange={(e) => setCListId(e.target.value)}
                                        className={inputCls}
                                    >
                                        <option value="">Choose a contact list...</option>
                                        {lists.map((l) => (
                                            <option key={l.id} value={l.id}>
                                                {l.name} ({l.subscribed_contacts_count ?? l.contacts_count ?? 0}{' '}
                                                subscribed)
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {cAudienceFilter === 'segment' && (
                                <div>
                                    <label className={labelCls}><span className="mr-0.5 text-[#BA0517] dark:text-[#FDA29B]">*</span>Select Dynamic Segment</label>
                                    <select
                                        value={cSegmentId}
                                        onChange={(e) => setCSegmentId(e.target.value)}
                                        className={inputCls}
                                    >
                                        <option value="">Choose a segment...</option>
                                        {segments.map((s) => (
                                            <option key={s.id} value={s.id}>
                                                {s.name} ({s.cached_count} records)
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                        </div>

                        {cAudienceFilter === 'manual' && (
                            <div className="space-y-2">
                                <input
                                    type="text"
                                    value={cManualSearch}
                                    onChange={(e) => setCManualSearch(e.target.value)}
                                    placeholder="Filter contacts & leads by name or email..."
                                    className={inputCls}
                                />
                                <div className="max-h-40 overflow-y-auto rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] divide-y divide-[var(--crm-border)]">
                                    {eligibleManualContacts.map((c) => {
                                        const checked = cManualIds.includes(c.id);
                                        return (
                                            <label
                                                key={c.id}
                                                className="flex cursor-pointer items-center justify-between px-3 py-1.5 text-[12px] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <div className="flex items-center gap-2">
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={() =>
                                                            setCManualIds((prev) =>
                                                                checked
                                                                    ? prev.filter((id) => id !== c.id)
                                                                    : [...prev, c.id],
                                                            )
                                                        }
                                                    />
                                                    <span className="font-medium text-[var(--crm-text)]">
                                                        {c.name}
                                                    </span>
                                                    <span className="text-[var(--crm-text-muted)]">
                                                        {c.email}
                                                    </span>
                                                </div>
                                                <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                    {c.is_lead ? 'Lead' : 'Contact'}
                                                </span>
                                            </label>
                                        );
                                    })}
                                </div>
                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                    {cManualIds.length} recipient(s) selected
                                </div>
                            </div>
                        )}
                    </div>

                    <AiCampaignGenerator
                        messageType={cAiMessageType}
                        setMessageType={setCAiMessageType}
                        tone={cAiTone}
                        setTone={setCAiTone}
                        prompt={cAiPrompt}
                        setPrompt={setCAiPrompt}
                        audienceSummary={campaignAudienceSummary}
                        onGenerated={(result) => {
                            setCSubject(result.subject);
                            setCPreviewText(result.preview_text);
                            setCBody(result.body);
                        }}
                    />

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelCls}><span className="mr-0.5 text-[#BA0517] dark:text-[#FDA29B]">*</span>Email Subject</label>
                            <input
                                type="text"
                                value={cSubject}
                                onChange={(e) => setCSubject(e.target.value)}
                                placeholder="e.g. {{contact.name}}, new features inside"
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Preview Text (inbox snippet)</label>
                            <input
                                type="text"
                                value={cPreviewText}
                                onChange={(e) => setCPreviewText(e.target.value)}
                                placeholder="Short inbox summary shown beside subject..."
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelCls}>Sender Display Name (optional)</label>
                            <input
                                type="text"
                                value={cFromName}
                                onChange={(e) => setCFromName(e.target.value)}
                                placeholder="Defaults to workspace organization name"
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Reply-To Email (optional)</label>
                            <input
                                type="email"
                                value={cReplyTo}
                                onChange={(e) => setCReplyTo(e.target.value)}
                                placeholder="marketing@yourcompany.com"
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div>
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                            <label className="text-[12px] font-medium text-[var(--crm-text-muted)]"><span className="mr-0.5 text-[#BA0517] dark:text-[#FDA29B]">*</span>
                                Message Body
                            </label>
                            <div className="flex flex-wrap items-center gap-1">
                                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--crm-text-muted)]">
                                    <Sparkles className="h-3 w-3" />
                                    Merge tags:
                                </span>
                                {MERGE_TAGS.map((item) => (
                                    <button
                                        key={item.tag}
                                        type="button"
                                        onClick={() =>
                                            setCBody((prev) =>
                                                prev
                                                    ? `${prev}${prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' '}${item.tag}`
                                                    : item.tag,
                                            )
                                        }
                                        className="rounded border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                    >
                                        {item.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <textarea
                            rows={7}
                            value={cBody}
                            onChange={(e) => setCBody(e.target.value)}
                            placeholder="Hi {{contact.name}},&#10;&#10;Write your marketing update here..."
                            className={inputCls}
                        />
                    </div>

                    {/* MORE CAMPAIGN SETTINGS */}
                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]">
                        <button
                            type="button"
                            onClick={() => setMoreSettingsOpen((prev) => !prev)}
                            className="flex w-full items-center justify-between px-3.5 py-2.5 text-left"
                        >
                            <div className="flex items-center gap-2">
                                <Settings2 className="h-4 w-4 text-[var(--crm-text-muted)]" />
                                <div>
                                    <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                        More Campaign Settings
                                    </div>
                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                        Sender mailbox, delivery schedule, tracking &amp; compliance, UTM tags, and test send
                                    </div>
                                </div>
                            </div>
                            {moreSettingsOpen ? (
                                <ChevronUp className="h-4 w-4 text-[var(--crm-text-muted)]" />
                            ) : (
                                <ChevronDown className="h-4 w-4 text-[var(--crm-text-muted)]" />
                            )}
                        </button>

                        {moreSettingsOpen && (
                            <div className="space-y-4 border-t border-[var(--crm-border)] px-3.5 py-3.5">
                                {/* Sender & Mailbox */}
                                <div className="space-y-2">
                                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                        Sender &amp; Mailbox
                                    </div>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <div>
                                            <label className={labelCls}>Sender Email (optional)</label>
                                            <input
                                                type="email"
                                                value={cFromEmail}
                                                onChange={(e) => setCFromEmail(e.target.value)}
                                                placeholder="campaigns@yourcompany.com"
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelCls}>Connected Mailbox (optional)</label>
                                            <select
                                                value={cEmailConnectionId}
                                                onChange={(e) => setCEmailConnectionId(e.target.value)}
                                                className={inputCls}
                                            >
                                                <option value="">Default workspace mailer</option>
                                                {emailConnections.map((conn) => (
                                                    <option key={conn.id} value={conn.id}>
                                                        {conn.display_name
                                                            ? `${conn.display_name} (${conn.email_address})`
                                                            : conn.email_address}{' '}
                                                        [{conn.provider}]
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                </div>

                                {/* Delivery Timing */}
                                <div className="space-y-2">
                                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                        Delivery Timing
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        {(
                                            [
                                                { id: 'draft', label: 'Save as Draft' },
                                                { id: 'send', label: 'Send Now' },
                                                { id: 'schedule', label: 'Schedule Send' },
                                            ] as const
                                        ).map((opt) => (
                                            <button
                                                key={opt.id}
                                                type="button"
                                                onClick={() => setCAction(opt.id)}
                                                className={`rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition ${
                                                    cAction === opt.id
                                                        ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)]/10 text-[var(--crm-primary)]'
                                                        : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                    {cAction === 'schedule' && (
                                        <div>
                                            <label className={labelCls}><span className="mr-0.5 text-[#BA0517] dark:text-[#FDA29B]">*</span>Scheduled Date &amp; Time</label>
                                            <input
                                                type="datetime-local"
                                                value={cScheduledAt}
                                                onChange={(e) => setCScheduledAt(e.target.value)}
                                                className={inputCls}
                                            />
                                        </div>
                                    )}
                                </div>

                                {/* Tracking & Compliance */}
                                <div className="space-y-2">
                                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                        Tracking &amp; Compliance
                                    </div>
                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12px] text-[var(--crm-text)]">
                                            <input
                                                type="checkbox"
                                                checked={cTrackOpens}
                                                onChange={(e) => setCTrackOpens(e.target.checked)}
                                            />
                                            Track Opens
                                        </label>
                                        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12px] text-[var(--crm-text)]">
                                            <input
                                                type="checkbox"
                                                checked={cTrackClicks}
                                                onChange={(e) => setCTrackClicks(e.target.checked)}
                                            />
                                            Track Link Clicks
                                        </label>
                                        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12px] text-[var(--crm-text)]">
                                            <input
                                                type="checkbox"
                                                checked={cIncludeUnsubscribe}
                                                onChange={(e) =>
                                                    setCIncludeUnsubscribe(e.target.checked)
                                                }
                                            />
                                            Include Unsubscribe Link
                                        </label>
                                        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12px] text-[var(--crm-text)]">
                                            <input
                                                type="checkbox"
                                                checked={cSendAsHtml}
                                                onChange={(e) => setCSendAsHtml(e.target.checked)}
                                            />
                                            Send as Rich HTML
                                        </label>
                                    </div>
                                </div>

                                {/* UTM Campaign Tracking */}
                                <div className="space-y-2">
                                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                        UTM Campaign Tracking (optional)
                                    </div>
                                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                                        <div>
                                            <label className={labelCls}>utm_source</label>
                                            <input
                                                type="text"
                                                value={cUtmSource}
                                                onChange={(e) => setCUtmSource(e.target.value)}
                                                placeholder="newsletter"
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelCls}>utm_medium</label>
                                            <input
                                                type="text"
                                                value={cUtmMedium}
                                                onChange={(e) => setCUtmMedium(e.target.value)}
                                                placeholder="email"
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelCls}>utm_campaign</label>
                                            <input
                                                type="text"
                                                value={cUtmCampaign}
                                                onChange={(e) => setCUtmCampaign(e.target.value)}
                                                placeholder="q2_launch"
                                                className={inputCls}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Send Test Email */}
                                <div className="space-y-2 border-t border-[var(--crm-border)] pt-3">
                                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                        Send Test Email
                                    </div>
                                    <div className="flex flex-col gap-2 sm:flex-row">
                                        <input
                                            type="email"
                                            value={testEmail}
                                            onChange={(e) => setTestEmail(e.target.value)}
                                            placeholder="preview@yourcompany.com"
                                            className={inputCls}
                                        />
                                        <button
                                            type="button"
                                            onClick={handleSendTestEmail}
                                            disabled={testSending}
                                            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-60"
                                        >
                                            {testSending ? (
                                                <>
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                    Sending...
                                                </>
                                            ) : (
                                                <>
                                                    <Mail className="h-3.5 w-3.5" />
                                                    Send Test
                                                </>
                                            )}
                                        </button>
                                    </div>
                                    {testFeedback && (
                                        <div
                                            className={`rounded-lg border px-3 py-1.5 text-[12px] ${
                                                testFeedback.type === 'success'
                                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300'
                                                    : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
                                            }`}
                                        >
                                            {testFeedback.message}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </Modal>

            {/* CAMPAIGN DELIVERY LOG MODAL */}
            <Modal
                open={Boolean(inspectCampaign)}
                onClose={() => setInspectCampaign(null)}
                title={inspectCampaign ? inspectCampaign.name : 'Campaign Details'}
                subtitle={inspectCampaign ? `Subject: ${inspectCampaign.subject}` : undefined}
                maxWidth="2xl"
                footer={
                    <button
                        type="button"
                        onClick={() => setInspectCampaign(null)}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-medium text-[var(--crm-text)]"
                    >
                        Close
                    </button>
                }
            >
                {inspectCampaign && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-4 gap-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3 text-center">
                            <div>
                                <div className="text-[11px] text-[var(--crm-text-muted)]">Recipients</div>
                                <div className="text-[16px] font-semibold tabular-nums">
                                    {inspectCampaign.total_recipients}
                                </div>
                            </div>
                            <div>
                                <div className="text-[11px] text-[var(--crm-text-muted)]">Sent</div>
                                <div className="text-[16px] font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                                    {inspectCampaign.sent_count}
                                </div>
                            </div>
                            <div>
                                <div className="text-[11px] text-[var(--crm-text-muted)]">Opened</div>
                                <div className="text-[16px] font-semibold tabular-nums">
                                    {inspectCampaign.opened_count}
                                </div>
                            </div>
                            <div>
                                <div className="text-[11px] text-[var(--crm-text-muted)]">Failed</div>
                                <div className="text-[16px] font-semibold text-red-600 tabular-nums">
                                    {inspectCampaign.failed_count}
                                </div>
                            </div>
                        </div>

                        <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3 text-[12px] whitespace-pre-wrap text-[var(--crm-text)] max-h-40 overflow-y-auto">
                            {inspectCampaign.body}
                        </div>

                        <div>
                            <h4 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                Recipient Delivery Log
                            </h4>
                            {inspectLoading ? (
                                <div className="py-6 text-center text-[13px] text-[var(--crm-text-muted)]">
                                    Loading delivery log...
                                </div>
                            ) : (inspectCampaign.recipients ?? []).length === 0 ? (
                                <div className="rounded-lg border border-dashed border-[var(--crm-border)] py-6 text-center text-[13px] text-[var(--crm-text-muted)]">
                                    No deliveries recorded yet. Send the campaign to populate recipient logs.
                                </div>
                            ) : (
                                <div className="max-h-64 overflow-y-auto rounded-lg border border-[var(--crm-border)]">
                                    <table className="w-full text-left text-[12px]">
                                        <thead className="bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]">
                                            <tr>
                                                <th className="px-3 py-2">Recipient</th>
                                                <th className="px-3 py-2">Type</th>
                                                <th className="px-3 py-2">Status</th>
                                                <th className="px-3 py-2">Opened</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[var(--crm-border)]">
                                            {(inspectCampaign.recipients ?? []).map((rec) => (
                                                <tr key={rec.id}>
                                                    <td className="px-3 py-2">
                                                        <div className="font-medium text-[var(--crm-text)]">
                                                            {rec.recipient_name || rec.recipient_email}
                                                        </div>
                                                        <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                            {rec.recipient_email}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2 capitalize text-[var(--crm-text-muted)]">
                                                        {rec.recipient_type}
                                                    </td>
                                                    <td className="px-3 py-2 capitalize">
                                                        {rec.status}
                                                        {rec.error_message && (
                                                            <div className="text-[11px] text-red-600">
                                                                {rec.error_message}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2 text-[var(--crm-text-muted)]">
                                                        {rec.opened_at ? 'Opened' : '—'}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </Modal>

            {/* CREATE / EDIT CONTACT GROUP MODAL */}
            <Modal
                open={listModalOpen}
                onClose={() => setListModalOpen(false)}
                title={editingList ? `Edit Group: ${editingList.name}` : 'Create Contact Group / List'}
                subtitle="Organize Contacts and Leads into targeted lists for email marketing."
                maxWidth="lg"
                footer={
                    <div className="flex items-center justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setListModalOpen(false)}
                            disabled={lSaving}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-2 text-[13px] font-medium text-[var(--crm-text)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="contact-list-crud-form"
                            disabled={lSaving}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)]"
                        >
                            {lSaving ? 'Saving...' : editingList ? 'Save Changes' : 'Create Group'}
                        </button>
                    </div>
                }
            >
                <form id="contact-list-crud-form" onSubmit={submitList} className="space-y-3.5">
                    {lError && (
                        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
                            {lError}
                        </div>
                    )}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelCls}>Group / List Name</label>
                            <input
                                type="text"
                                required
                                value={lName}
                                onChange={(e) => setLName(e.target.value)}
                                placeholder="e.g. VIP Customers"
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Audience Type</label>
                            <select
                                value={lAudienceType}
                                onChange={(e) =>
                                    setLAudienceType(e.target.value as ContactListAudienceType)
                                }
                                className={inputCls}
                            >
                                <option value="all">Both Contacts & Leads</option>
                                <option value="contacts">Contacts Only</option>
                                <option value="leads">Leads Only</option>
                            </select>
                        </div>
                    </div>
                    <div>
                        <label className={labelCls}>Description</label>
                        <textarea
                            rows={2}
                            value={lDescription}
                            onChange={(e) => setLDescription(e.target.value)}
                            placeholder="Optional notes on who goes into this group..."
                            className={inputCls}
                        />
                    </div>
                    <div>
                        <label className={labelCls}>Badge Color</label>
                        <div className="flex flex-wrap gap-2">
                            {COLOR_PRESETS.map((preset) => (
                                <button
                                    key={preset}
                                    type="button"
                                    onClick={() => setLColor(preset)}
                                    className={`h-7 w-7 rounded-full border-2 ${
                                        lColor === preset ? 'scale-110 border-[var(--crm-text)]' : 'border-transparent'
                                    }`}
                                    style={{ backgroundColor: preset }}
                                />
                            ))}
                        </div>
                    </div>

                    {!editingList && (
                        <div className="space-y-2 pt-1">
                            <label className={labelCls}>
                                Initial Members (optional — {lInitialMemberIds.length} selected)
                            </label>
                            <input
                                type="text"
                                value={lMemberSearch}
                                onChange={(e) => setLMemberSearch(e.target.value)}
                                placeholder="Search contacts or leads to include..."
                                className={inputCls}
                            />
                            <div className="max-h-40 overflow-y-auto rounded-lg border border-[var(--crm-border)] divide-y divide-[var(--crm-border)]">
                                {audienceContacts
                                    .filter((c) => {
                                        if (lAudienceType === 'contacts' && c.is_lead) return false;
                                        if (lAudienceType === 'leads' && !c.is_lead) return false;
                                        if (!lMemberSearch.trim()) return true;
                                        const q = lMemberSearch.toLowerCase();
                                        return [c.name, c.email].filter(Boolean).join(' ').toLowerCase().includes(q);
                                    })
                                    .map((c) => {
                                        const checked = lInitialMemberIds.includes(c.id);
                                        return (
                                            <label
                                                key={c.id}
                                                className="flex cursor-pointer items-center justify-between px-3 py-1.5 text-[12px] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <div className="flex items-center gap-2">
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={() =>
                                                            setLInitialMemberIds((prev) =>
                                                                checked
                                                                    ? prev.filter((id) => id !== c.id)
                                                                    : [...prev, c.id],
                                                            )
                                                        }
                                                    />
                                                    <span className="font-medium">{c.name}</span>
                                                    <span className="text-[var(--crm-text-muted)]">
                                                        {c.email || 'No email'}
                                                    </span>
                                                </div>
                                                <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                    {c.is_lead ? 'Lead' : 'Contact'}
                                                </span>
                                            </label>
                                        );
                                    })}
                            </div>
                        </div>
                    )}
                </form>
            </Modal>

            {/* MANAGE LIST MEMBERS MODAL */}
            <Modal
                open={Boolean(managingList)}
                onClose={() => setManagingListId(null)}
                title={managingList ? `Members: ${managingList.name}` : 'Manage Group Members'}
                subtitle="Add or remove contacts & leads, or manage list subscription status."
                maxWidth="2xl"
                footer={
                    <button
                        type="button"
                        onClick={() => setManagingListId(null)}
                        className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-medium text-[var(--crm-text)]"
                    >
                        Done
                    </button>
                }
            >
                {managingList && (
                    <div className="space-y-5">
                        {canMutate && (
                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3 space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="text-[12px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                        Add Contacts or Leads to Group
                                    </div>
                                    <button
                                        type="button"
                                        disabled={membersBusy || addMembersIds.length === 0}
                                        onClick={handleAddMembersToManagedList}
                                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-3 py-1 text-[12px] font-semibold text-[var(--crm-primary-fg)] disabled:opacity-50"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Add Selected ({addMembersIds.length})
                                    </button>
                                </div>
                                <input
                                    type="text"
                                    value={addMembersSearch}
                                    onChange={(e) => setAddMembersSearch(e.target.value)}
                                    placeholder="Search contacts or leads not yet in this group..."
                                    className={inputCls}
                                />
                                <div className="max-h-36 overflow-y-auto rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] divide-y divide-[var(--crm-border)]">
                                    {availableContactsForManagingList.length === 0 ? (
                                        <div className="px-3 py-3 text-center text-[12px] text-[var(--crm-text-muted)]">
                                            All eligible contacts & leads are already in this group.
                                        </div>
                                    ) : (
                                        availableContactsForManagingList.map((c) => {
                                            const checked = addMembersIds.includes(c.id);
                                            return (
                                                <label
                                                    key={c.id}
                                                    className="flex cursor-pointer items-center justify-between px-3 py-1.5 text-[12px] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() =>
                                                                setAddMembersIds((prev) =>
                                                                    checked
                                                                        ? prev.filter((id) => id !== c.id)
                                                                        : [...prev, c.id],
                                                                )
                                                            }
                                                        />
                                                        <span className="font-medium">{c.name}</span>
                                                        <span className="text-[var(--crm-text-muted)]">
                                                            {c.email || 'No email'}
                                                        </span>
                                                    </div>
                                                    <span className="text-[11px] text-[var(--crm-text-muted)]">
                                                        {c.is_lead ? 'Lead' : 'Contact'}
                                                    </span>
                                                </label>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        )}

                        <div>
                            <h4 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                Current Group Members ({(managingList.contacts ?? []).length})
                            </h4>
                            {(managingList.contacts ?? []).length === 0 ? (
                                <div className="rounded-lg border border-dashed border-[var(--crm-border)] py-6 text-center text-[13px] text-[var(--crm-text-muted)]">
                                    No members in this group yet.
                                </div>
                            ) : (
                                <div className="max-h-64 overflow-y-auto rounded-lg border border-[var(--crm-border)] divide-y divide-[var(--crm-border)]">
                                    {(managingList.contacts ?? []).map((member) => {
                                        const isSub = member.pivot?.subscribed !== false && !member.email_unsubscribed;
                                        return (
                                            <div
                                                key={member.id}
                                                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[12px]"
                                            >
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-semibold text-[var(--crm-text)]">
                                                            {member.name}
                                                        </span>
                                                        <span className="rounded-full border border-[var(--crm-border)] px-1.5 py-0.5 text-[10px] text-[var(--crm-text-muted)]">
                                                            {member.is_lead ? 'Lead' : 'Contact'}
                                                        </span>
                                                    </div>
                                                    <div className="text-[var(--crm-text-muted)]">
                                                        {member.email || 'No email'}
                                                    </div>
                                                </div>
                                                {canMutate && (
                                                    <div className="flex items-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleToggleMemberSubscription(
                                                                    managingList.id,
                                                                    member.id,
                                                                )
                                                            }
                                                            className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                                                                isSub
                                                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
                                                                    : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300'
                                                            }`}
                                                        >
                                                            {isSub ? 'Subscribed' : 'Paused'}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleRemoveMember(
                                                                    managingList.id,
                                                                    member.id,
                                                                )
                                                            }
                                                            title="Remove from group"
                                                            className="rounded-md border border-[var(--crm-border)] p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                                        >
                                                            <UserMinus className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </Modal>

            <SendMarketingEmailModal
                open={quickEmailOpen}
                onClose={() => setQuickEmailOpen(false)}
                selectedIds={selectedAudienceIds}
                selectedPreview={selectedAudiencePreview}
                contactLists={lists}
                emailTemplates={templates}
                entityLabel="audience members"
                onSuccess={() => setSelectedAudienceIds([])}
            />

            <AssignContactGroupModal
                open={quickGroupOpen}
                onClose={() => setQuickGroupOpen(false)}
                selectedIds={selectedAudienceIds}
                contactLists={lists}
                defaultAudienceType="all"
                onSuccess={() => setSelectedAudienceIds([])}
            />
        </AppLayout>
    );
}
