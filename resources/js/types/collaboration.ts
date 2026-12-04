import type { User } from './index';

export type ChatChannelType = 'channel' | 'private' | 'direct' | 'announcement';

export interface ChatAttachment {
    name: string;
    url: string;
    size: number;
    mime: string;
}

export interface ChatChannelMember {
    id: number;
    user_id: number;
    role: string;
    last_read_at?: string | null;
    user?: User;
}

export interface ChatMessage {
    id: number;
    org_id: number;
    channel_id: number;
    user_id: number | null;
    parent_id: number | null;
    body: string;
    attachments?: ChatAttachment[] | null;
    reactions?: Record<string, number[]> | null;
    is_pinned: boolean;
    edited_at?: string | null;
    created_at: string;
    updated_at?: string;
    user?: User | null;
    parent?: Pick<ChatMessage, 'id' | 'body' | 'user'> | null;
}

export interface ChatChannel {
    id: number;
    org_id: number;
    name: string;
    slug: string;
    type: ChatChannelType;
    description?: string | null;
    created_by?: number | null;
    is_archived: boolean;
    unread_count?: number;
    members_count?: number;
    members?: ChatChannelMember[];
    latest_message?: ChatMessage | null;
    created_at?: string;
    updated_at?: string;
}

export interface CollaborationSettings {
    allow_direct_messages: boolean;
    allow_private_channels: boolean;
    allow_file_attachments: boolean;
    allow_message_edit: boolean;
    allow_message_delete: boolean;
    allow_reactions: boolean;
    allow_pinned_messages: boolean;
    max_attachment_mb: number;
    retention_days: number;
}
