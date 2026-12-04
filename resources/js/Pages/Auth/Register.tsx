import React from 'react';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    Building2,
    CheckCircle2,
    FolderKanban,
    Lock,
    Mail,
    ShieldCheck,
    Sparkles,
    User,
    Users,
} from 'lucide-react';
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
        <div className="grid min-h-screen grid-cols-1 bg-[var(--crm-canvas)] text-[var(--crm-text)] lg:grid-cols-2">
            <Head title="Create Workspace" />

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
                        Free Starter Plan
                    </div>

                    <h2 className="mt-5 text-[34px] font-bold leading-[1.15] tracking-tight text-white xl:text-[40px]">
                        Start in minutes.
                        <br />
                        Grow with ease.
                    </h2>
                    <p className="mt-3 text-[15px] leading-relaxed text-blue-100/85">
                        Set up your workspace, track deals, and manage clients in one place.
                    </p>

                    <div className="mt-8 space-y-3">
                        <div className="flex items-center gap-3.5 rounded-xl border border-white/15 bg-white/8 px-4 py-3.5 backdrop-blur-xs">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/12 text-blue-100">
                                <Users className="h-4 w-4" />
                            </div>
                            <div>
                                <div className="text-[14px] font-semibold text-white">
                                    Free to Start
                                </div>
                                <div className="text-[12.5px] text-blue-100/80">
                                    5 team seats and 500 AI credits included.
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-3.5 rounded-xl border border-white/15 bg-white/8 px-4 py-3.5 backdrop-blur-xs">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/12 text-blue-100">
                                <FolderKanban className="h-4 w-4" />
                            </div>
                            <div>
                                <div className="text-[14px] font-semibold text-white">
                                    Ready Right Away
                                </div>
                                <div className="text-[12.5px] text-blue-100/80">
                                    Deals, projects, quotes, and billing built in.
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Bottom Trust Strip */}
                <div className="relative z-10 flex flex-wrap items-center gap-6 border-t border-white/15 pt-5 text-[12px] text-blue-100/85">
                    <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck className="h-4 w-4 text-emerald-300" />
                        No Card Needed
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                        Cancel Anytime
                    </span>
                </div>
            </div>

            {/* Right Column: Registration Form */}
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
                            Create your workspace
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
                                        autoComplete="name"
                                        value={data.name}
                                        onChange={(e) => setData('name', e.target.value)}
                                        placeholder="Your full name"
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
                                        autoComplete="email"
                                        value={data.email}
                                        onChange={(e) => setData('email', e.target.value)}
                                        placeholder="you@company.com"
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
                                    Company / Workspace Name
                                </label>
                                <div className="relative">
                                    <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                                    <input
                                        id="organization_name"
                                        type="text"
                                        required
                                        autoComplete="organization"
                                        value={data.organization_name}
                                        onChange={(e) =>
                                            setData('organization_name', e.target.value)
                                        }
                                        placeholder="Your company"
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
                                            autoComplete="new-password"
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
                                            autoComplete="new-password"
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
        </div>
    );
}
