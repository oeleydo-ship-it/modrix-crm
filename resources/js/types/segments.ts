import type { Company, Contact, Deal, User } from '@/types';

export type SegmentEntityType = 'contact' | 'deal' | 'company';

export type SegmentMatchMode = 'all' | 'any';

export type SegmentOperator = 'equals' | 'not_equals' | 'contains' | 'gte' | 'lte';

export interface SegmentRule {
    field: string;
    operator: SegmentOperator;
    value: string;
}

export interface SegmentCreator {
    id: number;
    name: string;
    avatar_color: string;
}

export interface Segment {
    id: number;
    org_id: number;
    created_by: number | null;
    name: string;
    description: string | null;
    entity_type: SegmentEntityType;
    match_mode: SegmentMatchMode;
    rules: SegmentRule[];
    cached_count: number;
    last_evaluated_at: string | null;
    created_at?: string;
    updated_at?: string;
    creator?: SegmentCreator | null;
}

export interface SegmentsKpis {
    total: number;
    contactSegments: number;
    dealSegments: number;
    totalMatchedRecords: number;
}

export interface SegmentSequenceOption {
    id: number;
    name: string;
    active: boolean;
    enrolled_count: number;
}

export interface SegmentMemberOption {
    id: number;
    name: string;
    email: string;
    avatar_color: string;
}

export interface SegmentCompanyOption {
    id: number;
    name: string;
}

export type SegmentRecord = Contact | Deal | Company;

export interface SegmentPreviewResponse {
    count: number;
    sample: SegmentRecord[];
}

export interface SegmentsIndexProps {
    segments: Segment[];
    kpis: SegmentsKpis;
    sequences: SegmentSequenceOption[];
    members: SegmentMemberOption[];
    companies: SegmentCompanyOption[];
}

export interface SegmentShowProps {
    segment: Segment;
    records: SegmentRecord[];
    sequences: SegmentSequenceOption[];
    members: SegmentMemberOption[];
    companies: SegmentCompanyOption[];
}
