import React, { useMemo, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    CheckCircle2,
    Edit2,
    Layers,
    Pause,
    Play,
    Plus,
    Search,
    Send,
    Trash2,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { PageProps } from '@/types';
import type { Sequence, SequencesIndexProps } from '@/types/sequences';

export default function SequencesIndex({ sequences, kpis }: SequencesIndexProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all');
    const [modalOpen, setModalOpen] = useState(false);
    const [editingSequence, setEditingSequence] = useState<Sequence | null>(null);

    const form = useForm<{
        name: string;
        description: string;
        active: boolean;
    }>({
        name: '',
        description: '',
        active: true,
    });

    const filteredSequences = useMemo(() => {
        const q = search.trim().toLowerCase();
        return sequences.filter((seq) => {
            if (statusFilter === 'active' && !seq.active) return false;
            if (statusFilter === 'paused' && seq.active) return false;
            if (!q) return true;
            return (
                seq.name.toLowerCase().includes(q) ||
                (seq.description ?? '').toLowerCase().includes(q)
            );
        });
    }, [sequences, search, statusFilter]);

    const openCreateModal = () => {
        setEditingSequence(null);
        form.setData({ name: '', description: '', active: true });
        form.clearErrors();
        setModalOpen(true);
    };

    const openEditModal = (seq: Sequence) => {
        setEditingSequence(seq);
        form.setData({
            name: seq.name,
            description: seq.description ?? '',
            active: seq.active,
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editingSequence) {
            form.put(`/sequences/${editingSequence.id}`, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        } else {
            form.post('/sequences', {
                onSuccess: () => setModalOpen(false),
            });
        }
    };

    const handleToggle = (seq: Sequence) => {
        router.patch(`/sequences/${seq.id}/toggle`, {}, { preserveScroll: true });
    };

    const handleDelete = (seq: Sequence) => {
        if (!confirm(`Delete sequence "${seq.name}" and all its steps & enrollments?`)) {
            return;
        }
        router.delete(`/sequences/${seq.id}`, { preserveScroll: true });
    };

    return (
        <AppLayout
            title="Email Sequences"
            subtitle="Automated multi-step outreach & drip campaigns for contacts"
            headerIcon={<Send className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                canMutate ? (
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Plus className="h-4 w-4" />
                        New Sequence
                    </button>
                ) : null
            }
        >
            <div className="space-y-4">
                {/* Metric Summary Strip */}
                <div className="grid grid-cols-2 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Total Sequences
                            </span>
                            <Layers className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.total}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Configured drip campaigns
                        </p>
                    </div>

                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Active Sequences
                            </span>
                            <Play className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.active}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Currently sending scheduled steps
                        </p>
                    </div>

                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Total Enrolled
                            </span>
                            <Users className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.enrolled}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Contacts enrolled across sequences
                        </p>
                    </div>

                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Completed
                            </span>
                            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.completed}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Finished all sequence steps
                        </p>
                    </div>
                </div>

                {/* Search & Status Filters */}
                <div className="polaris-card flex flex-wrap items-center justify-between gap-3 p-3.5">
                    <div className="relative min-w-[220px] flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search sequences by name or description..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-9 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>

                    <div className="flex items-center gap-1.5">
                        {(['all', 'active', 'paused'] as const).map((status) => (
                            <button
                                key={status}
                                type="button"
                                onClick={() => setStatusFilter(status)}
                                className={`rounded-lg px-3 py-1.5 text-[13px] font-medium capitalize transition ${
                                    statusFilter === status
                                        ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                        : 'border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                }`}
                            >
                                {status}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Sequences Table */}
                <div className="polaris-card overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left">
                            <thead>
                                <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]">
                                    <th className="px-4 py-2.5 text-[13px] font-semibold text-[var(--crm-text-muted)]">
                                        Sequence
                                    </th>
                                    <th className="px-4 py-2.5 text-[13px] font-semibold text-[var(--crm-text-muted)]">
                                        Status
                                    </th>
                                    <th className="px-4 py-2.5 text-[13px] font-semibold text-[var(--crm-text-muted)]">
                                        Steps
                                    </th>
                                    <th className="px-4 py-2.5 text-[13px] font-semibold text-[var(--crm-text-muted)]">
                                        Active Enrolled
                                    </th>
                                    <th className="px-4 py-2.5 text-[13px] font-semibold text-[var(--crm-text-muted)]">
                                        Total / Completed
                                    </th>
                                    <th className="px-4 py-2.5 text-right text-[13px] font-semibold text-[var(--crm-text-muted)]">
                                        Actions
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--crm-border)]">
                                {filteredSequences.map((seq) => {
                                    const completionPct =
                                        seq.enrolled_count > 0
                                            ? Math.round((seq.completed_count / seq.enrolled_count) * 100)
                                            : 0;

                                    return (
                                        <tr
                                            key={seq.id}
                                            className="text-[14px] transition hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <td className="px-4 py-3">
                                                <Link
                                                    href={`/sequences/${seq.id}`}
                                                    className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                >
                                                    {seq.name}
                                                </Link>
                                                {seq.description && (
                                                    <p className="mt-0.5 line-clamp-1 text-[13px] text-[var(--crm-text-muted)]">
                                                        {seq.description}
                                                    </p>
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                <Badge
                                                    variant={seq.active ? 'emerald' : 'neutral'}
                                                    dot
                                                    className="text-[12px]"
                                                >
                                                    {seq.active ? 'Active' : 'Paused'}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3 tabular-nums text-[var(--crm-text)]">
                                                {seq.steps_count ?? 0}{' '}
                                                {(seq.steps_count ?? 0) === 1 ? 'step' : 'steps'}
                                            </td>
                                            <td className="px-4 py-3 tabular-nums text-[var(--crm-text)]">
                                                {seq.active_enrollments_count ?? 0}
                                            </td>
                                            <td className="px-4 py-3 tabular-nums text-[var(--crm-text)]">
                                                <span>{seq.enrolled_count}</span>
                                                <span className="text-[var(--crm-text-muted)]">
                                                    {' '}
                                                    / {seq.completed_count} ({completionPct}%)
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <Link
                                                        href={`/sequences/${seq.id}`}
                                                        className="inline-flex items-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        Manage
                                                    </Link>
                                                    {canMutate && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleToggle(seq)}
                                                                title={seq.active ? 'Pause sequence' : 'Activate sequence'}
                                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                            >
                                                                {seq.active ? (
                                                                    <Pause className="h-3.5 w-3.5" />
                                                                ) : (
                                                                    <Play className="h-3.5 w-3.5" />
                                                                )}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openEditModal(seq)}
                                                                title="Edit sequence"
                                                                className="inline-flex items-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5 text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                            >
                                                                <Edit2 className="h-3.5 w-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDelete(seq)}
                                                                title="Delete sequence"
                                                                className="inline-flex items-center rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] p-1.5 text-[#8E1F0B] transition hover:opacity-85"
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

                    {filteredSequences.length === 0 && (
                        <div className="p-10 text-center">
                            <Send className="mx-auto h-8 w-8 text-[var(--crm-text-muted)]" />
                            <p className="mt-2 text-[14px] font-semibold text-[var(--crm-text)]">
                                No email sequences found
                            </p>
                            <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                Create a multi-step drip campaign to follow up with contacts automatically.
                            </p>
                        </div>
                    )}
                </div>
            </div>

            {/* Create / Edit Sequence Modal */}
            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editingSequence ? 'Edit Sequence' : 'Create Email Sequence'}
                subtitle="Configure the sequence name, goal, and activation status"
                maxWidth="lg"
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Sequence Name
                        </label>
                        <input
                            type="text"
                            required
                            value={form.data.name}
                            onChange={(e) => form.setData('name', e.target.value)}
                            placeholder="e.g. Enterprise Outbound Cadence"
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                        {form.errors.name && (
                            <p className="mt-1 text-[12px] text-[#8E1F0B]">{form.errors.name}</p>
                        )}
                    </div>

                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Description
                        </label>
                        <textarea
                            rows={3}
                            value={form.data.description}
                            onChange={(e) => form.setData('description', e.target.value)}
                            placeholder="Describe target persona and campaign objective..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                        {form.errors.description && (
                            <p className="mt-1 text-[12px] text-[#8E1F0B]">{form.errors.description}</p>
                        )}
                    </div>

                    <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-2.5 text-[14px] text-[var(--crm-text)]">
                        <input
                            type="checkbox"
                            checked={form.data.active}
                            onChange={(e) => form.setData('active', e.target.checked)}
                            className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                        />
                        <span>Active (send scheduled steps automatically)</span>
                    </label>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={form.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            {editingSequence ? 'Save Changes' : 'Create Sequence'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
