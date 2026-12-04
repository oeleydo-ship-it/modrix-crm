import React from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { ArrowRight, Lock, Mail, Sparkles } from 'lucide-react';
import type { PageProps } from '@/types';

interface LoginProps {
    googleLoginEnabled?: boolean;
    outlookLoginEnabled?: boolean;
    demoLoginEnabled?: boolean;
}

export default function Login({
    googleLoginEnabled = false,
    outlookLoginEnabled = false,
    demoLoginEnabled = false,
}: LoginProps) {
    const { platformBranding } = usePage<PageProps>().props;
    const appName = platformBranding?.app_name || 'ModrixCRM';
    const tagline =
        platformBranding?.tagline ||
        'Multi-tenant CRM, project delivery & AI copilot';
    const logoUrl = platformBranding?.logo_url || platformBranding?.dark_logo_url;

    const { data, setData, post, processing, errors } = useForm({
        email: '',
        password: '',
        remember: false,
    });

    const [demoLoading, setDemoLoading] = React.useState(false);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        post('/login');
    };

    const handleDemoLogin = () => {
        setDemoLoading(true);
        router.post(
            '/login/demo',
            {},
            {
                onFinish: () => setDemoLoading(false),
            },
        );
    };

    return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--crm-canvas)] px-4 py-12 text-[var(--crm-text)]">
            <Head title="Sign In" />

            <div className="w-full max-w-[420px]">
                {/* Brand */}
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
                        Sign in to {appName}
                    </h1>
                    <p className="mt-1 text-[14px] text-[var(--crm-text-muted)]">
                        {tagline}
                    </p>
                </div>

                {/* Card */}
                <div className="polaris-card p-6 sm:p-7">
                    {/* 1-Click Demo Login (demo installs only) */}
                    {demoLoginEnabled && (
                    <button
                        type="button"
                        onClick={handleDemoLogin}
                        disabled={demoLoading || processing}
                        className="mb-5 flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-muted)] px-4 py-2 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-border)]/40 disabled:opacity-50"
                    >
                        <Sparkles className="h-4 w-4 text-[var(--crm-accent)]" />
                        <span>
                            {demoLoading
                                ? 'Signing in...'
                                : 'Sign in as Demo Owner (alex@modrixcrm.io)'}
                        </span>
                    </button>
                    )}

                    {(googleLoginEnabled || outlookLoginEnabled) && (
                        <div className="mb-5 space-y-2.5">
                            {googleLoginEnabled && (
                                <a
                                    href="/auth/oauth/google/redirect"
                                    className="flex h-10 w-full items-center justify-center gap-2.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                                        <path
                                            fill="#4285F4"
                                            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                                        />
                                        <path
                                            fill="#34A853"
                                            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                                        />
                                        <path
                                            fill="#FBBC05"
                                            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                                        />
                                        <path
                                            fill="#EA4335"
                                            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                                        />
                                    </svg>
                                    <span>Continue with Google</span>
                                </a>
                            )}

                            {outlookLoginEnabled && (
                                <a
                                    href="/auth/oauth/outlook/redirect"
                                    className="flex h-10 w-full items-center justify-center gap-2.5 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                                >
                                    <svg className="h-4 w-4" viewBox="0 0 21 21" aria-hidden="true">
                                        <path fill="#f25022" d="M1 1h9v9H1z" />
                                        <path fill="#00a4ef" d="M1 11h9v9H1z" />
                                        <path fill="#7fba00" d="M11 1h9v9h-9z" />
                                        <path fill="#ffb900" d="M11 11h9v9h-9z" />
                                    </svg>
                                    <span>Continue with Microsoft Outlook</span>
                                </a>
                            )}
                        </div>
                    )}

                    <div className="relative mb-5">
                        <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-[var(--crm-border)]" />
                        </div>
                        <div className="relative flex justify-center text-[12px] font-medium uppercase tracking-wider">
                            <span className="bg-[var(--crm-surface)] px-2.5 text-[var(--crm-text-muted)]">
                                or sign in with email
                            </span>
                        </div>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4">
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
                                    autoComplete="email"
                                    value={data.email}
                                    onChange={(e) =>
                                        setData('email', e.target.value)
                                    }
                                    placeholder="you@company.com"
                                    className="h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>
                            {errors.email && (
                                <p className="mt-1.5 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.email}
                                </p>
                            )}
                        </div>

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
                                    autoComplete="current-password"
                                    value={data.password}
                                    onChange={(e) =>
                                        setData('password', e.target.value)
                                    }
                                    placeholder="••••••••"
                                    className="h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                />
                            </div>
                            {errors.password && (
                                <p className="mt-1.5 text-[12px] text-[#8E1F0B] dark:text-rose-400">
                                    {errors.password}
                                </p>
                            )}
                        </div>

                        <div className="flex items-center justify-between">
                            <label className="flex items-center gap-2 text-[13px] text-[var(--crm-text-muted)]">
                                <input
                                    type="checkbox"
                                    checked={data.remember}
                                    onChange={(e) =>
                                        setData('remember', e.target.checked)
                                    }
                                    className="h-3.5 w-3.5 rounded border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-accent)] focus:ring-[var(--crm-accent)]"
                                />
                                Remember me
                            </label>
                            {demoLoginEnabled && (
                                <span className="text-[12px] text-[var(--crm-text-muted)]">
                                    Demo password:{' '}
                                    <code className="rounded bg-[var(--crm-surface-muted)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--crm-text)]">
                                        password
                                    </code>
                                </span>
                            )}
                        </div>

                        <button
                            type="submit"
                            disabled={processing || demoLoading}
                            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                        >
                            <span>{processing ? 'Signing in...' : 'Sign In'}</span>
                            <ArrowRight className="h-4 w-4" />
                        </button>
                    </form>
                </div>

                <div className="mt-5 space-y-2 text-center text-[14px] text-[var(--crm-text-muted)]">
                    <p>
                        New to {appName}?{' '}
                        <Link
                            href="/register"
                            className="font-semibold text-[var(--crm-accent)] hover:underline"
                        >
                            Create a workspace
                        </Link>
                    </p>
                    <p className="text-[13px]">
                        Are you a customer?{' '}
                        <Link
                            href="/portal/login"
                            className="font-semibold text-[var(--crm-accent)] hover:underline"
                        >
                            Sign in to the Client Portal →
                        </Link>
                    </p>
                </div>
            </div>
        </div>
    );
}
