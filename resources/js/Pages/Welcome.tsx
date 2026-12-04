import { Head } from '@inertiajs/react';
import type { PageProps } from '@/types';

export default function Welcome({ currentOrg }: PageProps) {
    return (
        <>
            <Head title="ModrixCRM" />
            <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-100">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 px-8 py-6 text-center shadow-xl">
                    <h1 className="text-2xl font-semibold tracking-tight text-white">
                        ModrixCRM
                    </h1>
                    <p className="mt-2 text-sm text-slate-400">
                        {currentOrg ? `Workspace: ${currentOrg.name}` : 'Multi-tenant CRM & Delivery Platform'}
                    </p>
                </div>
            </div>
        </>
    );
}
