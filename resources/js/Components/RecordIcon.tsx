import React from 'react';
import {
    BriefcaseBusiness,
    Building2,
    ChartNoAxesColumn,
    CheckSquare,
    Crown,
    FileText,
    FolderKanban,
    IdCard,
    MessageSquare,
    Receipt,
    Sparkles,
    UserRound,
} from 'lucide-react';

const RECORDS = {
    lead: { color: '#1B96FF', icon: UserRound, solid: true },
    deal: { color: '#FF5D2D', icon: Crown, solid: true },
    contact: { color: '#9602C7', icon: IdCard, solid: false },
    company: { color: '#5867E8', icon: Building2, solid: false },
    ticket: { color: '#FF538A', icon: BriefcaseBusiness, solid: false },
    project: { color: '#3BA755', icon: FolderKanban, solid: false },
    quote: { color: '#06A59A', icon: FileText, solid: false },
    invoice: { color: '#06A59A', icon: Receipt, solid: false },
    pipeline: { color: '#06A59A', icon: ChartNoAxesColumn, solid: false },
    task: { color: '#3BA755', icon: CheckSquare, solid: false },
    insight: { color: '#5867E8', icon: Sparkles, solid: true },
    activity: { color: '#1B96FF', icon: MessageSquare, solid: true },
} as const;

export type RecordType = keyof typeof RECORDS;

/** Round, coloured icon that marks the type of a record. */
export function RecordIcon({ type }: { type: RecordType }) {
    const { color, icon: Icon, solid } = RECORDS[type];

    return (
        <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white"
            style={{ backgroundColor: color }}
        >
            <Icon className="h-[18px] w-[18px]" strokeWidth={2.25} fill={solid ? 'currentColor' : 'none'} />
        </span>
    );
}
