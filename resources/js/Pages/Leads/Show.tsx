import React, { useEffect, useRef, useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Activity as ActivityIcon,
    ArrowLeft,
    ArrowRight,
    Briefcase,
    Building2,
    Calendar,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Clock,
    Edit2,
    ExternalLink,
    FileSpreadsheet,
    FileText,
    Filter,
    Flame,
    FolderKanban,
    Globe,
    LifeBuoy,
    ListTodo,
    Mail,
    MessageCircle,
    MessageSquare,
    MoreHorizontal,
    Paperclip,
    Phone,
    Plus,
    Receipt,
    Send,
    ShieldCheck,
    Snowflake,
    Sparkles,
    Star,
    Sun,
    Tag,
    Trash2,
    TrendingUp,
    Upload,
    User as UserIcon,
    UserCheck,
    UserPlus,
    Users,
    X,
    Zap,
} from 'lucide-react';
import AppLayout, { openAiCopilot } from '@/Layouts/AppLayout';
import CallDialerModal from '@/Components/CallDialerModal';
import Badge, {
    LeadStatusBadge,
    StageBadge,
} from '@/Components/Badge';
import Modal from '@/Components/Modal';
import SendSmsModal from '@/Components/Sms/SendSmsModal';
import CustomFieldsCard from '@/Components/CustomFieldsCard';
import type {
    ActivityType,
    Company,
    Contact,
    DealStage,
    LeadStatus,
    PageProps,
    Task,
    User,
} from '@/types';
import type { EmailTemplate } from '@/types/reports';
import type { FileAttachmentRecord } from '@/types/records';

export type LeadTemperature = 'hot' | 'warm' | 'cold';

export interface ScoreBreakdownItem {
    label: string;
    points: number;
}

export interface LeadIntelligence {
    scoreBreakdown: ScoreBreakdownItem[];
    temperature: LeadTemperature;
    probability: number;
    priority: 'High' | 'Medium' | 'Low';
    aiAssessment: {
        summary: string;
        reasons: string[];
        recommendedAction: string;
        confidence: 'High' | 'Medium' | 'Low';
    };
    nextBestAction: {
        title: string;
        reason: string;
        talkingPoints: string[];
    };
    revenuePotential: {
        opportunityValue: number;
        probability: number;
        expectedRevenue: number;
        forecast: string;
        salesCycleDays: number;
    };
    acquisition: {
        source: string | null;
        campaign: string | null;
        utm_source: string | null;
        utm_medium: string | null;
        utm_campaign: string | null;
        landing_page: string | null;
        first_touch: string | null;
    };
    buyingSignals: Array<{
        label: string;
        timestamp: string | null;
        type: string;
    }>;
    communicationSummary: {
        emails: number;
        calls: number;
        meetings: number;
        notes: number;
        tasks: number;
        responseRate: number;
        lastContacted: string | null;
    };
}

export interface SupportHistoryCounts {
    tickets: number;
    projects: number;
    contracts: number;
    invoices: number;
    quotes: number;
}

interface LeadShowProps {
    lead: Contact;
    tasks?: Task[];
    supportHistory?: SupportHistoryCounts;
    intelligence: LeadIntelligence;
    members?: User[];
    emailTemplates?: Pick<EmailTemplate, 'id' | 'name' | 'subject' | 'body' | 'category'>[];
    companies?: Pick<Company, 'id' | 'name' | 'domain' | 'industry'>[];
    files?: FileAttachmentRecord[];
}

interface CopilotMessage {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp: string;
}

type WorkspaceTab = 'timeline' | 'notes' | 'activities' | 'emails' | 'pipelines' | 'files';

const LEAD_STAGES: Array<{ key: 'new' | 'contacted' | 'qualified' | 'churned'; label: string }> = [
    { key: 'new', label: 'New' },
    { key: 'contacted', label: 'Contacted' },
    { key: 'qualified', label: 'Qualified' },
    { key: 'churned', label: 'Churned' },
];

const activityIcons: Record<ActivityType, React.ElementType> = {
    call: Phone,
    email: Mail,
    meeting: Users,
    note: MessageSquare,
};

const activityColors: Record<ActivityType, string> = {
    call: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
    email: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20',
    meeting: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/20',
    note: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20',
};

const COPILOT_CHIPS = [
    'Summarize this lead',
    'Why high priority?',
    'What should I do next?',
    'Generate follow-up email',
    'Generate call script',
    'Predict win probability',
    'Create meeting agenda',
    'Create proposal outline',
] as const;

const inputClass =
    'w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600';

const labelClass =
    'mb-1 block text-[12px] font-medium text-[var(--crm-text-muted)]';

const formatCurrency = (value: number | string | null | undefined) => {
    const num = Number(value ?? 0);
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(Number.isNaN(num) ? 0 : num);
};

const formatDate = (str: string | null | undefined) => {
    if (!str) return '—';
    const d = new Date(str);
    if (Number.isNaN(d.getTime())) return str;
    return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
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

function TemperatureBadge({ temperature }: { temperature: LeadTemperature }) {
    if (temperature === 'hot') {
        return (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                <Flame className="h-3 w-3" />
                Hot
            </span>
        );
    }
    if (temperature === 'warm') {
        return (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                <Sun className="h-3 w-3" />
                Warm
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
            <Snowflake className="h-3 w-3" />
            Cold
        </span>
    );
}

function buildFallbackCopilotReply(
    prompt: string,
    lead: Contact,
    intelligence: LeadIntelligence,
): string {
    const companyName = lead.company?.name || lead.company_name || 'their organization';
    const score = Math.max(0, Math.min(100, lead.lead_score ?? 0));
    const lower = prompt.toLowerCase();

    if (lower.includes('summarize')) {
        return `**Lead Summary — ${lead.name}**\n• Role: ${lead.role_title || 'Decision Maker'} at ${companyName}\n• Temperature: ${intelligence.temperature.toUpperCase()} (${score}/100) | Priority: ${intelligence.priority}\n• Opportunity: ${formatCurrency(intelligence.revenuePotential.opportunityValue)} (${intelligence.probability}% win prob, ~${intelligence.revenuePotential.salesCycleDays}d cycle)\n• Assessment: ${intelligence.aiAssessment.summary}`;
    }
    if (lower.includes('priority') || lower.includes('why')) {
        const reasons = intelligence.aiAssessment.reasons.map((r) => `• ${r}`).join('\n');
        return `**Why ${intelligence.priority} Priority (${score}/100):**\n${reasons || '• Strong ICP fit and active engagement signals.'}`;
    }
    if (lower.includes('next')) {
        const pts = intelligence.nextBestAction.talkingPoints.map((p) => `• ${p}`).join('\n');
        return `**Next Best Action: ${intelligence.nextBestAction.title}**\nReason: ${intelligence.nextBestAction.reason}\n\nTalking Points:\n${pts}`;
    }
    if (lower.includes('email')) {
        return `Subject: Quick follow-up regarding ${companyName}\n\nHi ${lead.name.split(' ')[0]},\n\nI noticed your recent interest in streamlining ${companyName}'s workflow. Based on your role as ${lead.role_title || 'a key stakeholder'}, I'd love to share a 15-minute walkthrough tailored to your team's goals (${formatCurrency(intelligence.revenuePotential.opportunityValue)} estimated impact).\n\nWould Thursday or Friday work for a brief call?\n\nBest regards,\n${lead.owner?.name || 'Your ModrixCRM Team'}`;
    }
    if (lower.includes('call script')) {
        return `**Discovery Call Script (${lead.name})**\n1. Opener: "Hi ${lead.name.split(' ')[0]}, thanks for connecting. I saw ${companyName} is exploring solutions around ${intelligence.acquisition.source || 'pipeline growth'}."\n2. Discovery: "What's your top priority for Q4, and where are current bottlenecks?"\n3. Value Hook: Highlight ${intelligence.nextBestAction.talkingPoints[0] || 'ROI & faster onboarding'}.\n4. Close: Lock in a technical demo or stakeholder review within ${Math.min(7, intelligence.revenuePotential.salesCycleDays)} days.`;
    }
    if (lower.includes('win probability') || lower.includes('predict')) {
        return `**Win Probability Forecast: ${intelligence.probability}%**\n• Expected Revenue: ${formatCurrency(intelligence.revenuePotential.expectedRevenue)} (of ${formatCurrency(intelligence.revenuePotential.opportunityValue)})\n• Forecast Category: ${intelligence.revenuePotential.forecast}\n• Estimated Sales Cycle: ${intelligence.revenuePotential.salesCycleDays} days\n• Confidence: ${intelligence.aiAssessment.confidence}`;
    }
    if (lower.includes('agenda')) {
        return `**30-Min Discovery & Demo Agenda (${companyName})**\n1. Introductions & role alignment (5 min)\n2. Current workflow & pain points (10 min)\n3. Tailored ModrixCRM walkthrough (10 min)\n4. Pricing, timeline (${intelligence.revenuePotential.salesCycleDays}d target) & next steps (5 min)`;
    }
    if (lower.includes('proposal')) {
        return `**Proposal Outline — ${companyName}**\n1. Executive Summary: Addressing ${lead.name}'s goals\n2. Proposed Solution & Implementation Plan\n3. Commercials: ${formatCurrency(intelligence.revenuePotential.opportunityValue)} estimated package\n4. Timeline & Milestones (${intelligence.revenuePotential.salesCycleDays}-day rollout)\n5. Success Metrics & SLA`;
    }
    return `${intelligence.aiAssessment.summary}\n\nRecommended Action: ${intelligence.aiAssessment.recommendedAction}`;
}

export default function LeadShow({
    lead,
    tasks = [],
    supportHistory = { tickets: 0, projects: 0, contracts: 0, invoices: 0, quotes: 0 },
    intelligence,
    members = [],
    emailTemplates = [],
    companies = [],
    files = [],
}: LeadShowProps) {
    const { currentRole, planGates } = usePage<PageProps>().props;
    const canMutate = currentRole !== 'viewer';
    const smsAllowed = (planGates as Record<string, boolean> | undefined)?.sms_marketing !== false;

    const score = Math.max(0, Math.min(100, lead.lead_score ?? 0));
    const activities = lead.activities ?? [];
    const deals = lead.deals ?? [];
    const openDeals = deals.filter((d) => d.stage !== 'won' && d.stage !== 'lost');
    const companyContacts = lead.company?.contacts ?? [];
    const isConverted =
        lead.is_lead === false ||
        Boolean(lead.converted_at) ||
        lead.lead_status === 'customer';

    const estimatedValue =
        lead.estimated_value !== null && lead.estimated_value !== undefined && Number(lead.estimated_value) > 0
            ? Number(lead.estimated_value)
            : intelligence.revenuePotential.opportunityValue;

    const initials = lead.name
        .split(' ')
        .filter(Boolean)
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

    // Navigation & Workspace Tabs
    const [activeTab, setActiveTab] = useState<WorkspaceTab>('timeline');
    const [activityFilter, setActivityFilter] = useState<'all' | ActivityType>('all');
    const [filterDropdownOpen, setFilterDropdownOpen] = useState(false);
    const [showFullNotes, setShowFullNotes] = useState(false);
    const [showExtraInfo, setShowExtraInfo] = useState(false);
    const [showQuickComposer, setShowQuickComposer] = useState(false);
    const [stageUpdating, setStageUpdating] = useState<string | null>(null);

    // Header & Quick Action states
    const [following, setFollowing] = useState(false);
    const [moreMenuOpen, setMoreMenuOpen] = useState(false);
    const moreMenuRef = useRef<HTMLDivElement | null>(null);
    const filterMenuRef = useRef<HTMLDivElement | null>(null);

    // Modals
    const [editModalOpen, setEditModalOpen] = useState(false);
    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [assignModalOpen, setAssignModalOpen] = useState(false);
    const [selectedOwnerId, setSelectedOwnerId] = useState<string>(
        lead.owner_id ? String(lead.owner_id) : '',
    );
    const [assignSaving, setAssignSaving] = useState(false);
    const [createDealOpen, setCreateDealOpen] = useState(false);
    const [convertOpen, setConvertOpen] = useState(false);
    const [emailModalOpen, setEmailModalOpen] = useState(false);
    const [smsModalOpen, setSmsModalOpen] = useState(false);
    const [callModalOpen, setCallModalOpen] = useState(false);
    const [whatsappModalOpen, setWhatsappModalOpen] = useState(false);
    const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
    const [createTaskOpen, setCreateTaskOpen] = useState(false);
    const [copilotModalOpen, setCopilotModalOpen] = useState(false);

    // Close dropdowns on outside click
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
                setMoreMenuOpen(false);
            }
            if (filterMenuRef.current && !filterMenuRef.current.contains(e.target as Node)) {
                setFilterDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Quick Activity Form
    const activitySubjectRef = useRef<HTMLInputElement | null>(null);
    const quickActivityForm = useForm<{
        type: ActivityType;
        subject: string;
        body: string;
        advance_to_contacted: boolean;
    }>({
        type: 'note',
        subject: '',
        body: '',
        advance_to_contacted: true,
    });

    // Dedicated Note Form (Notes tab)
    const noteForm = useForm<{
        type: ActivityType;
        subject: string;
        body: string;
        advance_to_contacted: boolean;
    }>({
        type: 'note',
        subject: '',
        body: '',
        advance_to_contacted: false,
    });

    // Full Edit Lead Modal Form
    const editForm = useForm({
        name: lead.name ?? '',
        email: lead.email ?? '',
        phone: lead.phone ?? '',
        role_title: lead.role_title ?? '',
        company_id: lead.company_id ? String(lead.company_id) : '',
        owner_id: lead.owner_id ? String(lead.owner_id) : '',
        lead_status: (lead.lead_status ?? 'new') as LeadStatus,
        lead_score: String(score),
        tags_text: (lead.tags ?? []).join(', '),
        notes: lead.notes ?? '',
    });

    useEffect(() => {
        editForm.setData({
            name: lead.name ?? '',
            email: lead.email ?? '',
            phone: lead.phone ?? '',
            role_title: lead.role_title ?? '',
            company_id: lead.company_id ? String(lead.company_id) : '',
            owner_id: lead.owner_id ? String(lead.owner_id) : '',
            lead_status: (lead.lead_status ?? 'new') as LeadStatus,
            lead_score: String(Math.max(0, Math.min(100, lead.lead_score ?? 0))),
            tags_text: (lead.tags ?? []).join(', '),
            notes: lead.notes ?? '',
        });
        setSelectedOwnerId(lead.owner_id ? String(lead.owner_id) : '');
    }, [lead]);

    const handleEditSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editForm.data.name.trim()) return;
        const parsedTags = editForm.data.tags_text
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);

        router.put(
            `/contacts/${lead.id}`,
            {
                name: editForm.data.name.trim(),
                email: editForm.data.email || null,
                phone: editForm.data.phone || null,
                role_title: editForm.data.role_title || null,
                company_id: editForm.data.company_id ? Number(editForm.data.company_id) : null,
                owner_id: editForm.data.owner_id ? Number(editForm.data.owner_id) : null,
                lead_status: editForm.data.lead_status,
                lead_score: Number(editForm.data.lead_score) || 0,
                tags: parsedTags,
                notes: editForm.data.notes || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => setEditModalOpen(false),
            },
        );
    };

    const handleDeleteLead = () => {
        setDeleting(true);
        router.delete(`/contacts/${lead.id}`, {
            onSuccess: () => {
                setDeleteModalOpen(false);
                router.visit('/leads');
            },
            onFinish: () => setDeleting(false),
        });
    };

    // Inline editing for Basic Info (Left Sidebar)
    const [inlineEditingFields, setInlineEditingFields] = useState<Record<string, boolean>>({});
    const [inlineSaving, setInlineSaving] = useState(false);
    const [inlineData, setInlineData] = useState({
        email: lead.email ?? '',
        phone: lead.phone ?? '',
        role_title: lead.role_title ?? '',
    });

    useEffect(() => {
        setInlineData({
            email: lead.email ?? '',
            phone: lead.phone ?? '',
            role_title: lead.role_title ?? '',
        });
    }, [lead]);

    const hasInlineEdits = Object.values(inlineEditingFields).some(Boolean);

    const startInlineEdit = (field: string) => {
        if (!canMutate) return;
        setInlineEditingFields((prev) => ({ ...prev, [field]: true }));
    };

    const cancelInlineField = (field: string) => {
        setInlineEditingFields((prev) => ({ ...prev, [field]: false }));
    };

    const handleSaveInlineEdit = () => {
        setInlineSaving(true);
        router.put(
            `/contacts/${lead.id}`,
            {
                name: lead.name,
                email: inlineData.email || null,
                phone: inlineData.phone || null,
                role_title: inlineData.role_title || null,
                company_id: lead.company_id ?? null,
                owner_id: lead.owner_id ?? null,
                lead_status: lead.lead_status,
                lead_score: score,
                tags: lead.tags ?? [],
                notes: lead.notes ?? null,
            },
            {
                preserveScroll: true,
                onSuccess: () => setInlineEditingFields({}),
                onFinish: () => setInlineSaving(false),
            },
        );
    };

    const handleInlineKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleSaveInlineEdit();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            setInlineEditingFields({});
        }
    };

    // Lead Stage 1-click progression
    const handleStageUpdate = (nextStage: 'new' | 'contacted' | 'qualified' | 'churned') => {
        if (!canMutate || isConverted || lead.lead_status === nextStage) return;
        setStageUpdating(nextStage);
        router.patch(
            `/leads/${lead.id}/stage`,
            { lead_status: nextStage },
            {
                preserveScroll: true,
                onFinish: () => setStageUpdating(null),
            },
        );
    };

    // Consent toggles
    const [consent, setConsent] = useState({
        email: !lead.email_unsubscribed,
        sms: Boolean(lead.phone),
        whatsapp: Boolean(lead.phone),
    });

    // AI Sales Copilot
    const [copilotInput, setCopilotInput] = useState('');
    const [copilotLoading, setCopilotLoading] = useState(false);
    const [copilotConvId, setCopilotConvId] = useState<number | null>(null);
    const [copilotMessages, setCopilotMessages] = useState<CopilotMessage[]>([
        {
            id: 'welcome',
            role: 'assistant',
            content: `Ready to help with **${lead.name}** (${intelligence.temperature.toUpperCase()} • ${score}/100). Pick a prompt chip below or ask anything about this lead.`,
            timestamp: 'Just now',
        },
    ]);

    const sendCopilotPrompt = async (promptText: string) => {
        const trimmed = promptText.trim();
        if (!trimmed || copilotLoading) return;

        const userMsg: CopilotMessage = {
            id: `u-${Date.now()}`,
            role: 'user',
            content: trimmed,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setCopilotMessages((prev) => [...prev, userMsg]);
        setCopilotInput('');
        setCopilotLoading(true);

        try {
            const res = await axios.post('/ai/chat', {
                message: trimmed,
                context_type: 'lead',
                context_id: lead.id,
                ...(copilotConvId ? { conversation_id: copilotConvId } : {}),
            });
            const data = res.data;
            if (data?.conversation_id) {
                setCopilotConvId(Number(data.conversation_id));
            }
            const replyText =
                data?.reply ||
                data?.message?.content ||
                data?.content ||
                buildFallbackCopilotReply(trimmed, lead, intelligence);

            setCopilotMessages((prev) => [
                ...prev,
                {
                    id: `a-${Date.now()}`,
                    role: 'assistant',
                    content: replyText,
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                },
            ]);
        } catch {
            const fallback = buildFallbackCopilotReply(trimmed, lead, intelligence);
            setCopilotMessages((prev) => [
                ...prev,
                {
                    id: `a-${Date.now()}`,
                    role: 'assistant',
                    content: fallback,
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                },
            ]);
        } finally {
            setCopilotLoading(false);
        }
    };

    // Quick Activity submit
    const handleQuickActivitySubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!quickActivityForm.data.subject.trim()) return;
        quickActivityForm.post(`/leads/${lead.id}/quick-activity`, {
            preserveScroll: true,
            onSuccess: () => {
                quickActivityForm.reset('subject', 'body');
                setShowQuickComposer(false);
            },
        });
    };

    const handleNoteSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!noteForm.data.subject.trim() && !noteForm.data.body.trim()) return;
        router.post(
            `/leads/${lead.id}/quick-activity`,
            {
                type: 'note',
                subject: noteForm.data.subject.trim() || 'Lead Note',
                body: noteForm.data.body,
                advance_to_contacted: false,
            },
            {
                preserveScroll: true,
                onSuccess: () => noteForm.reset('subject', 'body'),
            },
        );
    };

    const triggerQuickActivityFocus = (type: ActivityType, defaultSubject?: string) => {
        setActiveTab('timeline');
        setShowQuickComposer(true);
        quickActivityForm.setData((prev) => ({
            ...prev,
            type,
            subject: defaultSubject ?? prev.subject,
        }));
        setTimeout(() => {
            activitySubjectRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            activitySubjectRef.current?.focus();
        }, 120);
    };

    // Assign Owner
    const handleAssignOwner = (e: React.FormEvent) => {
        e.preventDefault();
        setAssignSaving(true);
        router.put(
            `/contacts/${lead.id}`,
            {
                name: lead.name,
                email: lead.email,
                phone: lead.phone,
                role_title: lead.role_title,
                company_id: lead.company_id,
                owner_id: selectedOwnerId ? Number(selectedOwnerId) : null,
                lead_status: lead.lead_status,
                lead_score: score,
                tags: lead.tags ?? [],
                notes: lead.notes,
            },
            {
                preserveScroll: true,
                onSuccess: () => setAssignModalOpen(false),
                onFinish: () => setAssignSaving(false),
            },
        );
    };

    // Create Deal Form
    const dealForm = useForm({
        title: `${lead.company?.name || lead.name} — Expansion Opportunity`,
        company_id: lead.company_id ? String(lead.company_id) : '',
        contact_id: String(lead.id),
        owner_id: lead.owner_id ? String(lead.owner_id) : '',
        value: String(intelligence.revenuePotential.opportunityValue || 15000),
        stage: 'qualified' as DealStage,
        probability: String(intelligence.probability || 50),
        expected_close_date: '',
        notes: '',
    });

    const handleCreateDeal = (e: React.FormEvent) => {
        e.preventDefault();
        dealForm.post('/deals', {
            preserveScroll: true,
            onSuccess: () => setCreateDealOpen(false),
        });
    };

    // Convert to Customer Form
    const convertForm = useForm({
        company_mode: lead.company_id ? 'existing' : 'create',
        company_id: lead.company_id ? String(lead.company_id) : '',
        company_name: lead.company_name || `${lead.name} Co.`,
        company_domain: '',
        company_industry: lead.company?.industry || '',
        create_deal: true,
        deal_title: `${lead.company?.name || lead.name} — Initial Deal`,
        deal_value: String(intelligence.revenuePotential.opportunityValue || 15000),
        deal_stage: 'qualified' as DealStage,
        expected_close_date: '',
        enable_portal: false,
    });

    const handleConvertSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        convertForm.post(`/leads/${lead.id}/convert`, {
            onSuccess: () => setConvertOpen(false),
        });
    };

    // Email Modal state
    const [emailSubject, setEmailSubject] = useState(`Following up — ${lead.company?.name || lead.name}`);
    const [emailBody, setEmailBody] = useState('');
    const [selectedTemplateId, setSelectedTemplateId] = useState('');

    const handleTemplateSelect = (templateId: string) => {
        setSelectedTemplateId(templateId);
        const tpl = emailTemplates.find((t) => String(t.id) === templateId);
        if (tpl) {
            setEmailSubject(tpl.subject);
            setEmailBody(tpl.body);
        }
    };

    const handleSendEmailSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        router.post(
            `/leads/${lead.id}/quick-activity`,
            {
                type: 'email',
                subject: emailSubject || 'Outbound Email',
                body: emailBody,
                advance_to_contacted: true,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setEmailModalOpen(false);
                    setEmailBody('');
                },
            },
        );
    };

    // WhatsApp Modal state
    const [whatsappMsg, setWhatsappMsg] = useState(
        `Hi ${lead.name.split(' ')[0]}, quick follow-up from ModrixCRM!`,
    );
    const handleSendWhatsApp = (e: React.FormEvent) => {
        e.preventDefault();
        const digits = (lead.phone || '').replace(/[^\d]/g, '');
        if (digits) {
            window.open(`https://wa.me/${digits}?text=${encodeURIComponent(whatsappMsg)}`, '_blank', 'noopener,noreferrer');
        }
        router.post(
            `/leads/${lead.id}/quick-activity`,
            {
                type: 'note',
                subject: 'WhatsApp Message Sent',
                body: whatsappMsg,
                advance_to_contacted: true,
            },
            {
                preserveScroll: true,
                onSuccess: () => setWhatsappModalOpen(false),
            },
        );
    };

    // Schedule Meeting Modal state
    const [meetingTitle, setMeetingTitle] = useState(`Discovery Call with ${lead.name}`);
    const [meetingDate, setMeetingDate] = useState('');
    const [meetingNotes, setMeetingNotes] = useState('');
    const handleScheduleMeeting = (e: React.FormEvent) => {
        e.preventDefault();
        router.post(
            `/leads/${lead.id}/quick-activity`,
            {
                type: 'meeting',
                subject: meetingTitle,
                scheduled_at: meetingDate || undefined,
                body: `${meetingDate ? `Scheduled for: ${meetingDate}\n` : ''}${meetingNotes}`.trim(),
                advance_to_contacted: true,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setScheduleModalOpen(false);
                    setMeetingNotes('');
                },
            },
        );
    };

    // Follow-up Task Modal state
    const [taskTitle, setTaskTitle] = useState(intelligence.nextBestAction.title || `Follow up with ${lead.name}`);
    const [taskDue, setTaskDue] = useState('');
    const handleCreateTaskSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        router.post(
            `/leads/${lead.id}/tasks`,
            {
                title: taskTitle,
                due_date: taskDue || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setCreateTaskOpen(false);
                    setTaskDue('');
                },
            },
        );
    };

    // File Upload
    const [dragActive, setDragActive] = useState(false);
    const [uploadingFile, setUploadingFile] = useState(false);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const handleFileUpload = (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) return;
        const formData = new FormData();
        formData.append('attachable_type', 'contact');
        formData.append('attachable_id', String(lead.id));
        formData.append('file', fileList[0]);
        setUploadingFile(true);
        router.post('/files', formData as unknown as Record<string, File | string>, {
            forceFormData: true,
            preserveScroll: true,
            onFinish: () => {
                setUploadingFile(false);
                if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                }
            },
        });
    };

    // Tasks grouping
    const [taskTab, setTaskTab] = useState<'upcoming' | 'overdue' | 'completed' | 'ai'>('upcoming');
    const now = new Date();
    const completedTasks = tasks.filter((t) => t.status === 'done');
    const overdueTasks = tasks.filter(
        (t) => t.status !== 'done' && t.due_date && new Date(t.due_date) < now,
    );
    const upcomingTasks = tasks.filter(
        (t) => t.status !== 'done' && (!t.due_date || new Date(t.due_date) >= now),
    );
    const aiSuggestedTasks = [
        {
            id: 'ai-1',
            title: intelligence.nextBestAction.title,
            reason: intelligence.nextBestAction.reason,
        },
        {
            id: 'ai-2',
            title: `Send tailored case study to ${lead.company?.name || lead.name}`,
            reason: 'Reinforces ROI ahead of decision stage',
        },
        {
            id: 'ai-3',
            title: 'Confirm buying committee & technical requirements',
            reason: `Target ${intelligence.revenuePotential.salesCycleDays}-day close cycle`,
        },
    ];

    // Derived activity slices
    const filteredActivities =
        activityFilter === 'all'
            ? activities
            : activities.filter((a) => a.type === activityFilter);
    const noteActivities = activities.filter((a) => a.type === 'note');
    const emailActivities = activities.filter((a) => a.type === 'email');
    const callAndMeetingActivities = activities.filter(
        (a) => a.type === 'call' || a.type === 'meeting',
    );

    const lastActivityAt =
        activities[0]?.created_at ||
        intelligence.communicationSummary.lastContacted ||
        lead.last_contacted_at;

    const currentStageIndex = LEAD_STAGES.findIndex((s) => s.key === lead.lead_status);

    const leadNotesText = (lead.notes || '').trim();
    const isLongNotes = leadNotesText.length > 140;
    const displayedNotes =
        isLongNotes && !showFullNotes
            ? `${leadNotesText.slice(0, 140).trim()}…`
            : leadNotesText;

    const tabs: Array<{ id: WorkspaceTab; label: string; count: number }> = [
        { id: 'timeline', label: 'Timeline', count: activities.length },
        { id: 'notes', label: 'Notes', count: noteActivities.length },
        { id: 'activities', label: 'Activities', count: callAndMeetingActivities.length + tasks.length },
        { id: 'emails', label: 'Emails', count: emailActivities.length },
        { id: 'pipelines', label: 'Pipelines', count: deals.length },
        { id: 'files', label: 'Files', count: files.length },
    ];

    const filterLabels: Record<'all' | ActivityType, string> = {
        all: 'All',
        call: 'Calls',
        email: 'Emails',
        meeting: 'Meetings',
        note: 'Notes',
    };

    return (
        <AppLayout>
            <Head title={`${lead.name} — Lead`} />

            <div className="space-y-4 pb-10">
                {/* 1. TOP RECORD HEADER STRIP */}
                <div className="px-4 pb-1 pt-6 lg:pt-[27px]">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        {/* Left: Back arrow + Soft Avatar + Lead Name & Metadata */}
                        <div className="flex min-w-0 items-center gap-3.5">
                            <Link
                                href="/leads"
                                title="Back to Leads"
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--list-control)] bg-[var(--crm-surface)] text-[var(--list-link)] transition hover:bg-[var(--list-hover)]"
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </Link>

                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold text-white"
                                style={{ backgroundColor: '#FF5D2D' }}>
                                {initials || 'LD'}
                            </div>

                            <div className="min-w-0">
                                <p className="text-[13px] leading-[18px] text-[var(--list-muted)]">
                                    Lead
                                </p>
                                <div className="flex flex-wrap items-center gap-2">
                                    <h1 className="!m-0 truncate text-[22px] !font-normal leading-[35px] !tracking-normal text-[var(--list-ink)] sm:text-[28px]">
                                        {lead.name}
                                    </h1>
                                    <TemperatureBadge temperature={intelligence.temperature} />
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] text-[var(--crm-text-muted)]">
                                    {(lead.company || lead.company_name) && (
                                        <>
                                            {lead.company ? (
                                                <Link
                                                    href={`/companies/${lead.company.id}`}
                                                    className="inline-flex items-center gap-1 font-medium text-[var(--crm-text)] hover:text-[var(--list-link)] hover:underline"
                                                >
                                                    <Building2 className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                    {lead.company.name}
                                                </Link>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 font-medium text-[var(--crm-text)]">
                                                    <Building2 className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                    {lead.company_name}
                                                </span>
                                            )}
                                            <span className="text-[var(--crm-border-strong)]">·</span>
                                        </>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() => canMutate && setAssignModalOpen(true)}
                                        className={`inline-flex items-center gap-1 ${
                                            canMutate
                                                ? 'hover:text-[var(--crm-text)] hover:underline'
                                                : 'cursor-default'
                                        }`}
                                        title={canMutate ? 'Change lead owner' : undefined}
                                    >
                                        <UserIcon className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                        <span>{lead.owner?.name || 'Unassigned'}</span>
                                    </button>

                                    <span className="text-[var(--crm-border-strong)]">·</span>
                                    <LeadStatusBadge status={lead.lead_status} />
                                </div>
                            </div>
                        </div>

                        {/* Right: Primary Emerald CTA + Send Mail + Quick Activity + Edit + More */}
                        <div className="crm-page-actions">
                        <div className="flex flex-wrap items-center">
                            {canMutate && !isConverted && (
                                <button
                                    type="button"
                                    onClick={() => setConvertOpen(true)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-[12.5px] font-semibold text-white shadow-2xs transition hover:bg-emerald-700"
                                >
                                    <UserCheck className="h-3.5 w-3.5" />
                                    Convert to Customer
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={() => setEmailModalOpen(true)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12.5px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                <Mail className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                Send Mail
                            </button>

                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={() => setCallModalOpen(true)}
                                    title={
                                        lead.phone
                                            ? `Call ${lead.phone}`
                                            : 'Log a Call'
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12.5px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <Phone className="h-3.5 w-3.5 text-[var(--list-link)]" />
                                    Call
                                </button>
                            )}

                            {canMutate && smsAllowed && (
                                <button
                                    type="button"
                                    onClick={() => setSmsModalOpen(true)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12.5px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <MessageSquare className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                    Send SMS
                                </button>
                            )}

                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={() => triggerQuickActivityFocus('call', `Call with ${lead.name}`)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12.5px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <Plus className="h-3.5 w-3.5 text-[var(--list-link)]" />
                                    Quick Activity
                                </button>
                            )}

                            {canMutate && (
                                <button
                                    type="button"
                                    onClick={() => setEditModalOpen(true)}
                                    title="Edit Lead"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                >
                                    <Edit2 className="h-3.5 w-3.5" />
                                </button>
                            )}

                            <div ref={moreMenuRef} className="relative">
                                <button
                                    type="button"
                                    onClick={() => setMoreMenuOpen((o) => !o)}
                                    title="More actions"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] transition hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                >
                                    <MoreHorizontal className="h-4 w-4" />
                                </button>

                                {moreMenuOpen && (
                                    <div className="absolute right-0 z-30 mt-1.5 w-56 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] py-1.5 shadow-lg">
                                        {canMutate && (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setMoreMenuOpen(false);
                                                        setCreateDealOpen(true);
                                                    }}
                                                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <Briefcase className="h-3.5 w-3.5 text-[var(--list-link)]" />
                                                    Create Deal
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setMoreMenuOpen(false);
                                                        setScheduleModalOpen(true);
                                                    }}
                                                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <Calendar className="h-3.5 w-3.5 text-violet-600" />
                                                    Schedule Meeting
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setMoreMenuOpen(false);
                                                        setWhatsappModalOpen(true);
                                                    }}
                                                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <MessageCircle className="h-3.5 w-3.5 text-[var(--list-link)]" />
                                                    Send WhatsApp
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setMoreMenuOpen(false);
                                                        setCreateTaskOpen(true);
                                                    }}
                                                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <ListTodo className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                    Create Follow-up Task
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setMoreMenuOpen(false);
                                                        setAssignModalOpen(true);
                                                    }}
                                                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <UserPlus className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                    Assign Owner
                                                </button>
                                                <div className="my-1 border-t border-[var(--crm-border)]" />
                                            </>
                                        )}

                                        <button
                                            type="button"
                                            onClick={() => {
                                                setMoreMenuOpen(false);
                                                setCopilotModalOpen(true);
                                            }}
                                            className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Sparkles className="h-3.5 w-3.5 text-[var(--list-link)]" />
                                            AI Sales Copilot
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                setFollowing((f) => !f);
                                                setMoreMenuOpen(false);
                                            }}
                                            className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <Star
                                                className={`h-3.5 w-3.5 ${
                                                    following ? 'fill-amber-400 text-amber-500' : 'text-[var(--crm-text-muted)]'
                                                }`}
                                            />
                                            {following ? 'Following Lead' : 'Follow Lead'}
                                        </button>

                                        <Link
                                            href={`/contacts/${lead.id}`}
                                            className="flex w-full items-center gap-2.5 px-3.5 py-2 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                        >
                                            <ExternalLink className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                            Open Contact View
                                        </Link>

                                        {lead.company && (
                                            <Link
                                                href={`/companies/${lead.company.id}`}
                                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-[12.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <Building2 className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                                View Company
                                            </Link>
                                        )}

                                        {canMutate && (
                                            <>
                                                <div className="my-1 border-t border-[var(--crm-border)]" />
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setMoreMenuOpen(false);
                                                        setDeleteModalOpen(true);
                                                    }}
                                                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] font-medium text-rose-600 hover:bg-rose-500/10"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                    Delete Lead
                                                </button>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                        </div>
                    </div>

                    {/* Compact Horizontal Lead Stage Progress Pill Strip */}
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[var(--crm-radius)] border border-[var(--list-line)] bg-[var(--crm-surface)] px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="mr-1 text-[13px] font-semibold text-[var(--list-ink)]">
                                Lead Stage
                            </span>
                            {isConverted ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-[12px] font-semibold text-emerald-700 dark:text-emerald-300">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Converted to Customer
                                    {lead.converted_at ? ` · ${formatDate(lead.converted_at)}` : ''}
                                </span>
                            ) : (
                                LEAD_STAGES.map((stage, idx) => {
                                    const isCurrent = lead.lead_status === stage.key;
                                    const isChurned = stage.key === 'churned';
                                    const isPassed =
                                        !isChurned &&
                                        currentStageIndex >= 0 &&
                                        lead.lead_status !== 'churned' &&
                                        idx < currentStageIndex;
                                    const isBusy = stageUpdating === stage.key;

                                    let pillClasses =
                                        'border-[var(--crm-border)] bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)] hover:border-[var(--list-link)] hover:text-[var(--crm-text)]';

                                    if (isCurrent && isChurned) {
                                        pillClasses =
                                            'border-rose-600 bg-rose-600 text-white shadow-2xs';
                                    } else if (isCurrent) {
                                        pillClasses =
                                            'border-[var(--crm-primary)] bg-[var(--crm-primary)] text-[var(--crm-primary-fg)]';
                                    } else if (isPassed) {
                                        pillClasses =
                                            'border-[var(--list-link)] bg-[var(--list-hover)] text-[var(--list-link)]';
                                    }

                                    return (
                                        <button
                                            key={stage.key}
                                            type="button"
                                            disabled={!canMutate || isCurrent || stageUpdating !== null}
                                            onClick={() => handleStageUpdate(stage.key)}
                                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium transition disabled:cursor-default ${pillClasses}`}
                                        >
                                            {isPassed && <Check className="h-3 w-3" />}
                                            <span>{isBusy ? 'Updating…' : stage.label}</span>
                                        </button>
                                    );
                                })
                            )}
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                setCopilotModalOpen(true);
                                openAiCopilot?.();
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-[11.5px] font-semibold text-emerald-700 transition hover:bg-emerald-500/15 dark:text-emerald-300"
                        >
                            <Sparkles className="h-3 w-3" />
                            Ask AI Copilot
                        </button>
                    </div>
                </div>

                {/* 2. CLEAN 2-PANE SPLIT CARD */}
                <div className="flex min-h-[calc(100vh-14rem)] flex-col overflow-hidden rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] lg:flex-row">
                    {/* LEFT INFO SIDEBAR */}
                    <aside className="w-full shrink-0 space-y-5 border-b border-[var(--crm-border)] p-5 lg:w-[320px] lg:border-r lg:border-b-0 xl:w-[350px]">
                        {/* Stats */}
                        <div>
                            <h2 className="text-[13px] font-semibold text-[var(--list-ink)]">
                                Stats
                            </h2>
                            <ul className="mt-2.5 space-y-2 text-[13px] text-[var(--crm-text)]">
                                <li className="flex items-center justify-between gap-2">
                                    <span className="flex items-center gap-2 text-[var(--crm-text-muted)]">
                                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                        Lead Score
                                    </span>
                                    <span className="font-semibold text-[var(--crm-text)]">
                                        {score}/100
                                    </span>
                                </li>
                                <li className="flex items-center justify-between gap-2">
                                    <span className="flex items-center gap-2 text-[var(--crm-text-muted)]">
                                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                        Est. Value
                                    </span>
                                    <span className="font-semibold text-[var(--crm-text)]">
                                        {formatCurrency(estimatedValue)}
                                    </span>
                                </li>
                                <li className="flex items-center justify-between gap-2">
                                    <span className="flex items-center gap-2 text-[var(--crm-text-muted)]">
                                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                        Open Deals
                                    </span>
                                    <span className="font-semibold text-[var(--crm-text)]">
                                        {openDeals.length}
                                        {intelligence.probability > 0 && (
                                            <span className="ml-1.5 text-[11.5px] font-normal text-[var(--crm-text-muted)]">
                                                ({intelligence.probability}% prob)
                                            </span>
                                        )}
                                    </span>
                                </li>
                            </ul>
                            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--crm-surface-muted)]">
                                <div
                                    className={`h-full rounded-full transition-all ${
                                        score >= 80
                                            ? 'bg-emerald-600'
                                            : score >= 50
                                            ? 'bg-amber-500'
                                            : 'bg-sky-500'
                                    }`}
                                    style={{ width: `${score}%` }}
                                />
                            </div>
                        </div>

                        <div className="border-t border-[var(--crm-border)]" />

                        {/* Basic Info */}
                        <div>
                            <div className="flex items-center justify-between">
                                <h2 className="text-[13px] font-semibold text-[var(--list-ink)]">
                                    Basic Info
                                </h2>
                                {canMutate && (
                                    <button
                                        type="button"
                                        onClick={() => setEditModalOpen(true)}
                                        className="text-[11.5px] font-medium text-[var(--list-link)] hover:underline"
                                    >
                                        Edit
                                    </button>
                                )}
                            </div>

                            <div className="mt-3 space-y-2.5 text-[13px]">
                                {(
                                    [
                                        {
                                            key: 'email',
                                            label: 'Email',
                                            icon: Mail,
                                            value: inlineData.email,
                                            type: 'email',
                                            href: lead.email ? `mailto:${lead.email}` : undefined,
                                        },
                                        {
                                            key: 'phone',
                                            label: 'Phone',
                                            icon: Phone,
                                            value: inlineData.phone,
                                            type: 'text',
                                            href: lead.phone ? `tel:${lead.phone}` : undefined,
                                        },
                                        {
                                            key: 'role_title',
                                            label: 'Role / Title',
                                            icon: Briefcase,
                                            value: inlineData.role_title,
                                            type: 'text',
                                            href: undefined,
                                        },
                                    ] as const
                                ).map((row) => {
                                    const Icon = row.icon;
                                    const isEditing = Boolean(inlineEditingFields[row.key]);
                                    return (
                                        <div key={row.key} className="group">
                                            {isEditing ? (
                                                <div className="rounded-lg border border-emerald-500/40 bg-[var(--crm-surface-muted)] p-2">
                                                    <div className="mb-1 text-[11px] font-medium text-[var(--crm-text-muted)]">
                                                        {row.label}
                                                    </div>
                                                    <div className="flex items-center gap-1.5">
                                                        <input
                                                            type={row.type}
                                                            autoFocus
                                                            value={row.value}
                                                            onChange={(e) =>
                                                                setInlineData((prev) => ({
                                                                    ...prev,
                                                                    [row.key]: e.target.value,
                                                                }))
                                                            }
                                                            onKeyDown={handleInlineKeyDown}
                                                            className="h-7 w-full rounded border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 text-[12.5px] text-[var(--crm-text)] focus:border-emerald-600 focus:outline-none"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={handleSaveInlineEdit}
                                                            disabled={inlineSaving}
                                                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded bg-emerald-600 text-white hover:bg-emerald-700"
                                                            title="Save"
                                                        >
                                                            <Check className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => cancelInlineField(row.key)}
                                                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                            title="Cancel"
                                                        >
                                                            <X className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div
                                                    onDoubleClick={() => startInlineEdit(row.key)}
                                                    className="flex items-center justify-between gap-2 rounded-md py-0.5"
                                                >
                                                    <div className="flex min-w-0 items-center gap-2.5">
                                                        <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--crm-text-muted)]" />
                                                        {row.value ? (
                                                            row.href ? (
                                                                <a
                                                                    href={row.href}
                                                                    className="truncate text-[var(--crm-text)] hover:text-[var(--list-link)] hover:underline"
                                                                >
                                                                    {row.value}
                                                                </a>
                                                            ) : (
                                                                <span className="truncate text-[var(--crm-text)]">
                                                                    {row.value}
                                                                </span>
                                                            )
                                                        ) : (
                                                            <span className="text-[var(--crm-text-muted)]">—</span>
                                                        )}
                                                    </div>
                                                    {canMutate && (
                                                        <button
                                                            type="button"
                                                            onClick={() => startInlineEdit(row.key)}
                                                            className="rounded p-1 text-[var(--crm-text-muted)] opacity-0 transition group-hover:opacity-100 hover:bg-[var(--crm-surface-muted)] hover:text-[var(--crm-text)]"
                                                            title={`Edit ${row.label}`}
                                                        >
                                                            <Edit2 className="h-3 w-3" />
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}

                                {/* Company row */}
                                <div className="flex items-center gap-2.5 py-0.5">
                                    <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--crm-text-muted)]" />
                                    {lead.company ? (
                                        <Link
                                            href={`/companies/${lead.company.id}`}
                                            className="truncate font-medium text-[var(--list-link)] hover:underline"
                                        >
                                            {lead.company.name}
                                        </Link>
                                    ) : (
                                        <span className="truncate text-[var(--crm-text)]">
                                            {lead.company_name || '—'}
                                        </span>
                                    )}
                                </div>

                                {/* Source row */}
                                <div className="flex items-center gap-2.5 py-0.5">
                                    <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--crm-text-muted)]" />
                                    <span className="truncate capitalize text-[var(--crm-text)]">
                                        {(intelligence.acquisition.source || lead.source || 'Direct').replace('_', ' ')}
                                    </span>
                                </div>
                            </div>

                            {hasInlineEdits && (
                                <div className="mt-3 flex items-center justify-end gap-2 border-t border-[var(--crm-border)] pt-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setInlineEditingFields({})}
                                        className="rounded-lg border border-[var(--crm-border)] px-3 py-1 text-[12px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="button"
                                        disabled={inlineSaving}
                                        onClick={handleSaveInlineEdit}
                                        className="rounded-lg bg-emerald-600 px-3 py-1 text-[12px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                    >
                                        {inlineSaving ? 'Saving…' : 'Save'}
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="border-t border-[var(--crm-border)]" />

                        {/* Description */}
                        <div>
                            <h2 className="text-[13px] font-semibold text-[var(--list-ink)]">
                                Description
                            </h2>
                            {leadNotesText ? (
                                <div className="mt-2">
                                    <p className="whitespace-pre-line text-[12.5px] leading-relaxed text-[var(--crm-text)]">
                                        {displayedNotes}
                                    </p>
                                    {isLongNotes && (
                                        <button
                                            type="button"
                                            onClick={() => setShowFullNotes((v) => !v)}
                                            className="mt-1.5 text-[12px] font-medium text-[var(--list-link)] hover:underline"
                                        >
                                            {showFullNotes ? 'Show less' : 'Show more'}
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <p className="mt-2 text-[12.5px] text-[var(--crm-text-muted)]">
                                    No description added yet.
                                </p>
                            )}
                        </div>

                        <div className="border-t border-[var(--crm-border)]" />

                        {/* Other Info */}
                        <div className="space-y-3">
                            <h2 className="text-[13px] font-semibold text-[var(--list-ink)]">
                                Other Info
                            </h2>

                            <div className="space-y-2 text-[12.5px]">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[var(--crm-text-muted)]">Lead Status</span>
                                    <LeadStatusBadge status={lead.lead_status} />
                                </div>

                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[var(--crm-text-muted)]">Source</span>
                                    <span className="font-medium capitalize text-[var(--crm-text)]">
                                        {(intelligence.acquisition.source || lead.source || 'Direct').replace('_', ' ')}
                                    </span>
                                </div>

                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[var(--crm-text-muted)]">Priority</span>
                                    <span className="font-medium text-[var(--crm-text)]">
                                        {intelligence.priority}
                                    </span>
                                </div>

                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[var(--crm-text-muted)]">Last Contacted</span>
                                    <span className="font-medium text-[var(--crm-text)]">
                                        {formatDateTime(lastActivityAt)}
                                    </span>
                                </div>

                                <div>
                                    <div className="mb-1.5 flex items-center gap-1 text-[var(--crm-text-muted)]">
                                        <Tag className="h-3 w-3" />
                                        <span>Tags</span>
                                    </div>
                                    {lead.tags && lead.tags.length > 0 ? (
                                        <div className="flex flex-wrap gap-1.5">
                                            {lead.tags.map((tag) => (
                                                <span
                                                    key={tag}
                                                    className="inline-flex items-center rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-text)]"
                                                >
                                                    {tag}
                                                </span>
                                            ))}
                                        </div>
                                    ) : (
                                        <span className="text-[12px] text-[var(--crm-text-muted)]">No tags</span>
                                    )}
                                </div>
                            </div>

                            {/* Collapsible Intelligence, Attribution & Consent */}
                            <div className="pt-1">
                                <button
                                    type="button"
                                    onClick={() => setShowExtraInfo((v) => !v)}
                                    className="flex w-full items-center justify-between rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)] px-3 py-2 text-[12px] font-medium text-[var(--crm-text)] transition hover:border-[var(--crm-border-strong)]"
                                >
                                    <span>Score Breakdown &amp; Attribution</span>
                                    {showExtraInfo ? (
                                        <ChevronUp className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                    ) : (
                                        <ChevronDown className="h-3.5 w-3.5 text-[var(--crm-text-muted)]" />
                                    )}
                                </button>

                                {showExtraInfo && (
                                    <div className="mt-2.5 space-y-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3 text-[12px]">
                                        {intelligence.scoreBreakdown.length > 0 && (
                                            <div className="space-y-1">
                                                <div className="text-[13px] font-semibold text-[var(--list-ink)]">
                                                    Score Signals
                                                </div>
                                                {intelligence.scoreBreakdown.map((item) => (
                                                    <div key={item.label} className="flex items-center justify-between">
                                                        <span className="text-[var(--crm-text-muted)]">{item.label}</span>
                                                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                                            +{item.points}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        <div className="space-y-1 border-t border-[var(--crm-border)] pt-2">
                                            <div className="text-[13px] font-semibold text-[var(--list-ink)]">
                                                Attribution
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-[var(--crm-text-muted)]">Campaign</span>
                                                <span className="font-medium text-[var(--crm-text)]">
                                                    {intelligence.acquisition.campaign || '—'}
                                                </span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-[var(--crm-text-muted)]">UTM Source</span>
                                                <span className="font-medium text-[var(--crm-text)]">
                                                    {intelligence.acquisition.utm_source || '—'}
                                                </span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-[var(--crm-text-muted)]">First Touch</span>
                                                <span className="font-medium text-[var(--crm-text)]">
                                                    {formatDate(intelligence.acquisition.first_touch || lead.created_at)}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="space-y-1.5 border-t border-[var(--crm-border)] pt-2">
                                            <div className="flex items-center gap-1 text-[13px] font-semibold text-[var(--list-ink)]">
                                                <ShieldCheck className="h-3 w-3" />
                                                Consent
                                            </div>
                                            {(
                                                [
                                                    { key: 'email', label: 'Email' },
                                                    { key: 'sms', label: 'SMS' },
                                                    { key: 'whatsapp', label: 'WhatsApp' },
                                                ] as const
                                            ).map((c) => (
                                                <div key={c.key} className="flex items-center justify-between">
                                                    <span className="text-[var(--crm-text-muted)]">{c.label}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setConsent((prev) => ({
                                                                ...prev,
                                                                [c.key]: !prev[c.key],
                                                            }))
                                                        }
                                                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                                            consent[c.key]
                                                                ? 'bg-[var(--list-hover)] text-[var(--list-link)]'
                                                                : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                                        }`}
                                                    >
                                                        {consent[c.key] ? 'Opted In' : 'Opted Out'}
                                                    </button>
                                                </div>
                                            ))}
                                            {lead.contact_lists && lead.contact_lists.length > 0 && (
                                                <div className="flex flex-wrap gap-1 pt-1">
                                                    {lead.contact_lists.map((list) => (
                                                        <Badge key={list.id} variant="indigo" size="sm">
                                                            {list.name}
                                                        </Badge>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="pt-2">
                                <CustomFieldsCard
                                    entityType="contact"
                                    entityId={lead.id}
                                    canEdit={canMutate}
                                />
                            </div>

                            <div className="flex items-center gap-1.5 pt-1 text-[11.5px] text-[var(--crm-text-muted)]">
                                <Clock className="h-3 w-3 shrink-0" />
                                <span>
                                    Last Modified on {formatDate(lead.updated_at || lead.created_at)}
                                </span>
                            </div>
                        </div>
                    </aside>

                    {/* RIGHT TABBED WORKSPACE */}
                    <section className="flex min-w-0 flex-1 flex-col">
                        {/* Horizontal Underline Tab Bar */}
                        <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--crm-border)] px-5">
                            {tabs.map((tab) => {
                                const active = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveTab(tab.id)}
                                        className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-3 text-[13px] font-medium transition ${
                                            active
                                                ? 'border-[var(--list-link)] text-[var(--list-link)]'
                                                : 'border-transparent text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                        }`}
                                    >
                                        <span>{tab.label}</span>
                                        <span
                                            className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                                                active
                                                    ? 'bg-[var(--list-hover)] text-[var(--list-link)]'
                                                    : 'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)]'
                                            }`}
                                        >
                                            {tab.count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        {/* Tab Content Area */}
                        <div className="flex-1 p-5">
                            {/* ==================== TIMELINE TAB ==================== */}
                            {activeTab === 'timeline' && (
                                <div className="space-y-4">
                                    {/* Sub-header: History + Filter Dropdown + Quick Log toggle */}
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex items-center gap-2.5">
                                            <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                                History
                                            </h3>
                                            <div ref={filterMenuRef} className="relative">
                                                <button
                                                    type="button"
                                                    onClick={() => setFilterDropdownOpen((o) => !o)}
                                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                >
                                                    <Filter className="h-3 w-3 text-[var(--crm-text-muted)]" />
                                                    <span>Filter: {filterLabels[activityFilter]}</span>
                                                    <ChevronDown className="h-3 w-3 text-[var(--crm-text-muted)]" />
                                                </button>
                                                {filterDropdownOpen && (
                                                    <div className="absolute left-0 z-20 mt-1 w-40 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] py-1 shadow-md">
                                                        {(['all', 'call', 'email', 'meeting', 'note'] as const).map(
                                                            (key) => (
                                                                <button
                                                                    key={key}
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setActivityFilter(key);
                                                                        setFilterDropdownOpen(false);
                                                                    }}
                                                                    className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-[12px] ${
                                                                        activityFilter === key
                                                                            ? 'bg-emerald-500/10 font-semibold text-emerald-700 dark:text-emerald-300'
                                                                            : 'text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]'
                                                                    }`}
                                                                >
                                                                    <span>{filterLabels[key]}</span>
                                                                    {activityFilter === key && <Check className="h-3 w-3" />}
                                                                </button>
                                                            ),
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {canMutate && (
                                            <button
                                                type="button"
                                                onClick={() => setShowQuickComposer((v) => !v)}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[12px] font-semibold text-white transition hover:bg-emerald-700"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                Log Activity
                                            </button>
                                        )}
                                    </div>

                                    {/* Compact Next Best Action Strip */}
                                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3">
                                        <div className="flex min-w-0 items-start gap-2.5">
                                            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                                <Zap className="h-3.5 w-3.5" />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                                    Next Best Action
                                                </div>
                                                <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                    {intelligence.nextBestAction.title}
                                                </div>
                                                <p className="text-[12px] text-[var(--crm-text-muted)]">
                                                    {intelligence.nextBestAction.reason}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    triggerQuickActivityFocus(
                                                        'call',
                                                        `Call: ${intelligence.nextBestAction.title}`,
                                                    )
                                                }
                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <Phone className="h-3 w-3 text-[var(--list-link)]" />
                                                Call
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setCreateTaskOpen(true)}
                                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                            >
                                                <ListTodo className="h-3 w-3 text-[var(--crm-text-muted)]" />
                                                Task
                                            </button>
                                        </div>
                                    </div>

                                    {/* Quick Activity Composer */}
                                    {canMutate && showQuickComposer && (
                                        <form
                                            onSubmit={handleQuickActivitySubmit}
                                            className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/60 p-4"
                                        >
                                            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {(['note', 'call', 'email', 'meeting'] as ActivityType[]).map(
                                                        (type) => {
                                                            const Icon = activityIcons[type];
                                                            const active = quickActivityForm.data.type === type;
                                                            return (
                                                                <button
                                                                    key={type}
                                                                    type="button"
                                                                    onClick={() =>
                                                                        quickActivityForm.setData('type', type)
                                                                    }
                                                                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11.5px] font-medium capitalize transition ${
                                                                        active
                                                                            ? 'border-emerald-600 bg-emerald-600 text-white'
                                                                            : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                                                    }`}
                                                                >
                                                                    <Icon className="h-3 w-3" />
                                                                    {type}
                                                                </button>
                                                            );
                                                        },
                                                    )}
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setShowQuickComposer(false)}
                                                    className="rounded p-1 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                                                >
                                                    <X className="h-4 w-4" />
                                                </button>
                                            </div>

                                            <input
                                                ref={activitySubjectRef}
                                                type="text"
                                                required
                                                placeholder="Activity subject (e.g. Intro discovery call)"
                                                value={quickActivityForm.data.subject}
                                                onChange={(e) =>
                                                    quickActivityForm.setData('subject', e.target.value)
                                                }
                                                className={inputClass}
                                            />
                                            <textarea
                                                rows={2}
                                                placeholder="Notes, outcomes, or next steps..."
                                                value={quickActivityForm.data.body}
                                                onChange={(e) =>
                                                    quickActivityForm.setData('body', e.target.value)
                                                }
                                                className={`${inputClass} mt-2`}
                                            />
                                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                                                <label className="inline-flex items-center gap-1.5 text-[12px] text-[var(--crm-text-muted)]">
                                                    <input
                                                        type="checkbox"
                                                        checked={quickActivityForm.data.advance_to_contacted}
                                                        onChange={(e) =>
                                                            quickActivityForm.setData(
                                                                'advance_to_contacted',
                                                                e.target.checked,
                                                            )
                                                        }
                                                        className="rounded border-[var(--crm-border-strong)] text-emerald-600 focus:ring-emerald-600"
                                                    />
                                                    Advance New lead to Contacted
                                                </label>
                                                <button
                                                    type="submit"
                                                    disabled={quickActivityForm.processing}
                                                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                                >
                                                    <Plus className="h-3.5 w-3.5" />
                                                    {quickActivityForm.processing ? 'Logging…' : 'Save Activity'}
                                                </button>
                                            </div>
                                        </form>
                                    )}

                                    {/* Chronological Feed */}
                                    {filteredActivities.length > 0 ? (
                                        <div className="space-y-3">
                                            {filteredActivities.map((act) => {
                                                const Icon = activityIcons[act.type] ?? MessageSquare;
                                                const colorCls =
                                                    activityColors[act.type] ??
                                                    'bg-[var(--crm-surface-muted)] text-[var(--crm-text-muted)] border-[var(--crm-border)]';
                                                const actorName =
                                                    (act as { actor?: User | null }).actor?.name || 'Team Member';
                                                return (
                                                    <div
                                                        key={act.id}
                                                        className="flex items-start gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5 transition hover:border-[var(--crm-border-strong)]"
                                                    >
                                                        <div
                                                            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${colorCls}`}
                                                        >
                                                            <Icon className="h-3.5 w-3.5" />
                                                        </div>
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-start justify-between gap-2">
                                                                <div>
                                                                    <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                                        {act.subject}
                                                                    </div>
                                                                    <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                                        {actorName} ·{' '}
                                                                        <span className="capitalize">{act.type}</span> ·{' '}
                                                                        {formatDateTime(act.created_at)}
                                                                    </div>
                                                                </div>
                                                                {canMutate && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            router.delete(`/activities/${act.id}`, {
                                                                                preserveScroll: true,
                                                                            })
                                                                        }
                                                                        className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-rose-500/10 hover:text-rose-600"
                                                                        title="Delete activity"
                                                                    >
                                                                        <Trash2 className="h-3.5 w-3.5" />
                                                                    </button>
                                                                )}
                                                            </div>
                                                            {act.body && (
                                                                <p className="mt-1.5 whitespace-pre-line text-[12.5px] leading-relaxed text-[var(--crm-text-muted)]">
                                                                    {act.body}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className="rounded-xl border border-dashed border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/40 p-8 text-center">
                                            <ActivityIcon className="mx-auto h-8 w-8 text-[var(--crm-text-muted)]" />
                                            <h4 className="mt-2.5 text-[14px] font-semibold text-[var(--crm-text)]">
                                                No timeline items yet
                                            </h4>
                                            <p className="mt-1 text-[12.5px] text-[var(--crm-text-muted)]">
                                                Log a call, send an email, or add a note to build history for {lead.name}.
                                            </p>
                                            <div className="mt-4 flex justify-center gap-2">
                                                {canMutate && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            triggerQuickActivityFocus('call', `Intro call with ${lead.name}`)
                                                        }
                                                        className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                    >
                                                        Log First Call
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => setEmailModalOpen(true)}
                                                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-700"
                                                >
                                                    Send Intro Email
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* ==================== NOTES TAB ==================== */}
                            {activeTab === 'notes' && (
                                <div className="space-y-4">
                                    {canMutate && (
                                        <form
                                            onSubmit={handleNoteSubmit}
                                            className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-4"
                                        >
                                            <input
                                                type="text"
                                                placeholder="Note title (optional)"
                                                value={noteForm.data.subject}
                                                onChange={(e) => noteForm.setData('subject', e.target.value)}
                                                className={inputClass}
                                            />
                                            <textarea
                                                rows={3}
                                                required
                                                placeholder={`Add a note about ${lead.name}...`}
                                                value={noteForm.data.body}
                                                onChange={(e) => noteForm.setData('body', e.target.value)}
                                                className={`${inputClass} mt-2`}
                                            />
                                            <div className="mt-2.5 flex justify-end">
                                                <button
                                                    type="submit"
                                                    disabled={noteForm.processing}
                                                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                                >
                                                    <Plus className="h-3.5 w-3.5" />
                                                    Add Note
                                                </button>
                                            </div>
                                        </form>
                                    )}

                                    {noteActivities.length > 0 ? (
                                        <div className="space-y-3">
                                            {noteActivities.map((note) => {
                                                const actorName =
                                                    (note as { actor?: User | null }).actor?.name || 'Team Member';
                                                return (
                                                    <div
                                                        key={note.id}
                                                        className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4"
                                                    >
                                                        <div className="flex items-start justify-between gap-2">
                                                            <div>
                                                                <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                                    {note.subject}
                                                                </div>
                                                                <div className="mt-0.5 text-[11.5px] text-[var(--crm-text-muted)]">
                                                                    {actorName} · {formatDateTime(note.created_at)}
                                                                </div>
                                                            </div>
                                                            {canMutate && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        router.delete(`/activities/${note.id}`, {
                                                                            preserveScroll: true,
                                                                        })
                                                                    }
                                                                    className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-rose-500/10 hover:text-rose-600"
                                                                    title="Delete note"
                                                                >
                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                </button>
                                                            )}
                                                        </div>
                                                        {note.body && (
                                                            <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-[var(--crm-text)]">
                                                                {note.body}
                                                            </p>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className="rounded-xl border border-dashed border-[var(--crm-border-strong)] p-8 text-center text-[13px] text-[var(--crm-text-muted)]">
                                            No notes logged yet.
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* ==================== ACTIVITIES TAB ==================== */}
                            {activeTab === 'activities' && (
                                <div className="space-y-5">
                                    {/* Quick Action Strip + Communication Summary */}
                                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                                        {(
                                            [
                                                { label: 'Emails', val: intelligence.communicationSummary.emails },
                                                { label: 'Calls', val: intelligence.communicationSummary.calls },
                                                { label: 'Meetings', val: intelligence.communicationSummary.meetings },
                                                { label: 'Notes', val: intelligence.communicationSummary.notes },
                                                { label: 'Tasks', val: intelligence.communicationSummary.tasks },
                                            ] as const
                                        ).map((m) => (
                                            <div
                                                key={m.label}
                                                className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 px-3 py-2.5 text-center"
                                            >
                                                <div className="text-[16px] font-bold text-[var(--crm-text)]">
                                                    {m.val}
                                                </div>
                                                <div className="text-[11px] text-[var(--crm-text-muted)]">{m.label}</div>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Tasks & Follow Ups */}
                                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <h3 className="flex items-center gap-2 text-[14px] font-semibold text-[var(--crm-text)]">
                                                <ListTodo className="h-4 w-4 text-[var(--list-link)]" />
                                                Tasks &amp; Follow Ups
                                            </h3>
                                            <div className="flex items-center gap-2">
                                                {canMutate && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => setScheduleModalOpen(true)}
                                                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-muted)]"
                                                        >
                                                            <Calendar className="h-3.5 w-3.5 text-violet-600" />
                                                            Schedule Meeting
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setCreateTaskOpen(true)}
                                                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-emerald-700"
                                                        >
                                                            <Plus className="h-3.5 w-3.5" />
                                                            Add Task
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        <div className="mt-3 flex flex-wrap gap-1 rounded-lg bg-[var(--crm-surface-muted)] p-1 text-[11.5px]">
                                            {(
                                                [
                                                    { id: 'upcoming', label: `Upcoming (${upcomingTasks.length})` },
                                                    { id: 'overdue', label: `Overdue (${overdueTasks.length})` },
                                                    { id: 'completed', label: `Done (${completedTasks.length})` },
                                                    { id: 'ai', label: 'AI Suggested' },
                                                ] as const
                                            ).map((tab) => (
                                                <button
                                                    key={tab.id}
                                                    type="button"
                                                    onClick={() => setTaskTab(tab.id)}
                                                    className={`flex-1 rounded-md px-2.5 py-1.5 font-medium transition ${
                                                        taskTab === tab.id
                                                            ? 'bg-[var(--crm-surface)] text-emerald-700 shadow-2xs dark:text-emerald-400'
                                                            : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                                                    }`}
                                                >
                                                    {tab.label}
                                                </button>
                                            ))}
                                        </div>

                                        <div className="mt-3 space-y-2">
                                            {taskTab === 'ai' ? (
                                                aiSuggestedTasks.map((st) => (
                                                    <div
                                                        key={st.id}
                                                        className="flex items-start justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3 text-[12.5px]"
                                                    >
                                                        <div>
                                                            <div className="font-medium text-[var(--crm-text)]">
                                                                {st.title}
                                                            </div>
                                                            <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                                {st.reason}
                                                            </div>
                                                        </div>
                                                        {canMutate && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setTaskTitle(st.title);
                                                                    setCreateTaskOpen(true);
                                                                }}
                                                                className="shrink-0 rounded-md bg-emerald-600 px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-emerald-700"
                                                            >
                                                                Add
                                                            </button>
                                                        )}
                                                    </div>
                                                ))
                                            ) : (
                                                (taskTab === 'upcoming'
                                                    ? upcomingTasks
                                                    : taskTab === 'overdue'
                                                    ? overdueTasks
                                                    : completedTasks
                                                ).length > 0 ? (
                                                    (taskTab === 'upcoming'
                                                        ? upcomingTasks
                                                        : taskTab === 'overdue'
                                                        ? overdueTasks
                                                        : completedTasks
                                                    ).map((t) => (
                                                        <div
                                                            key={t.id}
                                                            className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] px-3 py-2.5 text-[12.5px]"
                                                        >
                                                            <div className="min-w-0">
                                                                <div className="truncate font-medium text-[var(--crm-text)]">
                                                                    {t.title}
                                                                </div>
                                                                <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                                    {t.project?.name || 'Task'} · Due {formatDate(t.due_date)}
                                                                </div>
                                                            </div>
                                                            <Badge
                                                                variant={t.status === 'done' ? 'emerald' : 'indigo'}
                                                                size="sm"
                                                            >
                                                                {t.status}
                                                            </Badge>
                                                        </div>
                                                    ))
                                                ) : (
                                                    <p className="py-4 text-center text-[12.5px] text-[var(--crm-text-muted)]">
                                                        No tasks in this view.
                                                    </p>
                                                )
                                            )}
                                        </div>
                                    </div>

                                    {/* Calls & Meetings Log */}
                                    <div>
                                        <h3 className="mb-2.5 text-[13px] font-semibold text-[var(--crm-text)]">
                                            Calls &amp; Meetings ({callAndMeetingActivities.length})
                                        </h3>
                                        {callAndMeetingActivities.length > 0 ? (
                                            <div className="space-y-2.5">
                                                {callAndMeetingActivities.map((act) => {
                                                    const Icon = activityIcons[act.type] ?? Phone;
                                                    return (
                                                        <div
                                                            key={act.id}
                                                            className="flex items-start gap-3 rounded-xl border border-[var(--crm-border)] p-3.5"
                                                        >
                                                            <div
                                                                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${activityColors[act.type]}`}
                                                            >
                                                                <Icon className="h-3.5 w-3.5" />
                                                            </div>
                                                            <div className="min-w-0 flex-1">
                                                                <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                                    {act.subject}
                                                                </div>
                                                                <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                                    <span className="capitalize">{act.type}</span> ·{' '}
                                                                    {formatDateTime(act.created_at)}
                                                                </div>
                                                                {act.body && (
                                                                    <p className="mt-1 whitespace-pre-line text-[12.5px] text-[var(--crm-text-muted)]">
                                                                        {act.body}
                                                                    </p>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        ) : (
                                            <div className="rounded-xl border border-dashed border-[var(--crm-border-strong)] p-6 text-center text-[12.5px] text-[var(--crm-text-muted)]">
                                                No calls or meetings logged yet.
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* ==================== EMAILS TAB ==================== */}
                            {activeTab === 'emails' && (
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                                                Emails ({emailActivities.length})
                                            </h3>
                                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                                                {lead.email || 'No email address on file'}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setEmailModalOpen(true)}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-700"
                                        >
                                            <Mail className="h-3.5 w-3.5" />
                                            Send Email
                                        </button>
                                    </div>

                                    {emailActivities.length > 0 ? (
                                        <div className="space-y-3">
                                            {emailActivities.map((mail) => {
                                                const actorName =
                                                    (mail as { actor?: User | null }).actor?.name || 'Team Member';
                                                return (
                                                    <div
                                                        key={mail.id}
                                                        className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4"
                                                    >
                                                        <div className="flex items-start justify-between gap-2">
                                                            <div className="flex items-center gap-2.5">
                                                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-300">
                                                                    <Mail className="h-3.5 w-3.5" />
                                                                </div>
                                                                <div>
                                                                    <div className="text-[13px] font-semibold text-[var(--crm-text)]">
                                                                        {mail.subject}
                                                                    </div>
                                                                    <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                                        Sent by {actorName} · {formatDateTime(mail.created_at)}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            {canMutate && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        router.delete(`/activities/${mail.id}`, {
                                                                            preserveScroll: true,
                                                                        })
                                                                    }
                                                                    className="rounded p-1 text-[var(--crm-text-muted)] hover:bg-rose-500/10 hover:text-rose-600"
                                                                    title="Delete email log"
                                                                >
                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                </button>
                                                            )}
                                                        </div>
                                                        {mail.body && (
                                                            <p className="mt-2.5 whitespace-pre-line border-t border-[var(--crm-border)] pt-2.5 text-[12.5px] leading-relaxed text-[var(--crm-text-muted)]">
                                                                {mail.body}
                                                            </p>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className="rounded-xl border border-dashed border-[var(--crm-border-strong)] p-8 text-center">
                                            <Mail className="mx-auto h-8 w-8 text-[var(--crm-text-muted)]" />
                                            <p className="mt-2 text-[13px] font-medium text-[var(--crm-text)]">
                                                No emails logged yet
                                            </p>
                                            <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                                                Send a personalized email using your templates and log it automatically.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* ==================== PIPELINES TAB ==================== */}
                            {activeTab === 'pipelines' && (
                                <div className="space-y-5">
                                    {/* Revenue Potential Summary */}
                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3">
                                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                Opportunity Value
                                            </div>
                                            <div className="mt-0.5 text-[15px] font-bold text-[var(--crm-text)]">
                                                {formatCurrency(intelligence.revenuePotential.opportunityValue)}
                                            </div>
                                        </div>
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3">
                                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                Expected Revenue
                                            </div>
                                            <div className="mt-0.5 text-[15px] font-bold text-emerald-600 dark:text-emerald-400">
                                                {formatCurrency(intelligence.revenuePotential.expectedRevenue)}
                                            </div>
                                        </div>
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3">
                                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                Win Probability
                                            </div>
                                            <div className="mt-0.5 text-[15px] font-bold text-[var(--crm-text)]">
                                                {intelligence.revenuePotential.probability}%
                                            </div>
                                        </div>
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/50 p-3">
                                            <div className="text-[11px] text-[var(--crm-text-muted)]">
                                                Sales Cycle
                                            </div>
                                            <div className="mt-0.5 text-[15px] font-bold text-[var(--crm-text)]">
                                                {intelligence.revenuePotential.salesCycleDays} days
                                            </div>
                                        </div>
                                    </div>

                                    {/* Linked Deals */}
                                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4">
                                        <div className="flex items-center justify-between">
                                            <h3 className="flex items-center gap-2 text-[14px] font-semibold text-[var(--crm-text)]">
                                                <Briefcase className="h-4 w-4 text-[var(--list-link)]" />
                                                Linked Deals ({deals.length})
                                            </h3>
                                            {canMutate && (
                                                <button
                                                    type="button"
                                                    onClick={() => setCreateDealOpen(true)}
                                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-700"
                                                >
                                                    <Plus className="h-3.5 w-3.5" />
                                                    Create Deal
                                                </button>
                                            )}
                                        </div>

                                        {deals.length > 0 ? (
                                            <div className="mt-3 overflow-x-auto">
                                                <table className="w-full text-left text-[12.5px]">
                                                    <thead>
                                                        <tr className="border-b border-[var(--crm-border)] text-[var(--crm-text-muted)]">
                                                            <th className="pb-2 font-medium">Deal</th>
                                                            <th className="pb-2 font-medium">Stage</th>
                                                            <th className="pb-2 font-medium">Close Date</th>
                                                            <th className="pb-2 text-right font-medium">Value</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-[var(--crm-border)]">
                                                        {deals.map((d) => (
                                                            <tr key={d.id} className="hover:bg-[var(--crm-surface-muted)]/50">
                                                                <td className="py-2.5 pr-3 font-medium text-[var(--crm-text)]">
                                                                    <Link
                                                                        href="/deals"
                                                                        className="hover:text-[var(--list-link)] hover:underline"
                                                                    >
                                                                        {d.title}
                                                                    </Link>
                                                                </td>
                                                                <td className="py-2.5 pr-3">
                                                                    <StageBadge stage={d.stage} />
                                                                </td>
                                                                <td className="py-2.5 pr-3 text-[var(--crm-text-muted)]">
                                                                    {formatDate(d.expected_close_date)}
                                                                </td>
                                                                <td className="py-2.5 text-right font-semibold text-[var(--crm-text)]">
                                                                    {formatCurrency(d.value)}
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        ) : (
                                            <p className="mt-3 text-[12.5px] text-[var(--crm-text-muted)]">
                                                No deals linked yet. Create a deal to track pipeline revenue for {lead.name}.
                                            </p>
                                        )}
                                    </div>

                                    {/* Associated Company Stakeholders */}
                                    {companyContacts.length > 0 && (
                                        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4">
                                            <div className="flex items-center justify-between">
                                                <h3 className="flex items-center gap-2 text-[14px] font-semibold text-[var(--crm-text)]">
                                                    <Users className="h-4 w-4 text-[var(--list-link)]" />
                                                    Company Contacts ({companyContacts.length})
                                                </h3>
                                                {lead.company && (
                                                    <Link
                                                        href={`/companies/${lead.company.id}`}
                                                        className="text-[12px] font-medium text-[var(--list-link)] hover:underline"
                                                    >
                                                        View Company
                                                    </Link>
                                                )}
                                            </div>
                                            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                                {companyContacts.map((c) => (
                                                    <Link
                                                        key={c.id}
                                                        href={`/leads/${c.id}`}
                                                        className={`flex items-center justify-between rounded-lg border p-3 transition hover:border-emerald-500/40 ${
                                                            c.id === lead.id
                                                                ? 'border-emerald-500/40 bg-emerald-500/5'
                                                                : 'border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/40'
                                                        }`}
                                                    >
                                                        <div className="min-w-0">
                                                            <div className="truncate text-[13px] font-semibold text-[var(--crm-text)]">
                                                                {c.name} {c.id === lead.id ? '(Current)' : ''}
                                                            </div>
                                                            <div className="truncate text-[11.5px] text-[var(--crm-text-muted)]">
                                                                {c.role_title || c.email || 'Stakeholder'}
                                                            </div>
                                                        </div>
                                                        <span className="ml-2 shrink-0 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--crm-text)]">
                                                            {c.lead_score ?? 0}
                                                        </span>
                                                    </Link>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Support & Service History */}
                                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4">
                                        <h3 className="flex items-center gap-2 text-[14px] font-semibold text-[var(--crm-text)]">
                                            <LifeBuoy className="h-4 w-4 text-[var(--list-link)]" />
                                            Related Records
                                        </h3>
                                        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                                            {(
                                                [
                                                    { label: 'Tickets', count: supportHistory.tickets, href: '/tickets', icon: LifeBuoy },
                                                    { label: 'Projects', count: supportHistory.projects, href: '/projects', icon: FolderKanban },
                                                    { label: 'Contracts', count: supportHistory.contracts, href: '/contracts', icon: FileSpreadsheet },
                                                    { label: 'Invoices', count: supportHistory.invoices, href: '/invoices', icon: Receipt },
                                                    { label: 'Quotes', count: supportHistory.quotes, href: '/quotes', icon: FileText },
                                                ] as const
                                            ).map((item) => {
                                                const Icon = item.icon;
                                                return (
                                                    <Link
                                                        key={item.label}
                                                        href={item.href}
                                                        className="flex items-center justify-between rounded-lg border border-[var(--crm-border)] px-3 py-2 text-[12.5px] transition hover:border-emerald-500/40 hover:bg-[var(--crm-surface-muted)]/50"
                                                    >
                                                        <span className="flex items-center gap-1.5 text-[var(--crm-text-muted)]">
                                                            <Icon className="h-3.5 w-3.5 text-[var(--list-link)]" />
                                                            {item.label}
                                                        </span>
                                                        <span className="font-bold text-[var(--crm-text)]">
                                                            {item.count}
                                                        </span>
                                                    </Link>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* ==================== FILES TAB ==================== */}
                            {activeTab === 'files' && (
                                <div className="space-y-4">
                                    {canMutate && (
                                        <div
                                            onDragOver={(e) => {
                                                e.preventDefault();
                                                setDragActive(true);
                                            }}
                                            onDragLeave={() => setDragActive(false)}
                                            onDrop={(e) => {
                                                e.preventDefault();
                                                setDragActive(false);
                                                handleFileUpload(e.dataTransfer.files);
                                            }}
                                            onClick={() => fileInputRef.current?.click()}
                                            className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition ${
                                                dragActive
                                                    ? 'border-emerald-600 bg-emerald-500/10'
                                                    : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)]/40 hover:border-emerald-600'
                                            }`}
                                        >
                                            <input
                                                ref={fileInputRef}
                                                type="file"
                                                className="hidden"
                                                onChange={(e) => handleFileUpload(e.target.files)}
                                            />
                                            <Upload className="mx-auto h-6 w-6 text-emerald-600" />
                                            <div className="mt-1.5 text-[13px] font-medium text-[var(--crm-text)]">
                                                {uploadingFile ? 'Uploading…' : 'Drop files here or click to upload'}
                                            </div>
                                            <div className="text-[11.5px] text-[var(--crm-text-muted)]">
                                                Proposals, NDAs, discovery decks
                                            </div>
                                        </div>
                                    )}

                                    {files.length > 0 ? (
                                        <div className="space-y-2">
                                            {files.map((f) => (
                                                <a
                                                    key={f.id}
                                                    href={`/files/${f.id}/download`}
                                                    className="flex items-center justify-between rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3 text-[13px] transition hover:border-emerald-500/40 hover:bg-[var(--crm-surface-muted)]/40"
                                                >
                                                    <span className="flex min-w-0 items-center gap-2.5 truncate font-medium text-[var(--crm-text)]">
                                                        <Paperclip className="h-4 w-4 shrink-0 text-[var(--list-link)]" />
                                                        <span className="truncate">{f.original_name}</span>
                                                    </span>
                                                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--crm-text-muted)]" />
                                                </a>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="rounded-xl border border-dashed border-[var(--crm-border-strong)] p-8 text-center text-[13px] text-[var(--crm-text-muted)]">
                                            No files attached yet.
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </section>
                </div>
            </div>

            {/* ==================== MODALS ==================== */}

            {/* Edit Lead Modal */}
            <Modal open={editModalOpen} onClose={() => setEditModalOpen(false)} maxWidth="lg" title={`Edit ${lead.name}`}>
                <form onSubmit={handleEditSubmit} className="p-6">
                    <h3 className="text-base font-semibold text-[var(--crm-text)]">Edit Lead</h3>
                    <div className="mt-4 space-y-3">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label className={labelClass}>Full Name *</label>
                                <input
                                    type="text"
                                    required
                                    value={editForm.data.name}
                                    onChange={(e) => editForm.setData('name', e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Role / Title</label>
                                <input
                                    type="text"
                                    value={editForm.data.role_title}
                                    onChange={(e) => editForm.setData('role_title', e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label className={labelClass}>Email</label>
                                <input
                                    type="email"
                                    value={editForm.data.email}
                                    onChange={(e) => editForm.setData('email', e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Phone</label>
                                <input
                                    type="text"
                                    value={editForm.data.phone}
                                    onChange={(e) => editForm.setData('phone', e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label className={labelClass}>Company</label>
                                <select
                                    value={editForm.data.company_id}
                                    onChange={(e) => editForm.setData('company_id', e.target.value)}
                                    className={inputClass}
                                >
                                    <option value="">No company</option>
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
                                    onChange={(e) => editForm.setData('owner_id', e.target.value)}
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
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label className={labelClass}>Lead Status</label>
                                <select
                                    value={editForm.data.lead_status}
                                    onChange={(e) =>
                                        editForm.setData('lead_status', e.target.value as LeadStatus)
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
                                <label className={labelClass}>Lead Score (0–100)</label>
                                <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={editForm.data.lead_score}
                                    onChange={(e) => editForm.setData('lead_score', e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                        </div>
                        <div>
                            <label className={labelClass}>Tags (comma-separated)</label>
                            <input
                                type="text"
                                placeholder="enterprise, inbound, Q4"
                                value={editForm.data.tags_text}
                                onChange={(e) => editForm.setData('tags_text', e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Description / Notes</label>
                            <textarea
                                rows={3}
                                value={editForm.data.notes}
                                onChange={(e) => editForm.setData('notes', e.target.value)}
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <div className="mt-5 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setEditModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-emerald-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700"
                        >
                            Save Changes
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Delete Lead Confirmation Modal */}
            <Modal open={deleteModalOpen} onClose={() => setDeleteModalOpen(false)} maxWidth="sm" title="Delete Lead">
                <div className="p-6">
                    <h3 className="text-base font-semibold text-[var(--crm-text)]">Delete {lead.name}?</h3>
                    <p className="mt-1.5 text-[13px] text-[var(--crm-text-muted)]">
                        This action cannot be undone. All lead details and linked history will be permanently removed.
                    </p>
                    <div className="mt-5 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setDeleteModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={deleting}
                            onClick={handleDeleteLead}
                            className="rounded-lg bg-rose-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                        >
                            {deleting ? 'Deleting…' : 'Delete Lead'}
                        </button>
                    </div>
                </div>
            </Modal>

            {/* Assign Owner Modal */}
            <Modal open={assignModalOpen} onClose={() => setAssignModalOpen(false)} maxWidth="md" title="Assign Lead Owner">
                <form onSubmit={handleAssignOwner} className="p-6">
                    <h3 className="text-base font-semibold text-[var(--crm-text)]">Assign Lead Owner</h3>
                    <p className="mt-1 text-[12.5px] text-[var(--crm-text-muted)]">
                        Choose the team member responsible for {lead.name}.
                    </p>
                    <select
                        value={selectedOwnerId}
                        onChange={(e) => setSelectedOwnerId(e.target.value)}
                        className={`${inputClass} mt-4`}
                    >
                        <option value="">Unassigned</option>
                        {members.map((m) => (
                            <option key={m.id} value={m.id}>
                                {m.name} ({m.email})
                            </option>
                        ))}
                    </select>
                    <div className="mt-5 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setAssignModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--crm-text-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={assignSaving}
                            className="rounded-lg bg-emerald-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                            {assignSaving ? 'Saving…' : 'Save Owner'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Create Deal Modal */}
            <Modal open={createDealOpen} onClose={() => setCreateDealOpen(false)} maxWidth="lg" title={`Create Deal for ${lead.name}`}>
                <form onSubmit={handleCreateDeal} className="p-6">
                    <h3 className="text-base font-semibold text-[var(--crm-text)]">Create Deal for {lead.name}</h3>
                    <div className="mt-4 space-y-3">
                        <div>
                            <label className={labelClass}>Deal Title *</label>
                            <input
                                type="text"
                                required
                                value={dealForm.data.title}
                                onChange={(e) => dealForm.setData('title', e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className={labelClass}>Value ($)</label>
                                <input
                                    type="number"
                                    min={0}
                                    value={dealForm.data.value}
                                    onChange={(e) => dealForm.setData('value', e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Stage</label>
                                <select
                                    value={dealForm.data.stage}
                                    onChange={(e) => dealForm.setData('stage', e.target.value as DealStage)}
                                    className={inputClass}
                                >
                                    <option value="lead">Lead</option>
                                    <option value="qualified">Qualified</option>
                                    <option value="proposal">Proposal</option>
                                    <option value="negotiation">Negotiation</option>
                                    <option value="won">Won</option>
                                </select>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className={labelClass}>Probability (%)</label>
                                <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={dealForm.data.probability}
                                    onChange={(e) => dealForm.setData('probability', e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Expected Close Date</label>
                                <input
                                    type="date"
                                    value={dealForm.data.expected_close_date}
                                    onChange={(e) => dealForm.setData('expected_close_date', e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                        </div>
                    </div>
                    <div className="mt-5 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setCreateDealOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--crm-text-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={dealForm.processing}
                            className="rounded-lg bg-emerald-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                            {dealForm.processing ? 'Creating…' : 'Create Deal'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Convert to Customer Modal */}
            <Modal open={convertOpen} onClose={() => setConvertOpen(false)} maxWidth="lg" title="Convert Lead to Customer">
                <form onSubmit={handleConvertSubmit} className="p-6">
                    <h3 className="text-base font-semibold text-[var(--crm-text)]">Convert Lead to Customer</h3>
                    <p className="mt-1 text-[12.5px] text-[var(--crm-text-muted)]">
                        Convert {lead.name} into an active customer account and optionally open a deal.
                    </p>
                    <div className="mt-4 space-y-3">
                        <div>
                            <label className={labelClass}>Company Assignment</label>
                            <select
                                value={convertForm.data.company_mode}
                                onChange={(e) => convertForm.setData('company_mode', e.target.value)}
                                className={inputClass}
                            >
                                <option value="existing">Link Existing Company</option>
                                <option value="create">Create New Company</option>
                                <option value="none">No Company</option>
                            </select>
                        </div>
                        {convertForm.data.company_mode === 'existing' && (
                            <select
                                value={convertForm.data.company_id}
                                onChange={(e) => convertForm.setData('company_id', e.target.value)}
                                className={inputClass}
                            >
                                <option value="">Select company...</option>
                                {companies.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        )}
                        {convertForm.data.company_mode === 'create' && (
                            <input
                                type="text"
                                placeholder="New company name"
                                value={convertForm.data.company_name}
                                onChange={(e) => convertForm.setData('company_name', e.target.value)}
                                className={inputClass}
                            />
                        )}
                        <label className="flex items-center gap-2 text-[12.5px] font-medium text-[var(--crm-text)]">
                            <input
                                type="checkbox"
                                checked={convertForm.data.create_deal}
                                onChange={(e) => convertForm.setData('create_deal', e.target.checked)}
                                className="rounded border-[var(--crm-border-strong)] text-emerald-600 focus:ring-emerald-600"
                            />
                            Create Deal on Conversion
                        </label>
                        {convertForm.data.create_deal && (
                            <div className="grid grid-cols-2 gap-3">
                                <input
                                    type="text"
                                    placeholder="Deal title"
                                    value={convertForm.data.deal_title}
                                    onChange={(e) => convertForm.setData('deal_title', e.target.value)}
                                    className={inputClass}
                                />
                                <input
                                    type="number"
                                    placeholder="Deal value"
                                    value={convertForm.data.deal_value}
                                    onChange={(e) => convertForm.setData('deal_value', e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                        )}
                    </div>
                    <div className="mt-5 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setConvertOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--crm-text-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={convertForm.processing}
                            className="rounded-lg bg-emerald-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                            {convertForm.processing ? 'Converting…' : 'Convert to Customer'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Send SMS Modal */}
            <SendSmsModal
                open={smsModalOpen}
                onClose={() => setSmsModalOpen(false)}
                contactId={lead.id}
                recipientName={lead.name}
                defaultPhone={lead.phone}
            />

            {/* Send Email Modal */}
            <Modal open={emailModalOpen} onClose={() => setEmailModalOpen(false)} maxWidth="lg" title={`Send Email to ${lead.name}`}>
                <form onSubmit={handleSendEmailSubmit} className="p-6">
                    <h3 className="text-base font-semibold text-[var(--crm-text)]">Send Email to {lead.name}</h3>
                    <div className="mt-4 space-y-3">
                        {emailTemplates.length > 0 && (
                            <div>
                                <label className={labelClass}>Template (optional)</label>
                                <select
                                    value={selectedTemplateId}
                                    onChange={(e) => handleTemplateSelect(e.target.value)}
                                    className={inputClass}
                                >
                                    <option value="">Choose a template...</option>
                                    {emailTemplates.map((t) => (
                                        <option key={t.id} value={t.id}>
                                            {t.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                        <div>
                            <label className={labelClass}>Subject *</label>
                            <input
                                type="text"
                                required
                                value={emailSubject}
                                onChange={(e) => setEmailSubject(e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Message</label>
                            <textarea
                                rows={5}
                                value={emailBody}
                                onChange={(e) => setEmailBody(e.target.value)}
                                className={inputClass}
                                placeholder="Write your message..."
                            />
                        </div>
                    </div>
                    <div className="mt-5 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setEmailModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--crm-text-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-emerald-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700"
                        >
                            Send &amp; Log Email
                        </button>
                    </div>
                </form>
            </Modal>

            {/* WhatsApp Modal */}
            <Modal open={whatsappModalOpen} onClose={() => setWhatsappModalOpen(false)} maxWidth="md" title={`Send WhatsApp to ${lead.name}`}>
                <form onSubmit={handleSendWhatsApp} className="p-6">
                    <h3 className="text-base font-semibold text-[var(--crm-text)]">Send WhatsApp to {lead.name}</h3>
                    <p className="mt-1 text-[12px] text-[var(--crm-text-muted)]">
                        Phone: {lead.phone || 'No phone number on file'}
                    </p>
                    <textarea
                        rows={4}
                        value={whatsappMsg}
                        onChange={(e) => setWhatsappMsg(e.target.value)}
                        className={`${inputClass} mt-3`}
                    />
                    <div className="mt-4 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setWhatsappModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--crm-text-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-emerald-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700"
                        >
                            Open WhatsApp &amp; Log
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Schedule Meeting Modal */}
            <Modal open={scheduleModalOpen} onClose={() => setScheduleModalOpen(false)} maxWidth="md" title="Schedule Meeting">
                <form onSubmit={handleScheduleMeeting} className="p-6">
                    <h3 className="text-base font-semibold text-[var(--crm-text)]">Schedule Meeting</h3>
                    <div className="mt-4 space-y-3">
                        <input
                            type="text"
                            required
                            value={meetingTitle}
                            onChange={(e) => setMeetingTitle(e.target.value)}
                            className={inputClass}
                        />
                        <input
                            type="datetime-local"
                            required
                            value={meetingDate}
                            onChange={(e) => setMeetingDate(e.target.value)}
                            className={inputClass}
                        />
                        <textarea
                            rows={3}
                            placeholder="Meeting agenda..."
                            value={meetingNotes}
                            onChange={(e) => setMeetingNotes(e.target.value)}
                            className={inputClass}
                        />
                    </div>
                    <div className="mt-4 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setScheduleModalOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--crm-text-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-emerald-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700"
                        >
                            Schedule &amp; Log
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Create Follow-up Task Modal */}
            <Modal open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} maxWidth="md" title="Create Follow-up Task">
                <form onSubmit={handleCreateTaskSubmit} className="p-6">
                    <h3 className="text-base font-semibold text-[var(--crm-text)]">Create Follow-up Task</h3>
                    <div className="mt-4 space-y-3">
                        <input
                            type="text"
                            required
                            value={taskTitle}
                            onChange={(e) => setTaskTitle(e.target.value)}
                            className={inputClass}
                        />
                        <input
                            type="date"
                            value={taskDue}
                            onChange={(e) => setTaskDue(e.target.value)}
                            className={inputClass}
                        />
                    </div>
                    <div className="mt-4 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setCreateTaskOpen(false)}
                            className="rounded-lg border border-[var(--crm-border)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--crm-text-muted)]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-emerald-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700"
                        >
                            Save Follow-up
                        </button>
                    </div>
                </form>
            </Modal>

            {/* AI Sales Copilot Modal */}
            <Modal open={copilotModalOpen} onClose={() => setCopilotModalOpen(false)} maxWidth="2xl" title={`AI Sales Copilot — ${lead.name}`}>
                <div className="flex h-[68vh] min-h-[420px] max-h-[640px] flex-col gap-3">
                    {/* Compact Summary Bar */}
                    <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                                <Sparkles className="h-4 w-4" />
                            </div>
                            <p className="truncate text-[12.5px] text-[var(--crm-text-muted)]">
                                {intelligence.aiAssessment.summary}
                            </p>
                        </div>
                        <Badge
                            variant={
                                intelligence.aiAssessment.confidence === 'High'
                                    ? 'emerald'
                                    : intelligence.aiAssessment.confidence === 'Medium'
                                    ? 'amber'
                                    : 'neutral'
                            }
                            size="sm"
                        >
                            {intelligence.aiAssessment.confidence} Confidence
                        </Badge>
                    </div>

                    {/* Single-Row Scrollable Prompt Chips */}
                    <div className="no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto pb-0.5">
                        {COPILOT_CHIPS.map((chip) => (
                            <button
                                key={chip}
                                type="button"
                                disabled={copilotLoading}
                                onClick={() => sendCopilotPrompt(chip)}
                                className="shrink-0 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11.5px] font-semibold text-emerald-700 transition hover:bg-emerald-500/15 disabled:opacity-50 dark:text-emerald-300"
                            >
                                {chip}
                            </button>
                        ))}
                    </div>

                    {/* Spacious Chat Messages Area */}
                    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 p-4">
                        {copilotMessages.map((msg) => (
                            <div
                                key={msg.id}
                                className={`rounded-xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                                    msg.role === 'user'
                                        ? 'ml-10 bg-emerald-600 text-white'
                                        : 'mr-8 border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-2xs'
                                }`}
                            >
                                <div className="whitespace-pre-line">{msg.content}</div>
                                <div
                                    className={`mt-1 text-[10.5px] ${
                                        msg.role === 'user'
                                            ? 'text-emerald-100'
                                            : 'text-[var(--crm-text-muted)]'
                                    }`}
                                >
                                    {msg.timestamp}
                                </div>
                            </div>
                        ))}
                        {copilotLoading && (
                            <div className="mr-8 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3.5 py-2.5 text-[12.5px] text-[var(--crm-text-muted)]">
                                Thinking…
                            </div>
                        )}
                    </div>

                    {/* Collapsible Talking Points */}
                    {intelligence.nextBestAction.talkingPoints.length > 0 && (
                        <details className="shrink-0 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-muted)]/35 px-3 py-2 text-[12px]">
                            <summary className="flex cursor-pointer list-none items-center justify-between text-[11.5px] font-semibold text-[var(--crm-text-muted)]">
                                <span className="inline-flex items-center gap-1.5">
                                    <TrendingUp className="h-3.5 w-3.5 text-[var(--list-link)]" />
                                    Suggested Talking Points ({intelligence.nextBestAction.talkingPoints.length})
                                </span>
                                <ChevronDown className="h-3.5 w-3.5" />
                            </summary>
                            <ul className="mt-2 space-y-1 border-t border-[var(--crm-border)] pt-2 text-[var(--crm-text)]">
                                {intelligence.nextBestAction.talkingPoints.map((pt, i) => (
                                    <li key={i} className="flex items-start gap-1.5">
                                        <ArrowRight className="mt-0.5 h-3 w-3 shrink-0 text-[var(--list-link)]" />
                                        <span>{pt}</span>
                                    </li>
                                ))}
                            </ul>
                        </details>
                    )}

                    {/* Pinned Input Bar */}
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            sendCopilotPrompt(copilotInput);
                        }}
                        className="flex shrink-0 items-center gap-2 pt-0.5"
                    >
                        <input
                            type="text"
                            placeholder="Ask AI about this lead..."
                            value={copilotInput}
                            onChange={(e) => setCopilotInput(e.target.value)}
                            className="h-10 min-w-0 flex-1 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-3.5 text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-muted)] focus:border-emerald-600 focus:outline-none"
                        />
                        <button
                            type="submit"
                            disabled={copilotLoading || !copilotInput.trim()}
                            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-[13px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                            <Send className="h-3.5 w-3.5" />
                        </button>
                    </form>
                </div>
            </Modal>
            <CallDialerModal
                open={callModalOpen}
                onClose={() => setCallModalOpen(false)}
                contactId={lead.id}
                contactName={lead.name}
                contactPhone={lead.phone}
            />
        </AppLayout>
    );
}
