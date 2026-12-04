import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Activity,
    AlertTriangle,
    ArrowLeft,
    Briefcase,
    Building2,
    Calendar,
    Check,
    Clock,
    CreditCard,
    Edit2,
    FileSignature,
    FileText,
    FolderKanban,
    FolderPlus,
    Home,
    KeyRound,
    LifeBuoy,
    Mail,
    MapPin,
    MessageSquare,
    MoreHorizontal,
    Phone,
    Plus,
    Receipt,
    RefreshCw,
    Send,
    Sparkles,
    Trash2,
    Upload,
    User as UserIcon,
    Users,
    Wrench,
    X,
} from 'lucide-react';
import AppLayout, { openAiCopilot } from '@/Layouts/AppLayout';
import CallDialerModal from '@/Components/CallDialerModal';
import Badge, {
    LeadStatusBadge,
    PriorityBadge,
    ProjectStatusBadge,
    ScoreBadge,
    StageBadge,
} from '@/Components/Badge';
import {
    InvoiceStatusBadge,
    QuoteStatusBadge,
} from '@/Components/Invoicing/BillableHelpers';
import Modal from '@/Components/Modal';
import SendSmsModal from '@/Components/Sms/SendSmsModal';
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
    Project,
    User,
} from '@/types';
import type { Contract } from '@/types/extras';
import type { Invoice, Quote } from '@/types/invoicing';
import type { FileAttachmentRecord } from '@/types/perfex';
import type { BadgeVariant } from '@/Components/Badge';
import type { ClientPortal } from '@/types/portals';
import type {
    PortalAgreementWithProperty,
    PortalMaintenanceWithProperty,
    PortalPaymentWithProperty,
} from '@/types/portals';
import type { Property } from '@/types/properties';
import type { EmailTemplate } from '@/types/reports';
import type { Ticket } from '@/types/tickets';

interface ContactShowProps {
    contact: Contact;
    companies?: Company[];
    members?: User[];
    clientPortal?: ClientPortal | null;
    contactLists?: ContactListRecord[];
    emailTemplates?: EmailTemplateOption[];
    quotes?: Quote[];
    invoices?: Invoice[];
    tickets?: Ticket[];
    contracts?: Contract[];
    projects?: Project[];
    files?: FileAttachmentRecord[];
    propertiesModuleEnabled?: boolean;
    rentedProperties?: Property[];
    ownedProperties?: Property[];
    propertyAgreements?: PortalAgreementWithProperty[];
    propertyPayments?: PortalPaymentWithProperty[];
    propertyMaintenances?: PortalMaintenanceWithProperty[];
}

type WorkspaceTab =
    | 'timeline'
    | 'properties'
    | 'notes'
    | 'activities'
    | 'emails'
    | 'pipelines'
    | 'files';

type TimelineFilter = 'all' | ActivityType;

const activityIcons: Record<ActivityType, React.ElementType> = {
    call: Phone,
    email: Mail,
    meeting: Users,
    note: MessageSquare,
};

const activityAccentClasses: Record<ActivityType, string> = {
    call: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    email: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
    meeting: 'bg-violet-500/12 text-violet-600 dark:text-violet-400',
    note: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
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
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
};

const inputClass =
    'h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13.5px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600';

const inlineInputClass =
    'h-8 w-full rounded-md border border-emerald-600 bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)] focus:outline-none focus:ring-1 focus:ring-emerald-600';

const labelClass =
    'mb-1.5 block text-[12.5px] font-medium text-[var(--crm-text)]';

const formatMoneyWithCurrency = (
    value: number | string | null | undefined,
    currency = 'USD',
) => {
    const num = Number(value ?? 0);
    try {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: currency || 'USD',
            maximumFractionDigits: 2,
        }).format(Number.isNaN(num) ? 0 : num);
    } catch {
        return `${currency || 'USD'} ${(Number.isNaN(num) ? 0 : num).toLocaleString()}`;
    }
};

const formatShortDate = (str: string | null | undefined) => {
    if (!str) return '—';
    const d = new Date(str.length === 10 ? `${str}T00:00:00` : str);
    if (Number.isNaN(d.getTime())) return str;
    return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
};

const formatHumanLabel = (raw: string | null | undefined) => {
    if (!raw) return '—';
    return raw.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
};

const AGREEMENT_STATUS_VARIANTS: Record<string, BadgeVariant> = {
    active: 'emerald',
    expiring_soon: 'amber',
    renewal_pending: 'amber',
    renewed: 'sky',
    pending_approval: 'indigo',
    draft: 'neutral',
    expired: 'rose',
    terminated: 'rose',
};

const PAYMENT_STATUS_VARIANTS: Record<string, BadgeVariant> = {
    paid: 'emerald',
    pending: 'amber',
    partially_paid: 'sky',
    overdue: 'rose',
    cancelled: 'neutral',
};

const PROPERTY_STATUS_VARIANTS: Record<string, BadgeVariant> = {
    available: 'emerald',
    leased: 'indigo',
    occupied: 'indigo',
    reserved: 'amber',
    under_offer: 'sky',
    sold: 'neutral',
    maintenance: 'rose',
};

const MAINTENANCE_STATUS_VARIANTS: Record<string, BadgeVariant> = {
    open: 'amber',
    in_progress: 'sky',
    waiting_for_parts: 'indigo',
    completed: 'emerald',
    cancelled: 'neutral',
};

const renderDaysRemainingBadge = (days: number | null | undefined) => {
    if (days === null || days === undefined) {
        return <span className="text-[12px] text-[var(--crm-text-muted)]">—</span>;
    }
    if (days < 0) {
        return (
            <Badge variant="rose" size="sm" dot>
                Expired {Math.abs(days)}d ago
            </Badge>
        );
    }
    if (days === 0) {
        return (
            <Badge variant="rose" size="sm" dot>
                Expires today
            </Badge>
        );
    }
    if (days <= 60) {
        return (
            <Badge variant="amber" size="sm" dot>
                {days}d remaining
            </Badge>
        );
    }
    return (
        <Badge variant="emerald" size="sm" dot>
            {days}d remaining
        </Badge>
    );
};

export default function ContactShow({
    contact,
    companies = [],
    members = [],
    clientPortal = null,
    contactLists = [],
    emailTemplates = [],
    quotes = [],
    invoices = [],
    tickets = [],
    contracts = [],
    projects = [],
    files = [],
    propertiesModuleEnabled,
    rentedProperties = [],
    ownedProperties = [],
    propertyAgreements = [],
    propertyPayments = [],
    propertyMaintenances = [],
}: ContactShowProps) {
    const { auth, currentRole, moduleSetup, planGates } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const smsAllowed = (planGates as Record<string, boolean> | undefined)?.sms_marketing !== false;
    const showPropertiesField =
        propertiesModuleEnabled !== false &&
        moduleSetup?.modules?.properties !== false;

    const [activeTab, setActiveTab] = useState<WorkspaceTab>('timeline');

    useEffect(() => {
        if (!showPropertiesField && activeTab === 'properties') {
            setActiveTab('timeline');
        }
    }, [showPropertiesField, activeTab]);
    const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('all');
    const [descriptionExpanded, setDescriptionExpanded] = useState(false);

    const [editOpen, setEditOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [marketingEmailOpen, setMarketingEmailOpen] = useState(false);
    const [smsModalOpen, setSmsModalOpen] = useState(false);
    const [callModalOpen, setCallModalOpen] = useState(false);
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

    const [customerMoreMenuOpen, setCustomerMoreMenuOpen] = useState(false);
    const moreMenuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!customerMoreMenuOpen) return;
        const handleOutsideClick = (e: MouseEvent) => {
            if (
                moreMenuRef.current &&
                !moreMenuRef.current.contains(e.target as Node)
            ) {
                setCustomerMoreMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutsideClick);
        return () =>
            document.removeEventListener('mousedown', handleOutsideClick);
    }, [customerMoreMenuOpen]);

    const handleQuickFileUpload = (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) return;
        const formData = new FormData();
        formData.append('attachable_type', 'contact');
        formData.append('attachable_id', String(contact.id));
        formData.append('file', fileList[0]);
        router.post('/files', formData as any, {
            forceFormData: true,
            preserveScroll: true,
        });
    };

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
        property_role: contact.property_role ?? '',
        company_id: contact.company_id ? String(contact.company_id) : '',
        owner_id: contact.owner_id ? String(contact.owner_id) : '',
        lead_status: contact.lead_status ?? 'new',
        lead_score: String(contact.lead_score ?? 50),
        tags_text: (contact.tags ?? []).join(', '),
        notes: contact.notes ?? '',
    });

    const buildInlineData = (c: Contact) => ({
        name: c.name ?? '',
        company_id: c.company_id ? String(c.company_id) : '',
        role_title: c.role_title ?? '',
        lead_status: (c.lead_status ?? 'new') as LeadStatus,
        tags_text: (c.tags ?? []).join(', '),
        notes: c.notes ?? '',
        owner_id: c.owner_id ? String(c.owner_id) : '',
        phone: c.phone ?? '',
        email: c.email ?? '',
        lead_score: String(c.lead_score ?? 50),
    });

    const [inlineEditingFields, setInlineEditingFields] = useState<
        Record<string, boolean>
    >({});
    const [inlineData, setInlineData] = useState(() =>
        buildInlineData(contact),
    );
    const [inlineSaving, setInlineSaving] = useState(false);

    useEffect(() => {
        setInlineData(buildInlineData(contact));
    }, [contact]);

    const hasActiveInlineEdit =
        Object.values(inlineEditingFields).some(Boolean);

    const startInlineEdit = (fieldKey: string) => {
        if (!canMutate) return;
        setInlineEditingFields((prev) => ({ ...prev, [fieldKey]: true }));
    };

    const cancelInlineField = (fieldKey: string) => {
        const fresh = buildInlineData(contact);
        setInlineData((prev) => {
            if (fieldKey === 'status_tags') {
                return {
                    ...prev,
                    lead_status: fresh.lead_status,
                    tags_text: fresh.tags_text,
                };
            }
            return {
                ...prev,
                [fieldKey]: fresh[fieldKey as keyof typeof fresh],
            };
        });
        setInlineEditingFields((prev) => {
            const next = { ...prev };
            delete next[fieldKey];
            return next;
        });
    };

    const handleCancelAllInlineEdit = () => {
        setInlineData(buildInlineData(contact));
        setInlineEditingFields({});
    };

    const handleSaveInlineEdit = () => {
        if (!inlineData.name.trim()) return;
        const tags = inlineData.tags_text
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);

        setInlineSaving(true);
        router.put(
            `/contacts/${contact.id}`,
            {
                name: inlineData.name.trim(),
                email: inlineData.email || null,
                phone: inlineData.phone || null,
                role_title: inlineData.role_title || null,
                company_id: inlineData.company_id
                    ? Number(inlineData.company_id)
                    : null,
                owner_id: inlineData.owner_id
                    ? Number(inlineData.owner_id)
                    : null,
                lead_status: inlineData.lead_status,
                lead_score: Number(inlineData.lead_score || 0),
                tags,
                notes: inlineData.notes || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => setInlineEditingFields({}),
                onFinish: () => setInlineSaving(false),
            },
        );
    };

    const handleInlineKeyDown = (
        e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>,
    ) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleSaveInlineEdit();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            handleCancelAllInlineEdit();
        }
    };

    const handleLogActivity = (e: React.FormEvent) => {
        e.preventDefault();
        activityForm.post('/activities', {
            preserveScroll: true,
            onSuccess: () => {
                activityForm.reset('subject', 'body');
            },
        });
    };

    const handleQuickNoteSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!activityForm.data.subject.trim() && !activityForm.data.body.trim())
            return;
        router.post(
            '/activities',
            {
                contact_id: contact.id,
                type: 'note',
                subject: activityForm.data.subject.trim() || 'Note',
                body: activityForm.data.body.trim(),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    activityForm.reset('subject', 'body');
                },
            },
        );
    };

    const handleDeleteActivity = (id: number) => {
        router.delete(`/activities/${id}`, { preserveScroll: true });
    };

    const handleDeleteContact = () => {
        setDeleting(true);
        router.delete(`/contacts/${contact.id}`, {
            onFinish: () => setDeleting(false),
        });
    };

    const [whatsappModalOpen, setWhatsappModalOpen] = useState(false);
    const [whatsappMessage, setWhatsappMessage] = useState(
        `Hi ${contact.name}, `,
    );
    const [whatsappSaving, setWhatsappSaving] = useState(false);

    const handleSendWhatsApp = (e: React.FormEvent) => {
        e.preventDefault();
        if (!whatsappMessage.trim() || whatsappSaving) return;
        const phoneDigits = (contact.phone ?? '').replace(/[^0-9]/g, '');
        if (phoneDigits && typeof window !== 'undefined') {
            window.open(
                `https://wa.me/${phoneDigits}?text=${encodeURIComponent(whatsappMessage.trim())}`,
                '_blank',
                'noopener,noreferrer',
            );
        }
        setWhatsappSaving(true);
        router.post(
            '/activities',
            {
                contact_id: contact.id,
                type: 'note',
                subject: 'WhatsApp Message Sent',
                body: whatsappMessage.trim(),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setWhatsappModalOpen(false);
                    setWhatsappMessage(`Hi ${contact.name}, `);
                },
                onFinish: () => setWhatsappSaving(false),
            },
        );
    };

    const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
    const [meetingTitle, setMeetingTitle] = useState(
        `Meeting with ${contact.name}`,
    );
    const [meetingDate, setMeetingDate] = useState('');
    const [meetingNotes, setMeetingNotes] = useState('');
    const [meetingSaving, setMeetingSaving] = useState(false);

    const handleScheduleMeeting = (e: React.FormEvent) => {
        e.preventDefault();
        if (!meetingTitle.trim() || meetingSaving) return;
        setMeetingSaving(true);
        router.post(
            '/activities',
            {
                contact_id: contact.id,
                type: 'meeting',
                subject: meetingTitle.trim(),
                scheduled_at: meetingDate || undefined,
                body: `${meetingDate ? `Scheduled for: ${meetingDate}\n` : ''}${meetingNotes}`.trim(),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setScheduleModalOpen(false);
                    setMeetingNotes('');
                },
                onFinish: () => setMeetingSaving(false),
            },
        );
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
                property_role: showPropertiesField
                    ? editForm.data.property_role || null
                    : contact.property_role || null,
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

    const noteActivities = useMemo(
        () => activities.filter((a) => a.type === 'note'),
        [activities],
    );
    const emailActivities = useMemo(
        () => activities.filter((a) => a.type === 'email'),
        [activities],
    );
    const filteredTimelineActivities = useMemo(
        () =>
            timelineFilter === 'all'
                ? activities
                : activities.filter((a) => a.type === timelineFilter),
        [activities, timelineFilter],
    );

    const initials = (contact.name || '?')
        .split(' ')
        .filter(Boolean)
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

    const notesText = contact.notes ?? '';
    const isNotesLong = notesText.length > 160 || notesText.split('\n').length > 3;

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

    const activeTenancyAgreements = useMemo(
        () =>
            propertyAgreements.filter((a) =>
                ['active', 'expiring_soon', 'renewal_pending'].includes(
                    a.status,
                ),
            ),
        [propertyAgreements],
    );

    const tenancyCurrency = useMemo(
        () =>
            activeTenancyAgreements[0]?.currency ||
            rentedProperties[0]?.currency ||
            propertyPayments[0]?.currency ||
            ownedProperties[0]?.currency ||
            'USD',
        [
            activeTenancyAgreements,
            rentedProperties,
            propertyPayments,
            ownedProperties,
        ],
    );

    const totalRentPaid = useMemo(
        () =>
            propertyPayments.reduce(
                (sum, p) => sum + Number(p.amount_paid ?? 0),
                0,
            ),
        [propertyPayments],
    );

    const totalRentDue = useMemo(
        () =>
            propertyPayments
                .filter((p) => p.status !== 'cancelled' && p.status !== 'paid')
                .reduce(
                    (sum, p) =>
                        sum +
                        Math.max(
                            0,
                            Number(p.amount_due ?? 0) -
                                Number(p.amount_paid ?? 0),
                        ),
                    0,
                ),
        [propertyPayments],
    );

    const overduePaymentsCount = useMemo(
        () => propertyPayments.filter((p) => p.status === 'overdue').length,
        [propertyPayments],
    );

    const tenancyRecordsCount =
        rentedProperties.length +
        propertyAgreements.length +
        ownedProperties.length;

    const tabs: Array<{
        id: WorkspaceTab;
        label: string;
        count?: number;
    }> = [
        { id: 'timeline', label: 'Timeline' },
        ...(showPropertiesField
            ? [
                  {
                      id: 'properties' as WorkspaceTab,
                      label: 'Properties & Tenancy',
                      count: tenancyRecordsCount,
                  },
              ]
            : []),
        { id: 'notes', label: 'Notes', count: noteActivities.length },
        { id: 'activities', label: 'Activities', count: activities.length },
        { id: 'emails', label: 'Emails', count: emailActivities.length },
        { id: 'pipelines', label: 'Pipelines', count: deals.length },
        { id: 'files', label: 'Files', count: files.length },
    ];

    const renderActivityCard = (act: (typeof activities)[number]) => {
        const Icon = activityIcons[act.type] ?? MessageSquare;
        const accent =
            activityAccentClasses[act.type] ??
            'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]';
        return (
            <div
                key={act.id}
                className="group flex gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5 transition hover:border-[var(--crm-border-strong)]"
            >
                <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${accent}`}
                >
                    <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                                    {act.subject}
                                </span>
                                <Badge variant="neutral">
                                    <span className="capitalize">
                                        {act.type}
                                    </span>
                                </Badge>
                            </div>
                            <p className="mt-0.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                {act.actor?.name ?? 'System'} &middot;{' '}
                                {formatDateTime(act.created_at)}
                            </p>
                        </div>
                        {canMutate && (
                            <button
                                type="button"
                                onClick={() => handleDeleteActivity(act.id)}
                                className="rounded-md p-1 text-[var(--crm-text-muted)] opacity-0 transition hover:bg-rose-500/10 hover:text-rose-600 group-hover:opacity-100 focus:opacity-100 dark:hover:text-rose-400"
                                title="Delete activity"
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                            </button>
                        )}
                    </div>
                    {act.body && (
                        <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-[var(--crm-text)]">
                            {act.body}
                        </p>
                    )}
                </div>
            </div>
        );
    };

    const connectedExtrasCount =
        quotes.length +
        invoices.length +
        projects.length +
        contracts.length +
        tickets.length;

    return (
        <AppLayout
            copilotContext={{
                type: 'contact',
                id: contact.id,
                label: `${contact.name}${contact.company ? ` (${contact.company.name})` : ''}`,
            }}
        >
            <Head title={contact.name} />

            <div className="space-y-4">
                {/* 1. Top Record Header Strip */}
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-5 py-3.5 shadow-2xs">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        {/* Left: Back arrow + Avatar + Name + Company / Owner / Status */}
                        <div className="flex min-w-0 items-center gap-3.5">
                            <Link
                                href={contact.is_lead ? '/leads' : '/contacts'}
                                title={
                                    contact.is_lead
                                        ? 'Back to Leads'
                                        : 'Back to Contacts'
                                }
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </Link>

                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[15px] font-bold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
                                {initials}
                            </div>

                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h1 className="truncate text-[18px] font-bold tracking-tight text-[var(--crm-text)]">
                                        {contact.name}
                                    </h1>
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[var(--crm-text-muted)]">
                                    {(contact.company ||
                                        contact.company_name) && (
                                        <span className="inline-flex items-center gap-1">
                                            <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--crm-text-muted)]" />
                                            {contact.company ? (
                                                <Link
                                                    href={`/companies/${contact.company.id}`}
                                                    className="font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                >
                                                    {contact.company.name}
                                                </Link>
                                            ) : (
                                                <span className="font-medium text-[var(--crm-text)]">
                                                    {contact.company_name}
                                                </span>
                                            )}
                                        </span>
                                    )}

                                    <span className="inline-flex items-center gap-1">
                                        <UserIcon className="h-3.5 w-3.5 shrink-0 text-[var(--crm-text-muted)]" />
                                        <span>
                                            {contact.owner?.name ||
                                                'Unassigned'}
                                        </span>
                                    </span>

                                    <LeadStatusBadge
                                        status={contact.lead_status}
                                        size="sm"
                                    />

                                    {showPropertiesField &&
                                        (rentedProperties.length > 0 ||
                                            contact.property_role ===
                                                'tenant') && (
                                            <Badge
                                                variant="indigo"
                                                size="sm"
                                                dot
                                            >
                                                Tenant
                                                {rentedProperties.length > 0
                                                    ? ` (${rentedProperties.length})`
                                                    : ''}
                                            </Badge>
                                        )}

                                    {showPropertiesField &&
                                        (ownedProperties.length > 0 ||
                                            contact.property_role ===
                                                'landlord') && (
                                            <Badge
                                                variant="emerald"
                                                size="sm"
                                                dot
                                            >
                                                Landlord
                                                {ownedProperties.length > 0
                                                    ? ` (${ownedProperties.length})`
                                                    : ''}
                                            </Badge>
                                        )}
                                </div>
                            </div>
                        </div>

                        {/* Right: Primary Send Mail + Compact circular icon buttons */}
                        <div className="flex shrink-0 items-center gap-2">
                            <button
                                type="button"
                                onClick={openSendEmailModal}
                                disabled={!contact.email}
                                title={
                                    contact.email
                                        ? `Send Mail to ${contact.email}`
                                        : 'Add an email address to send mail'
                                }
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-[13px] font-semibold text-white shadow-2xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                                <Mail className="h-3.5 w-3.5" />
                                Send Mail
                            </button>

                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={() => setCallModalOpen(true)}
                                    title={
                                        contact.phone
                                            ? `Call ${contact.phone}`
                                            : 'Log a Call'
                                    }
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <Phone className="h-3.5 w-3.5 text-emerald-600" />
                                    Call
                                </button>
                            )}

                            {canMutate && smsAllowed && (
                                <button
                                    type="button"
                                    onClick={() => setSmsModalOpen(true)}
                                    title={
                                        contact.phone
                                            ? `Send SMS to ${contact.phone}`
                                            : 'Send SMS'
                                    }
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 text-[13px] font-semibold text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <MessageSquare className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                    Send SMS
                                </button>
                            )}

                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={() => setEditOpen(true)}
                                    title="Edit Contact"
                                    aria-label="Edit Contact"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:border-[var(--crm-border-strong)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                >
                                    <Edit2 className="h-4 w-4" />
                                </button>
                            )}

                            {canMutate && !contact.is_lead && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setPortalEmail(contact.email ?? '');
                                        setPortalEnabled(
                                            Boolean(
                                                contact.portal_enabled ?? true,
                                            ),
                                        );
                                        setPortalError(null);
                                        setPortalModalOpen(true);
                                    }}
                                    title="Client Portal Access"
                                    aria-label="Client Portal Access"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:border-[var(--crm-border-strong)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                >
                                    <KeyRound className="h-4 w-4" />
                                </button>
                            )}

                            <div className="relative" ref={moreMenuRef}>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setCustomerMoreMenuOpen((prev) => !prev)
                                    }
                                    title="More Actions"
                                    aria-label="More Actions"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:border-[var(--crm-border-strong)] hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                >
                                    <MoreHorizontal className="h-4 w-4" />
                                </button>

                                {customerMoreMenuOpen && (
                                    <div className="absolute right-0 top-full z-30 mt-1.5 w-56 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] py-1.5 shadow-lg">
                                        <a
                                            href={
                                                contact.phone
                                                    ? `tel:${contact.phone}`
                                                    : undefined
                                            }
                                            onClick={(e) => {
                                                setCustomerMoreMenuOpen(false);
                                                if (!contact.phone) {
                                                    e.preventDefault();
                                                    activityForm.setData(
                                                        'type',
                                                        'call',
                                                    );
                                                    setActiveTab('activities');
                                                }
                                            }}
                                            className="flex items-center gap-2.5 px-3.5 py-2 text-[12.5px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Phone className="h-3.5 w-3.5 text-emerald-600" />
                                            Call Contact
                                        </a>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                setCustomerMoreMenuOpen(false);
                                                setScheduleModalOpen(true);
                                            }}
                                            className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Calendar className="h-3.5 w-3.5 text-violet-600" />
                                            Schedule Meeting
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                setCustomerMoreMenuOpen(false);
                                                setWhatsappModalOpen(true);
                                            }}
                                            className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <MessageSquare className="h-3.5 w-3.5 text-emerald-600" />
                                            Send WhatsApp
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                setCustomerMoreMenuOpen(false);
                                                openAiCopilot({
                                                    type: 'contact',
                                                    id: contact.id,
                                                    label: `${contact.name}${contact.company ? ` (${contact.company.name})` : ''}`,
                                                    autoSummarize: true,
                                                });
                                            }}
                                            className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                                            Ask AI Copilot
                                        </button>

                                        <div className="my-1 border-t border-[var(--crm-border)]" />

                                        {canMutate && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setCustomerMoreMenuOpen(
                                                        false,
                                                    );
                                                    setGroupAssignOpen(true);
                                                }}
                                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <FolderPlus className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                Add to List / Group
                                            </button>
                                        )}

                                        {canMutate &&
                                            contact.email &&
                                            !contact.email_unsubscribed && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setCustomerMoreMenuOpen(
                                                            false,
                                                        );
                                                        setMarketingEmailOpen(
                                                            true,
                                                        );
                                                    }}
                                                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <Send className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                    Send Marketing Email
                                                </button>
                                            )}

                                        <Link
                                            href="/deals"
                                            onClick={() =>
                                                setCustomerMoreMenuOpen(false)
                                            }
                                            className="flex items-center gap-2.5 px-3.5 py-2 text-[12.5px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Briefcase className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                            Create Expansion Deal
                                        </Link>

                                        {contact.company && (
                                            <Link
                                                href={`/companies/${contact.company.id}`}
                                                onClick={() =>
                                                    setCustomerMoreMenuOpen(
                                                        false,
                                                    )
                                                }
                                                className="flex items-center gap-2.5 px-3.5 py-2 text-[12.5px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <Building2 className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                View Company Account
                                            </Link>
                                        )}

                                        {canMutate && (
                                            <>
                                                <div className="my-1 border-t border-[var(--crm-border)]" />
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setCustomerMoreMenuOpen(
                                                            false,
                                                        );
                                                        setDeleteOpen(true);
                                                    }}
                                                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                    Delete{' '}
                                                    {contact.is_lead
                                                        ? 'Lead'
                                                        : 'Contact'}
                                                </button>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* 2. Clean 2-Pane Split Card */}
                <div className="flex min-h-[calc(100vh-14rem)] flex-col overflow-hidden rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] lg:flex-row">
                    {/* Left Info Sidebar */}
                    <aside className="flex w-full shrink-0 flex-col justify-between border-b border-[var(--crm-border)] p-5 lg:w-[320px] lg:border-b-0 lg:border-r xl:w-[350px]">
                        <div className="space-y-5">
                            {/* Stats */}
                            <div className="space-y-2 border-b border-[var(--crm-border)] pb-4">
                                <div className="flex items-center justify-between text-[12.5px]">
                                    <span className="inline-flex items-center gap-2 text-[var(--crm-text-muted)]">
                                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                        Open Pipeline Records
                                    </span>
                                    <span className="font-semibold tabular-nums text-[var(--crm-text)]">
                                        {deals.length}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between text-[12.5px]">
                                    <span className="inline-flex items-center gap-2 text-[var(--crm-text-muted)]">
                                        <span className="h-2 w-2 rounded-full bg-sky-500" />
                                        Activities
                                    </span>
                                    <span className="font-semibold tabular-nums text-[var(--crm-text)]">
                                        {activities.length}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between text-[12.5px]">
                                    <span className="inline-flex items-center gap-2 text-[var(--crm-text-muted)]">
                                        <span
                                            className={`h-2 w-2 rounded-full ${
                                                score >= 75
                                                    ? 'bg-emerald-500'
                                                    : score >= 45
                                                      ? 'bg-amber-500'
                                                      : 'bg-rose-500'
                                            }`}
                                        />
                                        Lead Score
                                    </span>
                                    <span className="font-semibold tabular-nums text-[var(--crm-text)]">
                                        {contact.lead_score ?? 0}
                                    </span>
                                </div>
                            </div>

                            {/* Basic Info */}
                            <div className="space-y-2.5 border-b border-[var(--crm-border)] pb-5">
                                <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Basic Info
                                </h2>

                                <div className="space-y-2 text-[13px]">
                                    {/* Email */}
                                    <div
                                        onDoubleClick={() =>
                                            startInlineEdit('email')
                                        }
                                        className="group"
                                    >
                                        {inlineEditingFields.email ? (
                                            <div className="rounded-lg border border-emerald-600/30 bg-[var(--crm-surface-muted)]/60 p-2">
                                                <div className="mb-1 text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                    Email
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <input
                                                        type="email"
                                                        autoFocus
                                                        value={inlineData.email}
                                                        onChange={(e) =>
                                                            setInlineData(
                                                                (prev) => ({
                                                                    ...prev,
                                                                    email: e
                                                                        .target
                                                                        .value,
                                                                }),
                                                            )
                                                        }
                                                        onKeyDown={
                                                            handleInlineKeyDown
                                                        }
                                                        placeholder="name@company.com"
                                                        className={
                                                            inlineInputClass
                                                        }
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={
                                                            handleSaveInlineEdit
                                                        }
                                                        title="Save"
                                                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-600 text-white hover:bg-emerald-700"
                                                    >
                                                        <Check className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            cancelInlineField(
                                                                'email',
                                                            )
                                                        }
                                                        title="Cancel"
                                                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <X className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex items-center justify-between gap-2 py-1">
                                                <div className="flex min-w-0 items-center gap-2.5">
                                                    <Mail className="h-4 w-4 shrink-0 text-[var(--crm-text-muted)]" />
                                                    {contact.email ? (
                                                        <button
                                                            type="button"
                                                            onClick={
                                                                openSendEmailModal
                                                            }
                                                            className="truncate text-left font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                        >
                                                            {contact.email}
                                                        </button>
                                                    ) : (
                                                        <span className="text-[var(--crm-text-muted)]">
                                                            Add email
                                                        </span>
                                                    )}
                                                </div>
                                                {canMutate && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            startInlineEdit(
                                                                'email',
                                                            )
                                                        }
                                                        title="Edit Email"
                                                        className="rounded p-1 text-[var(--crm-text-muted)] opacity-0 transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] group-hover:opacity-100 focus:opacity-100"
                                                    >
                                                        <Edit2 className="h-3 w-3" />
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {/* Phone */}
                                    <div
                                        onDoubleClick={() =>
                                            startInlineEdit('phone')
                                        }
                                        className="group"
                                    >
                                        {inlineEditingFields.phone ? (
                                            <div className="rounded-lg border border-emerald-600/30 bg-[var(--crm-surface-muted)]/60 p-2">
                                                <div className="mb-1 text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                    Phone
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <input
                                                        type="text"
                                                        autoFocus
                                                        value={inlineData.phone}
                                                        onChange={(e) =>
                                                            setInlineData(
                                                                (prev) => ({
                                                                    ...prev,
                                                                    phone: e
                                                                        .target
                                                                        .value,
                                                                }),
                                                            )
                                                        }
                                                        onKeyDown={
                                                            handleInlineKeyDown
                                                        }
                                                        placeholder="+1 (555) 000-0000"
                                                        className={
                                                            inlineInputClass
                                                        }
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={
                                                            handleSaveInlineEdit
                                                        }
                                                        title="Save"
                                                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-600 text-white hover:bg-emerald-700"
                                                    >
                                                        <Check className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            cancelInlineField(
                                                                'phone',
                                                            )
                                                        }
                                                        title="Cancel"
                                                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <X className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex items-center justify-between gap-2 py-1">
                                                <div className="flex min-w-0 items-center gap-2.5">
                                                    <Phone className="h-4 w-4 shrink-0 text-[var(--crm-text-muted)]" />
                                                    {contact.phone ? (
                                                        <a
                                                            href={`tel:${contact.phone}`}
                                                            className="truncate font-medium text-[var(--crm-text)] hover:text-emerald-600 hover:underline"
                                                        >
                                                            {contact.phone}
                                                        </a>
                                                    ) : (
                                                        <span className="text-[var(--crm-text-muted)]">
                                                            Add phone
                                                        </span>
                                                    )}
                                                </div>
                                                {canMutate && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            startInlineEdit(
                                                                'phone',
                                                            )
                                                        }
                                                        title="Edit Phone"
                                                        className="rounded p-1 text-[var(--crm-text-muted)] opacity-0 transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] group-hover:opacity-100 focus:opacity-100"
                                                    >
                                                        <Edit2 className="h-3 w-3" />
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {/* Title / Role */}
                                    <div
                                        onDoubleClick={() =>
                                            startInlineEdit('role_title')
                                        }
                                        className="group"
                                    >
                                        {inlineEditingFields.role_title ? (
                                            <div className="rounded-lg border border-emerald-600/30 bg-[var(--crm-surface-muted)]/60 p-2">
                                                <div className="mb-1 text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                    Title
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <input
                                                        type="text"
                                                        autoFocus
                                                        value={
                                                            inlineData.role_title
                                                        }
                                                        onChange={(e) =>
                                                            setInlineData(
                                                                (prev) => ({
                                                                    ...prev,
                                                                    role_title:
                                                                        e.target
                                                                            .value,
                                                                }),
                                                            )
                                                        }
                                                        onKeyDown={
                                                            handleInlineKeyDown
                                                        }
                                                        placeholder="e.g. VP of Operations"
                                                        className={
                                                            inlineInputClass
                                                        }
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={
                                                            handleSaveInlineEdit
                                                        }
                                                        title="Save"
                                                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-600 text-white hover:bg-emerald-700"
                                                    >
                                                        <Check className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            cancelInlineField(
                                                                'role_title',
                                                            )
                                                        }
                                                        title="Cancel"
                                                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <X className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex items-center justify-between gap-2 py-1">
                                                <div className="flex min-w-0 items-center gap-2.5">
                                                    <Briefcase className="h-4 w-4 shrink-0 text-[var(--crm-text-muted)]" />
                                                    <span
                                                        className={
                                                            contact.role_title
                                                                ? 'truncate text-[var(--crm-text)]'
                                                                : 'text-[var(--crm-text-muted)]'
                                                        }
                                                    >
                                                        {contact.role_title ||
                                                            'Add title'}
                                                    </span>
                                                </div>
                                                {canMutate && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            startInlineEdit(
                                                                'role_title',
                                                            )
                                                        }
                                                        title="Edit Title"
                                                        className="rounded p-1 text-[var(--crm-text-muted)] opacity-0 transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] group-hover:opacity-100 focus:opacity-100"
                                                    >
                                                        <Edit2 className="h-3 w-3" />
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {/* Company */}
                                    <div
                                        onDoubleClick={() =>
                                            startInlineEdit('company_id')
                                        }
                                        className="group"
                                    >
                                        {inlineEditingFields.company_id ? (
                                            <div className="rounded-lg border border-emerald-600/30 bg-[var(--crm-surface-muted)]/60 p-2">
                                                <div className="mb-1 text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                    Company
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <select
                                                        autoFocus
                                                        value={
                                                            inlineData.company_id
                                                        }
                                                        onChange={(e) =>
                                                            setInlineData(
                                                                (prev) => ({
                                                                    ...prev,
                                                                    company_id:
                                                                        e.target
                                                                            .value,
                                                                }),
                                                            )
                                                        }
                                                        onKeyDown={
                                                            handleInlineKeyDown
                                                        }
                                                        className={
                                                            inlineInputClass
                                                        }
                                                    >
                                                        <option value="">
                                                            None
                                                        </option>
                                                        {companies.map((c) => (
                                                            <option
                                                                key={c.id}
                                                                value={c.id}
                                                            >
                                                                {c.name}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <button
                                                        type="button"
                                                        onClick={
                                                            handleSaveInlineEdit
                                                        }
                                                        title="Save"
                                                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-600 text-white hover:bg-emerald-700"
                                                    >
                                                        <Check className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            cancelInlineField(
                                                                'company_id',
                                                            )
                                                        }
                                                        title="Cancel"
                                                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <X className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex items-center justify-between gap-2 py-1">
                                                <div className="flex min-w-0 items-center gap-2.5">
                                                    <Building2 className="h-4 w-4 shrink-0 text-[var(--crm-text-muted)]" />
                                                    {contact.company ? (
                                                        <Link
                                                            href={`/companies/${contact.company.id}`}
                                                            className="truncate font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                        >
                                                            {
                                                                contact.company
                                                                    .name
                                                            }
                                                        </Link>
                                                    ) : contact.company_name ? (
                                                        <span className="truncate text-[var(--crm-text)]">
                                                            {
                                                                contact.company_name
                                                            }
                                                        </span>
                                                    ) : (
                                                        <span className="text-[var(--crm-text-muted)]">
                                                            Link company
                                                        </span>
                                                    )}
                                                </div>
                                                {canMutate && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            startInlineEdit(
                                                                'company_id',
                                                            )
                                                        }
                                                        title="Edit Company"
                                                        className="rounded p-1 text-[var(--crm-text-muted)] opacity-0 transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] group-hover:opacity-100 focus:opacity-100"
                                                    >
                                                        <Edit2 className="h-3 w-3" />
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {/* Property Role (only if properties module is enabled) */}
                                    {showPropertiesField && (
                                        <div className="flex items-center justify-between gap-2 py-1">
                                            <div className="flex min-w-0 items-center gap-2.5">
                                                <Home className="h-4 w-4 shrink-0 text-[var(--crm-text-muted)]" />
                                                <span
                                                    className={
                                                        contact.property_role
                                                            ? 'truncate capitalize text-[var(--crm-text)]'
                                                            : 'text-[var(--crm-text-muted)]'
                                                    }
                                                >
                                                    {contact.property_role ||
                                                        '—'}
                                                </span>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Description */}
                            <div
                                onDoubleClick={() => startInlineEdit('notes')}
                                className="group space-y-2 border-b border-[var(--crm-border)] pb-5"
                            >
                                <div className="flex items-center justify-between">
                                    <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                        Description
                                    </h2>
                                    {canMutate && !inlineEditingFields.notes && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                startInlineEdit('notes')
                                            }
                                            title="Edit Description"
                                            className="rounded p-1 text-[var(--crm-text-muted)] opacity-0 transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] group-hover:opacity-100 focus:opacity-100"
                                        >
                                            <Edit2 className="h-3 w-3" />
                                        </button>
                                    )}
                                </div>

                                {inlineEditingFields.notes ? (
                                    <div className="space-y-2">
                                        <textarea
                                            rows={4}
                                            autoFocus
                                            value={inlineData.notes}
                                            onChange={(e) =>
                                                setInlineData((prev) => ({
                                                    ...prev,
                                                    notes: e.target.value,
                                                }))
                                            }
                                            onKeyDown={(e) => {
                                                if (e.key === 'Escape') {
                                                    e.preventDefault();
                                                    handleCancelAllInlineEdit();
                                                } else if (
                                                    e.key === 'Enter' &&
                                                    (e.ctrlKey || e.metaKey)
                                                ) {
                                                    e.preventDefault();
                                                    handleSaveInlineEdit();
                                                }
                                            }}
                                            placeholder="Add contact description or notes..."
                                            className="w-full rounded-lg border border-emerald-600 bg-[var(--crm-surface)] px-2.5 py-2 text-[13px] text-[var(--crm-text)] focus:outline-none focus:ring-1 focus:ring-emerald-600"
                                        />
                                        <div className="flex items-center justify-end gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    cancelInlineField('notes')
                                                }
                                                className="rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleSaveInlineEdit}
                                                disabled={inlineSaving}
                                                className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                            >
                                                Save
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div>
                                        {notesText ? (
                                            <>
                                                <p
                                                    className={`whitespace-pre-line text-[13px] leading-relaxed text-[var(--crm-text)] ${
                                                        !descriptionExpanded &&
                                                        isNotesLong
                                                            ? 'line-clamp-3'
                                                            : ''
                                                    }`}
                                                >
                                                    {notesText}
                                                </p>
                                                {isNotesLong && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setDescriptionExpanded(
                                                                (prev) => !prev,
                                                            )
                                                        }
                                                        className="mt-1.5 text-[12px] font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                                                    >
                                                        {descriptionExpanded
                                                            ? 'Show less'
                                                            : 'Show more'}
                                                    </button>
                                                )}
                                            </>
                                        ) : (
                                            <p className="text-[12.5px] text-[var(--crm-text-muted)]">
                                                No description added.
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Other Info */}
                            <div className="space-y-3">
                                <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                    Other Info
                                </h2>

                                <div className="space-y-3 text-[12.5px]">
                                    {/* Email Opt Out */}
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[var(--crm-text-muted)]">
                                            Email Opt Out
                                        </span>
                                        <Badge
                                            variant={
                                                contact.email_unsubscribed
                                                    ? 'rose'
                                                    : 'emerald'
                                            }
                                            size="sm"
                                            dot
                                        >
                                            {contact.email_unsubscribed
                                                ? 'Yes'
                                                : 'No'}
                                        </Badge>
                                    </div>

                                    {/* Lead Status */}
                                    <div
                                        onDoubleClick={() =>
                                            startInlineEdit('status_tags')
                                        }
                                        className="group"
                                    >
                                        {inlineEditingFields.status_tags ? (
                                            <div className="space-y-2 rounded-lg border border-emerald-600/30 bg-[var(--crm-surface-muted)]/60 p-2.5">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                        Status &amp; Tags
                                                    </span>
                                                    <div className="flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={
                                                                handleSaveInlineEdit
                                                            }
                                                            title="Save"
                                                            className="inline-flex h-6 w-6 items-center justify-center rounded bg-emerald-600 text-white hover:bg-emerald-700"
                                                        >
                                                            <Check className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                cancelInlineField(
                                                                    'status_tags',
                                                                )
                                                            }
                                                            title="Cancel"
                                                            className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)]"
                                                        >
                                                            <X className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </div>
                                                <select
                                                    autoFocus
                                                    value={
                                                        inlineData.lead_status
                                                    }
                                                    onChange={(e) =>
                                                        setInlineData(
                                                            (prev) => ({
                                                                ...prev,
                                                                lead_status: e
                                                                    .target
                                                                    .value as LeadStatus,
                                                            }),
                                                        )
                                                    }
                                                    onKeyDown={
                                                        handleInlineKeyDown
                                                    }
                                                    className={inlineInputClass}
                                                >
                                                    <option value="new">
                                                        New
                                                    </option>
                                                    <option value="contacted">
                                                        Contacted
                                                    </option>
                                                    <option value="qualified">
                                                        Qualified
                                                    </option>
                                                    <option value="customer">
                                                        Customer
                                                    </option>
                                                    <option value="churned">
                                                        Churned
                                                    </option>
                                                </select>
                                                <input
                                                    type="text"
                                                    value={inlineData.tags_text}
                                                    onChange={(e) =>
                                                        setInlineData(
                                                            (prev) => ({
                                                                ...prev,
                                                                tags_text:
                                                                    e.target
                                                                        .value,
                                                            }),
                                                        )
                                                    }
                                                    onKeyDown={
                                                        handleInlineKeyDown
                                                    }
                                                    placeholder="Tags (comma-separated)"
                                                    className={inlineInputClass}
                                                />
                                            </div>
                                        ) : (
                                            <div className="space-y-3">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-[var(--crm-text-muted)]">
                                                        Lead Status
                                                    </span>
                                                    <div className="flex items-center gap-1">
                                                        <LeadStatusBadge
                                                            status={
                                                                contact.lead_status
                                                            }
                                                            size="sm"
                                                        />
                                                        {canMutate && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    startInlineEdit(
                                                                        'status_tags',
                                                                    )
                                                                }
                                                                title="Edit Status & Tags"
                                                                className="rounded p-1 text-[var(--crm-text-muted)] opacity-0 transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] group-hover:opacity-100 focus:opacity-100"
                                                            >
                                                                <Edit2 className="h-3 w-3" />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Tags */}
                                                <div className="flex items-start justify-between gap-2">
                                                    <span className="shrink-0 pt-0.5 text-[var(--crm-text-muted)]">
                                                        Tags
                                                    </span>
                                                    <div className="flex flex-wrap justify-end gap-1">
                                                        {(contact.tags ?? [])
                                                            .length > 0 ? (
                                                            (
                                                                contact.tags ??
                                                                []
                                                            ).map((tag) => (
                                                                <Badge
                                                                    key={tag}
                                                                    variant="neutral"
                                                                >
                                                                    {tag}
                                                                </Badge>
                                                            ))
                                                        ) : (
                                                            <span className="text-[var(--crm-text-muted)]">
                                                                —
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Owner (Inline Editable) */}
                                    <div
                                        onDoubleClick={() =>
                                            startInlineEdit('owner_id')
                                        }
                                        className="group"
                                    >
                                        {inlineEditingFields.owner_id ? (
                                            <div className="rounded-lg border border-emerald-600/30 bg-[var(--crm-surface-muted)]/60 p-2">
                                                <div className="mb-1 text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                    Contact Owner
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <select
                                                        autoFocus
                                                        value={
                                                            inlineData.owner_id
                                                        }
                                                        onChange={(e) =>
                                                            setInlineData(
                                                                (prev) => ({
                                                                    ...prev,
                                                                    owner_id:
                                                                        e.target
                                                                            .value,
                                                                }),
                                                            )
                                                        }
                                                        onKeyDown={
                                                            handleInlineKeyDown
                                                        }
                                                        className={
                                                            inlineInputClass
                                                        }
                                                    >
                                                        <option value="">
                                                            Unassigned
                                                        </option>
                                                        {members.map((m) => (
                                                            <option
                                                                key={m.id}
                                                                value={m.id}
                                                            >
                                                                {m.name}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <button
                                                        type="button"
                                                        onClick={
                                                            handleSaveInlineEdit
                                                        }
                                                        title="Save"
                                                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-600 text-white hover:bg-emerald-700"
                                                    >
                                                        <Check className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            cancelInlineField(
                                                                'owner_id',
                                                            )
                                                        }
                                                        title="Cancel"
                                                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)]"
                                                    >
                                                        <X className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-[var(--crm-text-muted)]">
                                                    Owner
                                                </span>
                                                <div className="flex items-center gap-1">
                                                    <span className="font-medium text-[var(--crm-text)]">
                                                        {contact.owner?.name ||
                                                            'Unassigned'}
                                                    </span>
                                                    {canMutate && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                startInlineEdit(
                                                                    'owner_id',
                                                                )
                                                            }
                                                            title="Change Owner"
                                                            className="rounded p-1 text-[var(--crm-text-muted)] opacity-0 transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)] group-hover:opacity-100 focus:opacity-100"
                                                        >
                                                            <Edit2 className="h-3 w-3" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Lists */}
                                    <div className="flex items-start justify-between gap-2">
                                        <span className="shrink-0 pt-0.5 text-[var(--crm-text-muted)]">
                                            Lists
                                        </span>
                                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                                            {(contact.contact_lists ?? []).map(
                                                (list) => (
                                                    <span
                                                        key={list.id}
                                                        className="inline-flex items-center gap-1 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text)]"
                                                    >
                                                        <span
                                                            className="h-1.5 w-1.5 rounded-full"
                                                            style={{
                                                                backgroundColor:
                                                                    list.color ||
                                                                    '#059669',
                                                            }}
                                                        />
                                                        {list.name}
                                                        {canMutate && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    router.delete(
                                                                        `/contact-lists/${list.id}/members/${contact.id}`,
                                                                        {
                                                                            preserveScroll:
                                                                                true,
                                                                        },
                                                                    )
                                                                }
                                                                title={`Remove from ${list.name}`}
                                                                className="rounded-full p-0.5 text-[var(--crm-text-muted)] hover:text-rose-600"
                                                            >
                                                                <X className="h-2.5 w-2.5" />
                                                            </button>
                                                        )}
                                                    </span>
                                                ),
                                            )}
                                            {canMutate && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setGroupAssignOpen(true)
                                                    }
                                                    className="inline-flex items-center gap-0.5 rounded-full border border-dashed border-[var(--crm-border-strong)] px-2 py-0.5 text-[11px] font-medium text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400"
                                                >
                                                    <Plus className="h-2.5 w-2.5" />
                                                    Add
                                                </button>
                                            )}
                                            {!canMutate &&
                                                (contact.contact_lists ?? [])
                                                    .length === 0 && (
                                                    <span className="text-[var(--crm-text-muted)]">
                                                        —
                                                    </span>
                                                )}
                                        </div>
                                    </div>

                                    {/* Portal Access */}
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[var(--crm-text-muted)]">
                                            Portal Access
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            <Badge
                                                variant={
                                                    contact.portal_enabled
                                                        ? 'emerald'
                                                        : 'neutral'
                                                }
                                                size="sm"
                                                dot
                                            >
                                                {contact.portal_enabled
                                                    ? 'Active'
                                                    : 'Disabled'}
                                            </Badge>
                                            {canMutate && !contact.is_lead && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setPortalEmail(
                                                            contact.email ?? '',
                                                        );
                                                        setPortalEnabled(
                                                            Boolean(
                                                                contact.portal_enabled ??
                                                                    true,
                                                            ),
                                                        );
                                                        setPortalError(null);
                                                        setPortalModalOpen(
                                                            true,
                                                        );
                                                    }}
                                                    className="text-[11.5px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                >
                                                    Manage
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Tenant / Landlord Summary Card (only when Properties module is enabled) */}
                            {showPropertiesField && (
                                <div className="space-y-2.5 border-b border-[var(--crm-border)] pb-5">
                                    <div className="flex items-center justify-between">
                                        <h2 className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                            <Home className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                            Tenant &amp; Property Summary
                                        </h2>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setActiveTab('properties')
                                            }
                                            className="text-[11.5px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                                        >
                                            Open Tab
                                        </button>
                                    </div>

                                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3 text-[12.5px]">
                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[var(--crm-text-muted)]">
                                                    Properties Renting
                                                </span>
                                                <span className="font-semibold tabular-nums text-[var(--crm-text)]">
                                                    {rentedProperties.length}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between">
                                                <span className="text-[var(--crm-text-muted)]">
                                                    Active Leases
                                                </span>
                                                <span className="font-semibold tabular-nums text-[var(--crm-text)]">
                                                    {
                                                        activeTenancyAgreements.length
                                                    }
                                                </span>
                                            </div>
                                            {propertyPayments.length > 0 && (
                                                <div className="flex items-center justify-between">
                                                    <span className="text-[var(--crm-text-muted)]">
                                                        Due / Upcoming Rent
                                                    </span>
                                                    <span
                                                        className={`font-semibold tabular-nums ${
                                                            overduePaymentsCount >
                                                            0
                                                                ? 'text-rose-600 dark:text-rose-400'
                                                                : 'text-[var(--crm-text)]'
                                                        }`}
                                                    >
                                                        {formatMoneyWithCurrency(
                                                            totalRentDue,
                                                            tenancyCurrency,
                                                        )}
                                                    </span>
                                                </div>
                                            )}
                                            {ownedProperties.length > 0 && (
                                                <div className="flex items-center justify-between">
                                                    <span className="text-[var(--crm-text-muted)]">
                                                        Owned Properties
                                                    </span>
                                                    <span className="font-semibold tabular-nums text-[var(--crm-text)]">
                                                        {ownedProperties.length}
                                                    </span>
                                                </div>
                                            )}
                                        </div>

                                        {rentedProperties.length > 0 && (
                                            <div className="mt-2.5 space-y-1.5 border-t border-[var(--crm-border)] pt-2.5">
                                                {rentedProperties
                                                    .slice(0, 2)
                                                    .map((prop) => (
                                                        <Link
                                                            key={prop.id}
                                                            href={`/properties/${prop.id}`}
                                                            className="flex items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] transition hover:border-emerald-600/50"
                                                        >
                                                            <div className="min-w-0">
                                                                <div className="truncate font-semibold text-sky-600 dark:text-sky-400">
                                                                    {prop.code}{' '}
                                                                    &middot;{' '}
                                                                    {prop.name}
                                                                </div>
                                                                <div className="truncate text-[11px] text-[var(--crm-text-muted)]">
                                                                    {prop.unit_number
                                                                        ? `Unit ${prop.unit_number} • `
                                                                        : ''}
                                                                    {prop.city ||
                                                                        formatHumanLabel(
                                                                            prop.property_type,
                                                                        )}
                                                                </div>
                                                            </div>
                                                            {renderDaysRemainingBadge(
                                                                prop
                                                                    .current_agreement
                                                                    ?.days_remaining ??
                                                                    prop.days_until_expiry,
                                                            )}
                                                        </Link>
                                                    ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Custom Fields */}
                            <div className="pt-1">
                                <CustomFieldsCard
                                    entityType="contact"
                                    entityId={contact.id}
                                    canEdit={canMutate}
                                />
                            </div>

                            {/* Sticky Save/Cancel bar if multiple inline edits open */}
                            {hasActiveInlineEdit && (
                                <div className="flex items-center justify-end gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-2">
                                    <button
                                        type="button"
                                        onClick={handleCancelAllInlineEdit}
                                        className="rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="button"
                                        disabled={inlineSaving}
                                        onClick={handleSaveInlineEdit}
                                        className="rounded-md bg-emerald-600 px-3.5 py-1 text-[12px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                    >
                                        {inlineSaving
                                            ? 'Saving...'
                                            : 'Save Changes'}
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Bottom Last Modified timestamp */}
                        <div className="mt-6 border-t border-[var(--crm-border)] pt-3.5 text-[11.5px] text-[var(--crm-text-muted)]">
                            <div className="flex items-center gap-1.5">
                                <Clock className="h-3.5 w-3.5 shrink-0" />
                                <span>
                                    Last Modified on{' '}
                                    {formatDateTime(
                                        contact.updated_at ||
                                            contact.created_at,
                                    )}
                                </span>
                            </div>
                        </div>
                    </aside>

                    {/* Right Tabbed Workspace */}
                    <section className="flex min-w-0 flex-1 flex-col">
                        {/* Horizontal Underline Tab Bar */}
                        <div className="flex items-center gap-6 overflow-x-auto border-b border-[var(--crm-border)] px-5">
                            {tabs.map((tab) => {
                                const active = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveTab(tab.id)}
                                        className={`relative inline-flex shrink-0 items-center gap-2 border-b-2 py-3.5 text-[13.5px] transition ${
                                            active
                                                ? 'border-emerald-600 font-semibold text-emerald-700 dark:border-emerald-500 dark:text-emerald-400'
                                                : 'border-transparent font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                        }`}
                                    >
                                        <span>{tab.label}</span>
                                        {typeof tab.count === 'number' && (
                                            <span
                                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                                    active
                                                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                                        : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                                }`}
                                            >
                                                {tab.count}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Tab Content Area */}
                        <div className="flex-1 p-5">
                            {/* TAB 1: TIMELINE */}
                            {activeTab === 'timeline' && (
                                <div className="space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div>
                                            <h3 className="text-[14.5px] font-semibold text-[var(--crm-text)]">
                                                History
                                            </h3>
                                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                                                Chronological log of calls,
                                                emails, meetings, and notes.
                                            </p>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                            <label className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] text-[var(--crm-text-muted)]">
                                                <span>Filter:</span>
                                                <select
                                                    value={timelineFilter}
                                                    onChange={(e) =>
                                                        setTimelineFilter(
                                                            e.target
                                                                .value as TimelineFilter,
                                                        )
                                                    }
                                                    className="bg-transparent font-semibold text-[var(--crm-text)] focus:outline-none"
                                                >
                                                    <option value="all">
                                                        All
                                                    </option>
                                                    <option value="call">
                                                        Calls
                                                    </option>
                                                    <option value="email">
                                                        Emails
                                                    </option>
                                                    <option value="meeting">
                                                        Meetings
                                                    </option>
                                                    <option value="note">
                                                        Notes
                                                    </option>
                                                </select>
                                            </label>

                                            <button
                                                type="button"
                                                onClick={() =>
                                                    router.reload({
                                                        only: ['contact'],
                                                    })
                                                }
                                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-medium text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                            >
                                                <RefreshCw className="h-3.5 w-3.5" />
                                                Refresh
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() =>
                                                    openAiCopilot({
                                                        type: 'contact',
                                                        id: contact.id,
                                                        label: `${contact.name}${contact.company ? ` (${contact.company.name})` : ''}`,
                                                        autoSummarize: true,
                                                    })
                                                }
                                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 text-[12px] font-medium text-sky-600 transition hover:bg-[var(--crm-surface-muted)] dark:text-sky-400"
                                            >
                                                <Sparkles className="h-3.5 w-3.5" />
                                                AI Summary
                                            </button>
                                        </div>
                                    </div>

                                    {filteredTimelineActivities.length === 0 ? (
                                        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--crm-border)] py-12 text-center">
                                            <Activity className="h-8 w-8 text-[var(--crm-text-muted)]/50" />
                                            <p className="mt-2.5 text-[13.5px] font-medium text-[var(--crm-text)]">
                                                No timeline history yet
                                            </p>
                                            <p className="mt-1 max-w-sm text-[12px] text-[var(--crm-text-muted)]">
                                                Send an email, log a call or
                                                note, or schedule a meeting to
                                                build this contact&apos;s
                                                timeline.
                                            </p>
                                            {canMutate && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setActiveTab(
                                                            'activities',
                                                        )
                                                    }
                                                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700"
                                                >
                                                    <Plus className="h-3.5 w-3.5" />
                                                    Log Activity
                                                </button>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="space-y-2.5">
                                            {filteredTimelineActivities.map(
                                                renderActivityCard,
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* TAB: PROPERTIES & TENANCY (ONLY WHEN MODULE ENABLED) */}
                            {showPropertiesField && activeTab === 'properties' && (
                                <div className="space-y-6">
                                    {/* KPI Strip */}
                                    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 p-3.5">
                                            <div className="flex items-center justify-between text-[12px] text-[var(--crm-text-muted)]">
                                                <span>Currently Renting</span>
                                                <Home className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                            </div>
                                            <div className="mt-1 text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                                                {rentedProperties.length}
                                            </div>
                                            <div className="mt-0.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                {activeTenancyAgreements.length}{' '}
                                                active agreement
                                                {activeTenancyAgreements.length ===
                                                1
                                                    ? ''
                                                    : 's'}
                                            </div>
                                        </div>

                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 p-3.5">
                                            <div className="flex items-center justify-between text-[12px] text-[var(--crm-text-muted)]">
                                                <span>Total Rent Paid</span>
                                                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                            </div>
                                            <div className="mt-1 text-[18px] font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                                                {formatMoneyWithCurrency(
                                                    totalRentPaid,
                                                    tenancyCurrency,
                                                )}
                                            </div>
                                            <div className="mt-0.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                {
                                                    propertyPayments.filter(
                                                        (p) =>
                                                            p.status === 'paid',
                                                    ).length
                                                }{' '}
                                                settled payment
                                                {propertyPayments.filter(
                                                    (p) => p.status === 'paid',
                                                ).length === 1
                                                    ? ''
                                                    : 's'}
                                            </div>
                                        </div>

                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 p-3.5">
                                            <div className="flex items-center justify-between text-[12px] text-[var(--crm-text-muted)]">
                                                <span>Upcoming / Due Rent</span>
                                                <CreditCard className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                                            </div>
                                            <div
                                                className={`mt-1 text-[18px] font-bold tabular-nums ${
                                                    overduePaymentsCount > 0
                                                        ? 'text-rose-600 dark:text-rose-400'
                                                        : 'text-[var(--crm-text)]'
                                                }`}
                                            >
                                                {formatMoneyWithCurrency(
                                                    totalRentDue,
                                                    tenancyCurrency,
                                                )}
                                            </div>
                                            <div className="mt-0.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                {overduePaymentsCount > 0
                                                    ? `${overduePaymentsCount} overdue installment${overduePaymentsCount === 1 ? '' : 's'}`
                                                    : 'Scheduled balance'}
                                            </div>
                                        </div>

                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 p-3.5">
                                            <div className="flex items-center justify-between text-[12px] text-[var(--crm-text-muted)]">
                                                <span>
                                                    Owned / Maintenance
                                                </span>
                                                <Wrench className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                                            </div>
                                            <div className="mt-1 text-[18px] font-bold tabular-nums text-[var(--crm-text)]">
                                                {ownedProperties.length} /{' '}
                                                {propertyMaintenances.length}
                                            </div>
                                            <div className="mt-0.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                Owned units &amp; requests
                                            </div>
                                        </div>
                                    </div>

                                    {/* 1. Properties Currently Renting */}
                                    <div className="space-y-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                                    Properties Currently Renting
                                                    ({rentedProperties.length})
                                                </h3>
                                                <p className="text-[12px] text-[var(--crm-text-muted)]">
                                                    Active units leased or
                                                    rented by {contact.name}.
                                                </p>
                                            </div>
                                            <Link
                                                href="/properties"
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <Building2 className="h-3.5 w-3.5 text-emerald-600" />
                                                All Properties
                                            </Link>
                                        </div>

                                        {rentedProperties.length === 0 ? (
                                            <div className="rounded-xl border border-dashed border-[var(--crm-border)] py-8 text-center">
                                                <Home className="mx-auto h-7 w-7 text-[var(--crm-text-muted)]/50" />
                                                <p className="mt-2 text-[13px] font-medium text-[var(--crm-text)]">
                                                    No properties currently
                                                    rented
                                                </p>
                                                <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                                    Activate a lease or rental
                                                    agreement for this contact
                                                    to track occupied units
                                                    here.
                                                </p>
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                                                {rentedProperties.map(
                                                    (prop) => {
                                                        const agr =
                                                            prop.current_agreement;
                                                        const rentAmount =
                                                            agr?.rental_amount ??
                                                            prop.lease_amount ??
                                                            prop.monthly_rent;
                                                        const rentFreq =
                                                            agr?.payment_frequency ??
                                                            prop.rental_frequency ??
                                                            prop.lease_frequency ??
                                                            'monthly';
                                                        const startDate =
                                                            agr?.start_date ??
                                                            prop.lease_start_date;
                                                        const endDate =
                                                            agr?.end_date ??
                                                            prop.lease_end_date;
                                                        const renewalDate =
                                                            agr?.next_renewal_date ??
                                                            prop.next_renewal_date ??
                                                            endDate;
                                                        const daysRem =
                                                            agr?.days_remaining ??
                                                            prop.days_until_expiry;
                                                        const locationParts = [
                                                            prop.unit_number
                                                                ? `Unit ${prop.unit_number}`
                                                                : null,
                                                            prop.building_name,
                                                            prop.address,
                                                            prop.city,
                                                        ].filter(Boolean);

                                                        return (
                                                            <div
                                                                key={prop.id}
                                                                className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 transition hover:border-emerald-600/40"
                                                            >
                                                                <div className="flex items-start justify-between gap-2">
                                                                    <div className="min-w-0">
                                                                        <div className="flex flex-wrap items-center gap-2">
                                                                            <span className="font-mono text-[11.5px] font-semibold text-[var(--crm-text-muted)]">
                                                                                {
                                                                                    prop.code
                                                                                }
                                                                            </span>
                                                                            <Badge
                                                                                variant={
                                                                                    PROPERTY_STATUS_VARIANTS[
                                                                                        prop
                                                                                            .status
                                                                                    ] ??
                                                                                    'indigo'
                                                                                }
                                                                                size="sm"
                                                                                dot
                                                                            >
                                                                                {prop.status ===
                                                                                'leased'
                                                                                    ? 'Occupied'
                                                                                    : formatHumanLabel(
                                                                                          prop.status,
                                                                                      )}
                                                                            </Badge>
                                                                            <Badge
                                                                                variant="neutral"
                                                                                size="sm"
                                                                            >
                                                                                {formatHumanLabel(
                                                                                    prop.property_type,
                                                                                )}
                                                                            </Badge>
                                                                        </div>
                                                                        <Link
                                                                            href={`/properties/${prop.id}`}
                                                                            className="mt-1 block truncate text-[14.5px] font-semibold text-sky-600 hover:underline dark:text-sky-400"
                                                                        >
                                                                            {
                                                                                prop.name
                                                                            }
                                                                        </Link>
                                                                        {locationParts.length >
                                                                            0 && (
                                                                            <p className="mt-0.5 flex items-center gap-1 text-[12px] text-[var(--crm-text-muted)]">
                                                                                <MapPin className="h-3.5 w-3.5 shrink-0" />
                                                                                <span className="truncate">
                                                                                    {locationParts.join(
                                                                                        ' • ',
                                                                                    )}
                                                                                </span>
                                                                            </p>
                                                                        )}
                                                                    </div>
                                                                    <div className="shrink-0 text-right">
                                                                        <div className="text-[14px] font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                                                                            {formatMoneyWithCurrency(
                                                                                rentAmount,
                                                                                agr?.currency ||
                                                                                    prop.currency,
                                                                            )}
                                                                        </div>
                                                                        <div className="text-[11px] capitalize text-[var(--crm-text-muted)]">
                                                                            per{' '}
                                                                            {formatHumanLabel(
                                                                                rentFreq,
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                </div>

                                                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--crm-border)] pt-2.5 text-[12px]">
                                                                    <div className="text-[var(--crm-text-muted)]">
                                                                        <span>
                                                                            Term:{' '}
                                                                            <strong className="text-[var(--crm-text)]">
                                                                                {formatShortDate(
                                                                                    startDate,
                                                                                )}
                                                                            </strong>{' '}
                                                                            –{' '}
                                                                            <strong className="text-[var(--crm-text)]">
                                                                                {formatShortDate(
                                                                                    endDate,
                                                                                )}
                                                                            </strong>
                                                                        </span>
                                                                        {renewalDate && (
                                                                            <span className="ml-2">
                                                                                &middot;
                                                                                Renewal:{' '}
                                                                                <strong className="text-[var(--crm-text)]">
                                                                                    {formatShortDate(
                                                                                        renewalDate,
                                                                                    )}
                                                                                </strong>
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    {renderDaysRemainingBadge(
                                                                        daysRem,
                                                                    )}
                                                                </div>
                                                            </div>
                                                        );
                                                    },
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {/* 2. Lease & Rental Agreements (Contracts) */}
                                    <div className="space-y-3 border-t border-[var(--crm-border)] pt-5">
                                        <div>
                                            <h3 className="inline-flex items-center gap-2 text-[14px] font-semibold text-[var(--crm-text)]">
                                                <FileSignature className="h-4 w-4 text-emerald-600" />
                                                Lease &amp; Rental Agreements (
                                                {propertyAgreements.length})
                                            </h3>
                                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                                                Active, renewed, and historical
                                                tenancy contracts linked to this
                                                contact.
                                            </p>
                                        </div>

                                        {propertyAgreements.length === 0 ? (
                                            <div className="rounded-xl border border-dashed border-[var(--crm-border)] py-7 text-center text-[12.5px] text-[var(--crm-text-muted)]">
                                                No rental or lease agreements
                                                recorded yet.
                                            </div>
                                        ) : (
                                            <div className="overflow-x-auto rounded-xl border border-[var(--crm-border)]">
                                                <table className="w-full border-collapse text-left text-[12.5px]">
                                                    <thead>
                                                        <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                                            <th className="px-3.5 py-2.5">
                                                                Agreement
                                                            </th>
                                                            <th className="px-3 py-2.5">
                                                                Property
                                                            </th>
                                                            <th className="px-3 py-2.5">
                                                                Type
                                                            </th>
                                                            <th className="px-3 py-2.5">
                                                                Rent &amp;
                                                                Frequency
                                                            </th>
                                                            <th className="px-3 py-2.5">
                                                                Deposit
                                                            </th>
                                                            <th className="px-3 py-2.5">
                                                                Period / Renewal
                                                            </th>
                                                            <th className="px-3 py-2.5">
                                                                Remaining
                                                            </th>
                                                            <th className="px-3.5 py-2.5">
                                                                Status
                                                            </th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                                        {propertyAgreements.map(
                                                            (agr) => {
                                                                const isLandlord =
                                                                    agr.landlord_contact_id ===
                                                                    contact.id;
                                                                return (
                                                                    <tr
                                                                        key={
                                                                            agr.id
                                                                        }
                                                                        className="hover:bg-[var(--crm-surface-muted)]/40"
                                                                    >
                                                                        <td className="px-3.5 py-2.5">
                                                                            <div className="flex items-center gap-1.5 font-semibold text-[var(--crm-text)]">
                                                                                <span>
                                                                                    {
                                                                                        agr.agreement_number
                                                                                    }
                                                                                </span>
                                                                                <Badge
                                                                                    variant="neutral"
                                                                                    size="sm"
                                                                                >
                                                                                    v
                                                                                    {agr.version ||
                                                                                        1}
                                                                                </Badge>
                                                                            </div>
                                                                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                                                Role:{' '}
                                                                                {isLandlord
                                                                                    ? 'Landlord'
                                                                                    : 'Tenant'}
                                                                            </div>
                                                                        </td>
                                                                        <td className="px-3 py-2.5">
                                                                            {agr.property ? (
                                                                                <div>
                                                                                    <Link
                                                                                        href={`/properties/${agr.property.id}`}
                                                                                        className="font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                                                    >
                                                                                        {
                                                                                            agr
                                                                                                .property
                                                                                                .code
                                                                                        }{' '}
                                                                                        &middot;{' '}
                                                                                        {
                                                                                            agr
                                                                                                .property
                                                                                                .name
                                                                                        }
                                                                                    </Link>
                                                                                    <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                                                        {[
                                                                                            agr
                                                                                                .property
                                                                                                .unit_number
                                                                                                ? `Unit ${agr.property.unit_number}`
                                                                                                : null,
                                                                                            agr
                                                                                                .property
                                                                                                .city,
                                                                                        ]
                                                                                            .filter(
                                                                                                Boolean,
                                                                                            )
                                                                                            .join(
                                                                                                ' • ',
                                                                                            )}
                                                                                    </div>
                                                                                </div>
                                                                            ) : (
                                                                                '—'
                                                                            )}
                                                                        </td>
                                                                        <td className="px-3 py-2.5 capitalize text-[var(--crm-text)]">
                                                                            {
                                                                                agr.rental_type
                                                                            }
                                                                        </td>
                                                                        <td className="px-3 py-2.5">
                                                                            <div className="font-semibold tabular-nums text-[var(--crm-text)]">
                                                                                {formatMoneyWithCurrency(
                                                                                    agr.rental_amount,
                                                                                    agr.currency,
                                                                                )}
                                                                            </div>
                                                                            <div className="text-[11px] capitalize text-[var(--crm-text-muted)]">
                                                                                {formatHumanLabel(
                                                                                    agr.payment_frequency,
                                                                                )}
                                                                            </div>
                                                                        </td>
                                                                        <td className="px-3 py-2.5 tabular-nums text-[var(--crm-text)]">
                                                                            {agr.security_deposit
                                                                                ? formatMoneyWithCurrency(
                                                                                      agr.security_deposit,
                                                                                      agr.currency,
                                                                                  )
                                                                                : '—'}
                                                                        </td>
                                                                        <td className="px-3 py-2.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                                            <div>
                                                                                {formatShortDate(
                                                                                    agr.start_date,
                                                                                )}{' '}
                                                                                –{' '}
                                                                                {formatShortDate(
                                                                                    agr.end_date,
                                                                                )}
                                                                            </div>
                                                                            {agr.next_renewal_date && (
                                                                                <div>
                                                                                    Renewal:{' '}
                                                                                    {formatShortDate(
                                                                                        agr.next_renewal_date,
                                                                                    )}
                                                                                </div>
                                                                            )}
                                                                        </td>
                                                                        <td className="px-3 py-2.5">
                                                                            {[
                                                                                'active',
                                                                                'expiring_soon',
                                                                                'renewal_pending',
                                                                                'expired',
                                                                            ].includes(
                                                                                agr.status,
                                                                            )
                                                                                ? renderDaysRemainingBadge(
                                                                                      agr.days_remaining,
                                                                                  )
                                                                                : '—'}
                                                                        </td>
                                                                        <td className="px-3.5 py-2.5">
                                                                            <Badge
                                                                                variant={
                                                                                    AGREEMENT_STATUS_VARIANTS[
                                                                                        agr
                                                                                            .status
                                                                                    ] ??
                                                                                    'neutral'
                                                                                }
                                                                                size="sm"
                                                                                dot
                                                                            >
                                                                                {formatHumanLabel(
                                                                                    agr.status,
                                                                                )}
                                                                            </Badge>
                                                                        </td>
                                                                    </tr>
                                                                );
                                                            },
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>

                                    {/* 3. Rent Payments & Schedule */}
                                    <div className="space-y-3 border-t border-[var(--crm-border)] pt-5">
                                        <div>
                                            <h3 className="inline-flex items-center gap-2 text-[14px] font-semibold text-[var(--crm-text)]">
                                                <Receipt className="h-4 w-4 text-sky-600" />
                                                Rent Payments &amp; Schedule (
                                                {propertyPayments.length})
                                            </h3>
                                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                                                Installment schedule, paid rent
                                                receipts, and overdue balances.
                                            </p>
                                        </div>

                                        {propertyPayments.length === 0 ? (
                                            <div className="rounded-xl border border-dashed border-[var(--crm-border)] py-7 text-center text-[12.5px] text-[var(--crm-text-muted)]">
                                                No rent payment installments
                                                recorded yet.
                                            </div>
                                        ) : (
                                            <div className="overflow-x-auto rounded-xl border border-[var(--crm-border)]">
                                                <table className="w-full border-collapse text-left text-[12.5px]">
                                                    <thead>
                                                        <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wide text-[var(--crm-text-muted)]">
                                                            <th className="px-3.5 py-2.5">
                                                                Due Date
                                                            </th>
                                                            <th className="px-3 py-2.5">
                                                                Paid Date
                                                            </th>
                                                            <th className="px-3 py-2.5">
                                                                Property /
                                                                Agreement
                                                            </th>
                                                            <th className="px-3 py-2.5 text-right">
                                                                Amount Due
                                                            </th>
                                                            <th className="px-3 py-2.5 text-right">
                                                                Amount Paid
                                                            </th>
                                                            <th className="px-3 py-2.5">
                                                                Method / Ref
                                                            </th>
                                                            <th className="px-3.5 py-2.5">
                                                                Status
                                                            </th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                                        {propertyPayments.map(
                                                            (pay) => (
                                                                <tr
                                                                    key={pay.id}
                                                                    className="hover:bg-[var(--crm-surface-muted)]/40"
                                                                >
                                                                    <td className="px-3.5 py-2.5 font-medium text-[var(--crm-text)]">
                                                                        {formatShortDate(
                                                                            pay.due_date,
                                                                        )}
                                                                    </td>
                                                                    <td className="px-3 py-2.5 text-[var(--crm-text-muted)]">
                                                                        {formatShortDate(
                                                                            pay.paid_date,
                                                                        )}
                                                                    </td>
                                                                    <td className="px-3 py-2.5">
                                                                        {pay.property ? (
                                                                            <Link
                                                                                href={`/properties/${pay.property.id}`}
                                                                                className="font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                                            >
                                                                                {
                                                                                    pay
                                                                                        .property
                                                                                        .code
                                                                                }{' '}
                                                                                &middot;{' '}
                                                                                {
                                                                                    pay
                                                                                        .property
                                                                                        .name
                                                                                }
                                                                            </Link>
                                                                        ) : (
                                                                            '—'
                                                                        )}
                                                                        {pay.agreement && (
                                                                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                                                {
                                                                                    pay
                                                                                        .agreement
                                                                                        .agreement_number
                                                                                }
                                                                            </div>
                                                                        )}
                                                                    </td>
                                                                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-[var(--crm-text)]">
                                                                        {formatMoneyWithCurrency(
                                                                            pay.amount_due,
                                                                            pay.currency,
                                                                        )}
                                                                    </td>
                                                                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                                                                        {formatMoneyWithCurrency(
                                                                            pay.amount_paid,
                                                                            pay.currency,
                                                                        )}
                                                                    </td>
                                                                    <td className="px-3 py-2.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                                        <div>
                                                                            {pay.payment_method
                                                                                ? formatHumanLabel(
                                                                                      pay.payment_method,
                                                                                  )
                                                                                : '—'}
                                                                        </div>
                                                                        {pay.reference && (
                                                                            <div className="truncate font-mono text-[11px]">
                                                                                Ref:{' '}
                                                                                {
                                                                                    pay.reference
                                                                                }
                                                                            </div>
                                                                        )}
                                                                        {pay.invoice && (
                                                                            <Link
                                                                                href={`/invoices/${pay.invoice.id}`}
                                                                                className="text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                                            >
                                                                                {
                                                                                    pay
                                                                                        .invoice
                                                                                        .number
                                                                                }
                                                                            </Link>
                                                                        )}
                                                                    </td>
                                                                    <td className="px-3.5 py-2.5">
                                                                        <Badge
                                                                            variant={
                                                                                PAYMENT_STATUS_VARIANTS[
                                                                                    pay
                                                                                        .status
                                                                                ] ??
                                                                                'neutral'
                                                                            }
                                                                            size="sm"
                                                                            dot
                                                                        >
                                                                            {formatHumanLabel(
                                                                                pay.status,
                                                                            )}
                                                                        </Badge>
                                                                    </td>
                                                                </tr>
                                                            ),
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>

                                    {/* 4. Owned Properties & Maintenance Requests */}
                                    <div className="grid grid-cols-1 gap-5 border-t border-[var(--crm-border)] pt-5 xl:grid-cols-2">
                                        {/* Owned Properties */}
                                        <div className="space-y-3">
                                            <h3 className="inline-flex items-center gap-2 text-[14px] font-semibold text-[var(--crm-text)]">
                                                <Building2 className="h-4 w-4 text-emerald-600" />
                                                Owned Properties (
                                                {ownedProperties.length})
                                            </h3>
                                            {ownedProperties.length === 0 ? (
                                                <div className="rounded-xl border border-dashed border-[var(--crm-border)] py-6 text-center text-[12px] text-[var(--crm-text-muted)]">
                                                    No owned properties linked
                                                    to this contact.
                                                </div>
                                            ) : (
                                                <div className="divide-y divide-[var(--crm-border)] rounded-xl border border-[var(--crm-border)]">
                                                    {ownedProperties.map(
                                                        (prop) => (
                                                            <div
                                                                key={prop.id}
                                                                className="flex items-center justify-between gap-3 p-3.5 text-[12.5px]"
                                                            >
                                                                <div className="min-w-0">
                                                                    <Link
                                                                        href={`/properties/${prop.id}`}
                                                                        className="block truncate font-semibold text-sky-600 hover:underline dark:text-sky-400"
                                                                    >
                                                                        {
                                                                            prop.code
                                                                        }{' '}
                                                                        &middot;{' '}
                                                                        {
                                                                            prop.name
                                                                        }
                                                                    </Link>
                                                                    <div className="mt-0.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                                        {formatHumanLabel(
                                                                            prop.property_type,
                                                                        )}
                                                                        {prop.city
                                                                            ? ` • ${prop.city}`
                                                                            : ''}
                                                                        {prop.tenant_contact
                                                                            ? ` • Tenant: ${prop.tenant_contact.name}`
                                                                            : ''}
                                                                    </div>
                                                                </div>
                                                                <Badge
                                                                    variant={
                                                                        PROPERTY_STATUS_VARIANTS[
                                                                            prop
                                                                                .status
                                                                        ] ??
                                                                        'neutral'
                                                                    }
                                                                    size="sm"
                                                                    dot
                                                                >
                                                                    {formatHumanLabel(
                                                                        prop.status,
                                                                    )}
                                                                </Badge>
                                                            </div>
                                                        ),
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        {/* Maintenance Requests */}
                                        <div className="space-y-3">
                                            <h3 className="inline-flex items-center gap-2 text-[14px] font-semibold text-[var(--crm-text)]">
                                                <Wrench className="h-4 w-4 text-amber-600" />
                                                Maintenance Requests (
                                                {propertyMaintenances.length})
                                            </h3>
                                            {propertyMaintenances.length ===
                                            0 ? (
                                                <div className="rounded-xl border border-dashed border-[var(--crm-border)] py-6 text-center text-[12px] text-[var(--crm-text-muted)]">
                                                    No maintenance tickets for
                                                    linked properties.
                                                </div>
                                            ) : (
                                                <div className="divide-y divide-[var(--crm-border)] rounded-xl border border-[var(--crm-border)]">
                                                    {propertyMaintenances.map(
                                                        (m) => (
                                                            <div
                                                                key={m.id}
                                                                className="space-y-1 p-3.5 text-[12.5px]"
                                                            >
                                                                <div className="flex items-start justify-between gap-2">
                                                                    <div className="min-w-0">
                                                                        <div className="truncate font-semibold text-[var(--crm-text)]">
                                                                            {
                                                                                m.title
                                                                            }
                                                                        </div>
                                                                        {m.property && (
                                                                            <Link
                                                                                href={`/properties/${m.property.id}`}
                                                                                className="text-[11.5px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                                            >
                                                                                {
                                                                                    m
                                                                                        .property
                                                                                        .code
                                                                                }{' '}
                                                                                &middot;{' '}
                                                                                {
                                                                                    m
                                                                                        .property
                                                                                        .name
                                                                                }
                                                                            </Link>
                                                                        )}
                                                                    </div>
                                                                    <div className="flex shrink-0 items-center gap-1.5">
                                                                        <PriorityBadge
                                                                            priority={
                                                                                m.priority
                                                                            }
                                                                        />
                                                                        <Badge
                                                                            variant={
                                                                                MAINTENANCE_STATUS_VARIANTS[
                                                                                    m
                                                                                        .status
                                                                                ] ??
                                                                                'neutral'
                                                                            }
                                                                            size="sm"
                                                                            dot
                                                                        >
                                                                            {formatHumanLabel(
                                                                                m.status,
                                                                            )}
                                                                        </Badge>
                                                                    </div>
                                                                </div>
                                                                <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                                    {formatHumanLabel(
                                                                        m.category,
                                                                    )}
                                                                    {m.reported_date
                                                                        ? ` • Reported ${formatShortDate(m.reported_date)}`
                                                                        : ''}
                                                                    {m.scheduled_date
                                                                        ? ` • Scheduled ${formatShortDate(m.scheduled_date)}`
                                                                        : ''}
                                                                    {m.completion_date
                                                                        ? ` • Completed ${formatShortDate(m.completion_date)}`
                                                                        : ''}
                                                                </div>
                                                            </div>
                                                        ),
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* TAB 2: NOTES */}
                            {activeTab === 'notes' && (
                                <div className="space-y-4">
                                    {canMutate && (
                                        <form
                                            onSubmit={handleQuickNoteSubmit}
                                            className="space-y-2.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-4"
                                        >
                                            <input
                                                type="text"
                                                value={
                                                    activityForm.data.subject
                                                }
                                                onChange={(e) =>
                                                    activityForm.setData(
                                                        'subject',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="Note title (optional)"
                                                className={inputClass}
                                            />
                                            <textarea
                                                rows={3}
                                                required
                                                value={activityForm.data.body}
                                                onChange={(e) =>
                                                    activityForm.setData(
                                                        'body',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="Write a note about this contact..."
                                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                                            />
                                            <div className="flex justify-end">
                                                <button
                                                    type="submit"
                                                    disabled={
                                                        activityForm.processing
                                                    }
                                                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                                >
                                                    <Plus className="h-3.5 w-3.5" />
                                                    Add Note
                                                </button>
                                            </div>
                                        </form>
                                    )}

                                    {noteActivities.length === 0 ? (
                                        <div className="rounded-xl border border-dashed border-[var(--crm-border)] py-12 text-center">
                                            <MessageSquare className="mx-auto h-7 w-7 text-[var(--crm-text-muted)]/50" />
                                            <p className="mt-2 text-[13.5px] font-medium text-[var(--crm-text)]">
                                                No notes yet
                                            </p>
                                            <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                                Capture call summaries,
                                                preferences, or follow-up
                                                reminders above.
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="space-y-2.5">
                                            {noteActivities.map(
                                                renderActivityCard,
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* TAB 3: ACTIVITIES */}
                            {activeTab === 'activities' && (
                                <div className="space-y-4">
                                    {/* Quick Action Buttons */}
                                    <div className="flex flex-wrap items-center gap-2">
                                        <a
                                            href={
                                                contact.phone
                                                    ? `tel:${contact.phone}`
                                                    : undefined
                                            }
                                            onClick={(e) => {
                                                if (!contact.phone) {
                                                    e.preventDefault();
                                                    activityForm.setData(
                                                        'type',
                                                        'call',
                                                    );
                                                }
                                            }}
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Phone className="h-3.5 w-3.5 text-emerald-600" />
                                            Call
                                        </a>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setScheduleModalOpen(true)
                                            }
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Calendar className="h-3.5 w-3.5 text-violet-600" />
                                            Schedule Meeting
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setWhatsappModalOpen(true)
                                            }
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <MessageSquare className="h-3.5 w-3.5 text-emerald-600" />
                                            Send WhatsApp
                                        </button>
                                    </div>

                                    {canMutate && (
                                        <form
                                            onSubmit={handleLogActivity}
                                            className="space-y-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-4"
                                        >
                                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                                                <select
                                                    value={
                                                        activityForm.data.type
                                                    }
                                                    onChange={(e) =>
                                                        activityForm.setData(
                                                            'type',
                                                            e.target
                                                                .value as ActivityType,
                                                        )
                                                    }
                                                    className={inputClass}
                                                >
                                                    <option value="note">
                                                        Note
                                                    </option>
                                                    <option value="call">
                                                        Call
                                                    </option>
                                                    <option value="email">
                                                        Email
                                                    </option>
                                                    <option value="meeting">
                                                        Meeting
                                                    </option>
                                                </select>
                                                <input
                                                    type="text"
                                                    required
                                                    value={
                                                        activityForm.data
                                                            .subject
                                                    }
                                                    onChange={(e) =>
                                                        activityForm.setData(
                                                            'subject',
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder="Subject (e.g. Discovery call follow-up)"
                                                    className={`${inputClass} sm:col-span-2`}
                                                />
                                            </div>
                                            <textarea
                                                rows={2}
                                                value={activityForm.data.body}
                                                onChange={(e) =>
                                                    activityForm.setData(
                                                        'body',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="Summary, key takeaways, next steps..."
                                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                                            />
                                            <div className="flex justify-end">
                                                <button
                                                    type="submit"
                                                    disabled={
                                                        activityForm.processing
                                                    }
                                                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-[12.5px] font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                                                >
                                                    <Plus className="h-3.5 w-3.5" />
                                                    {activityForm.processing
                                                        ? 'Logging...'
                                                        : 'Log Activity'}
                                                </button>
                                            </div>
                                        </form>
                                    )}

                                    {activities.length === 0 ? (
                                        <div className="rounded-xl border border-dashed border-[var(--crm-border)] py-12 text-center">
                                            <Activity className="mx-auto h-7 w-7 text-[var(--crm-text-muted)]/50" />
                                            <p className="mt-2 text-[13.5px] font-medium text-[var(--crm-text)]">
                                                No activities logged yet
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="space-y-2.5">
                                            {activities.map(renderActivityCard)}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* TAB 4: EMAILS */}
                            {activeTab === 'emails' && (
                                <div className="space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40 p-4">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                                    Email Communications
                                                </h3>
                                                <Badge
                                                    variant={
                                                        contact.email_unsubscribed
                                                            ? 'rose'
                                                            : 'emerald'
                                                    }
                                                    size="sm"
                                                    dot
                                                >
                                                    {contact.email_unsubscribed
                                                        ? 'Unsubscribed'
                                                        : 'Subscribed'}
                                                </Badge>
                                            </div>
                                            <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                                {contact.email ||
                                                    'No email address on file for this contact.'}
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={openSendEmailModal}
                                                disabled={!contact.email}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-45"
                                            >
                                                <Mail className="h-3.5 w-3.5" />
                                                Compose Email
                                            </button>
                                            {canMutate &&
                                                contact.email &&
                                                !contact.email_unsubscribed && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setMarketingEmailOpen(
                                                                true,
                                                            )
                                                        }
                                                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        <Send className="h-3.5 w-3.5" />
                                                        Marketing Email
                                                    </button>
                                                )}
                                        </div>
                                    </div>

                                    {emailActivities.length === 0 ? (
                                        <div className="rounded-xl border border-dashed border-[var(--crm-border)] py-12 text-center">
                                            <Mail className="mx-auto h-7 w-7 text-[var(--crm-text-muted)]/50" />
                                            <p className="mt-2 text-[13.5px] font-medium text-[var(--crm-text)]">
                                                No emails sent yet
                                            </p>
                                            <p className="mt-0.5 text-[12px] text-[var(--crm-text-muted)]">
                                                Emails sent through the composer
                                                are automatically logged here.
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="space-y-2.5">
                                            {emailActivities.map(
                                                renderActivityCard,
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* TAB 5: PIPELINES (Deals + Linked Records) */}
                            {activeTab === 'pipelines' && (
                                <div className="space-y-6">
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                                Linked Deals ({deals.length})
                                            </h3>
                                            <Link
                                                href="/deals"
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-700"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                Open Deals Pipeline
                                            </Link>
                                        </div>

                                        {deals.length === 0 ? (
                                            <div className="rounded-xl border border-dashed border-[var(--crm-border)] py-10 text-center">
                                                <Briefcase className="mx-auto h-7 w-7 text-[var(--crm-text-muted)]/50" />
                                                <p className="mt-2 text-[13.5px] font-medium text-[var(--crm-text)]">
                                                    No pipeline deals linked
                                                </p>
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                                {deals.map((deal) => (
                                                    <Link
                                                        key={deal.id}
                                                        href="/deals"
                                                        className="block rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 transition hover:border-emerald-600/50 hover:shadow-xs"
                                                    >
                                                        <div className="flex items-start justify-between gap-2">
                                                            <span className="truncate text-[13.5px] font-semibold text-[var(--crm-text)]">
                                                                {deal.title}
                                                            </span>
                                                            <StageBadge
                                                                stage={
                                                                    deal.stage
                                                                }
                                                            />
                                                        </div>
                                                        <div className="mt-3 flex items-center justify-between text-[12.5px]">
                                                            <span className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                                                                {formatCurrency(
                                                                    deal.value,
                                                                )}
                                                            </span>
                                                            <ScoreBadge
                                                                score={
                                                                    deal.ai_win_score
                                                                }
                                                                prefix="AI "
                                                                suffix="%"
                                                            />
                                                        </div>
                                                    </Link>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Related Quotes, Invoices, Projects, Contracts, Tickets */}
                                    {connectedExtrasCount > 0 && (
                                        <div className="grid grid-cols-1 gap-4 border-t border-[var(--crm-border)] pt-5 xl:grid-cols-2">
                                            {quotes.length > 0 && (
                                                <div className="rounded-xl border border-[var(--crm-border)] p-4">
                                                    <div className="mb-2.5 flex items-center justify-between">
                                                        <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[var(--crm-text)]">
                                                            <FileText className="h-4 w-4 text-sky-600" />
                                                            Quotes (
                                                            {quotes.length})
                                                        </span>
                                                        <Link
                                                            href="/quotes"
                                                            className="text-[11.5px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                        >
                                                            View all
                                                        </Link>
                                                    </div>
                                                    <div className="divide-y divide-[var(--crm-border)]">
                                                        {quotes
                                                            .slice(0, 4)
                                                            .map((q) => (
                                                                <div
                                                                    key={q.id}
                                                                    className="flex items-center justify-between py-2 text-[12.5px]"
                                                                >
                                                                    <div>
                                                                        <Link
                                                                            href={`/quotes/${q.id}`}
                                                                            className="font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                                        >
                                                                            {
                                                                                q.number
                                                                            }
                                                                        </Link>
                                                                        <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                                            {formatCurrency(
                                                                                q.total,
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                    <QuoteStatusBadge
                                                                        status={
                                                                            q.status
                                                                        }
                                                                    />
                                                                </div>
                                                            ))}
                                                    </div>
                                                </div>
                                            )}

                                            {invoices.length > 0 && (
                                                <div className="rounded-xl border border-[var(--crm-border)] p-4">
                                                    <div className="mb-2.5 flex items-center justify-between">
                                                        <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[var(--crm-text)]">
                                                            <Receipt className="h-4 w-4 text-emerald-600" />
                                                            Invoices (
                                                            {invoices.length})
                                                        </span>
                                                        <Link
                                                            href="/invoices"
                                                            className="text-[11.5px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                        >
                                                            View all
                                                        </Link>
                                                    </div>
                                                    <div className="divide-y divide-[var(--crm-border)]">
                                                        {invoices
                                                            .slice(0, 4)
                                                            .map((inv) => (
                                                                <div
                                                                    key={inv.id}
                                                                    className="flex items-center justify-between py-2 text-[12.5px]"
                                                                >
                                                                    <div>
                                                                        <Link
                                                                            href={`/invoices/${inv.id}`}
                                                                            className="font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                                        >
                                                                            {
                                                                                inv.number
                                                                            }
                                                                        </Link>
                                                                        <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                                            {formatCurrency(
                                                                                inv.total,
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                    <InvoiceStatusBadge
                                                                        status={
                                                                            inv.status
                                                                        }
                                                                    />
                                                                </div>
                                                            ))}
                                                    </div>
                                                </div>
                                            )}

                                            {(projects.length > 0 ||
                                                contracts.length > 0) && (
                                                <div className="rounded-xl border border-[var(--crm-border)] p-4">
                                                    <div className="mb-2.5 flex items-center justify-between">
                                                        <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[var(--crm-text)]">
                                                            <FolderKanban className="h-4 w-4 text-teal-600" />
                                                            Projects (
                                                            {projects.length})
                                                            &amp; Contracts (
                                                            {contracts.length})
                                                        </span>
                                                        <Link
                                                            href="/projects"
                                                            className="text-[11.5px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                        >
                                                            View all
                                                        </Link>
                                                    </div>
                                                    <div className="divide-y divide-[var(--crm-border)]">
                                                        {projects
                                                            .slice(0, 3)
                                                            .map((p) => (
                                                                <div
                                                                    key={`proj-${p.id}`}
                                                                    className="flex items-center justify-between py-2 text-[12.5px]"
                                                                >
                                                                    <Link
                                                                        href={`/projects/${p.id}`}
                                                                        className="truncate font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                                    >
                                                                        {p.name}
                                                                    </Link>
                                                                    <ProjectStatusBadge
                                                                        status={
                                                                            p.status
                                                                        }
                                                                    />
                                                                </div>
                                                            ))}
                                                        {contracts
                                                            .slice(0, 3)
                                                            .map((c) => (
                                                                <div
                                                                    key={`con-${c.id}`}
                                                                    className="flex items-center justify-between py-2 text-[12.5px]"
                                                                >
                                                                    <Link
                                                                        href={`/contracts/${c.id}`}
                                                                        className="truncate font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                                    >
                                                                        {
                                                                            c.number
                                                                        }{' '}
                                                                        &middot;{' '}
                                                                        {
                                                                            c.title
                                                                        }
                                                                    </Link>
                                                                    <Badge
                                                                        variant="indigo"
                                                                        size="sm"
                                                                    >
                                                                        {
                                                                            c.status
                                                                        }
                                                                    </Badge>
                                                                </div>
                                                            ))}
                                                    </div>
                                                </div>
                                            )}

                                            {tickets.length > 0 && (
                                                <div className="rounded-xl border border-[var(--crm-border)] p-4">
                                                    <div className="mb-2.5 flex items-center justify-between">
                                                        <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[var(--crm-text)]">
                                                            <LifeBuoy className="h-4 w-4 text-rose-500" />
                                                            Tickets (
                                                            {tickets.length})
                                                        </span>
                                                        <Link
                                                            href="/tickets"
                                                            className="text-[11.5px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                        >
                                                            View all
                                                        </Link>
                                                    </div>
                                                    <div className="divide-y divide-[var(--crm-border)]">
                                                        {tickets
                                                            .slice(0, 4)
                                                            .map((t) => (
                                                                <div
                                                                    key={t.id}
                                                                    className="flex items-center justify-between gap-2 py-2 text-[12.5px]"
                                                                >
                                                                    <Link
                                                                        href={`/tickets/${t.id}`}
                                                                        className="truncate font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                                    >
                                                                        {
                                                                            t.number
                                                                        }{' '}
                                                                        &middot;{' '}
                                                                        {
                                                                            t.subject
                                                                        }
                                                                    </Link>
                                                                    <PriorityBadge
                                                                        priority={
                                                                            t.priority
                                                                        }
                                                                    />
                                                                </div>
                                                            ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* TAB 6: FILES */}
                            {activeTab === 'files' && (
                                <div className="space-y-4">
                                    <label
                                        onDragOver={(e) => e.preventDefault()}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            if (canMutate) {
                                                handleQuickFileUpload(
                                                    e.dataTransfer.files,
                                                );
                                            }
                                        }}
                                        className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/40 px-4 py-8 text-center transition ${
                                            canMutate
                                                ? 'cursor-pointer hover:border-emerald-600 hover:bg-emerald-500/5'
                                                : 'opacity-60'
                                        }`}
                                    >
                                        <input
                                            type="file"
                                            className="hidden"
                                            disabled={!canMutate}
                                            onChange={(e) =>
                                                handleQuickFileUpload(
                                                    e.target.files,
                                                )
                                            }
                                        />
                                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12.5px] font-semibold text-emerald-700 shadow-2xs dark:text-emerald-400">
                                            <Upload className="h-3.5 w-3.5" />
                                            Upload File
                                        </span>
                                        <span className="mt-2 text-[12px] text-[var(--crm-text-muted)]">
                                            Click to browse or drag &amp; drop a
                                            file here
                                        </span>
                                    </label>

                                    {files.length === 0 ? (
                                        <div className="py-6 text-center text-[13px] text-[var(--crm-text-muted)]">
                                            No files attached to this contact
                                            yet.
                                        </div>
                                    ) : (
                                        <div className="divide-y divide-[var(--crm-border)] rounded-xl border border-[var(--crm-border)]">
                                            {files.map((f) => (
                                                <div
                                                    key={f.id}
                                                    className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]"
                                                >
                                                    <div className="flex min-w-0 items-center gap-2.5">
                                                        <FileText className="h-4 w-4 shrink-0 text-[var(--crm-text-muted)]" />
                                                        <a
                                                            href={`/files/${f.id}/download`}
                                                            className="truncate font-medium text-sky-600 hover:underline dark:text-sky-400"
                                                        >
                                                            {f.original_name}
                                                        </a>
                                                    </div>
                                                    <span className="shrink-0 text-[12px] text-[var(--crm-text-muted)]">
                                                        {f.readable_size}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </section>
                </div>
            </div>

            {/* Edit Contact Modal */}
            <Modal
                open={editOpen}
                onClose={() => setEditOpen(false)}
                title={`Edit ${contact.is_lead ? 'Lead' : 'Contact'}`}
            >
                <form onSubmit={handleUpdateContact} className="space-y-4">
                    <div className="text-right text-[11px] text-[var(--crm-text-muted)]">
                        <span className="text-rose-600">*</span> = Required
                        Information
                    </div>

                    <div className="space-y-3">
                        <div>
                            <label className={labelClass}>
                                <span className="text-rose-600">*</span> Name
                            </label>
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
                            <label className={labelClass}>Account Name</label>
                            <select
                                value={editForm.data.company_id}
                                onChange={(e) =>
                                    editForm.setData(
                                        'company_id',
                                        e.target.value,
                                    )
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

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className={labelClass}>Title</label>
                                <input
                                    type="text"
                                    value={editForm.data.role_title}
                                    onChange={(e) =>
                                        editForm.setData(
                                            'role_title',
                                            e.target.value,
                                        )
                                    }
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>
                                    Contact Owner
                                </label>
                                <select
                                    value={editForm.data.owner_id}
                                    onChange={(e) =>
                                        editForm.setData(
                                            'owner_id',
                                            e.target.value,
                                        )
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

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className={labelClass}>Status</label>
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
                                        editForm.setData(
                                            'lead_score',
                                            e.target.value,
                                        )
                                    }
                                    className={inputClass}
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className={labelClass}>Phone</label>
                                <input
                                    type="text"
                                    value={editForm.data.phone}
                                    onChange={(e) =>
                                        editForm.setData(
                                            'phone',
                                            e.target.value,
                                        )
                                    }
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Email</label>
                                <input
                                    type="email"
                                    value={editForm.data.email}
                                    onChange={(e) =>
                                        editForm.setData(
                                            'email',
                                            e.target.value,
                                        )
                                    }
                                    className={inputClass}
                                />
                            </div>
                        </div>

                        {showPropertiesField && (
                            <div>
                                <label className={labelClass}>
                                    Property Role
                                </label>
                                <select
                                    value={editForm.data.property_role}
                                    onChange={(e) =>
                                        editForm.setData(
                                            'property_role',
                                            e.target.value,
                                        )
                                    }
                                    className={inputClass}
                                >
                                    <option value="">None</option>
                                    <option value="tenant">Tenant</option>
                                    <option value="landlord">
                                        Landlord / Owner
                                    </option>
                                    <option value="buyer">Buyer</option>
                                    <option value="seller">Seller</option>
                                    <option value="agent">Agent / Broker</option>
                                </select>
                            </div>
                        )}

                        <div>
                            <label className={labelClass}>
                                Tags (comma separated)
                            </label>
                            <input
                                type="text"
                                value={editForm.data.tags_text}
                                onChange={(e) =>
                                    editForm.setData(
                                        'tags_text',
                                        e.target.value,
                                    )
                                }
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label className={labelClass}>Description</label>
                            <textarea
                                rows={3}
                                value={editForm.data.notes}
                                onChange={(e) =>
                                    editForm.setData('notes', e.target.value)
                                }
                                className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[var(--crm-border)] pt-3">
                        <button
                            type="button"
                            onClick={() => setEditOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-emerald-600 px-5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700"
                        >
                            Save
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Delete Contact Confirmation Modal */}
            <Modal
                open={deleteOpen}
                onClose={() => setDeleteOpen(false)}
                title={`Delete ${contact.is_lead ? 'Lead' : 'Contact'}`}
                subtitle="This action cannot be undone."
                maxWidth="sm"
            >
                <div className="space-y-4">
                    <p className="text-[13px] text-[var(--crm-text)]">
                        Are you sure you want to permanently delete{' '}
                        <strong>{contact.name}</strong>?
                    </p>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setDeleteOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={deleting}
                            onClick={handleDeleteContact}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                            {deleting ? 'Deleting...' : 'Delete'}
                        </button>
                    </div>
                </div>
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
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                        />
                    </div>

                    {(emailSubject || emailBody) && (
                        <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] p-3 text-[12px]">
                            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)]">
                                Rendered Preview
                            </p>
                            <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                                {renderEmailPreview(emailSubject)}
                            </p>
                            <pre className="mt-1.5 whitespace-pre-wrap font-sans text-[var(--crm-text)]">
                                {renderEmailPreview(emailBody)}
                            </pre>
                        </div>
                    )}

                    {emailError && (
                        <p className="text-xs text-rose-600 dark:text-rose-400">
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
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                            <Send className="h-3.5 w-3.5" />
                            {emailSending
                                ? 'Sending...'
                                : 'Send & Log Activity'}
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
                        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[13px] text-rose-600 dark:text-rose-400">
                            {portalError}
                        </div>
                    )}

                    <div>
                        <label className={labelClass}>
                            Client Login Email *
                        </label>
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
                            required={
                                portalEnabled && !contact.has_portal_password
                            }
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
                                onChange={(e) =>
                                    setPortalEnabled(e.target.checked)
                                }
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-emerald-600"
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
                                className="h-4 w-4 rounded border-[var(--crm-border-strong)] accent-emerald-600"
                            />
                            <span>
                                Require password sign-in when opening this
                                client&apos;s portal URL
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
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                            <KeyRound className="h-3.5 w-3.5" />
                            {portalSaving
                                ? 'Saving...'
                                : 'Save Portal Credentials'}
                        </button>
                    </div>
                </form>
            </Modal>

            <SendSmsModal
                open={smsModalOpen}
                onClose={() => setSmsModalOpen(false)}
                contactId={contact.id}
                recipientName={contact.name}
                defaultPhone={contact.phone}
            />

            <SendMarketingEmailModal
                open={marketingEmailOpen}
                onClose={() => setMarketingEmailOpen(false)}
                selectedIds={[contact.id]}
                selectedPreview={[
                    {
                        id: contact.id,
                        name: contact.name,
                        email: contact.email,
                    },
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

            {/* Send WhatsApp & Log Modal */}
            <Modal
                open={whatsappModalOpen}
                onClose={() => setWhatsappModalOpen(false)}
                title={`Send WhatsApp to ${contact.name}`}
                subtitle={
                    contact.phone
                        ? `Recipient: ${contact.phone}`
                        : 'No phone number on file — message will still be logged to timeline.'
                }
                maxWidth="md"
            >
                <form onSubmit={handleSendWhatsApp} className="space-y-4">
                    <div>
                        <label className={labelClass}>Message *</label>
                        <textarea
                            rows={4}
                            required
                            value={whatsappMessage}
                            onChange={(e) => setWhatsappMessage(e.target.value)}
                            placeholder="Write your WhatsApp message..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                        />
                    </div>
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setWhatsappModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={whatsappSaving || !whatsappMessage.trim()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                            <MessageSquare className="h-3.5 w-3.5" />
                            {whatsappSaving
                                ? 'Logging...'
                                : 'Open WhatsApp & Log'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Schedule Meeting (Saves to Calendar + Timeline) */}
            <Modal
                open={scheduleModalOpen}
                onClose={() => setScheduleModalOpen(false)}
                title={`Schedule Meeting with ${contact.name}`}
                subtitle="Adds a meeting event to Calendar and logs it on this contact's timeline."
                maxWidth="md"
            >
                <form onSubmit={handleScheduleMeeting} className="space-y-4">
                    <div>
                        <label className={labelClass}>Meeting Title *</label>
                        <input
                            type="text"
                            required
                            value={meetingTitle}
                            onChange={(e) => setMeetingTitle(e.target.value)}
                            className={inputClass}
                        />
                    </div>
                    <div>
                        <label className={labelClass}>Date &amp; Time *</label>
                        <input
                            type="datetime-local"
                            required
                            value={meetingDate}
                            onChange={(e) => setMeetingDate(e.target.value)}
                            className={inputClass}
                        />
                    </div>
                    <div>
                        <label className={labelClass}>
                            Meeting Agenda / Notes
                        </label>
                        <textarea
                            rows={3}
                            value={meetingNotes}
                            onChange={(e) => setMeetingNotes(e.target.value)}
                            placeholder="Meeting agenda..."
                            className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                        />
                    </div>
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setScheduleModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={meetingSaving || !meetingTitle.trim()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                            <Calendar className="h-3.5 w-3.5" />
                            {meetingSaving
                                ? 'Saving...'
                                : 'Schedule & Save to Calendar'}
                        </button>
                    </div>
                </form>
            </Modal>
            <CallDialerModal
                open={callModalOpen}
                onClose={() => setCallModalOpen(false)}
                contactId={contact.id}
                contactName={contact.name}
                contactPhone={contact.phone}
            />
        </AppLayout>
    );
}
