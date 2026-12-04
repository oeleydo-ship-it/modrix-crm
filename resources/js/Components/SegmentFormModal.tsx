import React, { useEffect, useState } from 'react';
import { useForm } from '@inertiajs/react';
import axios from 'axios';
import { Eye, Loader2, Plus, Trash2 } from 'lucide-react';
import Badge from '@/Components/Badge';
import Modal from '@/Components/Modal';
import type { Company, Contact, Deal } from '@/types';
import type {
    Segment,
    SegmentCompanyOption,
    SegmentEntityType,
    SegmentMatchMode,
    SegmentMemberOption,
    SegmentOperator,
    SegmentPreviewResponse,
    SegmentRecord,
    SegmentRule,
} from '@/types/segments';

export interface FieldOption {
    value: string;
    label: string;
    kind: 'string' | 'numeric';
    defaultOperator: SegmentOperator;
    defaultValue: string;
}

export const SEGMENT_FIELD_OPTIONS: Record<SegmentEntityType, FieldOption[]> = {
    contact: [
        { value: 'lead_status', label: 'Lead Status', kind: 'string', defaultOperator: 'equals', defaultValue: 'qualified' },
        { value: 'lead_score', label: 'Lead Score', kind: 'numeric', defaultOperator: 'gte', defaultValue: '75' },
        { value: 'company_id', label: 'Company', kind: 'numeric', defaultOperator: 'equals', defaultValue: '' },
        { value: 'owner_id', label: 'Owner', kind: 'numeric', defaultOperator: 'equals', defaultValue: '' },
        { value: 'name', label: 'Contact Name', kind: 'string', defaultOperator: 'contains', defaultValue: '' },
        { value: 'email', label: 'Email', kind: 'string', defaultOperator: 'contains', defaultValue: '' },
    ],
    deal: [
        { value: 'stage', label: 'Deal Stage', kind: 'string', defaultOperator: 'equals', defaultValue: 'negotiation' },
        { value: 'value', label: 'Deal Value ($)', kind: 'numeric', defaultOperator: 'gte', defaultValue: '50000' },
        { value: 'probability', label: 'Probability (%)', kind: 'numeric', defaultOperator: 'gte', defaultValue: '60' },
        { value: 'ai_win_score', label: 'AI Win Score', kind: 'numeric', defaultOperator: 'gte', defaultValue: '70' },
        { value: 'owner_id', label: 'Owner', kind: 'numeric', defaultOperator: 'equals', defaultValue: '' },
    ],
    company: [
        { value: 'industry', label: 'Industry', kind: 'string', defaultOperator: 'contains', defaultValue: '' },
        { value: 'size', label: 'Company Size', kind: 'string', defaultOperator: 'equals', defaultValue: '500-1000' },
        { value: 'arr', label: 'ARR ($)', kind: 'numeric', defaultOperator: 'gte', defaultValue: '100000' },
        { value: 'location', label: 'Location', kind: 'string', defaultOperator: 'contains', defaultValue: '' },
    ],
};

export const OPERATOR_OPTIONS: Array<{ value: SegmentOperator; label: string }> = [
    { value: 'equals', label: 'Equals' },
    { value: 'not_equals', label: 'Not Equals' },
    { value: 'contains', label: 'Contains' },
    { value: 'gte', label: 'Greater or Equal (>=)' },
    { value: 'lte', label: 'Less or Equal (<=)' },
];

const LEAD_STATUS_VALUES = ['new', 'contacted', 'qualified', 'customer', 'churned'];
const DEAL_STAGE_VALUES = ['lead', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass = 'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

function buildDefaultRule(
    entityType: SegmentEntityType,
    members: SegmentMemberOption[],
    companies: SegmentCompanyOption[],
): SegmentRule {
    const first = SEGMENT_FIELD_OPTIONS[entityType][0];
    let val = first.defaultValue;
    if (first.value === 'owner_id' && members.length > 0) {
        val = String(members[0].id);
    }
    if (first.value === 'company_id' && companies.length > 0) {
        val = String(companies[0].id);
    }
    return {
        field: first.value,
        operator: first.defaultOperator,
        value: val,
    };
}

function renderSampleLabel(entityType: SegmentEntityType, record: SegmentRecord): string {
    if (entityType === 'contact') {
        const c = record as Contact;
        return `${c.name}${c.email ? ` (${c.email})` : ''} · ${c.lead_status} · score ${c.lead_score}`;
    }
    if (entityType === 'deal') {
        const d = record as Deal;
        return `${d.title} · ${d.stage} · $${Number(d.value ?? 0).toLocaleString()}`;
    }
    const co = record as Company;
    return `${co.name}${co.industry ? ` · ${co.industry}` : ''} · ARR $${Number(co.arr ?? 0).toLocaleString()}`;
}

export interface SegmentFormModalProps {
    open: boolean;
    onClose: () => void;
    segment?: Segment | null;
    members: SegmentMemberOption[];
    companies: SegmentCompanyOption[];
}

export default function SegmentFormModal({
    open,
    onClose,
    segment = null,
    members,
    companies,
}: SegmentFormModalProps) {
    const isEditing = Boolean(segment);

    const form = useForm<{
        name: string;
        description: string;
        entity_type: SegmentEntityType;
        match_mode: SegmentMatchMode;
        rules: SegmentRule[];
    }>({
        name: '',
        description: '',
        entity_type: 'contact',
        match_mode: 'all',
        rules: [buildDefaultRule('contact', members, companies)],
    });

    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState<string | null>(null);
    const [previewResult, setPreviewResult] = useState<SegmentPreviewResponse | null>(null);

    useEffect(() => {
        if (!open) return;

        setPreviewResult(null);
        setPreviewError(null);
        form.clearErrors();

        if (segment) {
            form.setData({
                name: segment.name,
                description: segment.description ?? '',
                entity_type: segment.entity_type,
                match_mode: segment.match_mode,
                rules:
                    segment.rules && segment.rules.length > 0
                        ? segment.rules.map((r) => ({
                              field: r.field,
                              operator: r.operator,
                              value: String(r.value ?? ''),
                          }))
                        : [buildDefaultRule(segment.entity_type, members, companies)],
            });
        } else {
            form.setData({
                name: '',
                description: '',
                entity_type: 'contact',
                match_mode: 'all',
                rules: [buildDefaultRule('contact', members, companies)],
            });
        }
    }, [open, segment?.id]);

    const handleEntityTypeChange = (nextType: SegmentEntityType) => {
        setPreviewResult(null);
        setPreviewError(null);
        form.setData((prev) => ({
            ...prev,
            entity_type: nextType,
            rules: [buildDefaultRule(nextType, members, companies)],
        }));
    };

    const handleAddRule = () => {
        setPreviewResult(null);
        const nextRule = buildDefaultRule(form.data.entity_type, members, companies);
        form.setData('rules', [...form.data.rules, nextRule]);
    };

    const handleRemoveRule = (index: number) => {
        setPreviewResult(null);
        form.setData(
            'rules',
            form.data.rules.filter((_, i) => i !== index),
        );
    };

    const handleRuleChange = (index: number, patch: Partial<SegmentRule>) => {
        setPreviewResult(null);
        setPreviewError(null);

        const nextRules = form.data.rules.map((rule, i) => {
            if (i !== index) return rule;

            const updated = { ...rule, ...patch };
            if (patch.field && patch.field !== rule.field) {
                const fieldMeta = SEGMENT_FIELD_OPTIONS[form.data.entity_type].find(
                    (f) => f.value === patch.field,
                );
                if (fieldMeta) {
                    updated.operator = fieldMeta.defaultOperator;
                    if (fieldMeta.value === 'owner_id' && members.length > 0) {
                        updated.value = String(members[0].id);
                    } else if (fieldMeta.value === 'company_id' && companies.length > 0) {
                        updated.value = String(companies[0].id);
                    } else {
                        updated.value = fieldMeta.defaultValue;
                    }
                }
            }
            return updated;
        });

        form.setData('rules', nextRules);
    };

    const handlePreviewCount = async () => {
        setPreviewLoading(true);
        setPreviewError(null);
        try {
            const response = await axios.post<SegmentPreviewResponse>('/segments/preview', {
                entity_type: form.data.entity_type,
                match_mode: form.data.match_mode,
                rules: form.data.rules,
            });
            setPreviewResult(response.data);
        } catch (err: unknown) {
            if (axios.isAxiosError(err) && err.response?.data?.message) {
                setPreviewError(String(err.response.data.message));
            } else {
                setPreviewError('Unable to evaluate preview. Check that every rule has a value.');
            }
            setPreviewResult(null);
        } finally {
            setPreviewLoading(false);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (segment) {
            form.put(`/segments/${segment.id}`, {
                preserveScroll: true,
                onSuccess: () => onClose(),
            });
        } else {
            form.post('/segments', {
                onSuccess: () => onClose(),
            });
        }
    };

    const fieldOptions = SEGMENT_FIELD_OPTIONS[form.data.entity_type];

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={isEditing ? 'Edit Dynamic Segment' : 'New Dynamic Segment'}
            subtitle="Define live filter rules across Contacts, Deals, or Companies"
            maxWidth="2xl"
            footer={
                <div className="flex w-full items-center justify-between gap-3">
                    <button
                        type="button"
                        onClick={handlePreviewCount}
                        disabled={previewLoading}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-2 text-[14px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)] disabled:opacity-50"
                    >
                        {previewLoading ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <Eye className="h-4 w-4 text-[var(--crm-accent)]" />
                        )}
                        Preview Count
                    </button>

                    <div className="flex items-center gap-2.5">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-2 text-[14px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="segment-builder-form"
                            disabled={form.processing}
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-2 text-[14px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                        >
                            {form.processing
                                ? 'Saving...'
                                : isEditing
                                  ? 'Save Changes'
                                  : 'Create Segment'}
                        </button>
                    </div>
                </div>
            }
        >
            <form id="segment-builder-form" onSubmit={handleSubmit} className="space-y-4 text-[14px]">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                        <label className={labelClass}>Segment Name</label>
                        <input
                            type="text"
                            value={form.data.name}
                            onChange={(e) => form.setData('name', e.target.value)}
                            placeholder="e.g. High-Intent Qualified Leads"
                            className={inputClass}
                            required
                        />
                        {form.errors.name && (
                            <p className="mt-1 text-xs text-rose-600">{form.errors.name}</p>
                        )}
                    </div>

                    <div>
                        <label className={labelClass}>Entity Type</label>
                        <select
                            value={form.data.entity_type}
                            onChange={(e) =>
                                handleEntityTypeChange(e.target.value as SegmentEntityType)
                            }
                            className={inputClass}
                        >
                            <option value="contact">Contacts</option>
                            <option value="deal">Deals</option>
                            <option value="company">Companies</option>
                        </select>
                        {form.errors.entity_type && (
                            <p className="mt-1 text-xs text-rose-600">{form.errors.entity_type}</p>
                        )}
                    </div>

                    <div>
                        <label className={labelClass}>Match Logic</label>
                        <select
                            value={form.data.match_mode}
                            onChange={(e) => {
                                setPreviewResult(null);
                                form.setData('match_mode', e.target.value as SegmentMatchMode);
                            }}
                            className={inputClass}
                        >
                            <option value="all">Match ALL rules (AND)</option>
                            <option value="any">Match ANY rule (OR)</option>
                        </select>
                    </div>

                    <div className="sm:col-span-2">
                        <label className={labelClass}>Description (optional)</label>
                        <input
                            type="text"
                            value={form.data.description}
                            onChange={(e) => form.setData('description', e.target.value)}
                            placeholder="Describe the target audience or pipeline slice..."
                            className={inputClass}
                        />
                    </div>
                </div>

                {/* Rule Builder */}
                <div className="rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3.5">
                    <div className="mb-2.5 flex items-center justify-between">
                        <div>
                            <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                Filter Rules
                            </h3>
                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                                Records must satisfy{' '}
                                <span className="font-medium text-[var(--crm-text)]">
                                    {form.data.match_mode === 'all' ? 'all' : 'any'}
                                </span>{' '}
                                of the conditions below
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={handleAddRule}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Add Rule
                        </button>
                    </div>

                    {form.data.rules.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-4 text-center text-[13px] text-[var(--crm-text-muted)]">
                            No rules defined — all {form.data.entity_type} records in your workspace
                            will match.
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {form.data.rules.map((rule, index) => {
                                const fieldMeta =
                                    fieldOptions.find((f) => f.value === rule.field) ??
                                    fieldOptions[0];
                                const useSelectForValue =
                                    rule.operator === 'equals' || rule.operator === 'not_equals';

                                return (
                                    <div
                                        key={index}
                                        className="grid grid-cols-1 gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-2.5 sm:grid-cols-12 sm:items-center"
                                    >
                                        <div className="sm:col-span-4">
                                            <select
                                                aria-label={`Rule ${index + 1} field`}
                                                value={rule.field}
                                                onChange={(e) =>
                                                    handleRuleChange(index, {
                                                        field: e.target.value,
                                                    })
                                                }
                                                className={inputClass}
                                            >
                                                {fieldOptions.map((opt) => (
                                                    <option key={opt.value} value={opt.value}>
                                                        {opt.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className="sm:col-span-3">
                                            <select
                                                aria-label={`Rule ${index + 1} operator`}
                                                value={rule.operator}
                                                onChange={(e) =>
                                                    handleRuleChange(index, {
                                                        operator: e.target.value as SegmentOperator,
                                                    })
                                                }
                                                className={inputClass}
                                            >
                                                {OPERATOR_OPTIONS.map((op) => (
                                                    <option key={op.value} value={op.value}>
                                                        {op.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className="sm:col-span-4">
                                            {useSelectForValue && rule.field === 'lead_status' ? (
                                                <select
                                                    aria-label={`Rule ${index + 1} value`}
                                                    value={rule.value}
                                                    onChange={(e) =>
                                                        handleRuleChange(index, {
                                                            value: e.target.value,
                                                        })
                                                    }
                                                    className={inputClass}
                                                >
                                                    {LEAD_STATUS_VALUES.map((st) => (
                                                        <option key={st} value={st}>
                                                            {st}
                                                        </option>
                                                    ))}
                                                </select>
                                            ) : useSelectForValue && rule.field === 'stage' ? (
                                                <select
                                                    aria-label={`Rule ${index + 1} value`}
                                                    value={rule.value}
                                                    onChange={(e) =>
                                                        handleRuleChange(index, {
                                                            value: e.target.value,
                                                        })
                                                    }
                                                    className={inputClass}
                                                >
                                                    {DEAL_STAGE_VALUES.map((st) => (
                                                        <option key={st} value={st}>
                                                            {st}
                                                        </option>
                                                    ))}
                                                </select>
                                            ) : useSelectForValue && rule.field === 'owner_id' ? (
                                                <select
                                                    aria-label={`Rule ${index + 1} value`}
                                                    value={rule.value}
                                                    onChange={(e) =>
                                                        handleRuleChange(index, {
                                                            value: e.target.value,
                                                        })
                                                    }
                                                    className={inputClass}
                                                >
                                                    <option value="">Select owner...</option>
                                                    {members.map((m) => (
                                                        <option key={m.id} value={String(m.id)}>
                                                            {m.name}
                                                        </option>
                                                    ))}
                                                </select>
                                            ) : useSelectForValue && rule.field === 'company_id' ? (
                                                <select
                                                    aria-label={`Rule ${index + 1} value`}
                                                    value={rule.value}
                                                    onChange={(e) =>
                                                        handleRuleChange(index, {
                                                            value: e.target.value,
                                                        })
                                                    }
                                                    className={inputClass}
                                                >
                                                    <option value="">Select company...</option>
                                                    {companies.map((c) => (
                                                        <option key={c.id} value={String(c.id)}>
                                                            {c.name}
                                                        </option>
                                                    ))}
                                                </select>
                                            ) : (
                                                <input
                                                    aria-label={`Rule ${index + 1} value`}
                                                    type={
                                                        fieldMeta.kind === 'numeric'
                                                            ? 'number'
                                                            : 'text'
                                                    }
                                                    value={rule.value}
                                                    onChange={(e) =>
                                                        handleRuleChange(index, {
                                                            value: e.target.value,
                                                        })
                                                    }
                                                    placeholder="Value..."
                                                    className={inputClass}
                                                    required
                                                />
                                            )}
                                        </div>

                                        <div className="flex justify-end sm:col-span-1">
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveRule(index)}
                                                aria-label={`Remove rule ${index + 1}`}
                                                className="rounded-lg p-2 text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-rose-600"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {(form.errors.rules ||
                        Object.keys(form.errors).some((k) => k.startsWith('rules.'))) && (
                        <p className="mt-2 text-xs text-rose-600">
                            Please verify that all filter rules have valid fields and values.
                        </p>
                    )}
                </div>

                {/* Live Preview Output */}
                {previewError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                        {previewError}
                    </div>
                )}

                {previewResult && (
                    <div className="rounded-[var(--crm-radius)] border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                                Live Preview Results
                            </span>
                            <Badge variant="emerald" size="md">
                                {previewResult.count} matching record
                                {previewResult.count === 1 ? '' : 's'}
                            </Badge>
                        </div>

                        {previewResult.sample.length > 0 ? (
                            <ul className="mt-2.5 divide-y divide-[var(--crm-border)] text-[13px]">
                                {previewResult.sample.map((rec) => (
                                    <li
                                        key={rec.id}
                                        className="py-1.5 text-[var(--crm-text-muted)]"
                                    >
                                        {renderSampleLabel(form.data.entity_type, rec)}
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="mt-2 text-[13px] text-[var(--crm-text-muted)]">
                                No records currently match these rules.
                            </p>
                        )}
                    </div>
                )}
            </form>
        </Modal>
    );
}
