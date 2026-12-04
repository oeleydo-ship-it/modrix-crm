import React, { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft,
    Check,
    CheckCircle2,
    Copy,
    Download,
    ExternalLink,
    FileSignature,
    Loader2,
    Printer,
    RefreshCw,
    Save,
    Send,
    Sparkles,
    Trash2,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge } from '@/Components/Badge';
import ContractRichTextEditor from '@/Components/Contracts/ContractRichTextEditor';
import Modal from '@/Components/Modal';
import CustomFieldsCard from '@/Components/CustomFieldsCard';
import {
    CONTRACT_STATUS_META,
    formatContractDate,
    formatContractMoney,
} from '@/Pages/Contracts/Index';
import type { Company, Contact, Deal, PageProps, User } from '@/types';
import type {
    Contract,
    ContractAiDraftResponse,
    ContractStatus,
    ContractTemplate,
} from '@/types/extras';

interface ContractShowProps {
    contract: Contract;
    publicSignUrl: string | null;
    companies: Array<Pick<Company, 'id' | 'name'>>;
    contacts: Array<Pick<Contact, 'id' | 'company_id' | 'name' | 'email'>>;
    deals: Array<Pick<Deal, 'id' | 'company_id' | 'contact_id' | 'title' | 'value'>>;
    members: Array<Pick<User, 'id' | 'name' | 'email' | 'avatar_color' | 'title'>>;
    templates?: ContractTemplate[];
    orgName?: string;
}

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass = 'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

export default function ContractShow({
    contract,
    publicSignUrl,
    companies = [],
    contacts = [],
    deals = [],
    members = [],
    templates = [],
    orgName = 'ModrixCRM',
}: ContractShowProps) {
    const { currentRole, aiQuota: sharedAiQuota } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [title, setTitle] = useState(contract.title);
    const [status, setStatus] = useState<ContractStatus>(contract.status);
    const [companyId, setCompanyId] = useState(
        contract.company_id ? String(contract.company_id) : '',
    );
    const [contactId, setContactId] = useState(
        contract.contact_id ? String(contract.contact_id) : '',
    );
    const [dealId, setDealId] = useState(
        contract.deal_id ? String(contract.deal_id) : '',
    );
    const [ownerId, setOwnerId] = useState(
        contract.owner_id ? String(contract.owner_id) : '',
    );
    const [value, setValue] = useState(String(contract.value ?? 0));
    const [startDate, setStartDate] = useState(
        contract.start_date ? contract.start_date.slice(0, 10) : '',
    );
    const [endDate, setEndDate] = useState(
        contract.end_date ? contract.end_date.slice(0, 10) : '',
    );
    const [autoRenew, setAutoRenew] = useState(Boolean(contract.auto_renew));
    const [terms, setTerms] = useState(contract.terms);

    const selectedCompanyName = useMemo(
        () =>
            companies.find((c) => String(c.id) === companyId)?.name ??
            contract.company?.name,
        [companies, companyId, contract.company?.name],
    );
    const selectedContactName = useMemo(
        () =>
            contacts.find((c) => String(c.id) === contactId)?.name ??
            contract.contact?.name,
        [contacts, contactId, contract.contact?.name],
    );

    const [saving, setSaving] = useState(false);
    const [sending, setSending] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [copied, setCopied] = useState(false);

    // AI Draft modal/state
    const [aiOpen, setAiOpen] = useState(false);
    const [aiInstructions, setAiInstructions] = useState('');
    const [aiContractType, setAiContractType] = useState('auto');
    const [aiDrafting, setAiDrafting] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);
    const [aiQuota, setAiQuota] = useState(sharedAiQuota);

    const statusMeta =
        CONTRACT_STATUS_META[contract.status] ?? CONTRACT_STATUS_META.draft;

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        router.put(
            `/contracts/${contract.id}`,
            {
                title,
                status,
                company_id: companyId ? Number(companyId) : null,
                contact_id: contactId ? Number(contactId) : null,
                deal_id: dealId ? Number(dealId) : null,
                owner_id: ownerId ? Number(ownerId) : null,
                value: Number(value || 0),
                start_date: startDate || null,
                end_date: endDate || null,
                auto_renew: autoRenew,
                terms,
            },
            {
                preserveScroll: true,
                onFinish: () => setSaving(false),
            },
        );
    };

    const handleSendForSignature = () => {
        setSending(true);
        router.post(
            `/contracts/${contract.id}/send`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setSending(false),
            },
        );
    };

    const handleCopyLink = async () => {
        if (!publicSignUrl) return;
        try {
            await navigator.clipboard.writeText(publicSignUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // Fallback ignored if clipboard blocked
        }
    };

    const handleAiDraft = async (e: React.FormEvent) => {
        e.preventDefault();
        setAiDrafting(true);
        setAiError(null);
        try {
            const res = await axios.post<ContractAiDraftResponse>(
                `/contracts/${contract.id}/ai-draft`,
                {
                    instructions: aiInstructions || null,
                    contract_type: aiContractType,
                },
            );
            setTerms(res.data.terms);
            if (res.data.aiQuota) {
                setAiQuota(res.data.aiQuota);
            }
            setAiOpen(false);
        } catch (err) {
            if (axios.isAxiosError(err)) {
                setAiError(
                    err.response?.data?.message ||
                        'Unable to draft contract terms.',
                );
            } else {
                setAiError('Unable to draft contract terms.');
            }
        } finally {
            setAiDrafting(false);
        }
    };

    return (
        <AppLayout
            title={`${contract.number} — ${contract.title}`}
            subtitle="Edit contract clauses, generate AI MSA terms, or track e-signature status."
            headerIcon={<FileSignature className="h-5 w-5" />}
            copilotContext={
                contract.deal_id && contract.deal
                    ? {
                          type: 'deal',
                          id: contract.deal_id,
                          label: contract.deal.title,
                      }
                    : null
            }
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href="/contracts"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back
                    </Link>
                    <a
                        href={`/contracts/${contract.id}/pdf`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Download className="h-4 w-4 text-[var(--crm-accent)]" />
                        Download PDF
                    </a>
                    <Link
                        href={`/contracts/${contract.id}/print`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Printer className="h-4 w-4 text-[var(--crm-text-muted)]" />
                        Print View
                    </Link>
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => {
                                setAiError(null);
                                setAiOpen(true);
                            }}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Sparkles className="h-4 w-4 text-[var(--crm-accent)]" />
                            AI Draft Terms
                        </button>
                    )}
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() =>
                                router.post(`/contracts/${contract.id}/duplicate`)
                            }
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Copy className="h-4 w-4 text-[var(--crm-text-muted)]" />
                            Duplicate
                        </button>
                    )}
                    {canMutate &&
                        (contract.status === 'signed' ||
                            contract.status === 'expired') && (
                            <button
                                type="button"
                                onClick={() =>
                                    router.post(`/contracts/${contract.id}/renew`)
                                }
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-medium text-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                <RefreshCw className="h-4 w-4" />
                                Renew Term
                            </button>
                        )}
                    {canMutate &&
                        contract.status !== 'signed' &&
                        contract.status !== 'cancelled' && (
                            <button
                                type="button"
                                disabled={sending}
                                onClick={handleSendForSignature}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-accent)] px-3.5 text-[13px] font-medium text-white transition hover:opacity-90 disabled:opacity-60"
                            >
                                <Send className="h-4 w-4" />
                                {sending
                                    ? 'Sending...'
                                    : contract.status === 'sent'
                                      ? 'Resend E-Sign'
                                      : 'Send for Signature'}
                            </button>
                        )}
                    {canMutate && (
                        <button
                            type="button"
                            onClick={() => setDeleteOpen(true)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-medium text-[#8E1F0B] hover:bg-[var(--crm-surface-muted)]"
                        >
                            <Trash2 className="h-4 w-4" />
                            Delete
                        </button>
                    )}
                </div>
            }
        >
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                {/* Main Contract Form */}
                <form
                    onSubmit={handleSave}
                    className="polaris-card space-y-5 p-5 lg:col-span-2"
                >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-4">
                        <div className="flex items-center gap-2.5">
                            <span className="text-[15px] font-semibold text-[var(--crm-text)]">
                                {contract.number}
                            </span>
                            <Badge variant={statusMeta.variant} size="md" dot>
                                {statusMeta.label}
                            </Badge>
                        </div>
                        <div className="text-[17px] font-semibold text-[var(--crm-text)]">
                            {formatContractMoney(value)}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                            <label htmlFor="show-title" className={labelClass}>
                                Contract Title
                            </label>
                            <input
                                id="show-title"
                                type="text"
                                required
                                disabled={!canMutate}
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label htmlFor="show-status" className={labelClass}>
                                Status
                            </label>
                            <select
                                id="show-status"
                                disabled={!canMutate}
                                value={status}
                                onChange={(e) =>
                                    setStatus(e.target.value as ContractStatus)
                                }
                                className={inputClass}
                            >
                                <option value="draft">Draft</option>
                                <option value="sent">Sent</option>
                                <option value="signed">Signed</option>
                                <option value="expired">Expired</option>
                                <option value="cancelled">Cancelled</option>
                            </select>
                        </div>

                        <div>
                            <label htmlFor="show-value" className={labelClass}>
                                Value (USD)
                            </label>
                            <input
                                id="show-value"
                                type="number"
                                min="0"
                                step="0.01"
                                disabled={!canMutate}
                                value={value}
                                onChange={(e) => setValue(e.target.value)}
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label htmlFor="show-company" className={labelClass}>
                                Company
                            </label>
                            <select
                                id="show-company"
                                disabled={!canMutate}
                                value={companyId}
                                onChange={(e) => setCompanyId(e.target.value)}
                                className={inputClass}
                            >
                                <option value="">None</option>
                                {companies.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label htmlFor="show-contact" className={labelClass}>
                                Contact
                            </label>
                            <select
                                id="show-contact"
                                disabled={!canMutate}
                                value={contactId}
                                onChange={(e) => setContactId(e.target.value)}
                                className={inputClass}
                            >
                                <option value="">None</option>
                                {contacts.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label htmlFor="show-deal" className={labelClass}>
                                Linked Deal
                            </label>
                            <select
                                id="show-deal"
                                disabled={!canMutate}
                                value={dealId}
                                onChange={(e) => setDealId(e.target.value)}
                                className={inputClass}
                            >
                                <option value="">None</option>
                                {deals.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.title}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label htmlFor="show-owner" className={labelClass}>
                                Owner
                            </label>
                            <select
                                id="show-owner"
                                disabled={!canMutate}
                                value={ownerId}
                                onChange={(e) => setOwnerId(e.target.value)}
                                className={inputClass}
                            >
                                <option value="">Unassigned</option>
                                {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label htmlFor="show-start" className={labelClass}>
                                Start Date
                            </label>
                            <input
                                id="show-start"
                                type="date"
                                disabled={!canMutate}
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label htmlFor="show-end" className={labelClass}>
                                End Date
                            </label>
                            <input
                                id="show-end"
                                type="date"
                                disabled={!canMutate}
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className={inputClass}
                            />
                        </div>
                    </div>

                    <div>
                        <label className="inline-flex cursor-pointer items-center gap-2 text-[14px] text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                disabled={!canMutate}
                                checked={autoRenew}
                                onChange={(e) => setAutoRenew(e.target.checked)}
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                            />
                            Auto-renew agreement at term end
                        </label>
                    </div>

                    <div>
                        <div className="mb-1.5 flex items-center justify-between">
                            <label htmlFor="show-terms" className={labelClass}>
                                Agreement Terms &amp; Clauses (Rich Text + Templates)
                            </label>
                        </div>
                        <ContractRichTextEditor
                            value={terms}
                            onChange={setTerms}
                            disabled={!canMutate}
                            templates={templates}
                            mergeContext={{
                                orgName,
                                companyName: selectedCompanyName,
                                contactName: selectedContactName,
                                contractNumber: contract.number,
                                contractTitle: title,
                                contractValue: formatContractMoney(value),
                                startDate,
                                endDate,
                            }}
                            onOpenAiDraft={
                                canMutate
                                    ? () => {
                                          setAiError(null);
                                          setAiOpen(true);
                                      }
                                    : undefined
                            }
                            minHeightClass="min-h-[360px]"
                        />
                    </div>

                    {canMutate && (
                        <div className="flex justify-end border-t border-[var(--crm-border)] pt-4">
                            <button
                                type="submit"
                                disabled={saving}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-medium text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-60"
                            >
                                <Save className="h-4 w-4" />
                                {saving ? 'Saving...' : 'Save Changes'}
                            </button>
                        </div>
                    )}
                </form>

                {/* Right Sidebar: E-Signature & Audit Metadata */}
                <div className="space-y-4">
                    <div className="polaris-card p-5">
                        <h3 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                            E-Signature Status
                        </h3>

                        {contract.status === 'signed' ? (
                            <div className="mt-3 rounded-lg border border-[#A7F3C9] bg-[#CDFEE1]/60 p-3.5 text-[#0C5132]">
                                <div className="flex items-center gap-2 text-[14px] font-semibold">
                                    <CheckCircle2 className="h-4 w-4" />
                                    Executed Electronically
                                </div>
                                <dl className="mt-2.5 space-y-1 text-[13px]">
                                    <div className="flex justify-between gap-2">
                                        <dt className="opacity-80">Signed By</dt>
                                        <dd className="font-medium">
                                            {contract.signed_by_name ?? '—'}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <dt className="opacity-80">Signed At</dt>
                                        <dd className="font-medium">
                                            {formatContractDate(contract.signed_at)}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <dt className="opacity-80">IP Address</dt>
                                        <dd className="font-mono text-[12px]">
                                            {contract.signed_ip ?? '—'}
                                        </dd>
                                    </div>
                                </dl>
                            </div>
                        ) : (
                            <p className="mt-2 text-[14px] text-[var(--crm-text-muted)]">
                                {contract.status === 'sent'
                                    ? `Sent on ${formatContractDate(contract.sent_at)}. Share the public signing link below with the customer.`
                                    : 'Click "Send for Signature" to generate a secure public e-signature link.'}
                            </p>
                        )}

                        {publicSignUrl && (
                            <div className="mt-4 space-y-2">
                                <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                                    Public E-Sign Link
                                </label>
                                <div className="flex items-center gap-1.5">
                                    <input
                                        type="text"
                                        readOnly
                                        value={publicSignUrl}
                                        className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] px-2.5 text-[13px] text-[var(--crm-text)]"
                                    />
                                    <button
                                        type="button"
                                        onClick={handleCopyLink}
                                        aria-label="Copy signing link"
                                        className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        {copied ? (
                                            <Check className="h-4 w-4 text-[var(--crm-accent)]" />
                                        ) : (
                                            <Copy className="h-4 w-4" />
                                        )}
                                    </button>
                                </div>
                                <a
                                    href={publicSignUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--crm-accent)] hover:underline"
                                >
                                    <ExternalLink className="h-3.5 w-3.5" />
                                    Open Signing Page
                                </a>
                            </div>
                        )}
                    </div>

                    <div className="polaris-card p-5">
                        <h3 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                            Summary
                        </h3>
                        <dl className="mt-3 space-y-2.5 text-[14px]">
                            <div className="flex justify-between gap-2">
                                <dt className="text-[var(--crm-text-muted)]">Company</dt>
                                <dd className="font-medium text-[var(--crm-text)]">
                                    {contract.company?.name ?? '—'}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-[var(--crm-text-muted)]">Contact</dt>
                                <dd className="font-medium text-[var(--crm-text)]">
                                    {contract.contact?.name ?? '—'}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-[var(--crm-text-muted)]">Deal</dt>
                                <dd className="font-medium text-[var(--crm-text)]">
                                    {contract.deal?.title ?? '—'}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-[var(--crm-text-muted)]">AI Credits</dt>
                                <dd className="font-medium text-[var(--crm-text)]">
                                    {aiQuota.remaining} remaining
                                </dd>
                            </div>
                        </dl>
                    </div>

                    <CustomFieldsCard
                        entityType="contract"
                        entityId={contract.id}
                        canEdit={canMutate}
                    />
                </div>
            </div>

            {/* AI Draft Terms Modal */}
            <Modal
                open={aiOpen}
                onClose={() => setAiOpen(false)}
                title="AI Draft MSA / Contract Terms"
                subtitle="Uses 1 AI credit to generate structured commercial terms for this contract."
                maxWidth="md"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setAiOpen(false)}
                            className="h-9 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="ai-draft-form"
                            disabled={aiDrafting}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-medium text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-60"
                        >
                            {aiDrafting ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Sparkles className="h-4 w-4" />
                            )}
                            {aiDrafting ? 'Drafting...' : 'Generate Terms'}
                        </button>
                    </>
                }
            >
                <form
                    id="ai-draft-form"
                    onSubmit={handleAiDraft}
                    className="space-y-4"
                >
                    {aiError && (
                        <div className="rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-3 py-2 text-[13px] text-[#8E1F0B]">
                            {aiError}
                        </div>
                    )}
                    <div>
                        <label className={labelClass}>Agreement Type</label>
                        <select
                            value={aiContractType}
                            onChange={(e) => setAiContractType(e.target.value)}
                            className={inputClass}
                        >
                            <option value="auto">Auto-detect from prompt / title</option>
                            <option value="msa">Master Services Agreement (MSA)</option>
                            <option value="sow">Statement of Work (SOW)</option>
                            <option value="nda">Mutual NDA</option>
                            <option value="sla">SaaS Subscription &amp; SLA</option>
                            <option value="dpa">Data Processing Addendum (DPA)</option>
                            <option value="retainer">Monthly Advisory Retainer</option>
                        </select>
                    </div>
                    <div>
                        <div className="mb-1.5 text-[12px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                            Quick Prompt Presets
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {[
                                {
                                    label: '99.95% SLA + SOC 2 + Net-30',
                                    prompt: 'Include 99.95% uptime SLA with service credits, SOC 2 security controls, and Net-30 payment terms.',
                                    type: 'msa',
                                },
                                {
                                    label: '3-Phase Implementation SOW',
                                    prompt: 'Structure as a 3-phase Statement of Work (Discovery, Implementation, UAT & Go-Live) with 40/30/30 milestone billing.',
                                    type: 'sow',
                                },
                                {
                                    label: 'Mutual NDA & 3-Year Survival',
                                    prompt: 'Draft as a bilateral Mutual Non-Disclosure Agreement with 3-year survival and strict confidentiality safeguards.',
                                    type: 'nda',
                                },
                                {
                                    label: 'GDPR & HIPAA Data Processing',
                                    prompt: 'Include GDPR, CCPA, and HIPAA data protection obligations, AES-256 encryption, and 48-hour breach notification.',
                                    type: 'dpa',
                                },
                            ].map((preset) => (
                                <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() => {
                                        setAiInstructions(preset.prompt);
                                        setAiContractType(preset.type);
                                    }}
                                    className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/60 px-2.5 py-1 text-[11px] font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-accent)] hover:text-[var(--crm-accent)]"
                                >
                                    + {preset.label}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div>
                        <label htmlFor="ai-instructions" className={labelClass}>
                            Prompt / Special Clauses or Instructions
                        </label>
                        <textarea
                            id="ai-instructions"
                            rows={4}
                            value={aiInstructions}
                            onChange={(e) => setAiInstructions(e.target.value)}
                            placeholder="e.g., Include 99.95% uptime SLA, HIPAA BAA reference, and Net-45 payment terms."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                </form>
            </Modal>

            {/* Delete Modal */}
            <Modal
                open={deleteOpen}
                onClose={() => setDeleteOpen(false)}
                title="Delete Contract"
                subtitle={`Permanently delete ${contract.number}?`}
                maxWidth="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setDeleteOpen(false)}
                            className="h-9 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={() => router.delete(`/contracts/${contract.id}`)}
                            className="h-9 rounded-lg bg-[#8E1F0B] px-4 text-[13px] font-medium text-white hover:opacity-90"
                        >
                            Delete
                        </button>
                    </>
                }
            >
                <p className="text-[14px] text-[var(--crm-text-muted)]">
                    This will remove the contract and revoke its public signing URL.
                </p>
            </Modal>
        </AppLayout>
    );
}
