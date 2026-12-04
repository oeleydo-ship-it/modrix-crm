import React, { useMemo, useRef, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    CheckCircle2,
    Clock,
    Edit2,
    Layers,
    Mail,
    Pause,
    Play,
    Plus,
    Search,
    Send,
    Trash2,
    UserPlus,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import Badge, { type BadgeVariant } from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { PageProps } from '@/types';
import type {
    SequenceEnrollment,
    SequenceEnrollmentStatus,
    SequenceShowProps,
    SequenceStep,
} from '@/types/sequences';

const MERGE_FIELDS = [
    '{{contact.name}}',
    '{{company.name}}',
    '{{deal.title}}',
    '{{user.name}}',
];

const ENROLLMENT_STATUS_META: Record<
    SequenceEnrollmentStatus,
    { label: string; variant: BadgeVariant }
> = {
    active: { label: 'Active', variant: 'emerald' },
    paused: { label: 'Paused', variant: 'amber' },
    completed: { label: 'Completed', variant: 'indigo' },
    bounced: { label: 'Bounced', variant: 'rose' },
};

function formatDateTime(value: string | null): string {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

export default function SequenceShow({
    sequence,
    contacts,
    templates,
}: SequenceShowProps) {
    const { currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const steps = sequence.steps ?? [];
    const enrollments = sequence.enrollments ?? [];

    const [stepModalOpen, setStepModalOpen] = useState(false);
    const [editingStep, setEditingStep] = useState<SequenceStep | null>(null);
    const [enrollModalOpen, setEnrollModalOpen] = useState(false);
    const [contactSearch, setContactSearch] = useState('');
    const [selectedContactIds, setSelectedContactIds] = useState<number[]>([]);
    const [enrollmentFilter, setEnrollmentFilter] = useState<string>('all');
    const [runningDue, setRunningDue] = useState(false);

    const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

    const stepForm = useForm<{
        delay_days: number;
        subject: string;
        body: string;
        template_id: string;
    }>({
        delay_days: 0,
        subject: '',
        body: '',
        template_id: '',
    });

    const enrollForm = useForm<{ contact_ids: number[] }>({
        contact_ids: [],
    });

    const enrolledContactIdSet = useMemo(
        () => new Set(enrollments.map((e) => e.contact_id)),
        [enrollments],
    );

    const filteredEnrollments = useMemo(() => {
        if (enrollmentFilter === 'all') return enrollments;
        return enrollments.filter((e) => e.status === enrollmentFilter);
    }, [enrollments, enrollmentFilter]);

    const filteredAvailableContacts = useMemo(() => {
        const q = contactSearch.trim().toLowerCase();
        return contacts.filter((c) => {
            if (!q) return true;
            return (
                c.name.toLowerCase().includes(q) ||
                (c.email ?? '').toLowerCase().includes(q) ||
                (c.company?.name ?? '').toLowerCase().includes(q)
            );
        });
    }, [contacts, contactSearch]);

    const openAddStepModal = () => {
        setEditingStep(null);
        stepForm.setData({
            delay_days: steps.length === 0 ? 0 : 2,
            subject: '',
            body: '',
            template_id: '',
        });
        stepForm.clearErrors();
        setStepModalOpen(true);
    };

    const openEditStepModal = (step: SequenceStep) => {
        setEditingStep(step);
        stepForm.setData({
            delay_days: step.delay_days,
            subject: step.subject,
            body: step.body,
            template_id: step.template_id ? String(step.template_id) : '',
        });
        stepForm.clearErrors();
        setStepModalOpen(true);
    };

    const handleTemplateSelect = (templateId: string) => {
        stepForm.setData('template_id', templateId);
        if (!templateId) return;
        const tpl = templates.find((t) => String(t.id) === templateId);
        if (tpl) {
            stepForm.setData((prev) => ({
                ...prev,
                template_id: templateId,
                subject: tpl.subject,
                body: tpl.body,
            }));
        }
    };

    const insertMergeField = (token: string) => {
        const el = bodyTextareaRef.current;
        if (!el) {
            stepForm.setData('body', `${stepForm.data.body}${token}`);
            return;
        }
        const start = el.selectionStart ?? stepForm.data.body.length;
        const end = el.selectionEnd ?? stepForm.data.body.length;
        const next =
            stepForm.data.body.slice(0, start) + token + stepForm.data.body.slice(end);
        stepForm.setData('body', next);
        requestAnimationFrame(() => {
            el.focus();
            el.setSelectionRange(start + token.length, start + token.length);
        });
    };

    const handleStepSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const payload = {
            delay_days: Number(stepForm.data.delay_days),
            subject: stepForm.data.subject,
            body: stepForm.data.body,
            template_id: stepForm.data.template_id
                ? Number(stepForm.data.template_id)
                : null,
        };

        if (editingStep) {
            router.put(`/sequence-steps/${editingStep.id}`, payload, {
                preserveScroll: true,
                onSuccess: () => setStepModalOpen(false),
            });
        } else {
            router.post(`/sequences/${sequence.id}/steps`, payload, {
                preserveScroll: true,
                onSuccess: () => setStepModalOpen(false),
            });
        }
    };

    const handleDeleteStep = (step: SequenceStep) => {
        if (!confirm(`Remove step #${step.step_order} ("${step.subject}")?`)) {
            return;
        }
        router.delete(`/sequence-steps/${step.id}`, { preserveScroll: true });
    };

    const handleToggleSequence = () => {
        router.patch(`/sequences/${sequence.id}/toggle`, {}, { preserveScroll: true });
    };

    const handleRunDue = () => {
        if (runningDue) return;
        setRunningDue(true);
        router.post(
            `/sequences/${sequence.id}/run-due`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setRunningDue(false),
            },
        );
    };

    const openEnrollModal = () => {
        setContactSearch('');
        setSelectedContactIds([]);
        enrollForm.clearErrors();
        setEnrollModalOpen(true);
    };

    const toggleContactSelection = (id: number) => {
        setSelectedContactIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
        );
    };

    const handleEnrollSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (selectedContactIds.length === 0) return;

        router.post(
            `/sequences/${sequence.id}/enroll`,
            { contact_ids: selectedContactIds },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setSelectedContactIds([]);
                    setEnrollModalOpen(false);
                },
            },
        );
    };

    const handleEnrollmentStatusToggle = (enrollment: SequenceEnrollment) => {
        const nextStatus = enrollment.status === 'active' ? 'paused' : 'active';
        router.patch(
            `/sequence-enrollments/${enrollment.id}`,
            { status: nextStatus },
            { preserveScroll: true },
        );
    };

    const activeCount = enrollments.filter((e) => e.status === 'active').length;

    return (
        <AppLayout
            title={sequence.name}
            subtitle={sequence.description || 'Multi-step email sequence & enrollment tracker'}
            headerIcon={<Send className="h-5 w-5 text-[var(--crm-text-muted)]" />}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href="/sequences"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        All Sequences
                    </Link>

                    <Badge
                        variant={sequence.active ? 'emerald' : 'neutral'}
                        size="md"
                        dot
                        className="text-[12px]"
                    >
                        {sequence.active ? 'Active' : 'Paused'}
                    </Badge>

                    {canMutate && (
                        <>
                            <button
                                type="button"
                                onClick={handleToggleSequence}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                {sequence.active ? (
                                    <>
                                        <Pause className="h-3.5 w-3.5" />
                                        Pause
                                    </>
                                ) : (
                                    <>
                                        <Play className="h-3.5 w-3.5" />
                                        Activate
                                    </>
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={handleRunDue}
                                disabled={runningDue || !sequence.active}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                            >
                                <Send className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                {runningDue ? 'Sending...' : 'Run Due Now'}
                            </button>

                            <button
                                type="button"
                                onClick={openEnrollModal}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                <UserPlus className="h-3.5 w-3.5" />
                                Enroll Contacts
                            </button>

                            <button
                                type="button"
                                onClick={openAddStepModal}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90"
                            >
                                <Plus className="h-4 w-4" />
                                Add Step
                            </button>
                        </>
                    )}
                </div>
            }
        >
            <div className="space-y-5">
                {/* Metric Strip */}
                <div className="grid grid-cols-2 divide-y divide-[var(--crm-border)] rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Steps
                            </span>
                            <Layers className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {steps.length}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Touchpoints in cadence
                        </p>
                    </div>

                    <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                                Active Enrolled
                            </span>
                            <Clock className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                        </div>
                        <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--crm-text)]">
                            {activeCount}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Currently in progress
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
                            {sequence.enrolled_count}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            All-time contacts enrolled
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
                            {sequence.completed_count}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                            Reached final step
                        </p>
                    </div>
                </div>

                {/* Sequence Steps Timeline */}
                <div className="polaris-card p-5">
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <div>
                            <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                Sequence Steps
                            </h2>
                            <p className="text-[13px] text-[var(--crm-text-muted)]">
                                Emails are personalized with contact, company, and sender merge fields.
                            </p>
                        </div>
                        {canMutate && (
                            <button
                                type="button"
                                onClick={openAddStepModal}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Add Step
                            </button>
                        )}
                    </div>

                    {steps.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] p-8 text-center">
                            <Mail className="mx-auto h-7 w-7 text-[var(--crm-text-muted)]" />
                            <p className="mt-2 text-[14px] font-medium text-[var(--crm-text)]">
                                No steps configured yet
                            </p>
                            <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                Add your first email step to begin sending automated outreach.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {steps.map((step) => (
                                <div
                                    key={step.id}
                                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-4"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div className="flex items-start gap-3">
                                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--crm-primary)] text-[12px] font-semibold text-[var(--crm-primary-fg)]">
                                                {step.step_order}
                                            </div>
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                                        {step.subject}
                                                    </h3>
                                                    <Badge variant="indigo" className="text-[12px]">
                                                        {step.delay_days === 0
                                                            ? 'Day 0 · Immediate'
                                                            : `+${step.delay_days} ${step.delay_days === 1 ? 'day' : 'days'} delay`}
                                                    </Badge>
                                                    {step.template && (
                                                        <Badge variant="neutral" className="text-[12px]">
                                                            Template: {step.template.name}
                                                        </Badge>
                                                    )}
                                                </div>
                                                <pre className="mt-2 whitespace-pre-wrap font-sans text-[14px] leading-relaxed text-[var(--crm-text-muted)]">
                                                    {step.body}
                                                </pre>
                                            </div>
                                        </div>

                                        {canMutate && (
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => openEditStepModal(step)}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <Edit2 className="h-3.5 w-3.5" />
                                                    Edit
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteStep(step)}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-2.5 py-1 text-[13px] font-medium text-[#8E1F0B] hover:opacity-85"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                    Remove
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Enrollments Table */}
                <div className="polaris-card overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] px-5 py-4">
                        <div>
                            <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                                Enrolled Contacts ({enrollments.length})
                            </h2>
                            <p className="text-[13px] text-[var(--crm-text-muted)]">
                                Track contact progression, scheduled sends, and pause or resume individual enrollments.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                            {(['all', 'active', 'paused', 'completed', 'bounced'] as const).map(
                                (status) => (
                                    <button
                                        key={status}
                                        type="button"
                                        onClick={() => setEnrollmentFilter(status)}
                                        className={`rounded-lg px-2.5 py-1 text-[13px] font-medium capitalize transition ${
                                            enrollmentFilter === status
                                                ? 'bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]'
                                                : 'border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                        }`}
                                    >
                                        {status}
                                    </button>
                                ),
                            )}
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left">
                            <thead>
                                <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]">
                                    <th className="px-4 py-2.5 text-[13px] font-semibold text-[var(--crm-text-muted)]">
                                        Contact
                                    </th>
                                    <th className="px-4 py-2.5 text-[13px] font-semibold text-[var(--crm-text-muted)]">
                                        Company
                                    </th>
                                    <th className="px-4 py-2.5 text-[13px] font-semibold text-[var(--crm-text-muted)]">
                                        Progress
                                    </th>
                                    <th className="px-4 py-2.5 text-[13px] font-semibold text-[var(--crm-text-muted)]">
                                        Status
                                    </th>
                                    <th className="px-4 py-2.5 text-[13px] font-semibold text-[var(--crm-text-muted)]">
                                        Next Send
                                    </th>
                                    <th className="px-4 py-2.5 text-[13px] font-semibold text-[var(--crm-text-muted)]">
                                        Last Sent
                                    </th>
                                    {canMutate && (
                                        <th className="px-4 py-2.5 text-right text-[13px] font-semibold text-[var(--crm-text-muted)]">
                                            Action
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--crm-border)]">
                                {filteredEnrollments.map((enrollment) => {
                                    const statusMeta = ENROLLMENT_STATUS_META[enrollment.status] ?? {
                                        label: enrollment.status,
                                        variant: 'neutral' as BadgeVariant,
                                    };
                                    const canToggleEnrollment =
                                        enrollment.status === 'active' ||
                                        enrollment.status === 'paused';

                                    return (
                                        <tr
                                            key={enrollment.id}
                                            className="text-[14px] transition hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <td className="px-4 py-3">
                                                {enrollment.contact ? (
                                                    <div>
                                                        <Link
                                                            href={`/contacts/${enrollment.contact.id}`}
                                                            className="font-semibold text-[var(--crm-text)] hover:text-[var(--crm-accent)]"
                                                        >
                                                            {enrollment.contact.name}
                                                        </Link>
                                                        <div className="text-[13px] text-[var(--crm-text-muted)]">
                                                            {enrollment.contact.email || 'No email'}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <span className="text-[var(--crm-text-muted)]">
                                                        Deleted Contact
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-[var(--crm-text)]">
                                                {enrollment.contact?.company?.name ?? '—'}
                                            </td>
                                            <td className="px-4 py-3 tabular-nums text-[var(--crm-text)]">
                                                Step {enrollment.current_step}
                                                {steps.length > 0 ? ` of ${steps.length}` : ''}
                                            </td>
                                            <td className="px-4 py-3">
                                                <Badge
                                                    variant={statusMeta.variant}
                                                    dot
                                                    className="text-[12px]"
                                                >
                                                    {statusMeta.label}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3 text-[13px] text-[var(--crm-text-muted)]">
                                                {formatDateTime(enrollment.next_send_at)}
                                            </td>
                                            <td className="px-4 py-3 text-[13px] text-[var(--crm-text-muted)]">
                                                {formatDateTime(enrollment.last_sent_at)}
                                            </td>
                                            {canMutate && (
                                                <td className="px-4 py-3 text-right">
                                                    {canToggleEnrollment ? (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleEnrollmentStatusToggle(enrollment)
                                                            }
                                                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                                        >
                                                            {enrollment.status === 'active' ? (
                                                                <>
                                                                    <Pause className="h-3.5 w-3.5" />
                                                                    Pause
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Play className="h-3.5 w-3.5" />
                                                                    Resume
                                                                </>
                                                            )}
                                                        </button>
                                                    ) : (
                                                        <span className="text-[13px] text-[var(--crm-text-muted)]">
                                                            —
                                                        </span>
                                                    )}
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {filteredEnrollments.length === 0 && (
                        <div className="p-8 text-center">
                            <Users className="mx-auto h-7 w-7 text-[var(--crm-text-muted)]" />
                            <p className="mt-2 text-[14px] font-medium text-[var(--crm-text)]">
                                No enrolled contacts match this filter
                            </p>
                            <p className="mt-1 text-[13px] text-[var(--crm-text-muted)]">
                                Click &ldquo;Enroll Contacts&rdquo; to add contacts to this sequence.
                            </p>
                        </div>
                    )}
                </div>
            </div>

            {/* Add / Edit Step Modal */}
            <Modal
                open={stepModalOpen}
                onClose={() => setStepModalOpen(false)}
                title={editingStep ? `Edit Step #${editingStep.step_order}` : 'Add Sequence Step'}
                subtitle="Configure wait delay and personalized email content"
                maxWidth="2xl"
            >
                <form onSubmit={handleStepSubmit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Delay (days after previous step)
                            </label>
                            <input
                                type="number"
                                min={0}
                                max={365}
                                required
                                value={stepForm.data.delay_days}
                                onChange={(e) =>
                                    stepForm.setData('delay_days', Number(e.target.value))
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            />
                        </div>

                        <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                                Load from Email Template (optional)
                            </label>
                            <select
                                value={stepForm.data.template_id}
                                onChange={(e) => handleTemplateSelect(e.target.value)}
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                            >
                                <option value="">Custom message</option>
                                {templates.map((tpl) => (
                                    <option key={tpl.id} value={tpl.id}>
                                        {tpl.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]">
                            Subject Line
                        </label>
                        <input
                            type="text"
                            required
                            value={stepForm.data.subject}
                            onChange={(e) => stepForm.setData('subject', e.target.value)}
                            placeholder="e.g. Quick idea for {{company.name}}"
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>

                    <div>
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                            <label className="text-[13px] font-medium text-[var(--crm-text)]">
                                Email Body
                            </label>
                            <div className="flex flex-wrap items-center gap-1">
                                {MERGE_FIELDS.map((token) => (
                                    <button
                                        key={token}
                                        type="button"
                                        onClick={() => insertMergeField(token)}
                                        className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 font-mono text-[12px] font-medium text-[var(--crm-accent)] transition hover:border-[var(--crm-accent)]"
                                    >
                                        + {token}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <textarea
                            ref={bodyTextareaRef}
                            rows={7}
                            required
                            value={stepForm.data.body}
                            onChange={(e) => stepForm.setData('body', e.target.value)}
                            placeholder="Hi {{contact.name}},..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2.5 text-[14px] leading-relaxed text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setStepModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                        >
                            {editingStep ? 'Save Step' : 'Add Step'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Enroll Contacts Modal */}
            <Modal
                open={enrollModalOpen}
                onClose={() => setEnrollModalOpen(false)}
                title="Enroll Contacts"
                subtitle={`Select workspace contacts to enroll into "${sequence.name}"`}
                maxWidth="xl"
            >
                <form onSubmit={handleEnrollSubmit} className="space-y-4">
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            value={contactSearch}
                            onChange={(e) => setContactSearch(e.target.value)}
                            placeholder="Filter contacts by name, email, or company..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] py-1.5 pl-9 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>

                    <div className="max-h-72 divide-y divide-[var(--crm-border)] overflow-y-auto rounded-lg border border-[var(--crm-border)]">
                        {filteredAvailableContacts.map((contact) => {
                            const alreadyEnrolled = enrolledContactIdSet.has(contact.id);
                            const checked = selectedContactIds.includes(contact.id);

                            return (
                                <label
                                    key={contact.id}
                                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-[14px] ${
                                        alreadyEnrolled
                                            ? 'cursor-not-allowed bg-[var(--crm-surface-muted)] opacity-60'
                                            : 'cursor-pointer hover:bg-[var(--crm-surface-muted)]'
                                    }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <input
                                            type="checkbox"
                                            disabled={alreadyEnrolled}
                                            checked={checked}
                                            onChange={() => toggleContactSelection(contact.id)}
                                            className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                                        />
                                        <div>
                                            <div className="font-medium text-[var(--crm-text)]">
                                                {contact.name}
                                            </div>
                                            <div className="text-[13px] text-[var(--crm-text-muted)]">
                                                {contact.email || 'No email'}
                                                {contact.company?.name
                                                    ? ` · ${contact.company.name}`
                                                    : ''}
                                            </div>
                                        </div>
                                    </div>
                                    {alreadyEnrolled && (
                                        <Badge variant="neutral" className="text-[12px]">
                                            Enrolled
                                        </Badge>
                                    )}
                                </label>
                            );
                        })}

                        {filteredAvailableContacts.length === 0 && (
                            <div className="p-6 text-center text-[13px] text-[var(--crm-text-muted)]">
                                No matching contacts found.
                            </div>
                        )}
                    </div>

                    <div className="flex items-center justify-between pt-2">
                        <span className="text-[13px] text-[var(--crm-text-muted)]">
                            {selectedContactIds.length} selected
                        </span>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setEnrollModalOpen(false)}
                                className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-2 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={selectedContactIds.length === 0}
                                className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                            >
                                Enroll Selected
                            </button>
                        </div>
                    </div>
                </form>
            </Modal>
        </AppLayout>
    );
}
