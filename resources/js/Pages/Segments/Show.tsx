import React, { useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    Clock,
    Download,
    Edit2,
    Filter,
    Send,
    Trash2,
    User,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge, {
    LeadStatusBadge,
    ScoreBadge,
    StageBadge,
    type BadgeVariant,
} from '@/Components/Badge';
import SegmentFormModal, {
    OPERATOR_OPTIONS,
    SEGMENT_FIELD_OPTIONS,
} from '@/Components/SegmentFormModal';
import type { Company, Contact, Deal, PageProps } from '@/types';
import type { SegmentEntityType, SegmentShowProps } from '@/types/segments';

const ENTITY_META: Record<
    SegmentEntityType,
    { label: string; plural: string; variant: BadgeVariant }
> = {
    contact: { label: 'Contact', plural: 'Contacts', variant: 'sky' },
    deal: { label: 'Deal', plural: 'Deals', variant: 'indigo' },
    company: { label: 'Company', plural: 'Companies', variant: 'violet' },
};

const inputClass =
    'h-10 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

function formatEvaluatedAt(value: string | null): string {
    if (!value) return 'Just now';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

function formatCurrency(value: number | string | null | undefined): string {
    const num = Number(value ?? 0);
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(Number.isNaN(num) ? 0 : num);
}

export default function SegmentShow({
    segment,
    records,
    sequences,
    members,
    companies,
}: SegmentShowProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [editOpen, setEditOpen] = useState(false);

    const enrollForm = useForm<{ sequence_id: string }>({
        sequence_id: sequences[0] ? String(sequences[0].id) : '',
    });

    const entityMeta = ENTITY_META[segment.entity_type];
    const rulesList = segment.rules ?? [];

    const handleDelete = () => {
        if (!confirm(`Delete segment "${segment.name}"?`)) {
            return;
        }
        router.delete(`/segments/${segment.id}`);
    };

    const handleEnrollSequence = (e: React.FormEvent) => {
        e.preventDefault();
        if (!enrollForm.data.sequence_id) return;
        enrollForm.post(`/segments/${segment.id}/enroll-sequence`, {
            preserveScroll: true,
        });
    };

    return (
        <AppLayout
            title={segment.name}
            subtitle={segment.description ?? `Dynamic ${entityMeta.label.toLowerCase()} segment`}
            headerIcon={<Filter className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href="/segments"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[14px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back
                    </Link>
                    <a
                        href={`/segments/${segment.id}/export.csv`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[14px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Download className="h-4 w-4" />
                        Export CSV
                    </a>
                    {canMutate && (
                        <>
                            <button
                                type="button"
                                onClick={() => setEditOpen(true)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[14px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                            >
                                <Edit2 className="h-4 w-4" />
                                Edit Rules
                            </button>
                            <button
                                type="button"
                                onClick={handleDelete}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[14px] font-medium text-rose-600 transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Trash2 className="h-4 w-4" />
                                Delete
                            </button>
                        </>
                    )}
                </div>
            }
        >
            <div className="space-y-4 text-[14px]">
                {/* KPI Strip (17px values) */}
                <div className="grid grid-cols-2 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Matched Records
                            </span>
                            <Users className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {segment.cached_count}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Showing up to 100 rows
                        </p>
                    </div>

                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Target Entity
                            </span>
                            <Filter className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[17px] font-semibold text-[var(--crm-text)]">
                            {entityMeta.plural}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            {rulesList.length} rule{rulesList.length === 1 ? '' : 's'} ({segment.match_mode.toUpperCase()})
                        </p>
                    </div>

                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Last Evaluated
                            </span>
                            <Clock className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold text-[var(--crm-text)]">
                            {formatEvaluatedAt(segment.last_evaluated_at)}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Live query snapshot
                        </p>
                    </div>

                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Created By
                            </span>
                            <User className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        </div>
                        <div className="mt-0.5 truncate text-[17px] font-semibold text-[var(--crm-text)]">
                            {segment.creator?.name ?? 'System'}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Workspace author
                        </p>
                    </div>
                </div>

                {/* Active Rules & 1-Click Enroll in Sequence */}
                <div className="flex flex-col gap-3 rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 shadow-[0_1px_0_rgba(0,0,0,0.04)] lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={entityMeta.variant} size="md">
                            {entityMeta.plural}
                        </Badge>
                        <Badge variant="neutral" size="md">
                            Match {segment.match_mode === 'all' ? 'ALL (AND)' : 'ANY (OR)'}
                        </Badge>
                        {rulesList.length === 0 ? (
                            <span className="text-[13px] text-[var(--crm-text-muted)]">
                                No filter rules — matching all {entityMeta.plural.toLowerCase()}
                            </span>
                        ) : (
                            rulesList.map((rule, idx) => {
                                const fieldLabel =
                                    SEGMENT_FIELD_OPTIONS[segment.entity_type]?.find(
                                        (f) => f.value === rule.field,
                                    )?.label ?? rule.field;
                                const opLabel =
                                    OPERATOR_OPTIONS.find((o) => o.value === rule.operator)
                                        ?.label ?? rule.operator;
                                return (
                                    <span
                                        key={idx}
                                        className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1 text-[13px] text-[var(--crm-text)]"
                                    >
                                        <span className="font-medium">{fieldLabel}</span>{' '}
                                        <span className="text-[var(--crm-text-muted)]">
                                            {opLabel}
                                        </span>{' '}
                                        <span className="font-semibold">{rule.value}</span>
                                    </span>
                                );
                            })
                        )}
                    </div>

                    {canMutate && segment.entity_type === 'contact' && (
                        <form
                            onSubmit={handleEnrollSequence}
                            className="flex flex-wrap items-center gap-2"
                        >
                            {sequences.length > 0 ? (
                                <>
                                    <select
                                        aria-label="Select sequence"
                                        value={enrollForm.data.sequence_id}
                                        onChange={(e) =>
                                            enrollForm.setData('sequence_id', e.target.value)
                                        }
                                        className={`${inputClass} min-w-[210px]`}
                                    >
                                        {sequences.map((seq) => (
                                            <option key={seq.id} value={String(seq.id)}>
                                                {seq.name} ({seq.active ? 'Active' : 'Paused'})
                                            </option>
                                        ))}
                                    </select>
                                    <button
                                        type="submit"
                                        disabled={
                                            enrollForm.processing ||
                                            !enrollForm.data.sequence_id ||
                                            segment.cached_count === 0
                                        }
                                        className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[var(--crm-accent)] px-3.5 text-[14px] font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                                    >
                                        <Send className="h-4 w-4" />
                                        {enrollForm.processing
                                            ? 'Enrolling...'
                                            : `Enroll in Sequence (${segment.cached_count})`}
                                    </button>
                                </>
                            ) : (
                                <Link
                                    href="/sequences"
                                    className="text-[13px] font-medium text-[var(--crm-accent)] hover:underline"
                                >
                                    Create a sequence to enroll contacts
                                </Link>
                            )}
                        </form>
                    )}
                </div>

                {/* Matched Records Table */}
                <div className="overflow-hidden rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                    {records.length === 0 ? (
                        <div className="px-6 py-12 text-center text-[14px] text-[var(--crm-text-muted)]">
                            No {entityMeta.plural.toLowerCase()} match these rules right now.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            {segment.entity_type === 'contact' && (
                                <table className="w-full border-collapse text-left text-[14px]">
                                    <thead>
                                        <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                            <th className="px-4 py-2.5">Contact</th>
                                            <th className="px-4 py-2.5">Email</th>
                                            <th className="px-4 py-2.5">Company</th>
                                            <th className="px-4 py-2.5">Owner</th>
                                            <th className="px-4 py-2.5">Status</th>
                                            <th className="px-4 py-2.5 text-right">Lead Score</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {(records as Contact[]).map((contact) => (
                                            <tr
                                                key={contact.id}
                                                className="transition hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="px-4 py-3 font-medium">
                                                    <Link
                                                        href={`/contacts/${contact.id}`}
                                                        className="text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                    >
                                                        {contact.name}
                                                    </Link>
                                                    {contact.role_title && (
                                                        <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                            {contact.role_title}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                    {contact.email ?? '—'}
                                                </td>
                                                <td className="px-4 py-3 text-[var(--crm-text)]">
                                                    {contact.company ? (
                                                        <Link
                                                            href={`/companies/${contact.company.id}`}
                                                            className="hover:text-[var(--crm-accent)]"
                                                        >
                                                            {contact.company.name}
                                                        </Link>
                                                    ) : (
                                                        '—'
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                    {contact.owner?.name ?? 'Unassigned'}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <LeadStatusBadge status={contact.lead_status} />
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <ScoreBadge score={contact.lead_score} />
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}

                            {segment.entity_type === 'deal' && (
                                <table className="w-full border-collapse text-left text-[14px]">
                                    <thead>
                                        <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                            <th className="px-4 py-2.5">Deal Title</th>
                                            <th className="px-4 py-2.5">Company</th>
                                            <th className="px-4 py-2.5">Owner</th>
                                            <th className="px-4 py-2.5">Stage</th>
                                            <th className="px-4 py-2.5 text-right">Value</th>
                                            <th className="px-4 py-2.5 text-right">Probability</th>
                                            <th className="px-4 py-2.5 text-right">AI Win Score</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {(records as Deal[]).map((deal) => (
                                            <tr
                                                key={deal.id}
                                                className="transition hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="px-4 py-3 font-medium text-[var(--crm-text)]">
                                                    {deal.title}
                                                </td>
                                                <td className="px-4 py-3 text-[var(--crm-text)]">
                                                    {deal.company ? (
                                                        <Link
                                                            href={`/companies/${deal.company.id}`}
                                                            className="hover:text-[var(--crm-accent)]"
                                                        >
                                                            {deal.company.name}
                                                        </Link>
                                                    ) : (
                                                        '—'
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                    {deal.owner?.name ?? 'Unassigned'}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <StageBadge stage={deal.stage} />
                                                </td>
                                                <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                    {formatCurrency(deal.value)}
                                                </td>
                                                <td className="px-4 py-3 text-right tabular-nums text-[var(--crm-text-muted)]">
                                                    {deal.probability}%
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <ScoreBadge score={deal.ai_win_score} />
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}

                            {segment.entity_type === 'company' && (
                                <table className="w-full border-collapse text-left text-[14px]">
                                    <thead>
                                        <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[12px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                            <th className="px-4 py-2.5">Company</th>
                                            <th className="px-4 py-2.5">Industry</th>
                                            <th className="px-4 py-2.5">Size</th>
                                            <th className="px-4 py-2.5">Location</th>
                                            <th className="px-4 py-2.5 text-right">ARR</th>
                                            <th className="px-4 py-2.5 text-right">Contacts</th>
                                            <th className="px-4 py-2.5 text-right">Deals</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                        {(records as Company[]).map((company) => (
                                            <tr
                                                key={company.id}
                                                className="transition hover:bg-[var(--crm-surface-muted)]/60"
                                            >
                                                <td className="px-4 py-3 font-medium">
                                                    <Link
                                                        href={`/companies/${company.id}`}
                                                        className="text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                    >
                                                        {company.name}
                                                    </Link>
                                                    {company.domain && (
                                                        <div className="text-[12px] text-[var(--crm-text-muted)]">
                                                            {company.domain}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                    {company.industry ?? '—'}
                                                </td>
                                                <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                    {company.size ?? '—'}
                                                </td>
                                                <td className="px-4 py-3 text-[var(--crm-text-muted)]">
                                                    {company.location ?? '—'}
                                                </td>
                                                <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                    {formatCurrency(company.arr)}
                                                </td>
                                                <td className="px-4 py-3 text-right tabular-nums text-[var(--crm-text-muted)]">
                                                    {company.contacts_count ?? 0}
                                                </td>
                                                <td className="px-4 py-3 text-right tabular-nums text-[var(--crm-text-muted)]">
                                                    {company.deals_count ?? 0}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    )}
                </div>
            </div>

            <SegmentFormModal
                open={editOpen}
                onClose={() => setEditOpen(false)}
                segment={segment}
                members={members}
                companies={companies}
            />
        </AppLayout>
    );
}
