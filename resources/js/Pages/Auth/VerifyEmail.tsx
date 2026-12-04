import React from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { CheckCircle2, LogOut, Mail, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import type { PageProps } from '@/types';

interface VerifyEmailProps {
    status?: string | null;
}

export default function VerifyEmail({ status }: VerifyEmailProps) {
    const { auth, platformBranding, flash } = usePage<PageProps>().props;
    const appName = platformBranding?.app_name || 'ModrixCRM';
    const logoUrl = platformBranding?.logo_url || platformBranding?.dark_logo_url;
    const userEmail = auth.user?.email || 'your email';

    const { post, processing } = useForm({});

    const handleResend = (e: React.FormEvent) => {
        e.preventDefault();
        post('/email/verification-notification');
    };

    const handleLogout = () => {
        router.post('/logout');
    };

    return (
        <div className="grid min-h-screen grid-cols-1 bg-[var(--crm-canvas)] text-[var(--crm-text)] lg:grid-cols-2">
            <Head title="Verify Email" />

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
                        <Mail className="h-3.5 w-3.5" />
                        One Quick Step
                    </div>

                    <h2 className="mt-5 text-[34px] font-bold leading-[1.15] tracking-tight text-white xl:text-[40px]">
                        Verify your email.
                    </h2>
                    <p className="mt-3 text-[15px] leading-relaxed text-blue-100/85">
                        Click the link we sent to your inbox to unlock your workspace.
                    </p>
                </div>

                <div className="relative z-10 flex flex-wrap items-center gap-6 border-t border-white/15 pt-5 text-[12px] text-blue-100/85">
                    <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck className="h-4 w-4 text-emerald-300" />
                        Private &amp; Secure
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                        Instant Access
                    </span>
                </div>
            </div>

            {/* Right Column */}
            <div className="flex flex-col items-center justify-center px-4 py-10 sm:px-8">
                <div className="w-full max-w-[440px]">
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
                            Check your inbox
                        </h1>
                        <p className="mt-1 text-[14px] text-[var(--crm-text-muted)]">
                            We sent a verification link to{' '}
                            <span className="font-semibold text-[var(--crm-text)]">
                                {userEmail}
                            </span>
                            .
                        </p>
                    </div>

                    <div className="polaris-card p-6 sm:p-7">
                        {status === 'verification-link-sent' && (
                            <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                                A new verification link has been sent to your email address.
                            </div>
                        )}

                        {flash?.error && (
                            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] font-medium text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                                {flash.error}
                            </div>
                        )}

                        <p className="mb-5 text-[13.5px] leading-relaxed text-[var(--crm-text-muted)]">
                            Before continuing, please verify your email address by clicking the link we emailed you. Didn&apos;t receive it? You can request another below.
                        </p>

                        <form onSubmit={handleResend} className="space-y-3">
                            <button
                                type="submit"
                                disabled={processing}
                                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--crm-primary)] px-4 text-[13px] font-semibold text-[var(--crm-primary-fg)] transition hover:opacity-90 disabled:opacity-50"
                            >
                                <RefreshCw className={`h-4 w-4 ${processing ? 'animate-spin' : ''}`} />
                                <span>
                                    {processing
                                        ? 'Sending email...'
                                        : 'Resend Verification Email'}
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={handleLogout}
                                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-4 text-[13px] font-medium text-[var(--crm-text)] transition hover:bg-[var(--crm-surface-muted)]"
                            >
                                <LogOut className="h-4 w-4" />
                                <span>Sign Out</span>
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
}
