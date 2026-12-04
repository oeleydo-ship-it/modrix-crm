import React, { useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import { Bot, Edit2, Plus, Sparkles, Trash2 } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import LiveChatNav from '@/Components/LiveChat/LiveChatNav';

interface AutomationRule {
    id: number;
    name: string;
    website_id: number | null;
    department_id: number | null;
    trigger_type: string;
    action_type: string;
    message_body: string | null;
    cooldown_minutes: number;
    is_active: boolean;
    triggered_count: number;
    website?: { id: number; name: string } | null;
}

export default function LiveChatAutomations({
    automations,
    websites,
    departments,
}: {
    automations: AutomationRule[];
    websites: Array<{
        id: number;
        name: string;
        domain: string;
        ai_enabled: boolean;
        ai_bot_name: string;
    }>;
    departments: Array<{ id: number; name: string }>;
}) {
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<AutomationRule | null>(null);
    const [name, setName] = useState('');
    const [websiteId, setWebsiteId] = useState('');
    const [departmentId, setDepartmentId] = useState('');
    const [triggerType, setTriggerType] = useState('widget_opened');
    const [actionType, setActionType] = useState('send_message');
    const [messageBody, setMessageBody] = useState('');
    const [cooldown, setCooldown] = useState('60');
    const [isActive, setIsActive] = useState(true);

    const openCreate = () => {
        setEditing(null);
        setName('');
        setWebsiteId('');
        setDepartmentId('');
        setTriggerType('widget_opened');
        setActionType('send_message');
        setMessageBody('Hello! How can we help you today?');
        setCooldown('60');
        setIsActive(true);
        setModalOpen(true);
    };

    const openEdit = (rule: AutomationRule) => {
        setEditing(rule);
        setName(rule.name);
        setWebsiteId(rule.website_id ? String(rule.website_id) : '');
        setDepartmentId(rule.department_id ? String(rule.department_id) : '');
        setTriggerType(rule.trigger_type);
        setActionType(rule.action_type);
        setMessageBody(rule.message_body || '');
        setCooldown(String(rule.cooldown_minutes));
        setIsActive(rule.is_active);
        setModalOpen(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const payload = {
            name,
            website_id: websiteId ? Number(websiteId) : null,
            department_id: departmentId ? Number(departmentId) : null,
            trigger_type: triggerType,
            action_type: actionType,
            message_body: messageBody,
            cooldown_minutes: Number(cooldown) || 60,
            is_active: isActive,
        };
        if (editing) {
            router.put(`/livechat/automations/${editing.id}`, payload, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        } else {
            router.post('/livechat/automations', payload, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        }
    };

    return (
        <AppLayout
            title="Chatbots & Automated Messages"
            subtitle="Configure AI support bots with human handover and automated visitor greeting triggers"
            headerIcon={<Bot className="h-5 w-5" />}
            headerActions={
                <button
                    type="button"
                    onClick={openCreate}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                >
                    <Plus className="h-3.5 w-3.5" />
                    New Automation Rule
                </button>
            }
        >
            <Head title="Live Chat Automations" />
            <LiveChatNav />

            {/* AI Assistant Status per Website */}
            <div className="polaris-card mb-4 p-4">
                <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
                    <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-indigo-600" />
                        <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                            AI Chat Assistant &amp; Human Handover
                        </h3>
                    </div>
                    <Link
                        href="/livechat/settings?section=general"
                        className="text-xs font-semibold text-[var(--crm-accent)] hover:underline"
                    >
                        Configure Website AI Prompts →
                    </Link>
                </div>
                <p className="mt-2 text-xs text-[var(--crm-text-muted)]">
                    Uses your workspace AI connection (OpenAI, Claude, DeepSeek, Kimi) grounded in your Live Chat Knowledge Base and Product Catalog, with automatic human handover when requested or uncertain.
                </p>
                {websites.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                        {websites.map((w) => (
                            <div
                                key={w.id}
                                className="flex items-center gap-2 rounded-lg border border-[var(--crm-border)] px-3 py-1.5 text-xs"
                            >
                                <span className="font-semibold">{w.name}</span>
                                <Badge variant={w.ai_enabled ? 'emerald' : 'neutral'}>
                                    {w.ai_enabled ? `${w.ai_bot_name} Active` : 'Human Only'}
                                </Badge>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Automated Trigger Rules */}
            <div className="polaris-card p-4">
                <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                    Automated Greetings &amp; Triggers ({automations.length})
                </h3>
                <div className="mt-3 divide-y divide-[var(--crm-border)]">
                    {automations.map((r) => (
                        <div
                            key={r.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                        >
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="font-semibold text-[var(--crm-text)]">
                                        {r.name}
                                    </span>
                                    <Badge variant={r.is_active ? 'emerald' : 'neutral'}>
                                        {r.is_active ? 'Enabled' : 'Disabled'}
                                    </Badge>
                                    <Badge variant="indigo">{r.trigger_type}</Badge>
                                    {r.website && <Badge variant="neutral">{r.website.name}</Badge>}
                                </div>
                                {r.message_body && (
                                    <p className="mt-1 text-[var(--crm-text-muted)]">
                                        “{r.message_body}” · Cooldown: {r.cooldown_minutes}m
                                    </p>
                                )}
                            </div>
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => openEdit(r)}
                                    className="rounded border border-[var(--crm-border)] p-1.5"
                                >
                                    <Edit2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (confirm(`Delete "${r.name}"?`)) {
                                            router.delete(`/livechat/automations/${r.id}`, {
                                                preserveScroll: true,
                                            });
                                        }
                                    }}
                                    className="rounded border border-[var(--crm-border)] p-1.5 text-rose-600"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editing ? 'Edit Automation Rule' : 'New Automation Rule'}
                maxWidth="md"
            >
                <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                    <div>
                        <label className="mb-1 block font-medium">Rule Name *</label>
                        <input
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="mb-1 block font-medium">Trigger</label>
                            <select
                                value={triggerType}
                                onChange={(e) => setTriggerType(e.target.value)}
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                            >
                                <option value="widget_opened">Visitor opens widget</option>
                                <option value="page_visit">Visitor visits specific page</option>
                                <option value="time_on_page">Time spent on page</option>
                                <option value="returning_visitor">Returning visitor</option>
                                <option value="conversation_started">Conversation started</option>
                                <option value="wait_timeout">Waiting beyond threshold</option>
                                <option value="after_hours">After business hours</option>
                                <option value="conversation_resolved">Conversation resolved</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block font-medium">Action</label>
                            <select
                                value={actionType}
                                onChange={(e) => setActionType(e.target.value)}
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                            >
                                <option value="send_message">Send automated message</option>
                                <option value="assign_department">Route to department</option>
                                <option value="set_priority">Escalate priority</option>
                            </select>
                        </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                        <div>
                            <label className="mb-1 block font-medium">Website</label>
                            <select
                                value={websiteId}
                                onChange={(e) => setWebsiteId(e.target.value)}
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                            >
                                <option value="">All Websites</option>
                                {websites.map((w) => (
                                    <option key={w.id} value={w.id}>
                                        {w.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block font-medium">Department</label>
                            <select
                                value={departmentId}
                                onChange={(e) => setDepartmentId(e.target.value)}
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                            >
                                <option value="">Default</option>
                                {departments.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block font-medium">Cooldown (mins)</label>
                            <input
                                type="number"
                                min={1}
                                value={cooldown}
                                onChange={(e) => setCooldown(e.target.value)}
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="mb-1 block font-medium">Automated Message</label>
                        <textarea
                            rows={3}
                            value={messageBody}
                            onChange={(e) => setMessageBody(e.target.value)}
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] p-2.5"
                        />
                    </div>
                    <label className="flex items-center gap-2">
                        <input
                            type="checkbox"
                            checked={isActive}
                            onChange={(e) => setIsActive(e.target.checked)}
                        />
                        <span>Enable this rule</span>
                    </label>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-3 py-1.5"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 font-semibold text-white"
                        >
                            Save Rule
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
