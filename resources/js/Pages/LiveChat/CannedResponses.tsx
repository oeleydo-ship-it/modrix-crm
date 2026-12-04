import React, { useState } from 'react';
import { Head, router } from '@inertiajs/react';
import { Edit2, MessageSquareQuote, Plus, Search, Trash2 } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import LiveChatNav from '@/Components/LiveChat/LiveChatNav';
import type { LiveChatCannedResponse } from '@/types/livechat';

export default function LiveChatCannedResponses({
    cannedResponses,
}: {
    cannedResponses: LiveChatCannedResponse[];
}) {
    const [search, setSearch] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<LiveChatCannedResponse | null>(null);
    const [shortcut, setShortcut] = useState('');
    const [title, setTitle] = useState('');
    const [category, setCategory] = useState('General');
    const [body, setBody] = useState('');
    const [isShared, setIsShared] = useState(true);

    const openCreate = () => {
        setEditing(null);
        setShortcut('');
        setTitle('');
        setCategory('General');
        setBody('');
        setIsShared(true);
        setModalOpen(true);
    };

    const openEdit = (item: LiveChatCannedResponse) => {
        setEditing(item);
        setShortcut(item.shortcut);
        setTitle(item.title);
        setCategory(item.category);
        setBody(item.body);
        setIsShared(item.is_shared);
        setModalOpen(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const payload = { shortcut, title, category, body, is_shared: isShared };
        if (editing) {
            router.put(`/livechat/canned-responses/${editing.id}`, payload, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        } else {
            router.post('/livechat/canned-responses', payload, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        }
    };

    const filtered = cannedResponses.filter((c) => {
        const q = search.toLowerCase();
        return (
            !q ||
            c.shortcut.toLowerCase().includes(q) ||
            c.title.toLowerCase().includes(q) ||
            c.category.toLowerCase().includes(q) ||
            c.body.toLowerCase().includes(q)
        );
    });

    return (
        <AppLayout
            title="Canned Responses"
            subtitle="Reusable /shortcuts and personalized reply templates for live chat agents"
            headerIcon={<MessageSquareQuote className="h-5 w-5" />}
            headerActions={
                <button
                    type="button"
                    onClick={openCreate}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 text-xs font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                >
                    <Plus className="h-3.5 w-3.5" />
                    New Canned Response
                </button>
            }
        >
            <Head title="Canned Responses" />
            <LiveChatNav />

            <div className="polaris-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-3">
                    <div className="relative w-72">
                        <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        <input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search /shortcut, title, category..."
                            className="h-8 w-full rounded-lg border border-[var(--crm-border-strong)] pl-8 pr-2.5 text-xs"
                        />
                    </div>
                    <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                        Supported variables:{' '}
                        <code className="rounded bg-[var(--crm-surface-muted)] px-1">{'{{visitor_name}}'}</code>{' '}
                        <code className="rounded bg-[var(--crm-surface-muted)] px-1">{'{{agent_name}}'}</code>{' '}
                        <code className="rounded bg-[var(--crm-surface-muted)] px-1">{'{{company_name}}'}</code>{' '}
                        <code className="rounded bg-[var(--crm-surface-muted)] px-1">{'{{website_name}}'}</code>
                    </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {filtered.map((item) => (
                        <div
                            key={item.id}
                            className="flex flex-col justify-between rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/30 p-3.5 text-xs"
                        >
                            <div>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="rounded bg-emerald-500/10 px-2 py-0.5 font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                                        /{item.shortcut}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                        <Badge variant="neutral">{item.category}</Badge>
                                        <Badge variant={item.is_shared ? 'indigo' : 'amber'}>
                                            {item.is_shared ? 'Shared' : 'Private'}
                                        </Badge>
                                    </div>
                                </div>
                                <h4 className="mt-2 font-semibold text-[var(--crm-text)]">
                                    {item.title}
                                </h4>
                                <p className="mt-1 whitespace-pre-line text-[var(--crm-text-muted)]">
                                    {item.body}
                                </p>
                            </div>
                            <div className="mt-3 flex items-center justify-between border-t border-[var(--crm-border)] pt-2 text-[11px] text-[var(--crm-text-muted)]">
                                <span>Used {item.usage_count} times</span>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => openEdit(item)}
                                        className="rounded border border-[var(--crm-border)] p-1 hover:text-[var(--crm-text)]"
                                    >
                                        <Edit2 className="h-3 w-3" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (confirm(`Delete /${item.shortcut}?`)) {
                                                router.delete(
                                                    `/livechat/canned-responses/${item.id}`,
                                                    { preserveScroll: true },
                                                );
                                            }
                                        }}
                                        className="rounded border border-[var(--crm-border)] p-1 text-rose-600"
                                    >
                                        <Trash2 className="h-3 w-3" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editing ? 'Edit Canned Response' : 'New Canned Response'}
                maxWidth="md"
            >
                <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="mb-1 block font-medium">Shortcut (without /) *</label>
                            <input
                                required
                                value={shortcut}
                                onChange={(e) => setShortcut(e.target.value)}
                                placeholder="greeting"
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5 font-mono"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block font-medium">Category *</label>
                            <input
                                required
                                value={category}
                                onChange={(e) => setCategory(e.target.value)}
                                placeholder="General, Sales, Billing..."
                                className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="mb-1 block font-medium">Title *</label>
                        <input
                            required
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="Welcome Greeting"
                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                        />
                    </div>
                    <div>
                        <label className="mb-1 block font-medium">Message Body *</label>
                        <textarea
                            required
                            rows={4}
                            value={body}
                            onChange={(e) => setBody(e.target.value)}
                            placeholder="Hi {{visitor_name}}, thanks for contacting {{company_name}}!"
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] p-2.5"
                        />
                    </div>
                    <label className="flex items-center gap-2">
                        <input
                            type="checkbox"
                            checked={isShared}
                            onChange={(e) => setIsShared(e.target.checked)}
                        />
                        <span>Shared with all workspace agents (uncheck for private)</span>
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
                            Save Response
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
