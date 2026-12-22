import React, { useState } from 'react';
import { FormField, FormSection, RecordFormModal, recordInputClass } from '@/Components/RecordForm';
import { useRecordSave } from '@/lib/useRecordSave';
import type { Company, Deal, PriorityLevel, Project, ProjectStatus, User } from '@/types';

interface ProjectTemplate {
    id: string;
    name: string;
    category: string;
    description: string;
    defaultStatus: ProjectStatus;
    defaultPriority: PriorityLevel;
    suggestedBudget: number;
    durationDays: number;
    deliverables: string[];
}

const PROJECT_TEMPLATES: ProjectTemplate[] = [
    {
        id: 'website-development',
        name: 'Website Development',
        category: 'Digital',
        description:
            'End-to-end corporate website redesign and launch including UX wireframes, responsive frontend, CMS integration, SEO baseline, and QA.',
        defaultStatus: 'planning',
        defaultPriority: 'medium',
        suggestedBudget: 25000,
        durationDays: 45,
        deliverables: ['UX/UI Design', 'Responsive Build', 'CMS & SEO', 'QA Launch'],
    },
    {
        id: 'crm-implementation',
        name: 'CRM Implementation',
        category: 'Enterprise',
        description:
            'Full CRM rollout covering data migration, pipeline stages, lead scoring rules, role permissions, email sync, and team onboarding.',
        defaultStatus: 'planning',
        defaultPriority: 'high',
        suggestedBudget: 40000,
        durationDays: 60,
        deliverables: ['Data Migration', 'Pipeline Setup', 'Automation', 'Training'],
    },
    {
        id: 'erp-deployment',
        name: 'ERP Deployment',
        category: 'Enterprise',
        description:
            'Multi-department ERP deployment spanning finance, inventory, procurement workflows, custom integrations, UAT sign-off, and cutover.',
        defaultStatus: 'planning',
        defaultPriority: 'urgent',
        suggestedBudget: 95000,
        durationDays: 120,
        deliverables: ['Process Mapping', 'Module Config', 'UAT Sign-off', 'Go-Live'],
    },
    {
        id: 'it-support-retainer',
        name: 'IT Support Retainer',
        category: 'Managed Services',
        description:
            'Ongoing managed IT support engagement with SLA monitoring, endpoint patching, L1/L2 helpdesk coverage, and monthly health reviews.',
        defaultStatus: 'active',
        defaultPriority: 'medium',
        suggestedBudget: 18000,
        durationDays: 90,
        deliverables: ['SLA Setup', '24/7 Monitoring', 'Patch Cadence', 'Monthly QBR'],
    },
    {
        id: 'digital-marketing-campaign',
        name: 'Digital Marketing Campaign',
        category: 'Marketing',
        description:
            'Multi-channel demand generation campaign across paid search, social media, landing page optimization, and attribution reporting.',
        defaultStatus: 'planning',
        defaultPriority: 'medium',
        suggestedBudget: 15000,
        durationDays: 30,
        deliverables: ['Audience Strategy', 'Ad Creative', 'Landing Pages', 'ROI Report'],
    },
    {
        id: 'software-development',
        name: 'Software Development',
        category: 'Engineering',
        description:
            'Custom web application build with architecture design, iterative sprint delivery, API integrations, automated testing, and CI/CD.',
        defaultStatus: 'planning',
        defaultPriority: 'high',
        suggestedBudget: 65000,
        durationDays: 90,
        deliverables: ['Architecture', 'Sprint Delivery', 'API & Tests', 'Production'],
    },
    {
        id: 'mobile-app',
        name: 'Mobile App',
        category: 'Engineering',
        description:
            'Cross-platform iOS and Android mobile application including interactive prototypes, push notifications, offline sync, and store submission.',
        defaultStatus: 'planning',
        defaultPriority: 'high',
        suggestedBudget: 55000,
        durationDays: 75,
        deliverables: ['App Prototypes', 'iOS & Android', 'Beta Testing', 'Store Release'],
    },
    {
        id: 'infrastructure-upgrade',
        name: 'Infrastructure Upgrade',
        category: 'Infrastructure',
        description:
            'Core network, server, and storage modernization with zero-downtime cutover plan, redundancy validation, and disaster recovery testing.',
        defaultStatus: 'planning',
        defaultPriority: 'high',
        suggestedBudget: 48000,
        durationDays: 50,
        deliverables: ['Capacity Audit', 'Hardware/Net', 'Failover Test', 'Cutover'],
    },
    {
        id: 'cloud-migration',
        name: 'Cloud Migration',
        category: 'Cloud',
        description:
            'Workload assessment, landing zone provisioning, database and application migration to cloud with cost governance and observability.',
        defaultStatus: 'planning',
        defaultPriority: 'high',
        suggestedBudget: 70000,
        durationDays: 80,
        deliverables: ['Landing Zone', 'Data Sync', 'App Cutover', 'FinOps Review'],
    },
    {
        id: 'cybersecurity-assessment',
        name: 'Cybersecurity Assessment',
        category: 'Security',
        description:
            'Comprehensive security posture audit including vulnerability scanning, penetration testing, IAM review, and prioritized remediation roadmap.',
        defaultStatus: 'planning',
        defaultPriority: 'urgent',
        suggestedBudget: 28000,
        durationDays: 25,
        deliverables: ['Threat Audit', 'Pen Testing', 'IAM Review', 'Remediation Plan'],
    },
];

/** The date a number of days from today, in the person's own time zone, as YYYY-MM-DD. */
function daysFromToday(days: number): string {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + days)).toISOString().slice(0, 10);
}

function formatBudget(value: number | string | null | undefined): string {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(
        Number(value) || 0,
    );
}

const FIELDS = [
    'name',
    'description',
    'status',
    'priority',
    'company_id',
    'deal_id',
    'owner_id',
    'budget',
    'start_date',
    'due_date',
] as const;

type Field = (typeof FIELDS)[number];

/** New Project, or Edit Project when a project is given. Render it only while it is open. */
export default function ProjectFormModal({
    project,
    companies,
    deals,
    members,
    companyId = '',
    currentUserId,
    onClose,
}: {
    project: Project | null;
    companies: Array<Pick<Company, 'id' | 'name'>>;
    deals: Array<Pick<Deal, 'id' | 'title' | 'value'>>;
    members: Array<Pick<User, 'id' | 'name'>>;
    /** Company of a new project; it cannot be changed. */
    companyId?: string;
    currentUserId?: number;
    onClose: () => void;
}) {
    const initial = (): Record<Field, string> => ({
        name: project?.name ?? '',
        description: project?.description ?? '',
        status: project?.status ?? 'planning',
        priority: project?.priority ?? 'medium',
        company_id: project ? String(project.company_id ?? '') : companyId,
        deal_id: String(project?.deal_id ?? ''),
        owner_id: String((project ? project.owner_id : currentUserId) ?? ''),
        budget: String(project?.budget ?? 0),
        start_date: project?.start_date?.slice(0, 10) ?? '',
        due_date: project?.due_date?.slice(0, 10) ?? '',
    });

    const [data, setData] = useState(initial);
    const [templateId, setTemplateId] = useState('');
    const { saving, errors, otherErrors, save } = useRecordSave([...FIELDS]);

    const submit = (addAnother: boolean) =>
        save(
            project ? 'put' : 'post',
            project ? `/projects/${project.id}` : '/projects',
            { ...data, budget: Number(data.budget || 0) },
            () => {
                if (!addAnother) return onClose();
                setData(initial());
                setTemplateId('');
            },
        );

    const chooseTemplate = (id: string) => {
        setTemplateId(id);
        const template = PROJECT_TEMPLATES.find((item) => item.id === id);
        const blank = initial();
        // The company, deal and owner that were already chosen stay.
        setData((prev) => ({
            ...prev,
            name: template?.name ?? blank.name,
            description: template
                ? `${template.description}\n\nKey Deliverables: ${template.deliverables.join(', ')}`
                : blank.description,
            status: template?.defaultStatus ?? blank.status,
            priority: template?.defaultPriority ?? blank.priority,
            budget: String(template?.suggestedBudget ?? blank.budget),
            start_date: template ? daysFromToday(0) : blank.start_date,
            due_date: template ? daysFromToday(template.durationDays) : blank.due_date,
        }));
    };

    const control = (key: Field) => ({
        value: data[key],
        onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
            setData((prev) => ({ ...prev, [key]: e.target.value })),
        className: recordInputClass,
    });

    return (
        <RecordFormModal
            open
            title={project ? 'Edit Project' : 'New Project'}
            onClose={onClose}
            onSubmit={submit}
            saving={saving}
            errors={otherErrors}
            allowSaveAndNew={!project}
        >
            <FormSection title="About">
                {!project && (
                    <FormField label="Project Template" hint="Fills in the fields below; you can change them">
                        <select
                            value={templateId}
                            onChange={(e) => chooseTemplate(e.target.value)}
                            className={recordInputClass}
                        >
                            <option value="">--None--</option>
                            {PROJECT_TEMPLATES.map((template) => (
                                <option key={template.id} value={template.id}>
                                    {`${template.name} (${template.category}, ${formatBudget(template.suggestedBudget)}, ${template.durationDays} days)`}
                                </option>
                            ))}
                        </select>
                    </FormField>
                )}
                <FormField label="Project Name" required error={errors.name}>
                    <input type="text" maxLength={255} {...control('name')} />
                </FormField>
                <FormField label="Status" error={errors.status}>
                    <select {...control('status')}>
                        <option value="planning">Planning</option>
                        <option value="active">Active</option>
                        <option value="on_hold">On Hold</option>
                        <option value="completed">Completed</option>
                    </select>
                </FormField>
                <FormField label="Priority" error={errors.priority}>
                    <select {...control('priority')}>
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                    </select>
                </FormField>
                <FormField label="Description" error={errors.description}>
                    <textarea rows={4} {...control('description')} className={`${recordInputClass} !h-auto py-1.5`} />
                </FormField>
                <FormField label="Project Owner" error={errors.owner_id}>
                    <select {...control('owner_id')}>
                        {project && <option value="">Unassigned</option>}
                        {members.map((member) => (
                            <option key={member.id} value={member.id}>
                                {member.name}
                            </option>
                        ))}
                    </select>
                </FormField>
            </FormSection>
            <FormSection title="Linked Records">
                <FormField label="Company" error={errors.company_id}>
                    <select {...control('company_id')} disabled={Boolean(companyId)}>
                        <option value="">--None--</option>
                        {companies.map((company) => (
                            <option key={company.id} value={company.id}>
                                {company.name}
                            </option>
                        ))}
                    </select>
                </FormField>
                <FormField label="Deal" error={errors.deal_id}>
                    <select {...control('deal_id')}>
                        <option value="">--None--</option>
                        {deals.map((deal) => (
                            <option key={deal.id} value={deal.id}>
                                {`${deal.title} (${formatBudget(deal.value)})`}
                            </option>
                        ))}
                    </select>
                </FormField>
            </FormSection>
            <FormSection title="Budget and Timeline">
                <FormField label="Budget (USD)" error={errors.budget}>
                    <input type="number" min={0} step="any" {...control('budget')} />
                </FormField>
                <FormField label="Start Date" error={errors.start_date}>
                    <input type="date" {...control('start_date')} />
                </FormField>
                <FormField label="Due Date" error={errors.due_date}>
                    <input type="date" {...control('due_date')} />
                </FormField>
            </FormSection>
        </RecordFormModal>
    );
}
