import React from 'react';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { ArrowRight, Building2, Lock, Mail, ShieldCheck, Sparkles, User } from 'lucide-react';
import type { PageProps } from '@/types';

interface RegisterProps {
    isFirstUser?: boolean;
}

export default function Register({ isFirstUser = false }: RegisterProps) {
    const { platformBranding } = usePage<PageProps>().props;
    const appName = platformBranding?.app_name || 'ModrixCRM';
    const logoUrl = platformBranding?.logo_url || platformBranding?.dark_logo_url;

    const { data, setData, post, processing, errors } = useForm({
        name: '',
        email: '',
        organization_name: '',
        password: '',
        password_confirmation: '',
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        post('/register');
    };

    return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--crm-canvas)] px-4 py-12 text-[var(--crm-text)]">
            <Head title="Create Workspace" />

            <div className="w-full max-w-[440px]">
                <div className="mb-6 text-center">
                    {logoUrl ? (
                        <img
                            src={logoUrl}
                            alt={appName}
                            className="mx-auto mb-3 h-10 max-w-[180px] rounded-xl object-contain"
                        />
                    ) : (
                        <div
                            className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-xs"
                            style={{ backgroundColor: 'var(--crm-accent)' }}
                        >
                            <Sparkles className="h-5 w-5" />
                        </div>
                    )}
                    <h1 className="text-[22px] font-semibold tracking-tight text-[var(--crm-text)]">
                        Launch your {appName} workspace
                    </h1>
                    <p className="mt-1 text-[14px] text-[var(--crm-text-muted)]">
                        Start free with 5 seats &amp; 500 AI credits
                    </p>
                </div>

                {isFirstUser && (
                    <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] px-4 py-3 text-[13px] text-[var(--crm-text)]">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--crm-accent)]" />
                        <p>
                            <span className="font-semibold">Welcome! This is a new install.</span>{' '}
                            The account you create now will be the platform super admin.
                        </p>
                    </div>
                )}

                <div className="polaris-card p-6 sm:p-7">
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label
                                htmlFor="name"
                                className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]"
                            >
                                Full Name
                            </label>
                            <div className="relative">
                                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    id="name"
                                    type="text"
                                    required
                                    value={data.name}
                                    onChange={(e) => setData('name', e.target.value)}
                                    placeholder="Jordan Rivera"
                                    className="h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>
                            {errors.name && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.name}
                                </p>
                            )}
                        </div>

                        <div>
                            <label
                                htmlFor="email"
                                className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]"
                            >
                                Work Email
                            </label>
                            <div className="relative">
                                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    id="email"
                                    type="email"
                                    required
                                    value={data.email}
                                    onChange={(e) => setData('email', e.target.value)}
                                    placeholder="jordan@company.io"
                                    className="h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>
                            {errors.email && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.email}
                                </p>
                            )}
                        </div>

                        <div>
                            <label
                                htmlFor="organization_name"
                                className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]"
                            >
                                Organization Name
                            </label>
                            <div className="relative">
                                <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                <input
                                    id="organization_name"
                                    type="text"
                                    required
                                    value={data.organization_name}
                                    onChange={(e) =>
                                        setData('organization_name', e.target.value)
                                    }
                                    placeholder="Acme Studio"
                                    className="h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>
                            {errors.organization_name && (
                                <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.organization_name}
                                </p>
                            )}
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label
                                    htmlFor="password"
                                    className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]"
                                >
                                    Password
                                </label>
                                <div className="relative">
                                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                    <input
                                        id="password"
                                        type="password"
                                        required
                                        value={data.password}
                                        onChange={(e) =>
                                            setData('password', e.target.value)
                                        }
                                        placeholder="••••••••"
                                        className="h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                    />
                                </div>
                                {errors.password && (
                                    <p className="mt-1 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                        {errors.password}
                                    </p>
                                )}
                            </div>

                            <div>
                                <label
                                    htmlFor="password_confirmation"
                                    className="mb-1.5 block text-[13px] font-medium text-[var(--crm-text)]"
                                >
                                    Confirm Password
                                </label>
                                <div className="relative">
                                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                    <input
                                        id="password_confirmation"
                                        type="password"
                                        required
                                        value={data.password_confirmation}
                                        onChange={(e) =>
                                            setData(
                                                'password_confirmation',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="••••••••"
                                        className="h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                    />
                                </div>
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={processing}
                            className="mt-1 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                        >
                            <span>
                                {processing ? 'Creating workspace...' : 'Create Account'}
                            </span>
                            <ArrowRight className="h-4 w-4" />
                        </button>
                    </form>
                </div>

                <p className="mt-5 text-center text-[14px] text-[var(--crm-text-muted)]">
                    Already have an account?{' '}
                    <Link
                        href="/login"
                        className="font-semibold text-[var(--crm-accent)] hover:underline"
                    >
                        Sign in
                    </Link>
                </p>
            </div>
        </div>
    );
}
