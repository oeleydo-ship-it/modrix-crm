import React from 'react';
import axios from 'axios';
import { LayoutTemplate } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import PageBuilderStudio, {
    type SavePagePayload,
} from '@/Components/PageBuilder/PageBuilderStudio';
import type { User } from '@/types';
import type {
    BuilderLeadFormOption,
    WebsitePageRecord,
} from '@/types/websites';

interface BuilderProps {
    page: WebsitePageRecord;
    leadForms?: BuilderLeadFormOption[];
    members?: Array<Pick<User, 'id' | 'name' | 'email'>>;
    backHref?: string;
}

export default function WebsitePageBuilderEditor({
    page,
    leadForms = [],
    members = [],
    backHref = '/landing-pages',
}: BuilderProps) {
    const handleSave = async (payload: SavePagePayload) => {
        const res = await axios.put<{ page?: WebsitePageRecord }>(
            `/website-pages/${page.id}`,
            payload,
            { headers: { Accept: 'application/json' } },
        );
        return res.data?.page ?? null;
    };

    return (
        <AppLayout
            title="Website Page Builder"
            subtitle="Drag and drop ready-made design blocks, generate copy with AI, customize branding, and publish live."
            headerIcon={
                <LayoutTemplate className="h-5 w-5 text-[var(--crm-text-muted)]" />
            }
        >
            <PageBuilderStudio
                initialPage={page}
                onSave={handleSave}
                backHref={backHref}
                leadForms={leadForms}
                members={members}
            />
        </AppLayout>
    );
}
