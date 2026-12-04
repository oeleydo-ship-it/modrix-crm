import React from 'react';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    ArrowRight,
    Building2,
    CheckCircle2,
    Globe,
    Lock,
    Mail,
    ShieldCheck,
} from 'lucide-react';
import type { PageProps } from '@/types';

interface TargetPortalInfo {
    token: string;
    name: string;
    orgName: string;
    orgLogoUrl?: string | null;
    companyName?: string | null;
    defaultEmail?: string | null;
}

interface PortalOrganizationInfo {
    id: number;
    name: string;
    slug: string;
    logo_url?: string | null;
}

interface PortalLoginProps {
    targetPortal?: TargetPortalInfo | null;
    organization?: PortalOrganizationInfo | null;
}

export default function PortalLogin({
    targetPortal = null,
    organization = null,
}: PortalLoginProps) {
    const { currentOrg, hostWorkspace, platformBranding, flash } = usePage<
        PageProps & {
            hostWorkspace?: {
                id: number;
                name: string;
                logo_url?: string | null;
            } | null;
        }
    >().props;

    const orgName =
        targetPortal?.orgName ||
        organization?.name ||
        hostWorkspace?.name ||
        currentOrg?.name ||
        platformBranding?.app_name ||
        'ModrixCRM';

    const logoUrl =
        targetPortal?.orgLogoUrl ||
        organization?.logo_url ||
        hostWorkspace?.logo_url ||
        currentOrg?.logo_url ||
        platformBranding?.logo_url ||
        null;

    const { data, setData, post, processing, errors } = useForm({
        email: targetPortal?.defaultEmail ?? '',
        password: '',
        portal_token: targetPortal?.token ?? '',
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        post('/portal/login');
    };

    return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#F1F1F1] px-4 py-12 text-[#303030]">
            <Head title={`Client Portal Sign In | ${orgName}`} />

            <div className="w-full max-w-[430px] space-y-5">
                {/* Organization Brand & Logo Header */}
                <div className="text-center">
                    {logoUrl ? (
                        <div className="mx-auto mb-3 flex items-center justify-center">
                            <img
                                src={logoUrl}
                                alt={orgName}
                                className="max-h-14 max-w-[200px] rounded-xl object-contain"
                            />
                        </div>
                    ) : (
                        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#008060] text-white shadow-xs">
                            <Globe className="h-5 w-5" />
                        </div>
                    )}

                    <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-[#E3E3E3] bg-white px-3 py-0.5 text-[12px] font-semibold text-[#303030] shadow-2xs">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#008060]" />
                        {orgName}
                    </div>

                    <h1 className="mt-1 text-[22px] font-semibold tracking-tight text-[#303030]">
                        {targetPortal
                            ? targetPortal.name
                            : `${orgName} Client Portal`}
                    </h1>
                    <p className="mt-1 text-[14px] text-[#616161]">
                        Sign in to view your projects, quotes, invoices, contracts, and support tickets.
                    </p>
                    {targetPortal?.companyName && (
                        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#E3E3E3] bg-white px-3 py-1 text-[12px] font-medium text-[#303030]">
                            <Building2 className="h-3.5 w-3.5 text-[#008060]" />
                            {targetPortal.companyName}
                        </div>
                    )}
                </div>

                {/* Flash Messages */}
                {flash?.error && (
                    <div className="flex items-center gap-2 rounded-xl border border-[#FBC7CE] bg-[#FEE8EB] px-4 py-3 text-[13px] text-[#8E1F0B]">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{flash.error}</span>
                    </div>
                )}

                {flash?.success && (
                    <div className="flex items-center gap-2 rounded-xl border border-[#A7F3C9] bg-[#CDFEE1] px-4 py-3 text-[13px] text-[#0C5132]">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>{flash.success}</span>
                    </div>
                )}

                {/* Sign In Card */}
                <div className="rounded-xl border border-[#E3E3E3] bg-white p-6 shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:p-7">
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label
                                htmlFor="portal-email"
                                className="mb-1.5 block text-[13px] font-medium text-[#303030]"
                            >
                                Client Email Address
                            </label>
                            <div className="relative">
                                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#616161]" />
                                <input
                                    id="portal-email"
                                    type="email"
                                    required
                                    autoComplete="email"
                                    value={data.email}
                                    onChange={(e) =>
                                        setData('email', e.target.value)
                                    }
                                    placeholder="you@company.com"
                                    className="h-10 w-full rounded-lg border border-[#CCCCCC] bg-white pl-9 pr-3 text-[14px] text-[#303030] placeholder-[#8C9196] focus:border-[#008060] focus:outline-none focus:ring-1 focus:ring-[#008060]"
                                />
                            </div>
                            {errors.email && (
                                <p className="mt-1.5 text-[12px] text-[#8E1F0B]">
                                    {errors.email}
                                </p>
                            )}
                        </div>

                        <div>
                            <label
                                htmlFor="portal-password"
                                className="mb-1.5 block text-[13px] font-medium text-[#303030]"
                            >
                                Portal Password
                            </label>
                            <div className="relative">
                                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#616161]" />
                                <input
                                    id="portal-password"
                                    type="password"
                                    required
                                    autoComplete="current-password"
                                    value={data.password}
                                    onChange={(e) =>
                                        setData('password', e.target.value)
                                    }
                                    placeholder="••••••••"
                                    className="h-10 w-full rounded-lg border border-[#CCCCCC] bg-white pl-9 pr-3 text-[14px] text-[#303030] placeholder-[#8C9196] focus:border-[#008060] focus:outline-none focus:ring-1 focus:ring-[#008060]"
                                />
                            </div>
                            {errors.password && (
                                <p className="mt-1.5 text-[12px] text-[#8E1F0B]">
                                    {errors.password}
                                </p>
                            )}
                        </div>

                        <button
                            type="submit"
                            disabled={processing}
                            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#008060] px-4 text-[13px] font-semibold text-white transition hover:bg-[#006e52] disabled:opacity-50"
                        >
                            <span>
                                {processing
                                    ? 'Signing in...'
                                    : 'Sign In to Client Portal'}
                            </span>
                            <ArrowRight className="h-4 w-4" />
                        </button>
                    </form>

                    <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-[#E3E3E3] pt-4 text-[12px] text-[#616161]">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#008060]" />
                        <span>
                            Need your password? Contact your account manager to enable portal credentials.
                        </span>
                    </div>
                </div>

                <p className="text-center text-[13px] text-[#616161]">
                    Team member or workspace admin?{' '}
                    <Link
                        href="/login"
                        className="font-semibold text-[#008060] hover:underline"
                    >
                        Staff Sign In →
                    </Link>
                </p>
            </div>
        </div>
    );
}
