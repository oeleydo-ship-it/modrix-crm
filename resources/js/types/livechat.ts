export type LiveChatConversationStatus =
    | 'new'
    | 'open'
    | 'waiting'
    | 'pending'
    | 'snoozed'
    | 'resolved'
    | 'closed';

export type LiveChatPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface LiveChatAttachment {
    id: number;
    file_name: string;
    url: string;
    mime_type: string | null;
    extension: string | null;
    size_bytes: number;
    is_image: boolean;
}

export interface LiveChatMessageItem {
    id: number;
    conversation_id: number;
    sender_type: 'visitor' | 'agent' | 'bot' | 'system' | 'note';
    sender_user_id: number | null;
    sender_name: string;
    sender_avatar_color: string;
    visitor_id: number | null;
    reply_to_id: number | null;
    reply_preview: string | null;
    body: string | null;
    is_internal_note: boolean;
    delivery_status: 'sent' | 'delivered' | 'read';
    read_at: string | null;
    metadata: Record<string, unknown>;
    attachments: LiveChatAttachment[];
    created_at: string;
}

export interface LiveChatConversationSummary {
    id: number;
    conversation_number: string;
    website_id: number;
    website_name?: string | null;
    website_domain?: string | null;
    visitor_id: number;
    visitor_name: string;
    visitor_email?: string | null;
    visitor_online: boolean;
    contact_id?: number | null;
    company_id?: number | null;
    deal_id?: number | null;
    department_id?: number | null;
    department_name?: string | null;
    assigned_agent_id?: number | null;
    assigned_agent?: {
        id: number;
        name: string;
        avatar_color: string;
    } | null;
    status: LiveChatConversationStatus;
    priority: LiveChatPriority;
    channel_source: 'widget' | 'offline_form';
    ai_active: boolean;
    ai_handover_requested: boolean;
    ai_summary?: string | null;
    current_page_url?: string | null;
    unread_for_agents: number;
    unread_for_visitor: number;
    waiting_seconds: number;
    last_message_preview?: string | null;
    last_message_at?: string | null;
    created_at?: string | null;
}

export interface LiveChatVisitorRecord {
    id: number;
    website_id: number;
    visitor_token: string;
    name: string | null;
    email: string | null;
    phone: string | null;
    company_name: string | null;
    contact_id: number | null;
    company_id: number | null;
    ip_address: string | null;
    country: string | null;
    browser: string | null;
    os: string | null;
    device_type: string;
    current_url: string | null;
    current_page_title: string | null;
    landing_url: string | null;
    referrer_url: string | null;
    first_seen_at: string | null;
    last_seen_at: string | null;
    total_visits: number;
    is_online: boolean;
    conversations_count?: number;
    website?: { id: number; name: string; domain: string } | null;
    contact?: { id: number; name: string; email: string | null; is_lead: boolean } | null;
}

export interface LiveChatConversationDetail {
    summary: LiveChatConversationSummary;
    visitor_typing: boolean;
    visitor: LiveChatVisitorRecord | null;
    contact?: { id: number; name: string; email: string | null; phone: string | null; is_lead: boolean } | null;
    company?: { id: number; name: string } | null;
    deal?: { id: number; title: string; value: string | number; stage: string } | null;
    related_deals: Array<{ id: number; title: string; value: string | number; stage: string }>;
    suggested_contacts: Array<{ id: number; name: string; email: string | null; is_lead: boolean }>;
    satisfaction_rating?: { rating: number; feedback: string | null } | null;
    messages: LiveChatMessageItem[];
    events: Array<{
        id: number;
        actor_type: string;
        event_type: string;
        description: string;
        created_at: string;
        actor_user?: { id: number; name: string } | null;
    }>;
    journey: Array<{
        id: number;
        url: string;
        page_title: string | null;
        viewed_at: string | null;
    }>;
    previous_conversations: Array<{
        id: number;
        conversation_number: string;
        status: string;
        last_message_preview: string | null;
        created_at: string;
    }>;
}

export interface LiveChatCannedResponse {
    id: number;
    shortcut: string;
    title: string;
    category: string;
    body: string;
    is_shared: boolean;
    usage_count: number;
    creator?: { id: number; name: string } | null;
}

export interface LiveChatWidgetSettingsModel {
    primary_color: string;
    secondary_color: string;
    launcher_icon: 'chat' | 'message' | 'support' | 'sparkles';
    logo_url: string | null;
    widget_title: string;
    welcome_message: string;
    returning_message: string;
    waiting_message: string;
    offline_greeting: string;
    resolved_message: string;
    agent_avatar_url: string | null;
    position: 'bottom_right' | 'bottom_left';
    width: number;
    height: number;
    border_radius: number;
    font_family: string;
    launcher_size: number;
    show_on_desktop: boolean;
    show_on_mobile: boolean;
    prechat_enabled: boolean;
    prechat_fields: Record<string, boolean>;
    offline_form_enabled: boolean;
    sound_enabled: boolean;
    browser_notifications: boolean;
    allowed_file_types: string[];
    max_file_size_kb: number;
    rate_limit_per_minute: number;
    captcha_enabled: boolean;
}

export interface LiveChatWebsiteModel {
    id: number;
    name: string;
    url: string;
    domain: string;
    allowed_domains: string[];
    description: string | null;
    widget_name: string | null;
    public_key: string;
    verification_token: string;
    is_verified: boolean;
    installation_status: 'not_installed' | 'installed' | 'active';
    last_ping_at: string | null;
    status: 'active' | 'disabled';
    default_department_id: number | null;
    assigned_team: string | null;
    default_language: string;
    timezone: string;
    welcome_message: string | null;
    offline_message: string | null;
    routing_mode: string;
    allow_offline_assignment: boolean;
    ai_enabled: boolean;
    ai_bot_name: string;
    ai_system_prompt: string | null;
    csat_enabled: boolean;
    require_consent: boolean;
    consent_text: string | null;
    track_ip: boolean;
    track_page_views: boolean;
    retention_days: number;
    conversations_count?: number;
    active_visitors_count?: number;
    widget_settings?: LiveChatWidgetSettingsModel | null;
    business_hours?: {
        timezone: string;
        is_enabled: boolean;
        schedule: Record<string, { enabled: boolean; open: string; close: string }>;
        holidays: Array<{ date: string; name: string }>;
    } | null;
    default_department?: { id: number; name: string } | null;
}
