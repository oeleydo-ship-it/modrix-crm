export type SortKey =
    | 'name'
    | 'company'
    | 'state'
    | 'phone'
    | 'email'
    | 'lead_status'
    | 'created_at'
    | 'owner';

export const LEAD_COLUMNS: Array<{ key: SortKey; label: string }> = [
    { key: 'name', label: 'Name' },
    { key: 'company', label: 'Company' },
    { key: 'state', label: 'State/Province (text only)' },
    { key: 'phone', label: 'Phone' },
    { key: 'email', label: 'Email' },
    { key: 'lead_status', label: 'Lead Status' },
    { key: 'created_at', label: 'Created Date' },
    { key: 'owner', label: 'Owner Alias' },
];
