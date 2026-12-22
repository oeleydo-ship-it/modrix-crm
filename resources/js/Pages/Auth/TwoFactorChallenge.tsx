import React, { useState } from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, KeyRound, ShieldCheck } from 'lucide-react';

export default function TwoFactorChallenge({ email }: { email?: string | null }) {
    const [useRecovery, setUseRecovery] = useState(false);

    const form = useForm({
        code: '',
        recovery_code: '',
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post('/two-factor-challenge', {
            onFinish: () => {
                if (useRecovery) {
                    form.setData('recovery_code', '');
                } else {
                    form.setData('code', '');
                }
            },
        });
    };

    return (
        <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA] px-4 py-12 text-[#181818]">
            <Head title="Two-Factor Verification" />

            <div className="w-full max-w-md rounded-2xl border border-[#D8DDE6] bg-white p-7 shadow-sm">
                <div className="flex items-center gap-2.5 text-[#102D84]">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF4FF]">
                        <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                        <h1 className="text-lg font-bold text-slate-900">
                            Two-Factor Verification
                        </h1>
                        {email && (
                            <p className="text-xs text-slate-500">{email}</p>
                        )}
                    </div>
                </div>

                <p className="mt-4 text-xs leading-relaxed text-slate-600">
                    {useRecovery
                        ? 'Enter one of your saved 8-character recovery codes to sign in.'
                        : 'Enter the 6-digit verification code from your authenticator app.'}
                </p>

                <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                    {useRecovery ? (
                        <div>
                            <label htmlFor="recovery_code" className="mb-1.5 block text-xs font-semibold text-slate-700">
                                Recovery Code
                            </label>
                            <input
                                id="recovery_code"
                                type="text"
                                autoComplete="off"
                                spellCheck={false}
                                required
                                autoFocus
                                value={form.data.recovery_code}
                                onChange={(e) =>
                                    form.setData('recovery_code', e.target.value.toUpperCase())
                                }
                                placeholder="XXXX-XXXX"
                                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm tracking-wider focus:border-[#102D84] focus:outline-none focus:ring-1 focus:ring-[#102D84]"
                            />
                            {form.errors.recovery_code && (
                                <p className="mt-1 text-xs text-rose-600">
                                    {form.errors.recovery_code}
                                </p>
                            )}
                        </div>
                    ) : (
                        <div>
                            <label htmlFor="code" className="mb-1.5 block text-xs font-semibold text-slate-700">
                                6-Digit Authenticator Code
                            </label>
                            <input
                                id="code"
                                type="text"
                                autoComplete="one-time-code"
                                inputMode="numeric"
                                maxLength={6}
                                required
                                autoFocus
                                value={form.data.code}
                                onChange={(e) =>
                                    form.setData(
                                        'code',
                                        e.target.value.replace(/\D/g, '').slice(0, 6),
                                    )
                                }
                                placeholder="000000"
                                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-center font-mono text-xl tracking-[0.35em] focus:border-[#102D84] focus:outline-none focus:ring-1 focus:ring-[#102D84]"
                            />
                            {form.errors.code && (
                                <p className="mt-1 text-xs text-rose-600">
                                    {form.errors.code}
                                </p>
                            )}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={form.processing}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#102D84] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
                    >
                        <KeyRound className="h-3.5 w-3.5" />
                        {form.processing ? 'Verifying...' : 'Verify & Sign In'}
                    </button>
                </form>

                <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-4 text-xs">
                    <button
                        type="button"
                        onClick={() => {
                            setUseRecovery((v) => !v);
                            form.clearErrors();
                        }}
                        className="font-semibold text-[#102D84] hover:underline"
                    >
                        {useRecovery ? 'Use authenticator code' : 'Use a recovery code'}
                    </button>
                    <Link
                        href="/login"
                        className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800"
                    >
                        <ArrowLeft className="h-3 w-3" />
                        Back to login
                    </Link>
                </div>
            </div>
        </div>
    );
}
