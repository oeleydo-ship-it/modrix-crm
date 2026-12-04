import type { Contact, User } from './index';

export type ContactListAudienceType = 'all' | 'contacts' | 'leads';

export type EmailCampaignAudienceFilter =
    | 'list'
    | 'segment'
    | 'all_contacts'
    | 'all_leads'
    | 'all_contacts_and_leads'
    | 'manual';

export type EmailCampaignStatus =
    | 'draft'
    | 'scheduled'
    | 'sending'
    | 'sent'
    | 'failed';

export interface EmailConnectionOption {
    id: number;
    provider: string;
    email_address: string;
    display_name?: string | null;
    status?: string;
}

export interface ContactListRecord {
    id: number;
    org_id: number;
    name: string;
    slug: string;
    description: string | null;
    color: string;
    audience_type: ContactListAudienceType;
    contacts_count?: number;
    subscribed_contacts_count?: number;
    contacts?: Array<
        Pick<
            Contact,
            | 'id'
            | 'name'
            | 'email'
            | 'is_lead'
            | 'lead_status'
            | 'company_id'
            | 'company_name'
            | 'email_unsubscribed'
        > & {
            company?: { id: number; name: string } | null;
            pivot?: {
                subscribed: boolean;
                added_at?: string | null;
            };
        }
    >;
    created_at?: string;
}

export interface EmailCampaignRecipientRecord {
    id: number;
    email_campaign_id: number;
    contact_id: number | null;
    recipient_email: string;
    recipient_name: string | null;
    recipient_type: 'contact' | 'lead';
    status: 'pending' | 'sent' | 'failed' | 'unsubscribed';
    error_message: string | null;
    sent_at: string | null;
    opened_at: string | null;
    clicked_at: string | null;
}

export interface EmailCampaignRecord {
    id: number;
    org_id: number;
    name: string;
    subject: string;
    preview_text: string | null;
    body: string;
    from_name: string | null;
    from_email?: string | null;
    reply_to: string | null;
    email_template_id: number | null;
    email_connection_id?: number | null;
    contact_list_id: number | null;
    segment_id: number | null;
    audience_filter: EmailCampaignAudienceFilter;
    status: EmailCampaignStatus;
    scheduled_at: string | null;
    sent_at: string | null;
    track_opens?: boolean;
    track_clicks?: boolean;
    include_unsubscribe?: boolean;
    send_as_html?: boolean;
    utm_source?: string | null;
    utm_medium?: string | null;
    utm_campaign?: string | null;
    ai_message_type?: string | null;
    ai_tone?: string | null;
    ai_prompt?: string | null;
    total_recipients: number;
    sent_count: number;
    failed_count: number;
    opened_count: number;
    clicked_count: number;
    contact_list?: { id: number; name: string; color: string } | null;
    segment?: { id: number; name: string } | null;
    template?: { id: number; name: string } | null;
    email_connection?: EmailConnectionOption | null;
    creator?: Pick<User, 'id' | 'name' | 'avatar_color'> | null;
    recipients?: EmailCampaignRecipientRecord[];
    created_at?: string;
}
