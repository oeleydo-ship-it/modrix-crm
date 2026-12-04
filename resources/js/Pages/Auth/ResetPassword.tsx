import React from 'react';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, ArrowRight, CheckCircle2, Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import type { PageProps } from '@/types';

interface ResetPasswordProps {
    token: string;
    email: string;
}

export default function ResetPassword({ token, email }: ResetPasswordProps) {
    const { platformBranding } = usePage<PageProps>().props;
    const appName = platformBranding?.app_name || 'ModrixCRM';
    const logoUrl = platformBranding?.logo_url || platformBranding?.dark_logo_url;

    const { data, setData, post, processing, errors } = useForm({
        token,
        email: email || '',
        password: '',
        password_confirmation: '',
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        post('/reset-password');
    };

    return (
        <div className="grid min-h-screen grid-cols-1 bg-[var(--crm-canvas)] text-[var(--crm-text)] lg:grid-cols-2">
            <Head title="Set New Password" />

            {/* Left Column */}
            <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#102D84] via-[#133598] to-[#0B1F5E] p-10 text-white lg:flex xl:p-14">
                <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/6 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-28 -left-20 h-96 w-96 rounded-full bg-sky-400/12 blur-3xl" />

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
                        <div className="text-[12px] text-blue-200/90">All-in-one CRM</div>
                    </div>
                </div>

                <div className="relative z-10 my-auto max-w-md py-10">
                    <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[12px] font-medium text-blue-100 backdrop-blur-xs">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Password Reset
                    </div>

                    <h2 className="mt-5 text-[34px] font-bold leading-[1.15] tracking-tight text-white xl:text-[40px]">
                        Choose a new password.
                    </h2>
                    <p className="mt-3 text-[15px] leading-relaxed text-blue-100/85">
                        Use at least 8 characters to keep your workspace secure.
                    </p>
                </div>

                <div className="relative z-10 flex flex-wrap items-center gap-6 border-t border-white/15 pt-5 text-[12px] text-blue-100/85">
                    <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck className="h-4 w-4 text-emerald-300" />
                        Private &amp; Secure
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                        Encrypted Storage
                    </span>
                </div>
            </div>

            {/* Right Column */}
            <div className="flex flex-col items-center justify-center px-4 py-10 sm:px-8">
                <div className="w-full max-w-[420px]">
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
                            Set new password
                        </h1>
                        <p className="mt-1 text-[14px] text-[var(--crm-text-muted)]">
                            Enter your new password below.
                        </p>
                    </div>

                    <div className="polaris-card p-6 sm:p-7">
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
                                        onChange={(e) => setData('email', e.target.value)}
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
                                    New Password
                                </label>
                                <div className="relative">
                                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                    <input
                                        id="password"
                                        type="password"
                                        required
                                        autoComplete="new-password"
                                        value={data.password}
                                        onChange={(e) => setData('password', e.target.value)}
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
                                        autoComplete="new-password"
                                        value={data.password_confirmation}
                                        onChange={(e) =>
                                            setData('password_confirmation', e.target.value)
                                        }
                                        placeholder="••••••••"
                                        className="h-10 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[14px] text-[var(--crm-text)] placeholder-[var(--crm-text-muted)] focus:border-[var(--crm-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--crm-accent)]"
                                    />
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={processing}
                                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                            >
                                <span>{processing ? 'Resetting...' : 'Reset Password'}</span>
                                <ArrowRight className="h-4 w-4" />
                            </button>
                        </form>
                    </div>

                    <div className="mt-5 text-center text-[14px] text-[var(--crm-text-muted)]">
                        <Link
                            href="/login"
                            className="inline-flex items-center gap-1.5 font-semibold text-[var(--crm-accent)] hover:underline"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Back to Sign In
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
