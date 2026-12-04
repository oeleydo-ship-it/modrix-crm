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
    Zap,
} from 'lucide-react';
import Badge, { type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type {
    CalendarConnectionItem,
    EmailConnectionItem,
    ModuleSetupConfig,
    SyncedEmailItem,
} from '@/types/setup';

interface IntegrationsSyncPanelProps {
    config: ModuleSetupConfig['integrations'];
    onChange: (next: ModuleSetupConfig['integrations']) => void;
    initialCalendarConnections: CalendarConnectionItem[];
    initialEmailConnections: EmailConnectionItem[];
    oauthCallbacks: {
        google: string;
        outlook: string;
    };
    platformOauth?: {
        google_configured: boolean;
        outlook_configured: boolean;
    };
    isAdmin: boolean;
}

const STATUS_BADGE: Record<string, { label: string; variant: BadgeVariant }> = {
    connected: { label: 'Connected', variant: 'emerald' },
    pending: { label: 'Pending Auth / Test', variant: 'amber' },
    error: { label: 'Error', variant: 'rose' },
    paused: { label: 'Paused', variant: 'neutral' },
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
    const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
    const [busyKey, setBusyKey] = useState<string | null>(null);
    const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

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
                        <div className="space-y-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--crm-text)]">
                                    <Link2 className="h-3.5 w-3.5" />
                                    OAuth 2.0 Credentials ({calForm.provider === 'outlook' ? 'Azure AD' : 'Google Cloud'})
                                    {isPlatformConfigured && (
                                        <Badge variant="emerald">Platform OAuth Configured</Badge>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() =>
                                        copyText(
                                            calForm.provider === 'google'
                                                ? oauthCallbacks.google
                                                : oauthCallbacks.outlook
                                        )
                                    }
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--crm-primary)] hover:underline"
                                >
                                    <Copy className="h-3 w-3" />
                                    {copiedUrl ? 'Copied Redirect URI!' : 'Copy Redirect URI'}
                                </button>
                            </div>
                            {isPlatformConfigured && (
                                <p className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1.5 text-[11.5px] text-emerald-700 dark:text-emerald-300">
                                    SuperAdmin has configured Platform OAuth for this provider. Client ID &amp; Secret are optional — leave them blank to use platform credentials.
                                </p>
                            )}
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                <input
                                    type="text"
                                    value={calForm.client_id}
                                    onChange={(e) => setCalForm({ ...calForm, client_id: e.target.value })}
                                    className="polaris-input w-full text-[12px]"
                                    placeholder={isPlatformConfigured ? 'OAuth Client ID (optional — uses Platform OAuth)' : 'OAuth Client ID'}
                                />
                                <input
                                    type="password"
                                    value={calForm.client_secret}
                                    onChange={(e) =>
                                        setCalForm({ ...calForm, client_secret: e.target.value })
                                    }
                                    className="polaris-input w-full text-[12px]"
                                    placeholder={
                                        editingCal
                                            ? 'Client Secret (leave blank to keep)'
                                            : isPlatformConfigured
                                              ? 'OAuth Client Secret (optional)'
                                              : 'OAuth Client Secret'
                                    }
                                />
                            </div>
                            {calForm.provider === 'outlook' && (
                                <input
                                    type="text"
                                    value={calForm.tenant_id}
                                    onChange={(e) => setCalForm({ ...calForm, tenant_id: e.target.value })}
                                    className="polaris-input w-full text-[12px]"
                                    placeholder="Tenant ID (default: common)"
                                />
                            )}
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
                        <div className="space-y-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                    <span className="text-[12px] font-semibold text-[var(--crm-text)]">
                                        OAuth 2.0 App Credentials
                                    </span>
                                    {isPlatformConfigured && (
                                        <Badge variant="emerald">Platform OAuth Configured</Badge>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() =>
                                        copyText(
                                            emailForm.provider === 'gmail'
                                                ? oauthCallbacks.google
                                                : oauthCallbacks.outlook
                                        )
                                    }
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--crm-primary)] hover:underline"
                                >
                                    <Copy className="h-3 w-3" />
                                    {copiedUrl ? 'Copied Redirect URI!' : 'Copy Redirect URI'}
                                </button>
                            </div>
                            {isPlatformConfigured && (
                                <p className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1.5 text-[11.5px] text-emerald-700 dark:text-emerald-300">
                                    SuperAdmin has configured Platform OAuth for this provider. Client ID &amp; Secret are optional — leave them blank to use platform credentials.
                                </p>
                            )}
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                <input
                                    type="text"
                                    value={emailForm.client_id}
                                    onChange={(e) =>
                                        setEmailForm({ ...emailForm, client_id: e.target.value })
                                    }
                                    className="polaris-input w-full text-[12px]"
                                    placeholder={isPlatformConfigured ? 'OAuth Client ID (optional — uses Platform OAuth)' : 'OAuth Client ID'}
                                />
                                <input
                                    type="password"
                                    value={emailForm.client_secret}
                                    onChange={(e) =>
                                        setEmailForm({ ...emailForm, client_secret: e.target.value })
                                    }
                                    className="polaris-input w-full text-[12px]"
                                    placeholder={
                                        editingEmail
                                            ? 'Client Secret (leave blank to keep)'
                                            : isPlatformConfigured
                                              ? 'OAuth Client Secret (optional)'
                                              : 'OAuth Client Secret'
                                    }
                                />
                            </div>
                            {emailForm.provider === 'outlook' && (
                                <input
                                    type="text"
                                    value={emailForm.tenant_id}
                                    onChange={(e) =>
                                        setEmailForm({ ...emailForm, tenant_id: e.target.value })
                                    }
                                    className="polaris-input w-full text-[12px]"
                                    placeholder="Tenant ID (default: common)"
                                />
                            )}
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
        </div>
    );
}
