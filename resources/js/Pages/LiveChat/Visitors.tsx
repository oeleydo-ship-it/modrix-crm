import React, { useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import { GitMerge, Globe, Search, Trash2 } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import LiveChatNav from '@/Components/LiveChat/LiveChatNav';
import type { LiveChatVisitorRecord } from '@/types/livechat';

interface VisitorsProps {
    visitors: {
        data: LiveChatVisitorRecord[];
        total: number;
    };
    websites: Array<{ id: number; name: string; domain: string }>;
    filters: { segment: string; website_id: number | null; search: string };
}

const SEGMENTS = [
    { id: 'all', label: 'All Visitors' },
    { id: 'active', label: 'Active Now' },
    { id: 'new', label: 'New Visitors' },
    { id: 'returning', label: 'Returning' },
    { id: 'leads', label: 'Converted Leads' },
    { id: 'customers', label: 'Customers' },
];

export default function LiveChatVisitors({
    visitors,
    websites,
    filters,
}: VisitorsProps) {
    const [search, setSearch] = useState(filters.search || '');
    const [mergeTarget, setMergeTarget] = useState<LiveChatVisitorRecord | null>(null);
    const [sourceVisitorId, setSourceVisitorId] = useState('');
    const [confirmVerified, setConfirmVerified] = useState(false);

    const applyFilter = (patch: Partial<VisitorsProps['filters']>) => {
        const next = { ...filters, ...patch };
        router.get(
            '/livechat/visitors',
            {
                segment: next.segment !== 'all' ? next.segment : undefined,
                website_id: next.website_id || undefined,
                search: next.search || undefined,
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    return (
        <AppLayout
            title="Website Visitors"
            subtitle="Track live and returning website visitors, browsing context, and CRM identity"
            headerIcon={<Globe className="h-5 w-5" />}
        >
            <Head title="Live Chat Visitors" />
            <LiveChatNav />

            <div className="polaris-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-3">
                    <div className="flex flex-wrap gap-1">
                        {SEGMENTS.map((s) => (
                            <button
                                key={s.id}
                                type="button"
                                onClick={() => applyFilter({ segment: s.id })}
                                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                                    filters.segment === s.id
                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                        : 'text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]'
                                }`}
                            >
                                {s.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex items-center gap-2">
                        <select
                            value={filters.website_id ?? ''}
                            onChange={(e) =>
                                applyFilter({
                                    website_id: e.target.value ? Number(e.target.value) : null,
                                })
                            }
                            className="h-8 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-xs"
                        >
                            <option value="">All Websites</option>
                            {websites.map((w) => (
                                <option key={w.id} value={w.id}>
                                    {w.name}
                                </option>
                            ))}
                        </select>
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                applyFilter({ search });
                            }}
                            className="relative"
                        >
                            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                            <input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search name, email, URL..."
                                className="h-8 rounded-lg border border-[var(--crm-border-strong)] pl-8 pr-2.5 text-xs"
                            />
                        </form>
                    </div>
                </div>

                <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="border-b border-[var(--crm-border)] text-[11px] uppercase text-[var(--crm-text-muted)]">
                            <tr>
                                <th className="py-2.5 px-3">Visitor</th>
                                <th className="py-2.5 px-3">Website</th>
                                <th className="py-2.5 px-3">Current Page</th>
                                <th className="py-2.5 px-3">Device</th>
                                <th className="py-2.5 px-3">Visits / Chats</th>
                                <th className="py-2.5 px-3">CRM Record</th>
                                <th className="py-2.5 px-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--crm-border)]">
                            {visitors.data.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="py-10 text-center text-[var(--crm-text-muted)]">
                                        No visitors recorded yet.
                                    </td>
                                </tr>
                            ) : (
                                visitors.data.map((v) => (
                                    <tr key={v.id} className="hover:bg-[var(--crm-surface-muted)]/40">
                                        <td className="py-2.5 px-3">
                                            <div className="flex items-center gap-2 font-semibold text-[var(--crm-text)]">
                                                <span
                                                    className={`h-2 w-2 rounded-full ${
                                                        v.is_online ? 'bg-emerald-500' : 'bg-slate-300'
                                                    }`}
                                                />
                                                <span>
                                                    {v.name || `Visitor #${v.visitor_token.slice(-6)}`}
                                                </span>
                                            </div>
                                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                {v.email || 'Anonymous'}
                                            </div>
                                        </td>
                                        <td className="py-2.5 px-3">
                                            {v.website?.name || '—'}
                                        </td>
                                        <td className="py-2.5 px-3 max-w-xs truncate text-[var(--crm-text-muted)]">
                                            {v.current_page_title || v.current_url || '—'}
                                        </td>
                                        <td className="py-2.5 px-3 text-[var(--crm-text-muted)]">
                                            {v.browser} · {v.os} ({v.device_type})
                                        </td>
                                        <td className="py-2.5 px-3 tabular-nums">
                                            {v.total_visits} visits · {v.conversations_count ?? 0} chats
                                        </td>
                                        <td className="py-2.5 px-3">
                                            {v.contact ? (
                                                <Link
                                                    href={`/contacts/${v.contact.id}`}
                                                    className="font-semibold text-[var(--crm-accent)] hover:underline"
                                                >
                                                    {v.contact.name} ({v.contact.is_lead ? 'Lead' : 'Contact'})
                                                </Link>
                                            ) : (
                                                <Badge variant="neutral">Anonymous</Badge>
                                            )}
                                        </td>
                                        <td className="py-2.5 px-3 text-right">
                                            <div className="inline-flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setMergeTarget(v);
                                                        setSourceVisitorId('');
                                                        setConfirmVerified(false);
                                                    }}
                                                    title="Merge duplicate visitor"
                                                    className="rounded border border-[var(--crm-border)] p-1 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                >
                                                    <GitMerge className="h-3.5 w-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (confirm('Anonymize and delete this visitor personal data?')) {
                                                            router.delete(`/livechat/visitors/${v.id}`, {
                                                                preserveScroll: true,
                                                            });
                                                        }
                                                    }}
                                                    title="Delete personal data"
                                                    className="rounded border border-[var(--crm-border)] p-1 text-rose-600 hover:bg-rose-50"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <Modal
                open={mergeTarget !== null}
                onClose={() => setMergeTarget(null)}
                title="Merge Verified Visitor Identity"
                maxWidth="sm"
            >
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (!mergeTarget) return;
                        router.post(
                            `/livechat/visitors/${mergeTarget.id}/merge`,
                            {
                                source_visitor_id: Number(sourceVisitorId),
                                confirm_verified: confirmVerified,
                            },
                            {
                                preserveScroll: true,
                                onSuccess: () => setMergeTarget(null),
                            },
                        );
                    }}
                    className="space-y-3 text-xs"
                >
                    <p className="text-[var(--crm-text-muted)]">
                        Merge another visitor session into{' '}
                        <strong>{mergeTarget?.name || mergeTarget?.email}</strong>. Never merge solely on an unverified email.
                    </p>
                    <div>
                        <label className="mb-1 block font-medium">Source Visitor</label>
                        <select
                            required
                            value={sourceVisitorId}
                            onChange={(e) => setSourceVisitorId(e.target.value)}
                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] px-2.5"
                        >
                            <option value="">Select visitor to merge...</option>
                            {visitors.data
                                .filter((item) => item.id !== mergeTarget?.id)
                                .map((item) => (
                                    <option key={item.id} value={item.id}>
                                        #{item.id} – {item.name || item.email || item.visitor_token.slice(-6)}
                                    </option>
                                ))}
                        </select>
                    </div>
                    <label className="flex items-center gap-2">
                        <input
                            type="checkbox"
                            required
                            checked={confirmVerified}
                            onChange={(e) => setConfirmVerified(e.target.checked)}
                        />
                        <span>I confirm visitor identity has been verified</span>
                    </label>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setMergeTarget(null)}
                            className="rounded-lg border border-[var(--crm-border)] px-3 py-1.5"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 font-semibold text-white"
                        >
                            Merge Visitor
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
