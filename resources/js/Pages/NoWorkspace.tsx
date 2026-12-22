import React from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { Building2, LogOut, ShieldCheck } from 'lucide-react';
import type { PageProps } from '@/types';

export default function NoWorkspace({ isSuperAdmin }: { isSuperAdmin: boolean }) {
    const { auth } = usePage<PageProps>().props;
    const { data, setData, post, processing, errors } = useForm({ name: '' });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        post('/organizations');
    };

    return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--crm-canvas)] px-4 py-10 text-[var(--crm-text)]">
            <Head title="No workspace" />

            <div className="w-full max-w-[440px]">
                <h1 className="text-[24px] font-bold tracking-tight">You are not in a workspace</h1>
                <p className="mt-1 text-[14px] text-[var(--crm-text-muted)]">
                    {isSuperAdmin
                        ? 'Contacts, deals and other CRM pages belong to a workspace. Create one to use them, or go back to the Super Admin console.'
                        : 'Ask your administrator to invite you, or create a workspace of your own.'}
                </p>

                <div className="polaris-card mt-6 p-6 sm:p-7">
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label htmlFor="name" className="mb-1.5 block text-[13px] font-medium">
                                Workspace name
                            </label>
                            <div className="relative">
                                <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    id="name"
                                    type="text"
                                    required
                                    maxLength={255}
                                    autoComplete="organization"
                                    value={data.name}
                                    onChange={(e) => setData('name', e.target.value)}
                                    placeholder="Your company"
                                    className="h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>
                            {errors.name && (
                                <p role="alert" className="mt-1.5 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.name}
                                </p>
                            )}
                        </div>

                        <button
                            type="submit"
                            disabled={processing}
                            className="flex h-10 w-full items-center justify-center rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                        >
                            {processing ? 'Creating workspace...' : 'Create workspace'}
                        </button>
                    </form>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                    {isSuperAdmin && (
                        <Link
                            href="/superadmin"
                            className="inline-flex items-center gap-1.5 font-semibold text-[var(--crm-accent)] hover:underline"
                        >
                            <ShieldCheck className="h-4 w-4" />
                            Super Admin console
                        </Link>
                    )}
                    <button
                        type="button"
                        onClick={() => router.post('/logout')}
                        className="inline-flex items-center gap-1.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                    >
                        <LogOut className="h-4 w-4" />
                        Sign out {auth.user?.email}
                    </button>
                </div>
            </div>
        </div>
    );
}
