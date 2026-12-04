import React, { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft,
    BarChart3,
    Calendar,
    CheckCircle2,
    Eye,
    Loader2,
    Mail,
    Megaphone,
    PenLine,
    Save,
    Send,
    ShieldCheck,
    Sparkles,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import AiCampaignGenerator from '@/Components/EmailMarketing/AiCampaignGenerator';
import type { PageProps } from '@/types';
import type {
    ContactListRecord,
    EmailCampaignAudienceFilter,
    EmailCampaignRecord,
    EmailConnectionOption,
} from '@/types/emailMarketing';

interface EmailTemplateOption {
    id: number;
    name: string;
    subject: string;
    body: string;
    category?: string;
}

interface SegmentOption {
    id: number;
    name: string;
    cached_count: number;
}

interface CampaignFormProps {
    campaign: EmailCampaignRecord | null;
    preselectedListId: number | null;
    lists: ContactListRecord[];
    templates: EmailTemplateOption[];
    segments: SegmentOption[];
    emailConnections: EmailConnectionOption[];
    audienceCounts: {
        all_contacts: number;
        all_leads: number;
        all_contacts_and_leads: number;
    };
}

const fieldCls =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelCls = 'mb-1.5 block text-[12px] font-semibold text-[var(--crm-text)]';

function toDatetimeLocal(iso: string | null | undefined): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function CampaignForm({
    campaign,
    preselectedListId,
    lists,
    templates,
    segments,
    emailConnections,
    audienceCounts,
}: CampaignFormProps) {
    const { auth, currentOrganization } = usePage<PageProps>().props;
    const orgName =
        (currentOrganization as { name?: string } | null)?.name || 'ModrixCRM';
    const isEditing = Boolean(campaign);

    const [name, setName] = useState(campaign?.name ?? '');
    const [subject, setSubject] = useState(campaign?.subject ?? '');
    const [previewText, setPreviewText] = useState(campaign?.preview_text ?? '');
    const [body, setBody] = useState(
        campaign?.body ?? 'Hi {{contact.name}},\n\nWrite your marketing update here...'
    );
    const [fromName, setFromName] = useState(campaign?.from_name ?? '');
    const [fromEmail, setFromEmail] = useState(campaign?.from_email ?? '');
    const [replyTo, setReplyTo] = useState(campaign?.reply_to ?? '');
    const [emailConnectionId, setEmailConnectionId] = useState<string>(
        campaign?.email_connection_id ? String(campaign.email_connection_id) : ''
    );
    const [templateId, setTemplateId] = useState<string>(
        campaign?.email_template_id ? String(campaign.email_template_id) : ''
    );
    const [audienceFilter, setAudienceFilter] = useState<EmailCampaignAudienceFilter>(
        campaign?.audience_filter ??
            (preselectedListId || lists.length > 0 ? 'list' : 'all_contacts')
    );
    const [contactListId, setContactListId] = useState<string>(
        campaign?.contact_list_id
            ? String(campaign.contact_list_id)
            : preselectedListId
              ? String(preselectedListId)
              : lists[0]?.id
                ? String(lists[0].id)
                : ''
    );
    const [segmentId, setSegmentId] = useState<string>(
        campaign?.segment_id
            ? String(campaign.segment_id)
            : segments[0]?.id
              ? String(segments[0].id)
              : ''
    );

    const [deliveryMode, setDeliveryMode] = useState<'draft' | 'send' | 'schedule'>(
        campaign?.status === 'scheduled' ? 'schedule' : 'send'
    );
    const [scheduledAt, setScheduledAt] = useState<string>(
        toDatetimeLocal(campaign?.scheduled_at)
    );
    const [trackOpens, setTrackOpens] = useState<boolean>(campaign?.track_opens ?? true);
    const [trackClicks, setTrackClicks] = useState<boolean>(campaign?.track_clicks ?? true);
    const [includeUnsubscribe, setIncludeUnsubscribe] = useState<boolean>(
        campaign?.include_unsubscribe ?? true
    );
    const [sendAsHtml, setSendAsHtml] = useState<boolean>(campaign?.send_as_html ?? false);
    const [utmSource, setUtmSource] = useState(campaign?.utm_source ?? '');
    const [utmMedium, setUtmMedium] = useState(campaign?.utm_medium ?? '');
    const [utmCampaign, setUtmCampaign] = useState(campaign?.utm_campaign ?? '');
    const [aiMessageType, setAiMessageType] = useState(
        campaign?.ai_message_type ?? 'Newsletter / Digest'
    );
    const [aiTone, setAiTone] = useState(campaign?.ai_tone ?? 'Professional');
    const [aiPrompt, setAiPrompt] = useState(campaign?.ai_prompt ?? '');

    const [composerTab, setComposerTab] = useState<'compose' | 'preview'>('compose');
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const [testEmail, setTestEmail] = useState(auth?.user?.email ?? '');
    const [testSending, setTestSending] = useState(false);
    const [testFeedback, setTestFeedback] = useState<{ ok: boolean; text: string } | null>(null);

    const audienceEstimate = useMemo(() => {
        if (audienceFilter === 'list') {
            const found = lists.find((l) => String(l.id) === contactListId);
            return {
                label: found ? `List: ${found.name}` : 'Select a Contact List',
                count: found?.subscribed_contacts_count ?? found?.contacts_count ?? 0,
            };
        }
        if (audienceFilter === 'segment') {
            const found = segments.find((s) => String(s.id) === segmentId);
            return {
                label: found ? `Segment: ${found.name}` : 'Select a Segment',
                count: found?.cached_count ?? 0,
            };
        }
        if (audienceFilter === 'all_contacts') {
            return { label: 'All Subscribed Contacts', count: audienceCounts.all_contacts };
        }
        if (audienceFilter === 'all_leads') {
            return { label: 'All Subscribed Leads', count: audienceCounts.all_leads };
        }
        return {
            label: 'All Subscribed Contacts & Leads',
            count: audienceCounts.all_contacts_and_leads,
        };
    }, [audienceFilter, contactListId, segmentId, lists, segments, audienceCounts]);

    const applyTemplate = (id: string) => {
        setTemplateId(id);
        const tpl = templates.find((t) => String(t.id) === id);
        if (tpl) {
            setSubject(tpl.subject);
            setBody(tpl.body);
            if (!name.trim()) {
                setName(tpl.name);
            }
        }
    };

    const insertMergeTag = (tag: string) => {
        setBody((prev) => `${prev}${prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' '}${tag}`);
    };

    const previewRender = (text: string) =>
        text
            .replace(/\{\{contact\.name\}\}/g, 'Elena Rostova')
            .replace(/\{\{company\.name\}\}/g, 'Northstar Global')
            .replace(/\{\{sender\.name\}\}/g, fromName || auth?.user?.name || 'Alex Rivera')
            .replace(/\{\{workspace\.name\}\}/g, orgName || 'Acme Corp');

    const submitCampaign = (overrideAction?: 'draft' | 'send' | 'schedule') => {
        const action = overrideAction ?? deliveryMode;
        setErrorMsg(null);

        if (!name.trim() || !subject.trim() || !body.trim()) {
            setErrorMsg('Campaign Name, Email Subject, and Message Body are required.');
            return;
        }
        if (action === 'schedule' && !scheduledAt) {
            setErrorMsg('Please select a scheduled date and time.');
            return;
        }

        const payload = {
            name: name.trim(),
            subject: subject.trim(),
            preview_text: previewText.trim() || null,
            body,
            from_name: fromName.trim() || null,
            from_email: fromEmail.trim() || null,
            reply_to: replyTo.trim() || null,
            email_connection_id: emailConnectionId ? Number(emailConnectionId) : null,
            email_template_id: templateId ? Number(templateId) : null,
            audience_filter: audienceFilter,
            contact_list_id: audienceFilter === 'list' && contactListId ? Number(contactListId) : null,
            segment_id: audienceFilter === 'segment' && segmentId ? Number(segmentId) : null,
            action,
            scheduled_at: action === 'schedule' && scheduledAt ? scheduledAt : null,
            track_opens: trackOpens,
            track_clicks: trackClicks,
            include_unsubscribe: includeUnsubscribe,
            send_as_html: sendAsHtml,
            utm_source: utmSource.trim() || null,
            utm_medium: utmMedium.trim() || null,
            utm_campaign: utmCampaign.trim() || null,
            ai_message_type: aiMessageType || null,
            ai_tone: aiTone || null,
            ai_prompt: aiPrompt.trim() || null,
        };

        setSubmitting(true);
        const options = {
            onError: (errors: Record<string, string>) => {
                const firstErr = Object.values(errors)[0];
                setErrorMsg(firstErr || 'Please check campaign fields and try again.');
            },
            onFinish: () => setSubmitting(false),
        };

        if (isEditing && campaign) {
            router.put(`/email-marketing/campaigns/${campaign.id}`, payload, options);
        } else {
            router.post('/email-marketing/campaigns', payload, options);
        }
    };

    const handleSendTestEmail = async () => {
        if (!testEmail.trim() || !subject.trim() || !body.trim()) {
            setTestFeedback({
                ok: false,
                text: 'Enter a test email, subject, and body first.',
            });
            return;
        }
        setTestSending(true);
        setTestFeedback(null);
        try {
            const res = await axios.post<{ ok: boolean; message: string }>(
                '/email-marketing/campaigns/test-send',
                {
                    test_email: testEmail.trim(),
                    subject: subject.trim(),
                    preview_text: previewText.trim() || null,
                    body,
                    from_name: fromName.trim() || null,
                    from_email: fromEmail.trim() || null,
                    reply_to: replyTo.trim() || null,
                }
            );
            setTestFeedback({ ok: res.data.ok, text: res.data.message });
        } catch (err: any) {
            setTestFeedback({
                ok: false,
                text: err?.response?.data?.message || 'Failed to send test email.',
            });
        } finally {
            setTestSending(false);
        }
    };

    return (
        <AppLayout
            title={isEditing ? `Edit Campaign: ${campaign?.name}` : 'Create Email Campaign'}
            subtitle="Design your campaign, generate CRM-personalized copy with AI, and configure delivery, tracking & UTM settings."
            headerIcon={<Megaphone className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href="/email-marketing"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Back to Campaigns
                    </Link>
                    <button
                        type="button"
                        disabled={submitting}
                        onClick={() => submitCampaign('draft')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                    >
                        <Save className="h-3.5 w-3.5" />
                        Save Draft
                    </button>
                    <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                            submitCampaign(deliveryMode === 'draft' ? 'send' : deliveryMode)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                    >
                        {submitting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : deliveryMode === 'schedule' ? (
                            <Calendar className="h-3.5 w-3.5" />
                        ) : (
                            <Send className="h-3.5 w-3.5" />
                        )}
                        {submitting
                            ? 'Processing...'
                            : deliveryMode === 'schedule'
                              ? 'Schedule Campaign'
                              : 'Save & Send Now'}
                    </button>
                </div>
            }
        >
            {errorMsg && (
                <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                    {errorMsg}
                </div>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Main Composer Column */}
                <div className="space-y-6 lg:col-span-8">
                    {/* 1. Campaign Basics & Audience */}
                    <section className="polaris-card p-5">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <Users className="h-4 w-4 text-[var(--crm-accent)]" />
                                <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Campaign Basics & Target Audience
                                </h2>
                            </div>
                            <Badge variant="indigo">
                                {audienceEstimate.label} ({audienceEstimate.count} subscribed)
                            </Badge>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className={labelCls}>Campaign Name *</label>
                                <input
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className={fieldCls}
                                    placeholder="e.g. Monthly Customer Digest"
                                />
                            </div>
                            <div>
                                <label className={labelCls}>Start from Template (optional)</label>
                                <select
                                    value={templateId}
                                    onChange={(e) => applyTemplate(e.target.value)}
                                    className={fieldCls}
                                >
                                    <option value="">Blank message...</option>
                                    {templates.map((t) => (
                                        <option key={t.id} value={t.id}>
                                            {t.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className={labelCls}>Audience Source *</label>
                                <select
                                    value={audienceFilter}
                                    onChange={(e) =>
                                        setAudienceFilter(
                                            e.target.value as EmailCampaignAudienceFilter
                                        )
                                    }
                                    className={fieldCls}
                                >
                                    <option value="list">Contact Group / List</option>
                                    <option value="segment">Saved Dynamic Segment</option>
                                    <option value="all_contacts">All Subscribed Contacts</option>
                                    <option value="all_leads">All Subscribed Leads</option>
                                    <option value="all_contacts_and_leads">
                                        All Subscribed Contacts & Leads
                                    </option>
                                </select>
                            </div>

                            {audienceFilter === 'list' && (
                                <div>
                                    <label className={labelCls}>Select Group / List *</label>
                                    <select
                                        value={contactListId}
                                        onChange={(e) => setContactListId(e.target.value)}
                                        className={fieldCls}
                                    >
                                        <option value="">Choose a list...</option>
                                        {lists.map((l) => (
                                            <option key={l.id} value={l.id}>
                                                {l.name} ({l.subscribed_contacts_count ?? l.contacts_count ?? 0}{' '}
                                                subscribed)
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {audienceFilter === 'segment' && (
                                <div>
                                    <label className={labelCls}>Select Segment *</label>
                                    <select
                                        value={segmentId}
                                        onChange={(e) => setSegmentId(e.target.value)}
                                        className={fieldCls}
                                    >
                                        <option value="">Choose a segment...</option>
                                        {segments.map((s) => (
                                            <option key={s.id} value={s.id}>
                                                {s.name} ({s.cached_count} contacts)
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                        </div>
                    </section>

                    {/* 2. AI Message Generator */}
                    <AiCampaignGenerator
                        messageType={aiMessageType}
                        setMessageType={setAiMessageType}
                        tone={aiTone}
                        setTone={setAiTone}
                        prompt={aiPrompt}
                        setPrompt={setAiPrompt}
                        audienceSummary={`${audienceEstimate.label} (${audienceEstimate.count} recipients)`}
                        onGenerated={(res) => {
                            if (res.subject) setSubject(res.subject);
                            if (res.preview_text) setPreviewText(res.preview_text);
                            if (res.body) setBody(res.body);
                            if (!name.trim() && res.subject) {
                                setName(res.subject.slice(0, 80));
                            }
                        }}
                    />

                    {/* 3. Email Content & Live Inbox Preview */}
                    <section className="polaris-card p-5">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <Mail className="h-4 w-4 text-[var(--crm-accent)]" />
                                <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Email Content & Live Preview
                                </h2>
                            </div>
                            <div className="inline-flex rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-0.5">
                                <button
                                    type="button"
                                    onClick={() => setComposerTab('compose')}
                                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[12px] font-medium transition ${
                                        composerTab === 'compose'
                                            ? 'bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-xs'
                                            : 'text-[var(--crm-text-muted)]'
                                    }`}
                                >
                                    <PenLine className="h-3.5 w-3.5" />
                                    Compose
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setComposerTab('preview')}
                                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[12px] font-medium transition ${
                                        composerTab === 'preview'
                                            ? 'bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-xs'
                                            : 'text-[var(--crm-text-muted)]'
                                    }`}
                                >
                                    <Eye className="h-3.5 w-3.5" />
                                    Inbox Preview
                                </button>
                            </div>
                        </div>

                        {composerTab === 'compose' ? (
                            <div className="space-y-4">
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div>
                                        <label className={labelCls}>Email Subject *</label>
                                        <input
                                            type="text"
                                            value={subject}
                                            onChange={(e) => setSubject(e.target.value)}
                                            className={fieldCls}
                                            placeholder="e.g. {{contact.name}}, new features inside"
                                        />
                                    </div>
                                    <div>
                                        <label className={labelCls}>Preview Text (inbox snippet)</label>
                                        <input
                                            type="text"
                                            value={previewText}
                                            onChange={(e) => setPreviewText(e.target.value)}
                                            className={fieldCls}
                                            placeholder="Short inbox summary shown beside subject..."
                                        />
                                    </div>
                                </div>

                                <div>
                                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                                        <label className="text-[12px] font-semibold text-[var(--crm-text)]">
                                            Message Body *
                                        </label>
                                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                            <span className="inline-flex items-center gap-1 text-[var(--crm-text-muted)]">
                                                <Sparkles className="h-3 w-3" /> Merge tags:
                                            </span>
                                            {[
                                                { label: 'Contact Name', tag: '{{contact.name}}' },
                                                { label: 'Company Name', tag: '{{company.name}}' },
                                                { label: 'Sender Name', tag: '{{sender.name}}' },
                                                { label: 'Workspace Name', tag: '{{workspace.name}}' },
                                            ].map((m) => (
                                                <button
                                                    key={m.tag}
                                                    type="button"
                                                    onClick={() => insertMergeTag(m.tag)}
                                                    className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 font-medium text-[var(--crm-text)] hover:border-[var(--crm-accent)]"
                                                >
                                                    {m.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <textarea
                                        rows={12}
                                        value={body}
                                        onChange={(e) => setBody(e.target.value)}
                                        className={`${fieldCls} font-sans leading-relaxed`}
                                        placeholder="Hi {{contact.name}},&#10;&#10;Write your marketing update here..."
                                    />
                                </div>
                            </div>
                        ) : (
                            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-5">
                                <div className="mx-auto max-w-2xl overflow-hidden rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-xs">
                                    <div className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-5 py-3.5">
                                        <div className="text-[15px] font-semibold text-[var(--crm-text)]">
                                            {previewRender(subject || '(No Subject)')}
                                        </div>
                                        {previewText && (
                                            <div className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                                {previewRender(previewText)}
                                            </div>
                                        )}
                                        <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-[var(--crm-text-muted)]">
                                            <span>
                                                <strong>From:</strong>{' '}
                                                {fromName || orgName || 'ModrixCRM'}{' '}
                                                &lt;{fromEmail || 'noreply@workspace.local'}&gt;
                                            </span>
                                            {replyTo && (
                                                <span>
                                                    <strong>Reply-To:</strong> {replyTo}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <div className="whitespace-pre-wrap px-6 py-5 text-[13.5px] leading-relaxed text-[var(--crm-text)]">
                                        {previewRender(body)}
                                    </div>
                                    {includeUnsubscribe && (
                                        <div className="border-t border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/30 px-6 py-3 text-center text-[11px] text-[var(--crm-text-muted)]">
                                            You are receiving this email because you subscribed to updates from{' '}
                                            {orgName || 'our workspace'}.{' '}
                                            <span className="underline">Unsubscribe</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </section>
                </div>

                {/* Settings & Delivery Sidebar */}
                <div className="space-y-5 lg:col-span-4">
                    {/* 1. Delivery & Scheduling */}
                    <section className="polaris-card p-5">
                        <div className="mb-3 flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-[var(--crm-accent)]" />
                            <h3 className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                                Delivery & Scheduling
                            </h3>
                        </div>
                        <div className="space-y-2">
                            {[
                                {
                                    key: 'send' as const,
                                    label: 'Send Immediately',
                                    desc: 'Dispatch to subscribed audience right away',
                                },
                                {
                                    key: 'schedule' as const,
                                    label: 'Schedule for Later',
                                    desc: 'Pick a future date & time to send',
                                },
                                {
                                    key: 'draft' as const,
                                    label: 'Save as Draft',
                                    desc: 'Keep in drafts for team review',
                                },
                            ].map((opt) => (
                                <label
                                    key={opt.key}
                                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 transition ${
                                        deliveryMode === opt.key
                                            ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/5'
                                            : 'border-[var(--crm-border)] hover:bg-[var(--crm-surface-muted)]'
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="deliveryMode"
                                        checked={deliveryMode === opt.key}
                                        onChange={() => setDeliveryMode(opt.key)}
                                        className="mt-0.5 accent-[var(--crm-accent)]"
                                    />
                                    <div>
                                        <div className="text-[12.5px] font-semibold text-[var(--crm-text)]">
                                            {opt.label}
                                        </div>
                                        <div className="text-[11px] text-[var(--crm-text-muted)]">
                                            {opt.desc}
                                        </div>
                                    </div>
                                </label>
                            ))}
                        </div>

                        {deliveryMode === 'schedule' && (
                            <div className="mt-3">
                                <label className={labelCls}>Scheduled Date & Time *</label>
                                <input
                                    type="datetime-local"
                                    value={scheduledAt}
                                    onChange={(e) => setScheduledAt(e.target.value)}
                                    className={fieldCls}
                                />
                            </div>
                        )}
                    </section>

                    {/* 2. Sender & Connected Mailbox */}
                    <section className="polaris-card p-5">
                        <div className="mb-3 flex items-center gap-2">
                            <Mail className="h-4 w-4 text-[var(--crm-accent)]" />
                            <h3 className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                                Sender & Mailbox
                            </h3>
                        </div>
                        <div className="space-y-3">
                            <div>
                                <label className={labelCls}>Connected Mailbox (optional)</label>
                                <select
                                    value={emailConnectionId}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setEmailConnectionId(val);
                                        const conn = emailConnections.find((c) => String(c.id) === val);
                                        if (conn && !fromEmail) {
                                            setFromEmail(conn.email_address);
                                        }
                                    }}
                                    className={fieldCls}
                                >
                                    <option value="">Workspace Default SMTP</option>
                                    {emailConnections.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.display_name || c.email_address} ({c.email_address})
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className={labelCls}>Sender Display Name</label>
                                <input
                                    type="text"
                                    value={fromName}
                                    onChange={(e) => setFromName(e.target.value)}
                                    className={fieldCls}
                                    placeholder={orgName || 'Workspace name'}
                                />
                            </div>
                            <div>
                                <label className={labelCls}>From Email (optional)</label>
                                <input
                                    type="email"
                                    value={fromEmail}
                                    onChange={(e) => setFromEmail(e.target.value)}
                                    className={fieldCls}
                                    placeholder="marketing@yourcompany.com"
                                />
                            </div>
                            <div>
                                <label className={labelCls}>Reply-To Email (optional)</label>
                                <input
                                    type="email"
                                    value={replyTo}
                                    onChange={(e) => setReplyTo(e.target.value)}
                                    className={fieldCls}
                                    placeholder="replies@yourcompany.com"
                                />
                            </div>
                        </div>
                    </section>

                    {/* 3. Tracking & Compliance */}
                    <section className="polaris-card p-5">
                        <div className="mb-3 flex items-center gap-2">
                            <ShieldCheck className="h-4 w-4 text-[var(--crm-accent)]" />
                            <h3 className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                                Tracking & Compliance
                            </h3>
                        </div>
                        <div className="space-y-2.5 text-[12.5px]">
                            {[
                                {
                                    label: 'Track Email Opens',
                                    checked: trackOpens,
                                    onChange: setTrackOpens,
                                },
                                {
                                    label: 'Track Link Clicks',
                                    checked: trackClicks,
                                    onChange: setTrackClicks,
                                },
                                {
                                    label: 'Include Unsubscribe Link',
                                    checked: includeUnsubscribe,
                                    onChange: setIncludeUnsubscribe,
                                },
                                {
                                    label: 'Send as Rich HTML Layout',
                                    checked: sendAsHtml,
                                    onChange: setSendAsHtml,
                                },
                            ].map((item) => (
                                <label
                                    key={item.label}
                                    className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] px-3 py-2"
                                >
                                    <span className="font-medium text-[var(--crm-text)]">
                                        {item.label}
                                    </span>
                                    <input
                                        type="checkbox"
                                        checked={item.checked}
                                        onChange={(e) => item.onChange(e.target.checked)}
                                        className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                    />
                                </label>
                            ))}
                        </div>
                    </section>

                    {/* 4. UTM Campaign Parameters */}
                    <section className="polaris-card p-5">
                        <div className="mb-3 flex items-center gap-2">
                            <BarChart3 className="h-4 w-4 text-[var(--crm-accent)]" />
                            <h3 className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                                UTM Campaign Tracking
                            </h3>
                        </div>
                        <div className="space-y-2.5">
                            <input
                                type="text"
                                value={utmSource}
                                onChange={(e) => setUtmSource(e.target.value)}
                                className={fieldCls}
                                placeholder="utm_source (e.g. modrixcrm)"
                            />
                            <input
                                type="text"
                                value={utmMedium}
                                onChange={(e) => setUtmMedium(e.target.value)}
                                className={fieldCls}
                                placeholder="utm_medium (e.g. email)"
                            />
                            <input
                                type="text"
                                value={utmCampaign}
                                onChange={(e) => setUtmCampaign(e.target.value)}
                                className={fieldCls}
                                placeholder="utm_campaign (e.g. q4_launch)"
                            />
                        </div>
                    </section>

                    {/* 5. Send Test Email */}
                    <section className="polaris-card p-5">
                        <div className="mb-2 flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-[var(--crm-accent)]" />
                            <h3 className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                                Send Test Email
                            </h3>
                        </div>
                        <p className="mb-3 text-[11.5px] text-[var(--crm-text-muted)]">
                            Send a live preview to your inbox before dispatching to the audience.
                        </p>
                        <div className="flex gap-2">
                            <input
                                type="email"
                                value={testEmail}
                                onChange={(e) => setTestEmail(e.target.value)}
                                className={fieldCls}
                                placeholder="you@company.com"
                            />
                            <button
                                type="button"
                                disabled={testSending}
                                onClick={handleSendTestEmail}
                                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[12px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                            >
                                {testSending ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <Send className="h-3.5 w-3.5" />
                                )}
                                Test
                            </button>
                        </div>
                        {testFeedback && (
                            <p
                                className={`mt-2 text-[12px] font-medium ${
                                    testFeedback.ok
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-rose-600 dark:text-rose-400'
                                }`}
                            >
                                {testFeedback.text}
                            </p>
                        )}
                    </section>
                </div>
            </div>
        </AppLayout>
    );
}
