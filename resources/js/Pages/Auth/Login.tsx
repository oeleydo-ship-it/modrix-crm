import React from 'react';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    BarChart3,
    CheckCircle2,
    FolderKanban,
    Lock,
    Mail,
    ShieldCheck,
    Sparkles,
} from 'lucide-react';
import type { PageProps } from '@/types';

interface LoginProps {
    googleLoginEnabled?: boolean;
    outlookLoginEnabled?: boolean;
}

export default function Login({
    googleLoginEnabled = false,
    outlookLoginEnabled = false,
}: LoginProps) {
    const { platformBranding, flash } = usePage<PageProps>().props;
    const appName = platformBranding?.app_name || 'ModrixCRM';
    const tagline =
        platformBranding?.tagline ||
        'AI-Native CRM & Project Delivery Platform';
    const logoUrl = platformBranding?.logo_url || platformBranding?.dark_logo_url;

    const { data, setData, post, processing, errors } = useForm({
        email: '',
        password: '',
        remember: false,
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        post('/login');
    };

    return (
        <div className="grid min-h-screen grid-cols-1 bg-[var(--crm-canvas)] text-[var(--crm-text)] lg:grid-cols-2">
            <Head title="Sign In" />

            {/* Left Column: Clean Brand & Simple Highlights */}
            <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#102D84] via-[#133598] to-[#0B1F5E] p-10 text-white lg:flex xl:p-14">
                <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/6 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-28 -left-20 h-96 w-96 rounded-full bg-sky-400/12 blur-3xl" />

                {/* Top Brand */}
                <div className="relative z-10 flex items-center gap-3">
                    {logoUrl ? (
                        <img
                            src={logoUrl}
                            alt={appName}
                            className="h-9 max-w-[160px] rounded-lg object-contain"
                        />
                    ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/25">
                            <Sparkles className="h-5 w-5" />
                        </div>
                    )}
                    <div>
                        <div className="text-[17px] font-bold tracking-tight text-white">
                            {appName}
                        </div>
                        <div className="text-[12px] text-blue-200/90">
                            All-in-one CRM
                        </div>
                    </div>
                </div>

                {/* Center Value Proposition */}
                <div className="relative z-10 my-auto max-w-md py-10">
                    <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[12px] font-medium text-blue-100 backdrop-blur-xs">
                        <Sparkles className="h-3.5 w-3.5" />
                        Smart CRM
                    </div>

                    <h2 className="mt-5 text-[34px] font-bold leading-[1.15] tracking-tight text-white xl:text-[40px]">
                        Close deals.
                        <br />
                        Deliver on time.
                    </h2>
                    <p className="mt-3 text-[15px] leading-relaxed text-blue-100/85">
                        Leads, deals, projects, and billing in one simple workspace.
                    </p>

                    <div className="mt-8 space-y-3">
                        <div className="flex items-center gap-3.5 rounded-xl border border-white/15 bg-white/8 px-4 py-3.5 backdrop-blur-xs">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/12 text-blue-100">
                                <BarChart3 className="h-4 w-4" />
                            </div>
                            <div>
                                <div className="text-[14px] font-semibold text-white">
                                    AI Sales Helper
                                </div>
                                <div className="text-[12.5px] text-blue-100/80">
                                    Score leads and write replies fast.
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-3.5 rounded-xl border border-white/15 bg-white/8 px-4 py-3.5 backdrop-blur-xs">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/12 text-blue-100">
                                <FolderKanban className="h-4 w-4" />
                            </div>
                            <div>
                                <div className="text-[14px] font-semibold text-white">
                                    Projects &amp; Billing
                                </div>
                                <div className="text-[12.5px] text-blue-100/80">
                                    Track work, send quotes, and get paid.
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Bottom Trust Strip */}
                <div className="relative z-10 flex flex-wrap items-center gap-6 border-t border-white/15 pt-5 text-[12px] text-blue-100/85">
                    <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck className="h-4 w-4 text-emerald-300" />
                        Private &amp; Secure
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                        Real-Time Updates
                    </span>
                </div>
            </div>

            {/* Right Column: Sign In Form */}
            <div className="flex flex-col items-center justify-center px-4 py-10 sm:px-8">
                <div className="w-full max-w-[420px]">
                    {/* Mobile Brand Header (hidden on desktop where left column shows) */}
                    <div className="mb-6 text-center lg:text-left">
                        <div className="mb-3 flex justify-center lg:hidden">
                            {logoUrl ? (
                                <img
                                    src={logoUrl}
                                    alt={appName}
                                    className="h-10 max-w-[180px] rounded-xl object-contain"
                                />
                            ) : (
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#102D84] text-white shadow-xs">
                                    <Sparkles className="h-5 w-5" />
                                </div>
                            )}
                        </div>
                        <h1 className="text-[24px] font-bold tracking-tight text-[var(--crm-text)]">
                            Sign in to {appName}
                        </h1>
                        <p className="mt-1 text-[14px] text-[var(--crm-text-muted)]">
                            {tagline}
                        </p>
                    </div>

                    {/* Card */}
                    <div className="polaris-card p-6 sm:p-7">
                        {flash?.success && (
                            <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                                {flash.success}
                            </div>
                        )}
                        {flash?.error && (
                            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] font-medium text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                                {flash.error}
                            </div>
                        )}
                        {(googleLoginEnabled || outlookLoginEnabled) && (
                            <>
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
                            </>
                        )}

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
                                <div className="mb-1.5 flex items-center justify-between">
                                    <label
                                        htmlFor="password"
                                        className="block text-[13px] font-medium text-[var(--crm-text)]"
                                    >
                                        Password
                                    </label>
                                    <Link
                                        href="/forgot-password"
                                        className="text-[12.5px] font-medium text-[var(--crm-accent)] hover:underline"
                                    >
                                        Forgot password?
                                    </Link>
                                </div>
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
                            </div>

                            <button
                                type="submit"
                                disabled={processing}
                                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                            >
                                <span>{processing ? 'Signing in...' : 'Sign In'}</span>
                                <ArrowRight className="h-4 w-4" />
                            </button>
                        </form>
                    </div>

                    <div className="mt-5 text-center text-[14px] text-[var(--crm-text-muted)]">
                        <p>
                            New to {appName}?{' '}
                            <Link
                                href="/register"
                                className="font-semibold text-[var(--crm-accent)] hover:underline"
                            >
                                Create a workspace
                            </Link>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
