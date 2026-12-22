import React, { useState } from 'react';
import { router, useForm, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    CheckCircle2,
    Edit2,
    MessageSquare,
    Phone,
    Plus,
    Send,
    Trash2,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { PageProps } from '@/types';

interface SmsCampaignItem {
    id: number;
    name: string;
    message: string;
    audience_type: 'all_contacts' | 'all_leads' | 'contact_list';
    contact_list_id: number | null;
    status: 'draft' | 'sending' | 'sent' | 'failed';
    total_recipients: number;
    sent_count: number;
    failed_count: number;
    sent_at: string | null;
    created_at: string;
    creator?: { id: number; name: string } | null;
    contact_list?: { id: number; name: string } | null;
}

interface SmsLogItem {
    id: number;
    to_phone: string;
    from_phone: string | null;
    message: string;
    provider: string;
    status: 'sent' | 'failed';
    error_message: string | null;
    sent_at: string | null;
    created_at: string;
    contact?: { id: number; name: string; phone: string | null; is_lead: boolean } | null;
    campaign?: { id: number; name: string } | null;
    sender?: { id: number; name: string } | null;
}

interface SmsMarketingProps {
    campaigns: SmsCampaignItem[];
    logs: SmsLogItem[];
    contactLists: Array<{ id: number; name: string; contacts_count?: number }>;
    phoneContacts: Array<{
        id: number;
        name: string;
        phone: string;
        is_lead: boolean;
        company?: { id: number; name: string } | null;
    }>;
    stats: {
        total_sent: number;
        total_failed: number;
        delivery_rate: number;
        campaigns_count: number;
        reachable_contacts: number;
        reachable_leads: number;
    };
    smsGateway: {
        enabled: boolean;
        driver: string;
        from_number: string;
    };
}

export default function SmsMarketingIndex({
    campaigns,
    logs,
    contactLists,
    phoneContacts,
    stats,
    smsGateway,
}: SmsMarketingProps) {
    const { currentRole, flash } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [activeTab, setActiveTab] = useState<'campaigns' | 'logs'>('campaigns');
    const [campaignModalOpen, setCampaignModalOpen] = useState(false);
    const [editingCampaign, setEditingCampaign] = useState<SmsCampaignItem | null>(null);
    const [quickSendOpen, setQuickSendOpen] = useState(false);

    const campaignForm = useForm({
        name: '',
        audience_type: 'all_contacts' as 'all_contacts' | 'all_leads' | 'contact_list',
        contact_list_id: '',
        message: '',
    });

    const quickForm = useForm({
        contact_id: '',
        to_phone: '',
        message: '',
    });

    const openCreateCampaign = () => {
        setEditingCampaign(null);
        campaignForm.setData({
            name: '',
            audience_type: 'all_contacts',
            contact_list_id: '',
            message: '',
        });
        campaignForm.clearErrors();
        setCampaignModalOpen(true);
    };

    const openEditCampaign = (c: SmsCampaignItem) => {
        setEditingCampaign(c);
        campaignForm.setData({
            name: c.name,
            audience_type: c.audience_type,
            contact_list_id: c.contact_list_id ? String(c.contact_list_id) : '',
            message: c.message,
        });
        campaignForm.clearErrors();
        setCampaignModalOpen(true);
    };

    const handleSaveCampaign = (e: React.FormEvent) => {
        e.preventDefault();
        if (editingCampaign) {
            campaignForm.put(`/sms-marketing/campaigns/${editingCampaign.id}`, {
                preserveScroll: true,
                onSuccess: () => setCampaignModalOpen(false),
            });
        } else {
            campaignForm.post('/sms-marketing/campaigns', {
                preserveScroll: true,
                onSuccess: () => setCampaignModalOpen(false),
            });
        }
    };

    const handleSendCampaign = (c: SmsCampaignItem) => {
        router.post(`/sms-marketing/campaigns/${c.id}/send`, {}, { preserveScroll: true });
    };

    const handleDeleteCampaign = (c: SmsCampaignItem) => {
        router.delete(`/sms-marketing/campaigns/${c.id}`, { preserveScroll: true });
    };

    const handleQuickSend = (e: React.FormEvent) => {
        e.preventDefault();
        quickForm.post('/sms-marketing/quick-send', {
            preserveScroll: true,
            onSuccess: () => {
                setQuickSendOpen(false);
                quickForm.reset();
            },
        });
    };

    const segmentCount = (text: string) => Math.max(1, Math.ceil((text.length || 1) / 160));

    const inputClass =
        'h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none';
    const labelClass = 'mb-1 block text-[12px] font-semibold text-[var(--crm-text)]';

    const audienceLabel = (c: SmsCampaignItem) => {
        if (c.audience_type === 'all_leads') return 'All Leads';
        if (c.audience_type === 'contact_list') {
            return c.contact_list?.name ? `List: ${c.contact_list.name}` : 'Contact List';
        }
        return 'All Contacts';
    };

    return (
        <AppLayout
            title="SMS Marketing"
            subtitle="Send targeted SMS campaigns and direct text messages to leads & contacts"
            headerActions={
                canMutate ? (
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                quickForm.reset();
                                setQuickSendOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Send className="h-3.5 w-3.5" />
                            Quick Send SMS
                        </button>
                        <button
                            type="button"
                            onClick={openCreateCampaign}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            New SMS Campaign
                        </button>
                    </div>
                ) : null
            }
        >
            <div className="space-y-5">
                {flash?.success && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[13px] font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        {flash.success}
                    </div>
                )}
                {flash?.error && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-[13px] font-medium text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        {flash.error}
                    </div>
                )}

                {/* Gateway Status Banner */}
                <div className="polaris-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="flex items-center gap-2.5 text-[12.5px]">
                        <MessageSquare className="h-4 w-4 text-[var(--crm-accent)]" />
                        <span className="font-semibold text-[var(--crm-text)]">
                            SMS Gateway:
                        </span>
                        <Badge
                            variant={
                                smsGateway.enabled || smsGateway.driver === 'log'
                                    ? 'emerald'
                                    : 'amber'
                            }
                            size="sm"
                        >
                            {smsGateway.driver.toUpperCase()}
                            {smsGateway.driver === 'log' ? ' (Test Mode)' : smsGateway.enabled ? ' (Active)' : ' (Disabled)'}
                        </Badge>
                        {smsGateway.from_number && (
                            <span className="text-[var(--crm-text-muted)]">
                                Sender: <strong>{smsGateway.from_number}</strong>
                            </span>
                        )}
                    </div>
                    <div className="text-[12px] text-[var(--crm-text-muted)]">
                        Reachable: <strong>{stats.reachable_contacts}</strong> contacts ·{' '}
                        <strong>{stats.reachable_leads}</strong> leads
                    </div>
                </div>

                {/* KPI Strip */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <div className="polaris-card p-4">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Total SMS Sent
                        </div>
                        <div className="mt-1 text-2xl font-bold tabular-nums text-[var(--crm-text)]">
                            {stats.total_sent}
                        </div>
                    </div>
                    <div className="polaris-card p-4">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Delivery Rate
                        </div>
                        <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {stats.delivery_rate}%
                        </div>
                    </div>
                    <div className="polaris-card p-4">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Failed
                        </div>
                        <div className="mt-1 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                            {stats.total_failed}
                        </div>
                    </div>
                    <div className="polaris-card p-4">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Campaigns
                        </div>
                        <div className="mt-1 text-2xl font-bold tabular-nums text-[var(--crm-text)]">
                            {stats.campaigns_count}
                        </div>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex items-center gap-2 border-b border-[var(--crm-border)] pb-2">
                    <button
                        type="button"
                        onClick={() => setActiveTab('campaigns')}
                        className={`rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition ${
                            activeTab === 'campaigns'
                                ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                        }`}
                    >
                        Campaigns ({campaigns.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('logs')}
                        className={`rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition ${
                            activeTab === 'logs'
                                ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]'
                        }`}
                    >
                        Delivery Logs ({logs.length})
                    </button>
                </div>

                {activeTab === 'campaigns' ? (
                    <div className="polaris-card overflow-hidden">
                        {campaigns.length === 0 ? (
                            <div className="p-10 text-center">
                                <MessageSquare className="mx-auto h-8 w-8 text-[var(--crm-text-muted)]" />
                                <h3 className="mt-2 text-[14px] font-semibold text-[var(--crm-text)]">
                                    No SMS campaigns yet
                                </h3>
                                <p className="mt-1 text-[12.5px] text-[var(--crm-text-muted)]">
                                    Create your first SMS campaign to reach leads or contacts in bulk.
                                </p>
                            </div>
                        ) : (
                            <div className="divide-y divide-[var(--crm-border)]">
                                {campaigns.map((c) => (
                                    <div
                                        key={c.id}
                                        className="flex flex-wrap items-center justify-between gap-4 p-4 hover:bg-[var(--crm-surface-muted)]/40"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                                                    {c.name}
                                                </span>
                                                <Badge
                                                    variant={
                                                        c.status === 'sent'
                                                            ? 'emerald'
                                                            : c.status === 'failed'
                                                              ? 'rose'
                                                              : 'indigo'
                                                    }
                                                    size="sm"
                                                >
                                                    {c.status}
                                                </Badge>
                                                <span className="inline-flex items-center gap-1 text-[11.5px] text-[var(--crm-text-muted)]">
                                                    <Users className="h-3 w-3" />
                                                    {audienceLabel(c)}
                                                </span>
                                            </div>
                                            <p className="mt-1 line-clamp-2 text-[12.5px] text-[var(--crm-text-muted)]">
                                                {c.message}
                                            </p>
                                            {c.sent_at && (
                                                <div className="mt-1 text-[11.5px] text-[var(--crm-text-muted)]">
                                                    Sent {c.sent_count}/{c.total_recipients}
                                                    {c.failed_count > 0 ? ` · ${c.failed_count} failed` : ''}
                                                </div>
                                            )}
                                        </div>

                                        {canMutate && (
                                            <div className="flex items-center gap-2">
                                                {c.status !== 'sent' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleSendCampaign(c)}
                                                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-700"
                                                    >
                                                        <Send className="h-3 w-3" />
                                                        Send Now
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => openEditCampaign(c)}
                                                    className="rounded-lg border border-[var(--crm-border)] p-1.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                    title="Edit Campaign"
                                                >
                                                    <Edit2 className="h-3.5 w-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteCampaign(c)}
                                                    className="rounded-lg border border-[var(--crm-border)] p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                                                    title="Delete Campaign"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="polaris-card overflow-x-auto">
                        <table className="w-full text-left text-[12.5px]">
                            <thead className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[11px] font-semibold uppercase text-[var(--crm-text-muted)]">
                                <tr>
                                    <th className="px-4 py-2.5">Recipient</th>
                                    <th className="px-4 py-2.5">Message</th>
                                    <th className="px-4 py-2.5">Campaign</th>
                                    <th className="px-4 py-2.5">Provider</th>
                                    <th className="px-4 py-2.5">Status</th>
                                    <th className="px-4 py-2.5">Sent At</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--crm-border)]">
                                {logs.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-4 py-8 text-center text-[var(--crm-text-muted)]"
                                        >
                                            No SMS messages logged yet.
                                        </td>
                                    </tr>
                                ) : (
                                    logs.map((log) => (
                                        <tr key={log.id} className="hover:bg-[var(--crm-surface-muted)]/30">
                                            <td className="px-4 py-2.5">
                                                <div className="font-semibold text-[var(--crm-text)]">
                                                    {log.contact?.name || log.to_phone}
                                                </div>
                                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                    {log.to_phone}
                                                </div>
                                            </td>
                                            <td className="max-w-xs px-4 py-2.5">
                                                <div className="line-clamp-2 text-[var(--crm-text)]">
                                                    {log.message}
                                                </div>
                                                {log.error_message && (
                                                    <div className="mt-0.5 text-[11px] text-rose-600">
                                                        {log.error_message}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-2.5 text-[var(--crm-text-muted)]">
                                                {log.campaign?.name || 'Direct SMS'}
                                            </td>
                                            <td className="px-4 py-2.5 uppercase text-[var(--crm-text-muted)]">
                                                {log.provider}
                                            </td>
                                            <td className="px-4 py-2.5">
                                                <Badge
                                                    variant={log.status === 'sent' ? 'emerald' : 'rose'}
                                                    size="sm"
                                                >
                                                    {log.status}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-2.5 text-[var(--crm-text-muted)]">
                                                {new Date(log.sent_at || log.created_at).toLocaleString()}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Create / Edit SMS Campaign Modal */}
            <Modal
                open={campaignModalOpen}
                onClose={() => setCampaignModalOpen(false)}
                maxWidth="lg"
                title={editingCampaign ? 'Edit SMS Campaign' : 'New SMS Campaign'}
            >
                <form onSubmit={handleSaveCampaign} className="space-y-4">
                    <div>
                        <label className={labelClass}>Campaign Name</label>
                        <input
                            type="text"
                            required
                            value={campaignForm.data.name}
                            onChange={(e) => campaignForm.setData('name', e.target.value)}
                            placeholder="e.g. Q4 Renewal Check-in"
                            className={inputClass}
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}><span className="mr-0.5 text-[#BA0517] dark:text-[#FDA29B]">*</span>Audience</label>
                            <select
                                value={campaignForm.data.audience_type}
                                onChange={(e) =>
                                    campaignForm.setData(
                                        'audience_type',
                                        e.target.value as 'all_contacts' | 'all_leads' | 'contact_list',
                                    )
                                }
                                className={inputClass}
                            >
                                <option value="all_contacts">All Contacts ({stats.reachable_contacts})</option>
                                <option value="all_leads">All Leads ({stats.reachable_leads})</option>
                                <option value="contact_list">Specific Contact List</option>
                            </select>
                        </div>

                        {campaignForm.data.audience_type === 'contact_list' && (
                            <div>
                                <label className={labelClass}>Contact List</label>
                                <select
                                    required
                                    value={campaignForm.data.contact_list_id}
                                    onChange={(e) =>
                                        campaignForm.setData('contact_list_id', e.target.value)
                                    }
                                    className={inputClass}
                                >
                                    <option value="">Select a list...</option>
                                    {contactLists.map((list) => (
                                        <option key={list.id} value={list.id}>
                                            {list.name} ({list.contacts_count ?? 0})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>

                    <div>
                        <div className="mb-1 flex items-center justify-between">
                            <label className={labelClass}>SMS Message</label>
                            <span className="text-[11px] text-[var(--crm-text-muted)]">
                                {campaignForm.data.message.length} chars ·{' '}
                                {segmentCount(campaignForm.data.message)} SMS segment(s)
                            </span>
                        </div>
                        <textarea
                            rows={4}
                            required
                            maxLength={1600}
                            value={campaignForm.data.message}
                            onChange={(e) => campaignForm.setData('message', e.target.value)}
                            placeholder="Hi {{name}}, quick update from our team..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-3 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                        <p className="mt-1 text-[11px] text-[var(--crm-text-muted)]">
                            Variables supported: <code>{'{{name}}'}</code>, <code>{'{{company}}'}</code>
                        </p>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setCampaignModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--crm-text-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={campaignForm.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12.5px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {campaignForm.processing ? 'Saving...' : 'Save Campaign'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Quick Send SMS Modal */}
            <Modal
                open={quickSendOpen}
                onClose={() => setQuickSendOpen(false)}
                maxWidth="md"
                title="Quick Send SMS"
            >
                <form onSubmit={handleQuickSend} className="space-y-4">
                    <div>
                        <label className={labelClass}>Lead or Contact (Optional)</label>
                        <select
                            value={quickForm.data.contact_id}
                            onChange={(e) => {
                                const id = e.target.value;
                                const match = phoneContacts.find((c) => String(c.id) === id);
                                quickForm.setData((prev) => ({
                                    ...prev,
                                    contact_id: id,
                                    to_phone: match?.phone ?? prev.to_phone,
                                }));
                            }}
                            className={inputClass}
                        >
                            <option value="">Enter phone number manually...</option>
                            {phoneContacts.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name} ({c.is_lead ? 'Lead' : 'Contact'}) — {c.phone}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className={labelClass}>To Phone Number</label>
                        <div className="relative">
                            <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                            <input
                                type="text"
                                required
                                value={quickForm.data.to_phone}
                                onChange={(e) => quickForm.setData('to_phone', e.target.value)}
                                placeholder="+14155550123"
                                className={`${inputClass} pl-9`}
                            />
                        </div>
                    </div>

                    <div>
                        <div className="mb-1 flex items-center justify-between">
                            <label className={labelClass}>Message</label>
                            <span className="text-[11px] text-[var(--crm-text-muted)]">
                                {quickForm.data.message.length} chars ·{' '}
                                {segmentCount(quickForm.data.message)} segment(s)
                            </span>
                        </div>
                        <textarea
                            rows={4}
                            required
                            maxLength={1600}
                            value={quickForm.data.message}
                            onChange={(e) => quickForm.setData('message', e.target.value)}
                            placeholder="Write your SMS message..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-3 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setQuickSendOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--crm-text-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={quickForm.processing}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                            <Send className="h-3.5 w-3.5" />
                            {quickForm.processing ? 'Sending...' : 'Send SMS'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
