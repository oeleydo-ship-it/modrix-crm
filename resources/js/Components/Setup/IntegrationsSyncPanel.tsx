import React, { useState } from 'react';
import axios from 'axios';
import {
    AlertCircle,
    Calendar,
    CheckCircle2,
    Copy,
    ExternalLink,
    Inbox,
    Link2,
    Mail,
    Pause,
    Pencil,
    Play,
    Plus,
    RefreshCw,
    Trash2,
    Video,
    Zap,
} from 'lucide-react';
import Badge, { type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type {
    CalendarConnectionItem,
    EmailConnectionItem,
    MeetingIntegrationItem,
    ModuleSetupConfig,
    SyncedEmailItem,
} from '@/types/setup';

interface IntegrationsSyncPanelProps {
    config: ModuleSetupConfig['integrations'];
    onChange: (next: ModuleSetupConfig['integrations']) => void;
    initialCalendarConnections: CalendarConnectionItem[];
    initialEmailConnections: EmailConnectionItem[];
    initialMeetingIntegrations?: MeetingIntegrationItem[];
    oauthCallbacks: {
        google: string;
        outlook: string;
        zoom?: string;
    };
    platformOauth?: {
        google_configured: boolean;
        outlook_configured: boolean;
        zoom_configured?: boolean;
    };
    isAdmin: boolean;
}

const STATUS_BADGE: Record<string, { label: string; variant: BadgeVariant }> = {
    connected: { label: 'Connected (Live API)', variant: 'emerald' },
    ready: { label: 'Ready', variant: 'sky' },
    pending: { label: 'Pending Auth / Test', variant: 'amber' },
    error: { label: 'Error', variant: 'rose' },
    paused: { label: 'Paused', variant: 'neutral' },
    disabled: { label: 'Disabled', variant: 'neutral' },
};

const PROVIDER_LABEL: Record<string, string> = {
    outlook: 'Outlook / Microsoft 365',
    google: 'Google Calendar',
    gmail: 'Gmail / Google Workspace',
    icloud: 'Apple iCloud',
    ics: 'iCal / ICS Feed',
    caldav: 'CalDAV',
    imap: 'Custom IMAP / SMTP',
};

const EMAIL_PRESETS: Record<
    EmailConnectionItem['provider'],
    { imap_host: string; imap_port: number; imap_encryption: 'ssl' | 'tls' | 'none'; smtp_host: string; smtp_port: number; smtp_encryption: 'ssl' | 'tls' | 'none' }
> = {
    outlook: {
        imap_host: 'outlook.office365.com',
        imap_port: 993,
        imap_encryption: 'ssl',
        smtp_host: 'smtp.office365.com',
        smtp_port: 587,
        smtp_encryption: 'tls',
    },
    gmail: {
        imap_host: 'imap.gmail.com',
        imap_port: 993,
        imap_encryption: 'ssl',
        smtp_host: 'smtp.gmail.com',
        smtp_port: 587,
        smtp_encryption: 'tls',
    },
    imap: {
        imap_host: '',
        imap_port: 993,
        imap_encryption: 'ssl',
        smtp_host: '',
        smtp_port: 587,
        smtp_encryption: 'tls',
    },
};

export default function IntegrationsSyncPanel({
    config,
    onChange,
    initialCalendarConnections,
    initialEmailConnections,
    initialMeetingIntegrations = [],
    oauthCallbacks,
    platformOauth,
    isAdmin,
}: IntegrationsSyncPanelProps) {
    const [calendarConnections, setCalendarConnections] = useState<CalendarConnectionItem[]>(
        initialCalendarConnections
    );
    const [emailConnections, setEmailConnections] = useState<EmailConnectionItem[]>(
        initialEmailConnections
    );
    const [meetingIntegrations, setMeetingIntegrations] = useState<MeetingIntegrationItem[]>(
        initialMeetingIntegrations
    );
    const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
    const [busyKey, setBusyKey] = useState<string | null>(null);
    const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

    // Online Meeting Provider Config Modal
    const [meetingConfigModal, setMeetingConfigModal] = useState<MeetingIntegrationItem | null>(null);
    const [meetingForm, setMeetingForm] = useState({
        provider: 'zoom' as MeetingIntegrationItem['provider'],
        name: '',
        account_email: '',
        auth_mode: 'server_to_server' as MeetingIntegrationItem['auth_mode'],
        default_join_url: '',
        account_id: '',
        client_id: '',
        client_secret: '',
        tenant_id: 'common',
        access_token: '',
        default_duration_minutes: 30,
        waiting_room: true,
        passcode_enabled: true,
        auto_record: false,
        is_default: false,
    });

    // Quick Create / Schedule Online Meeting Modal
    const [quickMeetingModalOpen, setQuickMeetingModalOpen] = useState(false);
    const [quickMeetingForm, setQuickMeetingForm] = useState({
        provider: 'zoom' as MeetingIntegrationItem['provider'],
        mode: 'instant' as 'instant' | 'schedule',
        title: 'Online Discovery Call',
        starts_at: new Date(Date.now() + 3600000).toISOString().slice(0, 16),
        duration_minutes: 30,
        description: '',
    });
    const [createdRoomResult, setCreatedRoomResult] = useState<{
        provider_label: string;
        meeting_url: string;
        meeting_id: string;
        meeting_passcode: string | null;
    } | null>(null);

    const openEditMeetingIntegration = (item: MeetingIntegrationItem) => {
        setMeetingConfigModal(item);
        setMeetingForm({
            provider: item.provider,
            name: item.name,
            account_email: item.account_email ?? '',
            auth_mode: item.auth_mode,
            default_join_url: item.default_join_url ?? '',
            account_id: item.account_id ?? '',
            client_id: item.client_id ?? '',
            client_secret: '',
            tenant_id: item.tenant_id ?? 'common',
            access_token: '',
            default_duration_minutes: item.settings?.default_duration_minutes ?? 30,
            waiting_room: item.settings?.waiting_room ?? true,
            passcode_enabled: item.settings?.passcode_enabled ?? true,
            auto_record: item.settings?.auto_record ?? false,
            is_default: item.is_default,
        });
    };

    const saveMeetingIntegration = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!meetingConfigModal) return;
        setBusyKey('save-meeting');
        try {
            const res = await axios.patch<{ integration: MeetingIntegrationItem; message: string }>(
                `/setup/meeting-integrations/${meetingConfigModal.id}`,
                meetingForm
            );
            setMeetingIntegrations((prev) =>
                prev.map((m) => {
                    if (m.id === meetingConfigModal.id) return res.data.integration;
                    if (res.data.integration.is_default) return { ...m, is_default: false };
                    return m;
                })
            );
            setBanner({ ok: true, text: res.data.message });
            setMeetingConfigModal(null);
        } catch (err: any) {
            setBanner({
                ok: false,
                text: err?.response?.data?.message || 'Failed to update online meeting integration.',
            });
        } finally {
            setBusyKey(null);
        }
    };

    const runMeetingIntegrationAction = async (
        item: MeetingIntegrationItem,
        action: 'test' | 'toggle'
    ) => {
        setBusyKey(`meeting-${action}-${item.id}`);
        try {
            if (action === 'toggle') {
                const res = await axios.patch<{ integration: MeetingIntegrationItem; message: string }>(
                    `/setup/meeting-integrations/${item.id}/toggle`
                );
                setMeetingIntegrations((prev) =>
                    prev.map((m) => (m.id === item.id ? res.data.integration : m))
                );
                setBanner({ ok: true, text: res.data.message });
            } else {
                const res = await axios.post<{
                    ok: boolean;
                    message: string;
                    integration: MeetingIntegrationItem;
                }>(`/setup/meeting-integrations/${item.id}/test`);
                setMeetingIntegrations((prev) =>
                    prev.map((m) => (m.id === item.id ? res.data.integration : m))
                );
                setBanner({ ok: res.data.ok, text: res.data.message });
            }
        } catch (err: any) {
            if (err?.response?.data?.integration) {
                setMeetingIntegrations((prev) =>
                    prev.map((m) => (m.id === item.id ? err.response.data.integration : m))
                );
            }
            setBanner({
                ok: false,
                text: err?.response?.data?.message || `Meeting provider ${action} failed.`,
            });
        } finally {
            setBusyKey(null);
        }
    };

    const handleQuickCreateMeeting = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusyKey('quick-create-meeting');
        setCreatedRoomResult(null);
        try {
            const res = await axios.post('/calendar/online-meetings', quickMeetingForm, {
                headers: { Accept: 'application/json' },
            });
            if (res.data?.ok && res.data.room) {
                setCreatedRoomResult(res.data.room);
                setBanner({ ok: true, text: res.data.message });
            }
        } catch (err: any) {
            setBanner({
                ok: false,
                text: err?.response?.data?.message || 'Could not schedule online meeting.',
            });
        } finally {
            setBusyKey(null);
        }
    };

    // Calendar modal state
    const [calModalOpen, setCalModalOpen] = useState(false);
    const [editingCal, setEditingCal] = useState<CalendarConnectionItem | null>(null);
    const [calForm, setCalForm] = useState({
        provider: 'outlook' as CalendarConnectionItem['provider'],
        name: '',
        account_email: '',
        external_calendar_id: 'primary',
        feed_url: '',
        sync_direction: 'pull' as CalendarConnectionItem['sync_direction'],
        default_event_type: 'meeting' as CalendarConnectionItem['default_event_type'],
        sync_interval_minutes: 15,
        client_id: '',
        client_secret: '',
        tenant_id: 'common',
    });

    // Email modal state
    const [emailModalOpen, setEmailModalOpen] = useState(false);
    const [editingEmail, setEditingEmail] = useState<EmailConnectionItem | null>(null);
    const [emailForm, setEmailForm] = useState({
        provider: 'outlook' as EmailConnectionItem['provider'],
        name: '',
        email_address: '',
        auth_type: 'oauth' as EmailConnectionItem['auth_type'],
        imap_host: 'outlook.office365.com',
        imap_port: 993,
        imap_encryption: 'ssl' as 'ssl' | 'tls' | 'none',
        smtp_host: 'smtp.office365.com',
        smtp_port: 587,
        smtp_encryption: 'tls' as 'ssl' | 'tls' | 'none',
        folder: 'INBOX',
        sync_interval_minutes: 10,
        auto_log_to_contacts: true,
        auto_create_leads: false,
        password: '',
        client_id: '',
        client_secret: '',
        tenant_id: 'common',
    });

    // Synced emails viewer
    const [messagesModalConn, setMessagesModalConn] = useState<EmailConnectionItem | null>(null);
    const [syncedMessages, setSyncedMessages] = useState<SyncedEmailItem[]>([]);
    const [loadingMessages, setLoadingMessages] = useState(false);

    const copyText = (text: string) => {
        navigator.clipboard?.writeText(text);
        setCopiedUrl(text);
        setTimeout(() => setCopiedUrl(null), 1800);
    };

    const openNewCalendar = (provider: CalendarConnectionItem['provider']) => {
        setEditingCal(null);
        setCalForm({
            provider,
            name:
                provider === 'outlook'
                    ? 'Outlook Calendar'
                    : provider === 'google'
                      ? 'Google Calendar'
                      : 'External ICS Calendar',
            account_email: '',
            external_calendar_id: 'primary',
            feed_url: '',
            sync_direction: 'pull',
            default_event_type: config.calendar_default_event_type || 'meeting',
            sync_interval_minutes: config.calendar_sync_interval_minutes || 15,
            client_id: '',
            client_secret: '',
            tenant_id: 'common',
        });
        setCalModalOpen(true);
    };

    const openEditCalendar = (conn: CalendarConnectionItem) => {
        setEditingCal(conn);
        setCalForm({
            provider: conn.provider,
            name: conn.name,
            account_email: conn.account_email ?? '',
            external_calendar_id: conn.external_calendar_id ?? 'primary',
            feed_url: conn.feed_url ?? '',
            sync_direction: conn.sync_direction,
            default_event_type: conn.default_event_type,
            sync_interval_minutes: conn.sync_interval_minutes,
            client_id: conn.client_id ?? '',
            client_secret: '',
            tenant_id: conn.tenant_id ?? 'common',
        });
        setCalModalOpen(true);
    };

    const saveCalendarConnection = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusyKey('save-cal');
        try {
            if (editingCal) {
                const res = await axios.patch<{ connection: CalendarConnectionItem; message: string }>(
                    `/setup/calendar-connections/${editingCal.id}`,
                    calForm
                );
                setCalendarConnections((prev) =>
                    prev.map((c) => (c.id === editingCal.id ? res.data.connection : c))
                );
                setBanner({ ok: true, text: res.data.message });
            } else {
                const res = await axios.post<{ connection: CalendarConnectionItem; message: string }>(
                    '/setup/calendar-connections',
                    calForm
                );
                setCalendarConnections((prev) => [res.data.connection, ...prev]);
                setBanner({ ok: true, text: res.data.message });
            }
            setCalModalOpen(false);
        } catch (err: any) {
            setBanner({
                ok: false,
                text: err?.response?.data?.message || 'Failed to save calendar connection.',
            });
        } finally {
            setBusyKey(null);
        }
    };

    const runCalendarAction = async (
        conn: CalendarConnectionItem,
        action: 'test' | 'sync' | 'toggle' | 'delete'
    ) => {
        setBusyKey(`cal-${action}-${conn.id}`);
        try {
            if (action === 'delete') {
                const res = await axios.delete<{ message: string }>(
                    `/setup/calendar-connections/${conn.id}`
                );
                setCalendarConnections((prev) => prev.filter((c) => c.id !== conn.id));
                setBanner({ ok: true, text: res.data.message });
            } else if (action === 'toggle') {
                const res = await axios.patch<{ connection: CalendarConnectionItem; message: string }>(
                    `/setup/calendar-connections/${conn.id}/toggle`
                );
                setCalendarConnections((prev) =>
                    prev.map((c) => (c.id === conn.id ? res.data.connection : c))
                );
                setBanner({ ok: true, text: res.data.message });
            } else {
                const res = await axios.post<{
                    ok: boolean;
                    message: string;
                    connection: CalendarConnectionItem;
                }>(`/setup/calendar-connections/${conn.id}/${action}`);
                setCalendarConnections((prev) =>
                    prev.map((c) => (c.id === conn.id ? res.data.connection : c))
                );
                setBanner({ ok: res.data.ok, text: res.data.message });
            }
        } catch (err: any) {
            if (err?.response?.data?.connection) {
                setCalendarConnections((prev) =>
                    prev.map((c) => (c.id === conn.id ? err.response.data.connection : c))
                );
            }
            setBanner({
                ok: false,
                text: err?.response?.data?.message || `Calendar ${action} failed.`,
            });
        } finally {
            setBusyKey(null);
        }
    };

    const openNewEmail = (provider: EmailConnectionItem['provider']) => {
        const preset = EMAIL_PRESETS[provider];
        setEditingEmail(null);
        setEmailForm({
            provider,
            name:
                provider === 'outlook'
                    ? 'Outlook / M365 Inbox'
                    : provider === 'gmail'
                      ? 'Gmail Workspace'
                      : 'Custom IMAP Mailbox',
            email_address: '',
            auth_type: provider === 'imap' ? 'imap_password' : 'oauth',
            ...preset,
            folder: 'INBOX',
            sync_interval_minutes: config.email_sync_interval_minutes || 10,
            auto_log_to_contacts: config.email_auto_log_to_contacts ?? true,
            auto_create_leads: config.email_auto_create_leads ?? false,
            password: '',
            client_id: '',
            client_secret: '',
            tenant_id: 'common',
        });
        setEmailModalOpen(true);
    };

    const openEditEmail = (conn: EmailConnectionItem) => {
        setEditingEmail(conn);
        setEmailForm({
            provider: conn.provider,
            name: conn.name,
            email_address: conn.email_address,
            auth_type: conn.auth_type,
            imap_host: conn.imap_host ?? '',
            imap_port: conn.imap_port ?? 993,
            imap_encryption: conn.imap_encryption ?? 'ssl',
            smtp_host: conn.smtp_host ?? '',
            smtp_port: conn.smtp_port ?? 587,
            smtp_encryption: conn.smtp_encryption ?? 'tls',
            folder: conn.folder ?? 'INBOX',
            sync_interval_minutes: conn.sync_interval_minutes ?? 10,
            auto_log_to_contacts: conn.auto_log_to_contacts,
            auto_create_leads: conn.auto_create_leads,
            password: '',
            client_id: conn.client_id ?? '',
            client_secret: '',
            tenant_id: conn.tenant_id ?? 'common',
        });
        setEmailModalOpen(true);
    };

    const saveEmailConnection = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusyKey('save-email');
        try {
            if (editingEmail) {
                const res = await axios.patch<{ connection: EmailConnectionItem; message: string }>(
                    `/setup/email-connections/${editingEmail.id}`,
                    emailForm
                );
                setEmailConnections((prev) =>
                    prev.map((c) => (c.id === editingEmail.id ? res.data.connection : c))
                );
                setBanner({ ok: true, text: res.data.message });
            } else {
                const res = await axios.post<{ connection: EmailConnectionItem; message: string }>(
                    '/setup/email-connections',
                    emailForm
                );
                setEmailConnections((prev) => [res.data.connection, ...prev]);
                setBanner({ ok: true, text: res.data.message });
            }
            setEmailModalOpen(false);
        } catch (err: any) {
            setBanner({
                ok: false,
                text: err?.response?.data?.message || 'Failed to save email connection.',
            });
        } finally {
            setBusyKey(null);
        }
    };

    const runEmailAction = async (
        conn: EmailConnectionItem,
        action: 'test' | 'sync' | 'toggle' | 'delete'
    ) => {
        setBusyKey(`email-${action}-${conn.id}`);
        try {
            if (action === 'delete') {
                const res = await axios.delete<{ message: string }>(
                    `/setup/email-connections/${conn.id}`
                );
                setEmailConnections((prev) => prev.filter((c) => c.id !== conn.id));
                setBanner({ ok: true, text: res.data.message });
            } else if (action === 'toggle') {
                const res = await axios.patch<{ connection: EmailConnectionItem; message: string }>(
                    `/setup/email-connections/${conn.id}/toggle`
                );
                setEmailConnections((prev) =>
                    prev.map((c) => (c.id === conn.id ? res.data.connection : c))
                );
                setBanner({ ok: true, text: res.data.message });
            } else {
                const res = await axios.post<{
                    ok: boolean;
                    message: string;
                    connection: EmailConnectionItem;
                }>(`/setup/email-connections/${conn.id}/${action}`);
                setEmailConnections((prev) =>
                    prev.map((c) => (c.id === conn.id ? res.data.connection : c))
                );
                setBanner({ ok: res.data.ok, text: res.data.message });
            }
        } catch (err: any) {
            if (err?.response?.data?.connection) {
                setEmailConnections((prev) =>
                    prev.map((c) => (c.id === conn.id ? err.response.data.connection : c))
                );
            }
            setBanner({
                ok: false,
                text: err?.response?.data?.message || `Email ${action} failed.`,
            });
        } finally {
            setBusyKey(null);
        }
    };

    const openMessagesPreview = async (conn: EmailConnectionItem) => {
        setMessagesModalConn(conn);
        setLoadingMessages(true);
        try {
            const res = await axios.get<{ messages: SyncedEmailItem[] }>(
                `/setup/email-connections/${conn.id}/messages`
            );
            setSyncedMessages(res.data.messages);
        } catch {
            setSyncedMessages([]);
        } finally {
            setLoadingMessages(false);
        }
    };

    return (
        <div className="space-y-6">
            {banner && (
                <div
                    className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-[13px] font-medium ${
                        banner.ok
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                            : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
                    }`}
                >
                    {banner.ok ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : (
                        <AlertCircle className="h-4 w-4 shrink-0" />
                    )}
                    <span>{banner.text}</span>
                </div>
            )}

            {/* 0. Online Video Meeting Integrations (Zoom, Google Meet, Microsoft Teams) */}
            <div className="polaris-card p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <div className="flex items-center gap-2">
                            <Video className="h-4 w-4 text-[var(--crm-accent)]" />
                            <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                Online Video Meeting Integrations (Zoom, Google Meet &amp; Microsoft Teams)
                            </h3>
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Create instant video rooms or schedule online meetings from Calendar, Live Chat, and Contacts. Connect live OAuth / Server-to-Server API keys or use instant meeting links.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            const defaultProv =
                                meetingIntegrations.find((m) => m.is_default)?.provider || 'zoom';
                            setQuickMeetingForm((prev) => ({ ...prev, provider: defaultProv }));
                            setCreatedRoomResult(null);
                            setQuickMeetingModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                    >
                        <Video className="h-3.5 w-3.5" />
                        Create / Schedule Online Meeting
                    </button>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    {meetingIntegrations.map((mi) => {
                        const badge = STATUS_BADGE[mi.status] ?? {
                            label: mi.status,
                            variant: 'neutral' as BadgeVariant,
                        };
                        const accentClass =
                            mi.provider === 'zoom'
                                ? 'border-sky-200 bg-sky-50/40 dark:border-sky-500/30 dark:bg-sky-500/5'
                                : mi.provider === 'google_meet'
                                  ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-500/30 dark:bg-emerald-500/5'
                                  : 'border-indigo-200 bg-indigo-50/40 dark:border-indigo-500/30 dark:bg-indigo-500/5';

                        return (
                            <div
                                key={mi.id}
                                className={`flex flex-col justify-between rounded-xl border p-4 text-xs ${accentClass}`}
                            >
                                <div>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[13px] font-bold text-[var(--crm-text)]">
                                            {mi.provider_label}
                                        </span>
                                        <div className="flex items-center gap-1">
                                            {mi.is_default && (
                                                <Badge variant="indigo">Default</Badge>
                                            )}
                                            <Badge variant={badge.variant}>{badge.label}</Badge>
                                        </div>
                                    </div>
                                    <div className="mt-1 text-[11.5px] text-[var(--crm-text-muted)]">
                                        {mi.name}
                                        {mi.account_email ? ` · ${mi.account_email}` : ''}
                                    </div>
                                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--crm-text-muted)]">
                                        <span className="rounded bg-[var(--crm-surface)] px-1.5 py-0.5 font-medium">
                                            {mi.settings?.default_duration_minutes ?? 30}m default
                                        </span>
                                        {mi.settings?.waiting_room && (
                                            <span className="rounded bg-[var(--crm-surface)] px-1.5 py-0.5">
                                                Waiting Room
                                            </span>
                                        )}
                                        {mi.settings?.passcode_enabled && (
                                            <span className="rounded bg-[var(--crm-surface)] px-1.5 py-0.5">
                                                Passcode
                                            </span>
                                        )}
                                    </div>
                                    {mi.last_error && (
                                        <p className="mt-2 text-[11px] text-rose-600">
                                            {mi.last_error}
                                        </p>
                                    )}
                                </div>

                                <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--crm-border)]/70 pt-2.5">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setQuickMeetingForm((prev) => ({
                                                ...prev,
                                                provider: mi.provider,
                                            }));
                                            setCreatedRoomResult(null);
                                            setQuickMeetingModalOpen(true);
                                        }}
                                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90"
                                    >
                                        <Video className="h-3 w-3" />
                                        Schedule
                                    </button>
                                    {isAdmin && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => openEditMeetingIntegration(mi)}
                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <Pencil className="h-3 w-3" />
                                                Configure
                                            </button>
                                            <button
                                                type="button"
                                                disabled={busyKey === `meeting-test-${mi.id}`}
                                                onClick={() =>
                                                    void runMeetingIntegrationAction(mi, 'test')
                                                }
                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-1 text-[11px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                            >
                                                <Zap className="h-3 w-3" />
                                                Test
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* 1. Global Sync Behavior Defaults */}
            <div className="polaris-card p-5">
                <div className="mb-4 flex items-center justify-between">
                    <div>
                        <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                            Global Calendar & Email Sync Rules
                        </h3>
                        <p className="text-[12px] text-[var(--crm-text-muted)]">
                            Default sync intervals, event mapping, and automatic Contact timeline logging. Click Save Setup above after editing rules.
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <label className="flex items-start gap-3 rounded-lg border border-[var(--crm-border)] p-3">
                        <input
                            type="checkbox"
                            checked={config.calendar_sync_enabled}
                            onChange={(e) =>
                                onChange({ ...config, calendar_sync_enabled: e.target.checked })
                            }
                            className="mt-0.5 rounded border-[var(--crm-border)]"
                        />
                        <div>
                            <div className="text-[13px] font-medium text-[var(--crm-text)]">
                                Enable Calendar Sync
                            </div>
                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                Allow Outlook, Google Calendar, and ICS feeds to sync into CRM Calendar.
                            </div>
                        </div>
                    </label>

                    <label className="flex items-start gap-3 rounded-lg border border-[var(--crm-border)] p-3">
                        <input
                            type="checkbox"
                            checked={config.email_sync_enabled}
                            onChange={(e) =>
                                onChange({ ...config, email_sync_enabled: e.target.checked })
                            }
                            className="mt-0.5 rounded border-[var(--crm-border)]"
                        />
                        <div>
                            <div className="text-[13px] font-medium text-[var(--crm-text)]">
                                Enable Email Sync
                            </div>
                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                Sync Outlook, Gmail, and IMAP mailboxes into CRM.
                            </div>
                        </div>
                    </label>

                    <label className="flex items-start gap-3 rounded-lg border border-[var(--crm-border)] p-3">
                        <input
                            type="checkbox"
                            checked={config.email_auto_log_to_contacts}
                            onChange={(e) =>
                                onChange({ ...config, email_auto_log_to_contacts: e.target.checked })
                            }
                            className="mt-0.5 rounded border-[var(--crm-border)]"
                        />
                        <div>
                            <div className="text-[13px] font-medium text-[var(--crm-text)]">
                                Auto-Log Emails to Contact Timeline
                            </div>
                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                Automatically match sender/recipient email addresses to Contacts and record Activity entries.
                            </div>
                        </div>
                    </label>

                    <label className="flex items-start gap-3 rounded-lg border border-[var(--crm-border)] p-3">
                        <input
                            type="checkbox"
                            checked={config.email_auto_create_leads}
                            onChange={(e) =>
                                onChange({ ...config, email_auto_create_leads: e.target.checked })
                            }
                            className="mt-0.5 rounded border-[var(--crm-border)]"
                        />
                        <div>
                            <div className="text-[13px] font-medium text-[var(--crm-text)]">
                                Auto-Create Leads from Unknown Senders
                            </div>
                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                Create a new Lead record when an inbound synced email does not match any Contact.
                            </div>
                        </div>
                    </label>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                        <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                            Default Calendar Interval (min)
                        </label>
                        <input
                            type="number"
                            min={5}
                            max={1440}
                            value={config.calendar_sync_interval_minutes}
                            onChange={(e) =>
                                onChange({
                                    ...config,
                                    calendar_sync_interval_minutes: Number(e.target.value) || 15,
                                })
                            }
                            className="polaris-input w-full"
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                            Default Synced Event Type
                        </label>
                        <select
                            value={config.calendar_default_event_type}
                            onChange={(e) =>
                                onChange({
                                    ...config,
                                    calendar_default_event_type: e.target.value as any,
                                })
                            }
                            className="polaris-input w-full"
                        >
                            <option value="meeting">Meeting</option>
                            <option value="call">Call</option>
                            <option value="reminder">Reminder</option>
                            <option value="deadline">Deadline</option>
                        </select>
                    </div>
                    <div>
                        <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                            Default Email Interval (min)
                        </label>
                        <input
                            type="number"
                            min={5}
                            max={1440}
                            value={config.email_sync_interval_minutes}
                            onChange={(e) =>
                                onChange({
                                    ...config,
                                    email_sync_interval_minutes: Number(e.target.value) || 10,
                                })
                            }
                            className="polaris-input w-full"
                        />
                    </div>
                </div>
            </div>

            {/* 2. Calendar Sync Connections */}
            <div className="polaris-card p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                            <Calendar className="h-4.5 w-4.5" />
                        </div>
                        <div>
                            <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                Calendar Sync Connections
                            </h3>
                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                                Connect Outlook, Google / Gmail Calendar, iCloud, or any iCal/ICS feed URL.
                            </p>
                        </div>
                    </div>
                    {isAdmin && (
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => openNewCalendar('outlook')}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Outlook Calendar
                            </button>
                            <button
                                type="button"
                                onClick={() => openNewCalendar('google')}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Google Calendar
                            </button>
                            <button
                                type="button"
                                onClick={() => openNewCalendar('ics')}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                iCal / ICS Feed
                            </button>
                        </div>
                    )}
                </div>

                {calendarConnections.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--crm-border)] p-6 text-center text-[13px] text-[var(--crm-text-muted)]">
                        No calendar sync connections configured yet. Add Outlook, Google Calendar, or an ICS feed URL above.
                    </div>
                ) : (
                    <div className="space-y-3">
                        {calendarConnections.map((conn) => {
                            const statusMeta = STATUS_BADGE[conn.status] ?? STATUS_BADGE.pending;
                            const needsOAuth =
                                (conn.provider === 'outlook' || conn.provider === 'google') &&
                                !conn.feed_url &&
                                conn.has_client_credentials;

                            return (
                                <div
                                    key={conn.id}
                                    className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                                                    {conn.name}
                                                </span>
                                                <Badge variant="indigo">
                                                    {PROVIDER_LABEL[conn.provider] ?? conn.provider}
                                                </Badge>
                                                <Badge variant={statusMeta.variant}>
                                                    {statusMeta.label}
                                                </Badge>
                                            </div>
                                            <div className="mt-1 flex flex-wrap items-center gap-3 text-[12px] text-[var(--crm-text-muted)]">
                                                {conn.account_email && <span>{conn.account_email}</span>}
                                                {conn.feed_url && (
                                                    <span className="max-w-xs truncate font-mono text-[11px]">
                                                        {conn.feed_url}
                                                    </span>
                                                )}
                                                <span>
                                                    Direction: <strong>{conn.sync_direction}</strong>
                                                </span>
                                                <span>
                                                    Last synced:{' '}
                                                    {conn.last_synced_at
                                                        ? `${new Date(conn.last_synced_at).toLocaleString()} (${conn.last_sync_count} events)`
                                                        : 'Never'}
                                                </span>
                                            </div>
                                        </div>

                                        {isAdmin && (
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                {needsOAuth && (
                                                    <a
                                                        href={`/integrations/oauth/${conn.provider}/redirect?kind=calendar&connection_id=${conn.id}`}
                                                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[12px] font-medium text-white hover:bg-indigo-700"
                                                    >
                                                        <ExternalLink className="h-3.5 w-3.5" />
                                                        {conn.has_oauth_tokens ? 'Reconnect OAuth' : 'Connect OAuth'}
                                                    </a>
                                                )}
                                                <button
                                                    type="button"
                                                    disabled={busyKey === `cal-test-${conn.id}`}
                                                    onClick={() => runCalendarAction(conn, 'test')}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                                >
                                                    <Zap className="h-3.5 w-3.5" />
                                                    Test
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyKey === `cal-sync-${conn.id}`}
                                                    onClick={() => runCalendarAction(conn, 'sync')}
                                                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                                >
                                                    <RefreshCw
                                                        className={`h-3.5 w-3.5 ${
                                                            busyKey === `cal-sync-${conn.id}` ? 'animate-spin' : ''
                                                        }`}
                                                    />
                                                    Sync Now
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => runCalendarAction(conn, 'toggle')}
                                                    className="rounded-lg border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                    title={conn.is_active ? 'Pause sync' : 'Resume sync'}
                                                >
                                                    {conn.is_active ? (
                                                        <Pause className="h-3.5 w-3.5" />
                                                    ) : (
                                                        <Play className="h-3.5 w-3.5" />
                                                    )}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => openEditCalendar(conn)}
                                                    className="rounded-lg border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                    title="Edit"
                                                >
                                                    <Pencil className="h-3.5 w-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => runCalendarAction(conn, 'delete')}
                                                    className="rounded-lg border border-[var(--crm-border)] p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                                                    title="Remove"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {conn.last_error && (
                                        <div className="mt-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[12px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                                            {conn.last_error}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* 3. Email Sync Connections */}
            <div className="polaris-card p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            <Mail className="h-4.5 w-4.5" />
                        </div>
                        <div>
                            <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                Email Sync Connections
                            </h3>
                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                                Connect Outlook / Microsoft 365, Gmail, or custom IMAP/SMTP mailboxes to sync emails and auto-log Contact activities.
                            </p>
                        </div>
                    </div>
                    {isAdmin && (
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => openNewEmail('outlook')}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Outlook Email
                            </button>
                            <button
                                type="button"
                                onClick={() => openNewEmail('gmail')}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Gmail
                            </button>
                            <button
                                type="button"
                                onClick={() => openNewEmail('imap')}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Custom IMAP / SMTP
                            </button>
                        </div>
                    )}
                </div>

                {emailConnections.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--crm-border)] p-6 text-center text-[13px] text-[var(--crm-text-muted)]">
                        No email sync connections configured yet. Add Outlook, Gmail, or an IMAP mailbox above.
                    </div>
                ) : (
                    <div className="space-y-3">
                        {emailConnections.map((conn) => {
                            const statusMeta = STATUS_BADGE[conn.status] ?? STATUS_BADGE.pending;
                            const needsOAuth =
                                conn.auth_type === 'oauth' &&
                                (conn.provider === 'outlook' || conn.provider === 'gmail') &&
                                conn.has_client_credentials;

                            const oauthProvider = conn.provider === 'gmail' ? 'google' : 'outlook';

                            return (
                                <div
                                    key={conn.id}
                                    className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                                                    {conn.name}
                                                </span>
                                                <Badge variant="sky">
                                                    {PROVIDER_LABEL[conn.provider] ?? conn.provider}
                                                </Badge>
                                                <Badge variant={statusMeta.variant}>
                                                    {statusMeta.label}
                                                </Badge>
                                                <Badge variant="neutral">
                                                    {conn.auth_type === 'oauth' ? 'OAuth 2.0' : 'IMAP / App Password'}
                                                </Badge>
                                            </div>
                                            <div className="mt-1 flex flex-wrap items-center gap-3 text-[12px] text-[var(--crm-text-muted)]">
                                                <span className="font-medium text-[var(--crm-text)]">
                                                    {conn.email_address}
                                                </span>
                                                {conn.imap_host && (
                                                    <span className="font-mono text-[11px]">
                                                        {conn.imap_host}:{conn.imap_port}
                                                    </span>
                                                )}
                                                <span>
                                                    Synced: <strong>{conn.synced_count}</strong>
                                                </span>
                                                <span>
                                                    Last sync:{' '}
                                                    {conn.last_synced_at
                                                        ? new Date(conn.last_synced_at).toLocaleString()
                                                        : 'Never'}
                                                </span>
                                            </div>
                                        </div>

                                        {isAdmin && (
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                {needsOAuth && (
                                                    <a
                                                        href={`/integrations/oauth/${oauthProvider}/redirect?kind=email&connection_id=${conn.id}`}
                                                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[12px] font-medium text-white hover:bg-indigo-700"
                                                    >
                                                        <ExternalLink className="h-3.5 w-3.5" />
                                                        {conn.has_oauth_tokens ? 'Reconnect OAuth' : 'Connect OAuth'}
                                                    </a>
                                                )}
                                                <button
                                                    type="button"
                                                    disabled={busyKey === `email-test-${conn.id}`}
                                                    onClick={() => runEmailAction(conn, 'test')}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                                                >
                                                    <Zap className="h-3.5 w-3.5" />
                                                    Test
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyKey === `email-sync-${conn.id}`}
                                                    onClick={() => runEmailAction(conn, 'sync')}
                                                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--crm-primary)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                                                >
                                                    <RefreshCw
                                                        className={`h-3.5 w-3.5 ${
                                                            busyKey === `email-sync-${conn.id}` ? 'animate-spin' : ''
                                                        }`}
                                                    />
                                                    Sync Now
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => openMessagesPreview(conn)}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                    title="View Synced Emails"
                                                >
                                                    <Inbox className="h-3.5 w-3.5" />
                                                    Inbox
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => runEmailAction(conn, 'toggle')}
                                                    className="rounded-lg border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                    title={conn.is_active ? 'Pause sync' : 'Resume sync'}
                                                >
                                                    {conn.is_active ? (
                                                        <Pause className="h-3.5 w-3.5" />
                                                    ) : (
                                                        <Play className="h-3.5 w-3.5" />
                                                    )}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => openEditEmail(conn)}
                                                    className="rounded-lg border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                    title="Edit"
                                                >
                                                    <Pencil className="h-3.5 w-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => runEmailAction(conn, 'delete')}
                                                    className="rounded-lg border border-[var(--crm-border)] p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                                                    title="Remove"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {conn.last_error && (
                                        <div className="mt-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[12px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                                            {conn.last_error}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Calendar Connection Modal */}
            <Modal
                open={calModalOpen}
                onClose={() => setCalModalOpen(false)}
                title={editingCal ? `Edit ${editingCal.name}` : 'Add Calendar Sync Connection'}
                maxWidth="xl"
            >
                <form onSubmit={saveCalendarConnection} className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                Provider
                            </label>
                            <select
                                value={calForm.provider}
                                disabled={Boolean(editingCal)}
                                onChange={(e) =>
                                    setCalForm({
                                        ...calForm,
                                        provider: e.target.value as CalendarConnectionItem['provider'],
                                    })
                                }
                                className="polaris-input w-full"
                            >
                                <option value="outlook">Outlook / Microsoft 365</option>
                                <option value="google">Google / Gmail Calendar</option>
                                <option value="ics">iCal / ICS Feed URL</option>
                                <option value="icloud">Apple iCloud Calendar</option>
                                <option value="caldav">CalDAV Feed</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                Connection Name *
                            </label>
                            <input
                                type="text"
                                required
                                value={calForm.name}
                                onChange={(e) => setCalForm({ ...calForm, name: e.target.value })}
                                className="polaris-input w-full"
                                placeholder="e.g. Sales Outlook Calendar"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                Account Email
                            </label>
                            <input
                                type="email"
                                value={calForm.account_email}
                                onChange={(e) => setCalForm({ ...calForm, account_email: e.target.value })}
                                className="polaris-input w-full"
                                placeholder="alex@company.com"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                Sync Direction
                            </label>
                            <select
                                value={calForm.sync_direction}
                                onChange={(e) =>
                                    setCalForm({
                                        ...calForm,
                                        sync_direction: e.target.value as CalendarConnectionItem['sync_direction'],
                                    })
                                }
                                className="polaris-input w-full"
                            >
                                <option value="pull">Pull into CRM</option>
                                <option value="bidirectional">Two-Way Sync</option>
                                <option value="push">Push CRM Events Only</option>
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                            iCal / ICS Feed URL{' '}
                            {(calForm.provider === 'outlook' || calForm.provider === 'google') &&
                                '(Optional — use for zero-OAuth read sync)'}
                        </label>
                        <input
                            type="url"
                            value={calForm.feed_url}
                            onChange={(e) => setCalForm({ ...calForm, feed_url: e.target.value })}
                            className="polaris-input w-full font-mono text-[12px]"
                            placeholder="https://outlook.office365.com/owa/calendar/.../reachcalendar.ics"
                        />
                    </div>

                    {(calForm.provider === 'outlook' || calForm.provider === 'google') && (() => {
                        const isPlatformConfigured =
                            calForm.provider === 'google'
                                ? Boolean(platformOauth?.google_configured)
                                : Boolean(platformOauth?.outlook_configured);
                        return (
                        <div className="space-y-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--crm-text)]">
                                    <Link2 className="h-3.5 w-3.5 text-[#102D84]" />
                                    {calForm.provider === 'outlook' ? 'Microsoft 365 / Outlook OAuth' : 'Google Calendar OAuth'}
                                </div>
                                <Badge variant={isPlatformConfigured ? 'emerald' : 'amber'}>
                                    {isPlatformConfigured ? 'Ready to Connect' : 'Configured in SuperAdmin'}
                                </Badge>
                            </div>
                            <p className="text-[11.5px] leading-relaxed text-[var(--crm-text-muted)]">
                                {isPlatformConfigured
                                    ? 'OAuth is configured at the platform level by SuperAdmin. Save this connection and click Connect OAuth to authorize & sync your calendar.'
                                    : 'OAuth API credentials are managed exclusively in SuperAdmin. Ask your SuperAdmin to enable this provider, or paste an iCal / ICS feed URL above.'}
                            </p>
                        </div>
                        );
                    })()}

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setCalModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-3.5 py-2 text-[13px] font-medium text-[var(--crm-text)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={busyKey === 'save-cal'}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {busyKey === 'save-cal' ? 'Saving...' : 'Save Calendar Connection'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Email Connection Modal */}
            <Modal
                open={emailModalOpen}
                onClose={() => setEmailModalOpen(false)}
                title={editingEmail ? `Edit ${editingEmail.name}` : 'Add Email Sync Connection'}
                maxWidth="xl"
            >
                <form onSubmit={saveEmailConnection} className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                Provider
                            </label>
                            <select
                                value={emailForm.provider}
                                disabled={Boolean(editingEmail)}
                                onChange={(e) => {
                                    const p = e.target.value as EmailConnectionItem['provider'];
                                    const preset = EMAIL_PRESETS[p];
                                    setEmailForm({
                                        ...emailForm,
                                        provider: p,
                                        auth_type: p === 'imap' ? 'imap_password' : emailForm.auth_type,
                                        ...preset,
                                    });
                                }}
                                className="polaris-input w-full"
                            >
                                <option value="outlook">Outlook / Microsoft 365</option>
                                <option value="gmail">Gmail / Google Workspace</option>
                                <option value="imap">Custom IMAP / SMTP</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                Auth Method
                            </label>
                            <select
                                value={emailForm.auth_type}
                                onChange={(e) =>
                                    setEmailForm({
                                        ...emailForm,
                                        auth_type: e.target.value as EmailConnectionItem['auth_type'],
                                    })
                                }
                                className="polaris-input w-full"
                            >
                                {emailForm.provider !== 'imap' && (
                                    <option value="oauth">OAuth 2.0 (Recommended)</option>
                                )}
                                <option value="app_password">App Password (IMAP / SMTP)</option>
                                <option value="imap_password">IMAP / SMTP Password</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                Connection Name *
                            </label>
                            <input
                                type="text"
                                required
                                value={emailForm.name}
                                onChange={(e) => setEmailForm({ ...emailForm, name: e.target.value })}
                                className="polaris-input w-full"
                                placeholder="e.g. Sales Outlook Inbox"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]">
                                Email Address *
                            </label>
                            <input
                                type="email"
                                required
                                value={emailForm.email_address}
                                onChange={(e) =>
                                    setEmailForm({ ...emailForm, email_address: e.target.value })
                                }
                                className="polaris-input w-full"
                                placeholder="sales@company.com"
                            />
                        </div>
                    </div>

                    {emailForm.auth_type === 'oauth' ? (() => {
                        const isPlatformConfigured =
                            emailForm.provider === 'gmail'
                                ? Boolean(platformOauth?.google_configured)
                                : Boolean(platformOauth?.outlook_configured);
                        return (
                        <div className="space-y-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                    <Link2 className="h-3.5 w-3.5 text-[#102D84]" />
                                    <span className="text-[12px] font-semibold text-[var(--crm-text)]">
                                        {emailForm.provider === 'gmail' ? 'Google / Gmail OAuth Sync' : 'Microsoft 365 / Outlook OAuth Sync'}
                                    </span>
                                </div>
                                <Badge variant={isPlatformConfigured ? 'emerald' : 'amber'}>
                                    {isPlatformConfigured ? 'Ready to Connect' : 'Configured in SuperAdmin'}
                                </Badge>
                            </div>
                            <p className="text-[11.5px] leading-relaxed text-[var(--crm-text-muted)]">
                                {isPlatformConfigured
                                    ? 'Platform OAuth is configured by SuperAdmin. Save this mailbox and click Connect OAuth to authorize & sync emails without entering API credentials.'
                                    : 'OAuth API credentials are managed exclusively in SuperAdmin. Contact your SuperAdmin to enable this provider, or switch Auth Method to IMAP / SMTP App Password.'}
                            </p>
                        </div>
                        );
                    })() : (
                        <div className="space-y-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3.5">
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                                <div className="sm:col-span-2">
                                    <label className="mb-1 block text-[11px] font-medium text-[var(--crm-text-muted)]">
                                        IMAP Host
                                    </label>
                                    <input
                                        type="text"
                                        value={emailForm.imap_host}
                                        onChange={(e) =>
                                            setEmailForm({ ...emailForm, imap_host: e.target.value })
                                        }
                                        className="polaris-input w-full text-[12px]"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-[11px] font-medium text-[var(--crm-text-muted)]">
                                        IMAP Port
                                    </label>
                                    <input
                                        type="number"
                                        value={emailForm.imap_port}
                                        onChange={(e) =>
                                            setEmailForm({
                                                ...emailForm,
                                                imap_port: Number(e.target.value) || 993,
                                            })
                                        }
                                        className="polaris-input w-full text-[12px]"
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1 block text-[11px] font-medium text-[var(--crm-text-muted)]">
                                        Password / App Password
                                    </label>
                                    <input
                                        type="password"
                                        value={emailForm.password}
                                        onChange={(e) =>
                                            setEmailForm({ ...emailForm, password: e.target.value })
                                        }
                                        className="polaris-input w-full text-[12px]"
                                        placeholder={editingEmail ? 'Leave blank to keep existing' : 'App password'}
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-[11px] font-medium text-[var(--crm-text-muted)]">
                                        Folder
                                    </label>
                                    <input
                                        type="text"
                                        value={emailForm.folder}
                                        onChange={(e) =>
                                            setEmailForm({ ...emailForm, folder: e.target.value })
                                        }
                                        className="polaris-input w-full text-[12px]"
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <label className="flex items-center gap-2 text-[12px] text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={emailForm.auto_log_to_contacts}
                                onChange={(e) =>
                                    setEmailForm({
                                        ...emailForm,
                                        auto_log_to_contacts: e.target.checked,
                                    })
                                }
                                className="rounded border-[var(--crm-border)]"
                            />
                            Auto-log emails to Contact timeline
                        </label>
                        <label className="flex items-center gap-2 text-[12px] text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={emailForm.auto_create_leads}
                                onChange={(e) =>
                                    setEmailForm({
                                        ...emailForm,
                                        auto_create_leads: e.target.checked,
                                    })
                                }
                                className="rounded border-[var(--crm-border)]"
                            />
                            Auto-create Lead for unknown senders
                        </label>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setEmailModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-3.5 py-2 text-[13px] font-medium text-[var(--crm-text)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={busyKey === 'save-email'}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {busyKey === 'save-email' ? 'Saving...' : 'Save Email Connection'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Synced Emails Preview Modal */}
            <Modal
                open={Boolean(messagesModalConn)}
                onClose={() => setMessagesModalConn(null)}
                title={`Synced Inbox — ${messagesModalConn?.name ?? ''}`}
                maxWidth="2xl"
            >
                {loadingMessages ? (
                    <div className="py-8 text-center text-[13px] text-[var(--crm-text-muted)]">
                        Loading synced messages...
                    </div>
                ) : syncedMessages.length === 0 ? (
                    <div className="py-8 text-center text-[13px] text-[var(--crm-text-muted)]">
                        No synced messages yet. Click "Sync Now" on this connection to fetch recent emails.
                    </div>
                ) : (
                    <div className="max-h-[60vh] space-y-2.5 overflow-y-auto pr-1">
                        {syncedMessages.map((msg) => (
                            <div
                                key={msg.id}
                                className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                        {msg.subject || '(No Subject)'}
                                    </div>
                                    <Badge variant={msg.direction === 'outbound' ? 'indigo' : 'emerald'}>
                                        {msg.direction === 'outbound' ? 'Sent' : 'Received'}
                                    </Badge>
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--crm-text-muted)]">
                                    <span>
                                        From: {msg.from_name ? `${msg.from_name} <${msg.from_email}>` : msg.from_email}
                                    </span>
                                    {msg.contact && (
                                        <Badge variant="sky">Contact: {msg.contact.name}</Badge>
                                    )}
                                    {msg.sent_at && (
                                        <span>{new Date(msg.sent_at).toLocaleString()}</span>
                                    )}
                                </div>
                                {msg.snippet && (
                                    <p className="mt-1.5 line-clamp-2 text-[12px] text-[var(--crm-text-muted)]">
                                        {msg.snippet}
                                    </p>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </Modal>

            {/* Configure Online Meeting Provider Modal */}
            <Modal
                open={Boolean(meetingConfigModal)}
                onClose={() => setMeetingConfigModal(null)}
                title={`Configure ${meetingConfigModal?.provider_label ?? 'Meeting Provider'}`}
                subtitle="Configure Server-to-Server OAuth, workspace OAuth tokens, or personal meeting room defaults."
                maxWidth="xl"
            >
                <form onSubmit={saveMeetingIntegration} className="space-y-3.5 text-xs">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block font-medium text-[var(--crm-text)]">
                                Display Name *
                            </label>
                            <input
                                required
                                value={meetingForm.name}
                                onChange={(e) =>
                                    setMeetingForm({ ...meetingForm, name: e.target.value })
                                }
                                className="polaris-input w-full"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block font-medium text-[var(--crm-text)]">
                                Host / Account Email
                            </label>
                            <input
                                type="email"
                                value={meetingForm.account_email}
                                onChange={(e) =>
                                    setMeetingForm({
                                        ...meetingForm,
                                        account_email: e.target.value,
                                    })
                                }
                                placeholder="meetings@company.com"
                                className="polaris-input w-full"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block font-medium text-[var(--crm-text)]">
                                Authentication / Provisioning Mode
                            </label>
                            <select
                                value={meetingForm.auth_mode}
                                onChange={(e) =>
                                    setMeetingForm({
                                        ...meetingForm,
                                        auth_mode: e.target.value as any,
                                    })
                                }
                                className="polaris-input w-full"
                            >
                                {meetingForm.provider === 'zoom' && (
                                    <option value="server_to_server">
                                        Zoom Server-to-Server OAuth API (Enterprise BYO)
                                    </option>
                                )}
                                <option value="oauth">
                                    {meetingForm.provider === 'zoom'
                                        ? 'Zoom OAuth 2.0 (1-Click Connect)'
                                        : 'OAuth 2.0 / Calendar Connection'}
                                </option>
                                <option value="personal_link">
                                    Personal Meeting Room / Instant Link
                                </option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block font-medium text-[var(--crm-text)]">
                                Default Duration (Minutes)
                            </label>
                            <select
                                value={meetingForm.default_duration_minutes}
                                onChange={(e) =>
                                    setMeetingForm({
                                        ...meetingForm,
                                        default_duration_minutes: Number(e.target.value),
                                    })
                                }
                                className="polaris-input w-full"
                            >
                                <option value={15}>15 minutes</option>
                                <option value={30}>30 minutes</option>
                                <option value={45}>45 minutes</option>
                                <option value={60}>60 minutes</option>
                                <option value={90}>90 minutes</option>
                            </select>
                        </div>
                    </div>

                    {meetingForm.auth_mode === 'oauth' && meetingConfigModal && (() => {
                        const oauthProvider =
                            meetingForm.provider === 'google_meet'
                                ? 'google'
                                : meetingForm.provider === 'microsoft_teams'
                                  ? 'outlook'
                                  : 'zoom';
                        const platformReady =
                            oauthProvider === 'google'
                                ? Boolean(platformOauth?.google_configured)
                                : oauthProvider === 'outlook'
                                  ? Boolean(platformOauth?.outlook_configured)
                                  : Boolean(platformOauth?.zoom_configured);
                        const providerTitle =
                            oauthProvider === 'google'
                                ? 'Google'
                                : oauthProvider === 'outlook'
                                  ? 'Microsoft'
                                  : 'Zoom';

                        return (
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3">
                                <div>
                                    <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--crm-text)]">
                                        <span>{providerTitle} OAuth Account</span>
                                        {meetingConfigModal.has_oauth_tokens ? (
                                            <Badge variant="emerald">Connected</Badge>
                                        ) : (
                                            <Badge variant="amber">Not Connected</Badge>
                                        )}
                                    </div>
                                    <p className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                                        {meetingConfigModal.has_oauth_tokens
                                            ? `Authorized as ${meetingConfigModal.account_email || 'connected account'}.`
                                            : platformReady
                                              ? `Sign in with ${providerTitle} to create live ${meetingConfigModal.provider_label} rooms automatically.`
                                              : `Platform ${providerTitle} OAuth App is not configured yet in SuperAdmin → Settings → OAuth.`}
                                    </p>
                                </div>
                                {platformReady ? (
                                    <a
                                        href={`/integrations/oauth/${oauthProvider}/redirect?kind=meeting&connection_id=${meetingConfigModal.id}`}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                    >
                                        <Link2 className="h-3.5 w-3.5" />
                                        {meetingConfigModal.has_oauth_tokens
                                            ? `Reconnect ${providerTitle}`
                                            : `Connect with ${providerTitle}`}
                                    </a>
                                ) : (
                                    <span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                                        Requires SuperAdmin OAuth Setup
                                    </span>
                                )}
                            </div>
                        );
                    })()}

                    {meetingForm.provider === 'zoom' &&
                        meetingForm.auth_mode === 'server_to_server' && (
                            <div className="space-y-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 p-3">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Zoom Server-to-Server OAuth Credentials (Optional — Leave blank for Instant Room Generator)
                                </div>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                    <div>
                                        <label className="mb-1 block font-medium">
                                            Zoom Account ID
                                        </label>
                                        <input
                                            value={meetingForm.account_id}
                                            onChange={(e) =>
                                                setMeetingForm({
                                                    ...meetingForm,
                                                    account_id: e.target.value,
                                                })
                                            }
                                            placeholder="Account ID"
                                            className="polaris-input w-full"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block font-medium">Client ID</label>
                                        <input
                                            value={meetingForm.client_id}
                                            onChange={(e) =>
                                                setMeetingForm({
                                                    ...meetingForm,
                                                    client_id: e.target.value,
                                                })
                                            }
                                            placeholder="Client ID"
                                            className="polaris-input w-full"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block font-medium">
                                            Client Secret
                                        </label>
                                        <input
                                            type="password"
                                            value={meetingForm.client_secret}
                                            onChange={(e) =>
                                                setMeetingForm({
                                                    ...meetingForm,
                                                    client_secret: e.target.value,
                                                })
                                            }
                                            placeholder="••••••••••••"
                                            className="polaris-input w-full"
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                    <div>
                        <label className="mb-1 block font-medium text-[var(--crm-text)]">
                            Custom Personal Meeting Room URL (Optional override)
                        </label>
                        <input
                            type="url"
                            value={meetingForm.default_join_url}
                            onChange={(e) =>
                                setMeetingForm({
                                    ...meetingForm,
                                    default_join_url: e.target.value,
                                })
                            }
                            placeholder={
                                meetingForm.provider === 'zoom'
                                    ? 'https://zoom.us/j/1234567890'
                                    : meetingForm.provider === 'google_meet'
                                      ? 'https://meet.google.com/abc-defg-hij'
                                      : 'https://teams.microsoft.com/l/meetup-join/...'
                            }
                            className="polaris-input w-full"
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/30 p-3 sm:grid-cols-2">
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                checked={meetingForm.waiting_room}
                                onChange={(e) =>
                                    setMeetingForm({
                                        ...meetingForm,
                                        waiting_room: e.target.checked,
                                    })
                                }
                            />
                            <span>Enable waiting room / lobby</span>
                        </label>
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                checked={meetingForm.passcode_enabled}
                                onChange={(e) =>
                                    setMeetingForm({
                                        ...meetingForm,
                                        passcode_enabled: e.target.checked,
                                    })
                                }
                            />
                            <span>Generate meeting passcode</span>
                        </label>
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                checked={meetingForm.auto_record}
                                onChange={(e) =>
                                    setMeetingForm({
                                        ...meetingForm,
                                        auto_record: e.target.checked,
                                    })
                                }
                            />
                            <span>Auto-record cloud meeting</span>
                        </label>
                        <label className="flex items-center gap-2 font-semibold text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={meetingForm.is_default}
                                onChange={(e) =>
                                    setMeetingForm({
                                        ...meetingForm,
                                        is_default: e.target.checked,
                                    })
                                }
                            />
                            <span>Set as workspace default provider</span>
                        </label>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setMeetingConfigModal(null)}
                            className="rounded-lg border border-[var(--crm-border)] px-3.5 py-1.5"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={busyKey === 'save-meeting'}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 font-semibold text-white"
                        >
                            {busyKey === 'save-meeting' ? 'Saving...' : 'Save Configuration'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Quick Create / Schedule Online Meeting Modal */}
            <Modal
                open={quickMeetingModalOpen}
                onClose={() => setQuickMeetingModalOpen(false)}
                title="Create or Schedule Online Meeting"
                subtitle="Provision a Zoom Meeting, Google Meet, or Microsoft Teams room and add it to the workspace Calendar."
                maxWidth="lg"
            >
                <form onSubmit={handleQuickCreateMeeting} className="space-y-3.5 text-xs">
                    <div>
                        <label className="mb-1.5 block font-medium text-[var(--crm-text)]">
                            Meeting Platform
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                            {(
                                [
                                    { id: 'zoom', label: 'Zoom Meeting', desc: 'HD Video & Passcode' },
                                    { id: 'google_meet', label: 'Google Meet', desc: 'Instant Browser Meet' },
                                    { id: 'microsoft_teams', label: 'Microsoft Teams', desc: 'Teams Video Room' },
                                ] as const
                            ).map((p) => (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() =>
                                        setQuickMeetingForm({ ...quickMeetingForm, provider: p.id })
                                    }
                                    className={`rounded-xl border p-2.5 text-left transition ${
                                        quickMeetingForm.provider === p.id
                                            ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)]/10'
                                            : 'border-[var(--crm-border)] hover:bg-[var(--crm-surface-muted)]'
                                    }`}
                                >
                                    <div className="font-semibold text-[var(--crm-text)]">
                                        {p.label}
                                    </div>
                                    <div className="mt-0.5 text-[10.5px] text-[var(--crm-text-muted)]">
                                        {p.desc}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() =>
                                setQuickMeetingForm({ ...quickMeetingForm, mode: 'instant' })
                            }
                            className={`rounded-lg border px-3 py-2 font-semibold transition ${
                                quickMeetingForm.mode === 'instant'
                                    ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-white'
                                    : 'border-[var(--crm-border)] text-[var(--crm-text)]'
                            }`}
                        >
                            ⚡ Start Instant Meeting Now
                        </button>
                        <button
                            type="button"
                            onClick={() =>
                                setQuickMeetingForm({ ...quickMeetingForm, mode: 'schedule' })
                            }
                            className={`rounded-lg border px-3 py-2 font-semibold transition ${
                                quickMeetingForm.mode === 'schedule'
                                    ? 'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-white'
                                    : 'border-[var(--crm-border)] text-[var(--crm-text)]'
                            }`}
                        >
                            📅 Schedule Date &amp; Time
                        </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="sm:col-span-2">
                            <label className="mb-1 block font-medium">Meeting Topic *</label>
                            <input
                                required
                                value={quickMeetingForm.title}
                                onChange={(e) =>
                                    setQuickMeetingForm({
                                        ...quickMeetingForm,
                                        title: e.target.value,
                                    })
                                }
                                className="polaris-input w-full"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block font-medium">Duration</label>
                            <select
                                value={quickMeetingForm.duration_minutes}
                                onChange={(e) =>
                                    setQuickMeetingForm({
                                        ...quickMeetingForm,
                                        duration_minutes: Number(e.target.value),
                                    })
                                }
                                className="polaris-input w-full"
                            >
                                <option value={15}>15 min</option>
                                <option value={30}>30 min</option>
                                <option value={45}>45 min</option>
                                <option value={60}>60 min</option>
                            </select>
                        </div>
                    </div>

                    {quickMeetingForm.mode === 'schedule' && (
                        <div>
                            <label className="mb-1 block font-medium">Start Date &amp; Time *</label>
                            <input
                                type="datetime-local"
                                required
                                value={quickMeetingForm.starts_at}
                                onChange={(e) =>
                                    setQuickMeetingForm({
                                        ...quickMeetingForm,
                                        starts_at: e.target.value,
                                    })
                                }
                                className="polaris-input w-full"
                            />
                        </div>
                    )}

                    <div>
                        <label className="mb-1 block font-medium">Agenda / Notes</label>
                        <textarea
                            rows={2}
                            value={quickMeetingForm.description}
                            onChange={(e) =>
                                setQuickMeetingForm({
                                    ...quickMeetingForm,
                                    description: e.target.value,
                                })
                            }
                            placeholder="Optional agenda..."
                            className="polaris-input w-full"
                        />
                    </div>

                    {createdRoomResult && (
                        <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                            <div className="flex items-center justify-between">
                                <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                                    ✓ {createdRoomResult.provider_label} Ready
                                </span>
                                <span className="font-mono text-[11px] text-emerald-800 dark:text-emerald-300">
                                    ID: {createdRoomResult.meeting_id}
                                    {createdRoomResult.meeting_passcode
                                        ? ` · Passcode: ${createdRoomResult.meeting_passcode}`
                                        : ''}
                                </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 rounded-lg bg-white/90 px-2.5 py-1.5 dark:bg-slate-900/60">
                                <span className="truncate font-mono text-[11px] text-[var(--crm-accent)]">
                                    {createdRoomResult.meeting_url}
                                </span>
                                <div className="flex shrink-0 items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => copyText(createdRoomResult.meeting_url)}
                                        className="inline-flex items-center gap-1 rounded border border-[var(--crm-border)] px-2 py-0.5 text-[11px] font-medium"
                                    >
                                        <Copy className="h-3 w-3" />
                                        {copiedUrl === createdRoomResult.meeting_url
                                            ? 'Copied'
                                            : 'Copy'}
                                    </button>
                                    <a
                                        href={createdRoomResult.meeting_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white"
                                    >
                                        Join <ExternalLink className="h-3 w-3" />
                                    </a>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setQuickMeetingModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-3.5 py-1.5"
                        >
                            Close
                        </button>
                        <button
                            type="submit"
                            disabled={busyKey === 'quick-create-meeting'}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 font-semibold text-white"
                        >
                            <Video className="h-3.5 w-3.5" />
                            {busyKey === 'quick-create-meeting'
                                ? 'Creating Room...'
                                : quickMeetingForm.mode === 'instant'
                                  ? 'Create Instant Meeting'
                                  : 'Schedule Online Meeting'}
                        </button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
