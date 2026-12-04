import React, { useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft,
    Briefcase,
    Building2,
    Calendar,
    Edit2,
    ExternalLink,
    FolderPlus,
    Globe,
    KeyRound,
    Mail,
    MessageSquare,
    Phone,
    Plus,
    Send,
    Sparkles,
    Tag,
    Trash2,
    Users,
    X,
} from 'lucide-react';
import AppLayout, { openAiCopilot } from '@/Layouts/AppLayout';
import Badge, {
    LeadStatusBadge,
    ScoreBadge,
    StageBadge,
} from '@/Components/Badge';
import Modal from '@/Components/Modal';
import CustomFieldsCard from '@/Components/CustomFieldsCard';
import {
    AssignContactGroupModal,
    SendMarketingEmailModal,
    type EmailTemplateOption,
} from '@/Components/EmailMarketing/BulkMarketingModals';
import type { ContactListRecord } from '@/types/emailMarketing';
import type {
    ActivityType,
    Company,
    Contact,
    LeadStatus,
    PageProps,
    User,
} from '@/types';
import type { ClientPortal } from '@/types/portals';
import type { EmailTemplate } from '@/types/reports';

interface ContactShowProps {
    contact: Contact;
    companies?: Company[];
    members?: User[];
    clientPortal?: ClientPortal | null;
    contactLists?: ContactListRecord[];
    emailTemplates?: EmailTemplateOption[];
}

const activityIcons: Record<ActivityType, React.ElementType> = {
    call: Phone,
    email: Mail,
    meeting: Users,
    note: MessageSquare,
};

const formatCurrency = (value: number | string | null | undefined) => {
    const num = Number(value ?? 0);
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(Number.isNaN(num) ? 0 : num);
};

const formatDateTime = (str: string | null | undefined) => {
    if (!str) return '—';
    const d = new Date(str);
    if (Number.isNaN(d.getTime())) return str;
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
};

const inputClass =
    'h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]';

const labelClass =
    'mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]';

export default function ContactShow({
    contact,
    companies = [],
    members = [],
    clientPortal = null,
    contactLists = [],
    emailTemplates = [],
}: ContactShowProps) {
    const { auth, currentRole } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';

    const [editOpen, setEditOpen] = useState(false);
    const [marketingEmailOpen, setMarketingEmailOpen] = useState(false);
    const [groupAssignOpen, setGroupAssignOpen] = useState(false);
    const [portalModalOpen, setPortalModalOpen] = useState(false);
    const [portalEmail, setPortalEmail] = useState(contact.email ?? '');
    const [portalEnabled, setPortalEnabled] = useState(
        Boolean(contact.portal_enabled ?? true),
    );
    const [portalPassword, setPortalPassword] = useState('');
    const [requirePasswordOnPortal, setRequirePasswordOnPortal] = useState(
        Boolean(clientPortal?.require_password ?? true),
    );
    const [portalSaving, setPortalSaving] = useState(false);
    const [portalError, setPortalError] = useState<string | null>(null);
    const [sendEmailOpen, setSendEmailOpen] = useState(false);
    const [templates, setTemplates] = useState<EmailTemplate[]>([]);
    const [templatesLoaded, setTemplatesLoaded] = useState(false);
    const [emailSending, setEmailSending] = useState(false);
    const [emailError, setEmailError] = useState<string | null>(null);
    const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
    const [selectedDealId, setSelectedDealId] = useState<string>(
        contact.deals?.[0]?.id ? String(contact.deals[0].id) : '',
    );
    const [emailSubject, setEmailSubject] = useState('');
    const [emailBody, setEmailBody] = useState('');

    const activityForm = useForm({
        contact_id: contact.id,
        type: 'note' as ActivityType,
        subject: '',
        body: '',
    });

    const editForm = useForm({
        name: contact.name ?? '',
        email: contact.email ?? '',
        phone: contact.phone ?? '',
        role_title: contact.role_title ?? '',
        company_id: contact.company_id ? String(contact.company_id) : '',
        owner_id: contact.owner_id ? String(contact.owner_id) : '',
        lead_status: contact.lead_status ?? 'new',
        lead_score: String(contact.lead_score ?? 50),
        tags_text: (contact.tags ?? []).join(', '),
        notes: contact.notes ?? '',
    });

    const handleLogActivity = (e: React.FormEvent) => {
        e.preventDefault();
        activityForm.post('/activities', {
            preserveScroll: true,
            onSuccess: () => {
                activityForm.reset('subject', 'body');
            },
        });
    };

    const handleDeleteActivity = (id: number) => {
        router.delete(`/activities/${id}`, { preserveScroll: true });
    };

    const handleSavePortalAccess = (e: React.FormEvent) => {
        e.preventDefault();
        setPortalSaving(true);
        setPortalError(null);
        router.post(
            `/contacts/${contact.id}/portal-access`,
            {
                email: portalEmail || contact.email || null,
                portal_enabled: portalEnabled,
                portal_password: portalPassword.trim() || null,
                require_password: requirePasswordOnPortal,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setPortalPassword('');
                    setPortalModalOpen(false);
                },
                onError: (errs) => {
                    setPortalError(
                        errs.portal_password ||
                            errs.email ||
                            'Unable to save Client Portal credentials.',
                    );
                },
                onFinish: () => setPortalSaving(false),
            },
        );
    };

    const handleUpdateContact = (e: React.FormEvent) => {
        e.preventDefault();
        const tags = editForm.data.tags_text
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);

        router.put(
            `/contacts/${contact.id}`,
            {
                name: editForm.data.name,
                email: editForm.data.email || null,
                phone: editForm.data.phone || null,
                role_title: editForm.data.role_title || null,
                company_id: editForm.data.company_id
                    ? Number(editForm.data.company_id)
                    : null,
                owner_id: editForm.data.owner_id
                    ? Number(editForm.data.owner_id)
                    : null,
                lead_status: editForm.data.lead_status,
                lead_score: Number(editForm.data.lead_score || 0),
                tags,
                notes: editForm.data.notes || null,
            },
            {
                onSuccess: () => setEditOpen(false),
            },
        );
    };

    const activities = contact.activities ?? [];
    const deals = contact.deals ?? [];
    const score = Math.max(0, Math.min(100, contact.lead_score ?? 0));

    const openSendEmailModal = async () => {
        setEmailError(null);
        setSendEmailOpen(true);
        if (!templatesLoaded) {
            try {
                const res = await axios.get<{ templates: EmailTemplate[] }>(
                    '/email-templates',
                );
                setTemplates(res.data.templates ?? []);
                setTemplatesLoaded(true);
            } catch {
                // Keep manual compose available even if template list fails
            }
        }
    };

    const handleTemplateSelect = (templateId: string) => {
        setSelectedTemplateId(templateId);
        const tpl = templates.find((t) => String(t.id) === templateId);
        if (tpl) {
            setEmailSubject(tpl.subject);
            setEmailBody(tpl.body);
        }
    };

    const renderEmailPreview = (text: string) => {
        const activeDeal = deals.find((d) => String(d.id) === selectedDealId);
        return text
            .replace(/\{\{\s*contact\.name\s*\}\}/gi, contact.name ?? '')
            .replace(
                /\{\{\s*company\.name\s*\}\}/gi,
                contact.company?.name ?? '',
            )
            .replace(/\{\{\s*deal\.title\s*\}\}/gi, activeDeal?.title ?? '')
            .replace(/\{\{\s*user\.name\s*\}\}/gi, auth?.user?.name ?? '');
    };

    const handleSendEmail = (e: React.FormEvent) => {
        e.preventDefault();
        setEmailSending(true);
        setEmailError(null);

        router.post(
            `/contacts/${contact.id}/send-email`,
            {
                template_id: selectedTemplateId
                    ? Number(selectedTemplateId)
                    : null,
                deal_id: selectedDealId ? Number(selectedDealId) : null,
                subject: emailSubject,
                body: emailBody,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setSendEmailOpen(false);
                    setSelectedTemplateId('');
                    setEmailSubject('');
                    setEmailBody('');
                },
                onError: (errors) => {
                    setEmailError(
                        errors.email ||
                            errors.subject ||
                            errors.body ||
                            'Unable to send email.',
                    );
                },
                onFinish: () => setEmailSending(false),
            },
        );
    };

    return (
        <AppLayout
            title={contact.name}
            subtitle={contact.role_title || 'Contact Profile'}
            headerIcon={
                <Users className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
            copilotContext={{
                type: 'contact',
                id: contact.id,
                label: contact.name,
            }}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href={contact.is_lead ? '/leads' : '/contacts'}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                        Back
                    </Link>
                    <button
                        type="button"
                        onClick={() =>
                            openAiCopilot({
                                type: 'contact',
                                id: contact.id,
                                label: contact.name,
                            })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                    >
                        <Sparkles className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                        Ask AI Copilot
                    </button>
                    {canMutate && (
                        <>
                            {!contact.is_lead && contact.lead_status === 'customer' && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setPortalEmail(contact.email ?? '');
                                        setPortalEnabled(
                                            Boolean(contact.portal_enabled ?? true),
                                        );
                                        setPortalError(null);
                                        setPortalModalOpen(true);
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <KeyRound className="h-3.5 w-3.5 text-[var(--crm-accent)]" />
                                    Portal Password
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setEditOpen(true)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Edit2 className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                Edit
                            </button>
                            <button
                                type="button"
                                onClick={openSendEmailModal}
                                disabled={!contact.email}
                                title={
                                    contact.email
                                        ? `Send email to ${contact.email}`
                                        : 'Add an email address to send email'
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                                <Send className="h-3.5 w-3.5" />
                                Send Email
                            </button>
                        </>
                    )}
                </div>
            }
        >
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Left Column: Contact Info + Linked Deals + Custom Fields */}
                <div className="space-y-4 lg:col-span-4">
                    <div className="polaris-card p-4 sm:p-5">
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <LeadStatusBadge status={contact.lead_status} size="md" />
                                <ScoreBadge
                                    score={score}
                                    prefix="Lead Score "
                                    size="md"
                                />
                            </div>
                            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                <div
                                    className={`h-full rounded-full ${
                                        score >= 75
                                            ? 'bg-[#008060] dark:bg-emerald-500'
                                            : score >= 45
                                              ? 'bg-[#D97706] dark:bg-amber-500'
                                              : 'bg-[#D72C0D] dark:bg-rose-500'
                                    }`}
                                    style={{ width: `${score}%` }}
                                />
                            </div>
                        </div>

                        <dl className="mt-4 space-y-2.5 border-t border-[var(--crm-border)] pt-4 text-[13px]">
                            <div className="flex items-center justify-between gap-2">
                                <dt className="text-[var(--crm-text-muted)]">Email</dt>
                                <dd className="font-medium text-[var(--crm-text)]">
                                    {contact.email || '—'}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <dt className="text-[var(--crm-text-muted)]">Phone</dt>
                                <dd className="font-medium text-[var(--crm-text)]">
                                    {contact.phone || '—'}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <dt className="text-[var(--crm-text-muted)]">Company</dt>
                                <dd>
                                    {contact.company ? (
                                        <Link
                                            href={`/companies/${contact.company.id}`}
                                            className="inline-flex items-center gap-1 font-medium text-[var(--crm-accent)] hover:underline"
                                        >
                                            <Building2 className="h-3.5 w-3.5" />
                                            {contact.company.name}
                                        </Link>
                                    ) : (
                                        <span className="text-[var(--crm-text-muted)]">
                                            —
                                        </span>
                                    )}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <dt className="text-[var(--crm-text-muted)]">Owner</dt>
                                <dd className="font-medium text-[var(--crm-text)]">
                                    {contact.owner?.name || 'Unassigned'}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <dt className="text-[var(--crm-text-muted)]">
                                    Last Contacted
                                </dt>
                                <dd className="inline-flex items-center gap-1 text-[var(--crm-text)]">
                                    <Calendar className="h-3 w-3 text-[var(--crm-text-muted)]" />
                                    {formatDateTime(contact.last_contacted_at)}
                                </dd>
                            </div>
                        </dl>

                        {(contact.tags ?? []).length > 0 && (
                            <div className="mt-4 border-t border-[var(--crm-border)] pt-4">
                                <div className="mb-2 text-[12px] font-medium text-[var(--crm-text-muted)]">
                                    Tags
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {(contact.tags ?? []).map((tag) => (
                                        <Badge key={tag} variant="neutral">
                                            {tag}
                                        </Badge>
                                    ))}
                                </div>
                            </div>
                        )}

                        {contact.notes && (
                            <div className="mt-4 border-t border-[var(--crm-border)] pt-4">
                                <div className="mb-1.5 text-[12px] font-medium text-[var(--crm-text-muted)]">
                                    Notes
                                </div>
                                <p className="whitespace-pre-line text-[14px] leading-relaxed text-[var(--crm-text)]">
                                    {contact.notes}
                                </p>
                            </div>
                        )}
                    </div>

                    {/* Marketing Groups & Lists Card */}
                    <div className="polaris-card p-4 sm:p-5">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <Tag className="h-4 w-4 text-[var(--crm-accent)]" />
                                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Marketing Groups & Lists
                                </h3>
                            </div>
                            <Badge
                                variant={contact.email_unsubscribed ? 'rose' : 'emerald'}
                                size="sm"
                                dot
                            >
                                {contact.email_unsubscribed ? 'Unsubscribed' : 'Subscribed'}
                            </Badge>
                        </div>

                        <div className="mt-3">
                            {(contact.contact_lists ?? []).length === 0 ? (
                                <p className="text-[12px] text-[var(--crm-text-muted)]">
                                    Not assigned to any contact marketing list yet.
                                </p>
                            ) : (
                                <div className="flex flex-wrap gap-1.5">
                                    {(contact.contact_lists ?? []).map((list) => (
                                        <span
                                            key={list.id}
                                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)]"
                                        >
                                            <span
                                                className="h-2 w-2 rounded-full"
                                                style={{
                                                    backgroundColor: list.color || '#008060',
                                                }}
                                            />
                                            {list.name}
                                            {canMutate && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        router.delete(
                                                            `/contact-lists/${list.id}/members/${contact.id}`,
                                                            { preserveScroll: true },
                                                        )
                                                    }
                                                    title={`Remove from ${list.name}`}
                                                    className="ml-0.5 rounded-full p-0.5 text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface)] hover:text-red-600"
                                                >
                                                    <X className="h-3 w-3" />
                                                </button>
                                            )}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>

                        {canMutate && (
                            <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[var(--crm-border)] pt-3">
                                <button
                                    type="button"
                                    onClick={() => setGroupAssignOpen(true)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <FolderPlus className="h-3.5 w-3.5" />
                                    Add to Group
                                </button>
                                {contact.email && !contact.email_unsubscribed && (
                                    <button
                                        type="button"
                                        onClick={() => setMarketingEmailOpen(true)}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                    >
                                        <Send className="h-3.5 w-3.5" />
                                        Send Marketing Email
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Client Portal Login & Password Card (only for converted Customers) */}
                    {!contact.is_lead && contact.lead_status === 'customer' && (
                    <div className="polaris-card p-4 sm:p-5">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <Globe className="h-4 w-4 text-[var(--crm-accent)]" />
                                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Client Portal Access
                                </h3>
                            </div>
                            <Badge
                                variant={
                                    contact.portal_enabled &&
                                    contact.has_portal_password
                                        ? 'emerald'
                                        : 'neutral'
                                }
                                size="sm"
                                dot
                            >
                                {contact.portal_enabled &&
                                contact.has_portal_password
                                    ? 'Login Active'
                                    : 'Not Configured'}
                            </Badge>
                        </div>

                        <dl className="mt-3 space-y-2 text-[13px]">
                            <div className="flex items-center justify-between gap-2">
                                <dt className="text-[var(--crm-text-muted)]">
                                    Login Email
                                </dt>
                                <dd className="truncate font-medium text-[var(--crm-text)]">
                                    {contact.email || 'Email required'}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <dt className="text-[var(--crm-text-muted)]">
                                    Password Status
                                </dt>
                                <dd className="font-medium text-[var(--crm-text)]">
                                    {contact.has_portal_password
                                        ? 'Password Configured'
                                        : 'No Password Set'}
                                </dd>
                            </div>
                            {contact.portal_last_login_at && (
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-[var(--crm-text-muted)]">
                                        Last Portal Login
                                    </dt>
                                    <dd className="text-[var(--crm-text)]">
                                        {formatDateTime(contact.portal_last_login_at)}
                                    </dd>
                                </div>
                            )}
                        </dl>

                        <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[var(--crm-border)] pt-3">
                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setPortalEmail(contact.email ?? '');
                                        setPortalEnabled(
                                            Boolean(contact.portal_enabled ?? true),
                                        );
                                        setPortalError(null);
                                        setPortalModalOpen(true);
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                                >
                                    <KeyRound className="h-3.5 w-3.5" />
                                    {contact.has_portal_password
                                        ? 'Reset Password'
                                        : 'Set Portal Password'}
                                </button>
                            )}
                            <a
                                href={
                                    clientPortal
                                        ? `/portal/login?portal=${clientPortal.token}`
                                        : '/portal/login'
                                }
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                            >
                                Login Page
                                <ExternalLink className="h-3 w-3 text-[var(--crm-accent)]" />
                            </a>
                            {clientPortal && (
                                <a
                                    href={`/portal/${clientPortal.token}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-accent)] hover:bg-[var(--crm-surface-muted)]"
                                >
                                    Open Portal
                                    <ExternalLink className="h-3 w-3" />
                                </a>
                            )}
                        </div>
                    </div>
                    )}

                    {/* Linked Deals */}
                    <div className="polaris-card p-4 sm:p-5">
                        <div className="mb-3 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Briefcase className="h-4 w-4 text-[var(--crm-accent)]" />
                                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                    Linked deals ({deals.length})
                                </h3>
                            </div>
                            <Link
                                href="/deals"
                                className="text-[13px] font-medium text-[var(--crm-accent)] hover:underline"
                            >
                                Pipeline
                            </Link>
                        </div>

                        <div className="space-y-2">
                            {deals.length === 0 ? (
                                <p className="py-4 text-center text-[13px] text-[var(--crm-text-muted)]">
                                    No deals linked to this contact.
                                </p>
                            ) : (
                                deals.map((deal) => (
                                    <Link
                                        key={deal.id}
                                        href="/deals"
                                        className="block rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3 transition hover:border-[var(--crm-border-strong)]"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="truncate text-[14px] font-semibold text-[var(--crm-text)]">
                                                {deal.title}
                                            </span>
                                            <StageBadge stage={deal.stage} />
                                        </div>
                                        <div className="mt-1.5 flex items-center justify-between text-[13px]">
                                            <span className="font-semibold text-[#0C5132] tabular-nums dark:text-emerald-400">
                                                {formatCurrency(deal.value)}
                                            </span>
                                            <ScoreBadge
                                                score={deal.ai_win_score}
                                                prefix="AI "
                                                suffix="%"
                                            />
                                        </div>
                                    </Link>
                                ))
                            )}
                        </div>
                    </div>

                    <CustomFieldsCard
                        entityType="contact"
                        entityId={contact.id}
                        canEdit={canMutate}
                    />
                </div>

                {/* Right Column: Inline Log Activity + Timeline */}
                <div className="space-y-4 lg:col-span-8">
                    {canMutate && (
                        <div className="polaris-card p-4 sm:p-5">
                            <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                Log activity
                            </h3>
                            <form
                                onSubmit={handleLogActivity}
                                className="mt-3 space-y-3"
                            >
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                                    <select
                                        value={activityForm.data.type}
                                        onChange={(e) =>
                                            activityForm.setData(
                                                'type',
                                                e.target.value as ActivityType,
                                            )
                                        }
                                        className={inputClass}
                                    >
                                        <option value="note">Note</option>
                                        <option value="call">Call</option>
                                        <option value="email">Email</option>
                                        <option value="meeting">Meeting</option>
                                    </select>
                                    <input
                                        type="text"
                                        required
                                        value={activityForm.data.subject}
                                        onChange={(e) =>
                                            activityForm.setData(
                                                'subject',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="Subject (e.g. Discovery call follow-up)"
                                        className={`${inputClass} sm:col-span-3`}
                                    />
                                </div>
                                <textarea
                                    rows={2}
                                    value={activityForm.data.body}
                                    onChange={(e) =>
                                        activityForm.setData('body', e.target.value)
                                    }
                                    placeholder="Summary, key takeaways, next steps..."
                                    className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={activityForm.processing}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        {activityForm.processing
                                            ? 'Logging...'
                                            : 'Log Activity'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}

                    {/* Timeline */}
                    <div className="polaris-card p-4 sm:p-5">
                        <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                            Activity timeline ({activities.length})
                        </h3>

                        <div className="mt-4 space-y-3">
                            {activities.length === 0 ? (
                                <p className="py-8 text-center text-[13px] text-[var(--crm-text-muted)]">
                                    No activities recorded for {contact.name} yet.
                                </p>
                            ) : (
                                activities.map((act) => {
                                    const Icon =
                                        activityIcons[act.type] ?? MessageSquare;
                                    return (
                                        <div
                                            key={act.id}
                                            className="flex gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-3.5"
                                        >
                                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-accent)]">
                                                <Icon className="h-4 w-4" />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div>
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                                                                {act.subject}
                                                            </span>
                                                            <Badge variant="neutral">
                                                                <span className="capitalize">
                                                                    {act.type}
                                                                </span>
                                                            </Badge>
                                                        </div>
                                                        <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                                            Logged by{' '}
                                                            {act.actor?.name ??
                                                                'System'}{' '}
                                                            ·{' '}
                                                            {formatDateTime(
                                                                act.created_at,
                                                            )}
                                                        </p>
                                                    </div>
                                                    {canMutate && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleDeleteActivity(
                                                                    act.id,
                                                                )
                                                            }
                                                            className="rounded-lg p-1 text-[var(--crm-text-muted)] hover:bg-[#FEE8EB] hover:text-[#8E1F0B] dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                                                            title="Delete activity"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                                {act.body && (
                                                    <p className="mt-2 whitespace-pre-line text-[14px] leading-relaxed text-[var(--crm-text)]">
                                                        {act.body}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Edit Contact Modal */}
            <Modal
                open={editOpen}
                onClose={() => setEditOpen(false)}
                title="Edit Contact"
            >
                <form onSubmit={handleUpdateContact} className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className={labelClass}>Name *</label>
                            <input
                                type="text"
                                required
                                value={editForm.data.name}
                                onChange={(e) =>
                                    editForm.setData('name', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Role Title</label>
                            <input
                                type="text"
                                value={editForm.data.role_title}
                                onChange={(e) =>
                                    editForm.setData('role_title', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className={labelClass}>Email</label>
                            <input
                                type="email"
                                value={editForm.data.email}
                                onChange={(e) =>
                                    editForm.setData('email', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Phone</label>
                            <input
                                type="text"
                                value={editForm.data.phone}
                                onChange={(e) =>
                                    editForm.setData('phone', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className={labelClass}>Company</label>
                            <select
                                value={editForm.data.company_id}
                                onChange={(e) =>
                                    editForm.setData('company_id', e.target.value)
                                }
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
                            <label className={labelClass}>Owner</label>
                            <select
                                value={editForm.data.owner_id}
                                onChange={(e) =>
                                    editForm.setData('owner_id', e.target.value)
                                }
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
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className={labelClass}>Lead Status</label>
                            <select
                                value={editForm.data.lead_status}
                                onChange={(e) =>
                                    editForm.setData(
                                        'lead_status',
                                        e.target.value as LeadStatus,
                                    )
                                }
                                className={inputClass}
                            >
                                <option value="new">New</option>
                                <option value="contacted">Contacted</option>
                                <option value="qualified">Qualified</option>
                                <option value="customer">Customer</option>
                                <option value="churned">Churned</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Lead Score</label>
                            <input
                                type="number"
                                min="0"
                                max="100"
                                value={editForm.data.lead_score}
                                onChange={(e) =>
                                    editForm.setData('lead_score', e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <div>
                        <label className={labelClass}>
                            Tags (comma separated)
                        </label>
                        <input
                            type="text"
                            value={editForm.data.tags_text}
                            onChange={(e) =>
                                editForm.setData('tags_text', e.target.value)
                            }
                            className={inputClass}
                        />
                    </div>
                    <div>
                        <label className={labelClass}>Notes</label>
                        <textarea
                            rows={3}
                            value={editForm.data.notes}
                            onChange={(e) =>
                                editForm.setData('notes', e.target.value)
                            }
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setEditOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90"
                        >
                            Save Changes
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Send Email Modal */}
            <Modal
                open={sendEmailOpen}
                onClose={() => setSendEmailOpen(false)}
                title={`Send Email to ${contact.name}`}
                subtitle={contact.email || 'No email address on file'}
                maxWidth="xl"
            >
                <form onSubmit={handleSendEmail} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <label className={labelClass}>
                                Email Template (Optional)
                            </label>
                            <select
                                value={selectedTemplateId}
                                onChange={(e) =>
                                    handleTemplateSelect(e.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="">Custom Email</option>
                                {templates.map((tpl) => (
                                    <option key={tpl.id} value={tpl.id}>
                                        {tpl.name} ({tpl.category})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className={labelClass}>
                                Linked Deal Context
                            </label>
                            <select
                                value={selectedDealId}
                                onChange={(e) =>
                                    setSelectedDealId(e.target.value)
                                }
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
                    </div>

                    <div>
                        <label className={labelClass}>Subject</label>
                        <input
                            type="text"
                            required
                            value={emailSubject}
                            onChange={(e) => setEmailSubject(e.target.value)}
                            placeholder="Subject line..."
                            className={inputClass}
                        />
                    </div>

                    <div>
                        <label className={labelClass}>
                            Body (supports {'{{contact.name}}'},{' '}
                            {'{{company.name}}'}, {'{{deal.title}}'},{' '}
                            {'{{user.name}}'})
                        </label>
                        <textarea
                            rows={6}
                            required
                            value={emailBody}
                            onChange={(e) => setEmailBody(e.target.value)}
                            placeholder="Hi {{contact.name}},..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                        />
                    </div>

                    {(emailSubject || emailBody) && (
                        <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3 text-[12px]">
                            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Rendered Preview
                            </p>
                            <p className="font-semibold text-[var(--crm-accent)]">
                                {renderEmailPreview(emailSubject)}
                            </p>
                            <pre className="mt-1.5 whitespace-pre-wrap font-sans text-[var(--crm-text)]">
                                {renderEmailPreview(emailBody)}
                            </pre>
                        </div>
                    )}

                    {emailError && (
                        <p className="text-xs text-[#8E1F0B] dark:text-rose-400">
                            {emailError}
                        </p>
                    )}

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setSendEmailOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={emailSending}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            <Send className="h-3.5 w-3.5" />
                            {emailSending ? 'Sending...' : 'Send & Log Activity'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Client Portal Password & Access Modal */}
            <Modal
                open={portalModalOpen}
                onClose={() => setPortalModalOpen(false)}
                title={`Client Portal Login — ${contact.name}`}
                subtitle="Configure client portal credentials so this contact can sign in at /portal/login."
                maxWidth="md"
            >
                <form onSubmit={handleSavePortalAccess} className="space-y-4">
                    {portalError && (
                        <div className="rounded-lg border border-[#FBC7CE] bg-[#FEE8EB] px-3 py-2 text-[13px] text-[#8E1F0B]">
                            {portalError}
                        </div>
                    )}

                    <div>
                        <label className={labelClass}>Client Login Email *</label>
                        <input
                            type="email"
                            required
                            value={portalEmail}
                            onChange={(e) => setPortalEmail(e.target.value)}
                            placeholder="client@company.com"
                            className={inputClass}
                        />
                    </div>

                    <div>
                        <label className={labelClass}>
                            {contact.has_portal_password
                                ? 'New Portal Password (leave blank to keep current)'
                                : 'Set Portal Password (min 6 characters) *'}
                        </label>
                        <input
                            type="password"
                            required={portalEnabled && !contact.has_portal_password}
                            minLength={6}
                            value={portalPassword}
                            onChange={(e) => setPortalPassword(e.target.value)}
                            placeholder="••••••••"
                            className={inputClass}
                        />
                    </div>

                    <div className="space-y-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-3">
                        <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={portalEnabled}
                                onChange={(e) => setPortalEnabled(e.target.checked)}
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                            />
                            <span>
                                Enable Client Portal login for{' '}
                                <strong>{contact.name}</strong>
                            </span>
                        </label>

                        <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={requirePasswordOnPortal}
                                onChange={(e) =>
                                    setRequirePasswordOnPortal(e.target.checked)
                                }
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)]"
                            />
                            <span>
                                Require password sign-in when opening this client's portal URL
                            </span>
                        </label>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setPortalModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={portalSaving}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-primary)] px-4 py-1.5 text-[12px] font-semibold text-[var(--crm-primary-fg)] hover:opacity-90 disabled:opacity-50"
                        >
                            <KeyRound className="h-3.5 w-3.5" />
                            {portalSaving ? 'Saving...' : 'Save Portal Credentials'}
                        </button>
                    </div>
                </form>
            </Modal>
            <SendMarketingEmailModal
                open={marketingEmailOpen}
                onClose={() => setMarketingEmailOpen(false)}
                selectedIds={[contact.id]}
                selectedPreview={[
                    { id: contact.id, name: contact.name, email: contact.email },
                ]}
                contactLists={contactLists}
                emailTemplates={emailTemplates}
                entityLabel={contact.is_lead ? 'lead' : 'contact'}
            />

            <AssignContactGroupModal
                open={groupAssignOpen}
                onClose={() => setGroupAssignOpen(false)}
                selectedIds={[contact.id]}
                contactLists={contactLists}
                defaultAudienceType={contact.is_lead ? 'leads' : 'contacts'}
            />
        </AppLayout>
    );
}
