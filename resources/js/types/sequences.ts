import type { Company, Contact, User } from '@/types';
import type { EmailTemplate } from '@/types/reports';

export type SequenceEnrollmentStatus = 'active' | 'paused' | 'completed' | 'bounced';

export interface SequenceStep {
    id: number;
    org_id: number;
    sequence_id: number;
    step_order: number;
    delay_days: number;
    subject: string;
    body: string;
    template_id: number | null;
    created_at?: string;
    updated_at?: string;
    template?: Pick<EmailTemplate, 'id' | 'name' | 'category'> | null;
}

export interface SequenceEnrollment {
    id: number;
    org_id: number;
    sequence_id: number;
    contact_id: number;
    enrolled_by: number | null | Pick<User, 'id' | 'name' | 'avatar_color'>;
    current_step: number;
    status: SequenceEnrollmentStatus;
    next_send_at: string | null;
    last_sent_at: string | null;
    created_at?: string;
    updated_at?: string;
    contact?: (Pick<Contact, 'id' | 'org_id' | 'company_id' | 'name' | 'email' | 'role_title' | 'lead_status'> & {
        company?: Pick<Company, 'id' | 'name'> | null;
    }) | null;
}

export interface Sequence {
    id: number;
    org_id: number;
    name: string;
    description: string | null;
    active: boolean;
    enrolled_count: number;
    completed_count: number;
    created_at?: string;
    updated_at?: string;
    steps_count?: number;
    active_enrollments_count?: number;
    steps?: SequenceStep[];
    enrollments?: SequenceEnrollment[];
}

export interface SequencesKpis {
    total: number;
    active: number;
    enrolled: number;
    completed: number;
}

export interface SequencesIndexProps {
    sequences: Sequence[];
    kpis: SequencesKpis;
}

export interface SequenceShowProps {
    sequence: Sequence;
    contacts: Array<
        Pick<Contact, 'id' | 'org_id' | 'company_id' | 'name' | 'email' | 'role_title' | 'lead_status'> & {
            company?: Pick<Company, 'id' | 'name'> | null;
        }
    >;
    templates: Array<Pick<EmailTemplate, 'id' | 'org_id' | 'name' | 'subject' | 'body' | 'category'>>;
}
