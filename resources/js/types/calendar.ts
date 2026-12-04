export type CalendarEventType = 'meeting' | 'call' | 'reminder' | 'deadline';

export type CalendarItemType = CalendarEventType | 'task' | 'deal';

export type CalendarViewMode = 'month' | 'week' | 'agenda';

export type MeetingProviderType = 'zoom' | 'google_meet' | 'microsoft_teams';

export interface CalendarEventData {
    id: number;
    title: string;
    description: string | null;
    type: CalendarEventType;
    starts_at: string;
    ends_at: string | null;
    all_day: boolean;
    location: string | null;
    meeting_provider?: MeetingProviderType | null;
    meeting_url?: string | null;
    meeting_host_url?: string | null;
    meeting_id?: string | null;
    meeting_passcode?: string | null;
    meeting_status?: 'instant' | 'scheduled' | 'completed' | 'cancelled' | null;
    contact_id: number | null;
    deal_id: number | null;
    project_id: number | null;
    attendees: number[];
    reminder_minutes: number | null;
    owner_id: number | null;
}

export interface CalendarItemMeta {
    location?: string | null;
    meeting_provider?: MeetingProviderType | null;
    meeting_provider_label?: string | null;
    meeting_url?: string | null;
    meeting_id?: string | null;
    meeting_passcode?: string | null;
    meeting_status?: string | null;
    contact?: string | null;
    deal?: string | null;
    project?: string | null;
    owner?: string | null;
    status?: string | null;
    priority?: string | null;
    assignee?: string | null;
    stage?: string | null;
    value?: number | null;
    sync_provider?: string | null;
}

export interface CalendarItem {
    key: string;
    source: 'event' | 'task' | 'deal';
    id: number;
    type: CalendarItemType;
    title: string;
    starts_at: string;
    ends_at: string | null;
    all_day: boolean;
    url: string | null;
    meta: CalendarItemMeta;
    event: CalendarEventData | null;
}

export interface CalendarMember {
    id: number;
    name: string;
    email: string;
    avatar_color: string;
}

export interface CalendarSelectOption {
    id: number;
    name?: string;
    title?: string;
}

export interface AppNotificationItem {
    id: number;
    org_id: number;
    user_id: number;
    type: string;
    title: string;
    body: string | null;
    url: string | null;
    read_at: string | null;
    created_at: string;
    updated_at: string;
}
