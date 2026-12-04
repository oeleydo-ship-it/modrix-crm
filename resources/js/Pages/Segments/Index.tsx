import React, { useMemo, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Briefcase,
    Building2,
    Download,
    Edit2,
    Filter,
    Layers,
    Plus,
    Search,
    Send,
    Trash2,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge, { type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import SegmentFormModal, {
    OPERATOR_OPTIONS,
    SEGMENT_FIELD_OPTIONS,
} from '@/Components/SegmentFormModal';
import type { PageProps } from '@/types';
import type {
    Segment,
    SegmentEntityType,
    SegmentsIndexProps,
} from '@/types/segments';

const ENTITY_META: Record<
    SegmentEntityType,
    { label: string; plural: string; variant: BadgeVariant }
> = {
    contact: { label: 'Contact', plural: 'Contacts', variant: 'sky' },
    deal: { label: 'Deal', plural: 'Deals', variant: 'indigo' },
    company: { label: 'Company', plural: 'Companies', variant: 'violet' },
};

const inputClass =
    'h-10 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

function formatEvaluatedAt(value: string | null): string {
    if (!value) return 'Never';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

function summarizeRule(
    entityType: SegmentEntityType,
    field: string,
    operator: string,
    value: string,
): string {
    const fieldLabel =
        SEGMENT_FIELD_OPTIONS[entityType]?.find((f) => f.value === field)?.label ?? field;
    const opLabel = OPERATOR_OPTIONS.find((o) => o.value === operator)?.label ?? operator;
    return `${fieldLabel} ${opLabel} ${value}`;
}

export default function SegmentsIndex({
    segments,
    kpis,
    sequences,
    members,
    companies,
}: SegmentsIndexProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [search, setSearch] = useState('');
    const [entityFilter, setEntityFilter] = useState<'all' | SegmentEntityType>('all');
    const [modalOpen, setModalOpen] = useState(false);
    const [editingSegment, setEditingSegment] = useState<Segment | null>(null);

    const [enrollTarget, setEnrollTarget] = useState<Segment | null>(null);
    const enrollForm = useForm<{ sequence_id: string }>({
        sequence_id: sequences[0] ? String(sequences[0].id) : '',
    });

    const filteredSegments = useMemo(() => {
        const q = search.trim().toLowerCase();
        return segments.filter((seg) => {
            if (entityFilter !== 'all' && seg.entity_type !== entityFilter) return false;
            if (!q) return true;
            return (
                seg.name.toLowerCase().includes(q) ||
                (seg.description ?? '').toLowerCase().includes(q) ||
                seg.entity_type.toLowerCase().includes(q)
            );
        });
    }, [segments, search, entityFilter]);

    const openCreateModal = () => {
        setEditingSegment(null);
        setModalOpen(true);
    };

    const openEditModal = (seg: Segment) => {
        setEditingSegment(seg);
        setModalOpen(true);
    };

    const handleDelete = (seg: Segment) => {
        if (!confirm(`Delete segment "${seg.name}"?`)) {
            return;
        }
        router.delete(`/segments/${seg.id}`, { preserveScroll: true });
    };

    const openEnrollModal = (seg: Segment) => {
        setEnrollTarget(seg);
        enrollForm.setData('sequence_id', sequences[0] ? String(sequences[0].id) : '');
        enrollForm.clearErrors();
    };

    const handleEnrollSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!enrollTarget) return;
        enrollForm.post(`/segments/${enrollTarget.id}/enroll-sequence`, {
            preserveScroll: true,
            onSuccess: () => setEnrollTarget(null),
        });
    };

    return (
        <AppLayout
            title="Audience & Pipeline Segments"
            subtitle="Dynamic rule-based slices across contacts, deals, and accounts"
            headerIcon={<Filter className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                canMutate ? (
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-2 text-[14px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                    >
                        <Plus className="h-4 w-4" />
                        New Segment
                    </button>
                ) : null
            }
        >
            <div className="space-y-4 text-[14px]">
                {/* Metric Summary Strip (17px KPIs) */}
                <div className="grid grid-cols-2 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Total Segments
                            </span>
                            <Layers className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.total}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Saved dynamic views
                        </p>
                    </div>

                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Contact Segments
                            </span>
                            <Users className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.contactSegments}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Enrollable outreach lists
                        </p>
                    </div>

                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Deal Segments
                            </span>
                            <Briefcase className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.dealSegments}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Pipeline focus slices
                        </p>
                    </div>

                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Matched Records
                            </span>
                            <Building2 className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {kpis.totalMatchedRecords}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Sum across all segments
                        </p>
                    </div>
                </div>

                {/* Filter & Search Bar */}
                <div className="flex flex-col gap-3 rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5 shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1 sm:max-w-xs">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search segments..."
                            className={`${inputClass} w-full pl-9`}
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                        {(['all', 'contact', 'deal', 'company'] as const).map((type) => {
                            const active = entityFilter === type;
                            const label =
                                type === 'all' ? 'All' : ENTITY_META[type].plural;
                            return (
                                <button
                                    key={type}
                                    type="button"
                                    onClick={() => setEntityFilter(type)}
                                    className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
                                        active
                                            ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                            : 'border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                    }`}
                                >
                                    {label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Segments Table */}
                <div className="overflow-hidden rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                    {filteredSegments.length === 0 ? (
                        <div className="px-6 py-12 text-center">
                            <Filter className="mx-auto h-8 w-8 text-[var(--crm-text-muted)]" />
                            <h3 className="mt-2 text-[15px] font-semibold text-[var(--crm-text)]">
                                No segments found
                            </h3>
                            <p className="mt-1 text-[14px] text-[var(--crm-text-muted)]">
                                Create a dynamic segment to group contacts, deals, or companies with
                                live rules.
                            </p>
                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={openCreateModal}
                                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-2 text-[14px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                                >
                                    <Plus className="h-4 w-4" />
                                    New Segment
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-left text-[14px]">
                                <thead>
                                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                        <th className="px-4 py-2.5">Segment</th>
                                        <th className="px-4 py-2.5">Entity</th>
                                        <th className="px-4 py-2.5">Rules</th>
                                        <th className="px-4 py-2.5 text-right">Matched</th>
                                        <th className="px-4 py-2.5">Evaluated</th>
                                        <th className="px-4 py-2.5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--crm-border)]">
                                    {filteredSegments.map((seg) => {
                                        const entityMeta = ENTITY_META[seg.entity_type];
                                        const rulesList = seg.rules ?? [];

                                        return (
                                            <tr
                                                key={seg.id}
                                                className="transition hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="px-4 py-3 align-top">
                                                    <Link
                                                        href={`/segments/${seg.id}`}
                                                        className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                    >
                                                        {seg.name}
                                                    </Link>
                                                    {seg.description && (
                                                        <p className="mt-0.5 line-clamp-1 text-[13px] text-[var(--crm-text-muted)]">
                                                            {seg.description}
                                                        </p>
                                                    )}
                                                </td>

                                                <td className="px-4 py-3 align-top">
                                                    <Badge variant={entityMeta.variant} size="sm">
                                                        {entityMeta.plural}
                                                    </Badge>
                                                </td>

                                                <td className="px-4 py-3 align-top">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <Badge variant="neutral" size="sm">
                                                            {seg.match_mode === 'all' ? 'ALL' : 'ANY'}
                                                        </Badge>
                                                        {rulesList.slice(0, 2).map((r, idx) => (
                                                            <span
                                                                key={idx}
                                                                className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[12px] text-[var(--crm-text-muted)]"
                                                            >
                                                                {summarizeRule(
                                                                    seg.entity_type,
                                                                    r.field,
                                                                    r.operator,
                                                                    String(r.value),
                                                                )}
                                                            </span>
                                                        ))}
                                                        {rulesList.length > 2 && (
                                                            <span className="text-[12px] text-[var(--crm-text-muted)]">
                                                                +{rulesList.length - 2} more
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>

                                                <td className="px-4 py-3 text-right align-top font-semibold tabular-nums text-[var(--crm-text)]">
                                                    {seg.cached_count}
                                                </td>

                                                <td className="px-4 py-3 align-top text-[13px] text-[var(--crm-text-muted)]">
                                                    {formatEvaluatedAt(seg.last_evaluated_at)}
                                                </td>

                                                <td className="px-4 py-3 text-right align-top">
                                                    <div className="inline-flex items-center justify-end gap-1">
                                                        {canMutate &&
                                                            seg.entity_type === 'contact' &&
                                                            sequences.length > 0 && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        openEnrollModal(seg)
                                                                    }
                                                                    title="Enroll in Sequence"
                                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-1 text-[12px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                                >
                                                                    <Send className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                                                    Enroll
                                                                </button>
                                                            )}

                                                        <a
                                                            href={`/segments/${seg.id}/export.csv`}
                                                            title="Export CSV"
                                                            className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                        >
                                                            <Download className="h-4 w-4" />
                                                        </a>

                                                        {canMutate && (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        openEditModal(seg)
                                                                    }
                                                                    title="Edit Segment"
                                                                    className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                                >
                                                                    <Edit2 className="h-4 w-4" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        handleDelete(seg)
                                                                    }
                                                                    title="Delete Segment"
                                                                    className="rounded-lg p-1.5 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-rose-600"
                                                                >
                                                                    <Trash2 className="h-4 w-4" />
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
            </div>

            <SegmentFormModal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                segment={editingSegment}
                members={members}
                companies={companies}
            />

            <Modal
                open={Boolean(enrollTarget)}
                onClose={() => setEnrollTarget(null)}
                title="Enroll Segment in Sequence"
                subtitle={
                    enrollTarget
                        ? `Enroll all ${enrollTarget.cached_count} contacts matching "${enrollTarget.name}"`
                        : undefined
                }
                maxWidth="md"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setEnrollTarget(null)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-2 text-[14px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="quick-enroll-segment-form"
                            disabled={enrollForm.processing || !enrollForm.data.sequence_id}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[14px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                        >
                            <Send className="h-4 w-4" />
                            {enrollForm.processing ? 'Enrolling...' : 'Enroll Contacts'}
                        </button>
                    </>
                }
            >
                <form
                    id="quick-enroll-segment-form"
                    onSubmit={handleEnrollSubmit}
                    className="space-y-3 text-[14px]"
                >
                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Target Email Sequence
                        </label>
                        <select
                            value={enrollForm.data.sequence_id}
                            onChange={(e) => enrollForm.setData('sequence_id', e.target.value)}
                            className={`${inputClass} w-full`}
                            required
                        >
                            {sequences.map((seq) => (
                                <option key={seq.id} value={String(seq.id)}>
                                    {seq.name} ({seq.active ? 'Active' : 'Paused'})
                                </option>
                            ))}
                        </select>
                        {enrollForm.errors.sequence_id && (
                            <p className="mt-1 text-xs text-rose-600">
                                {enrollForm.errors.sequence_id}
                            </p>
                        )}
                    </div>
                    <p className="text-[13px] text-[var(--crm-text-muted)]">
                        Contacts already enrolled in this sequence will be skipped automatically.
                    </p>
                </form>
            </Modal>
        </AppLayout>
    );
}
